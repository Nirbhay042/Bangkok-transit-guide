import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import {
  contentReportsTable,
  db,
  favoritesTable,
  forumCommentsTable,
  forumPostsTable,
  mapSavedLocationsTable,
  photoUploadsTable,
  pointEventsTable,
  reviewsTable,
  siteNotificationReadsTable,
  siteFeedbackTable,
  travelerPhotoLikesTable,
  travelerPhotosTable,
  travelerProfilesTable,
  tripsTable,
} from "@workspace/db";
import { adminAuditEventsTable } from "@workspace/db/schema/adminAuditEvents";
import { systemErrorEventsTable } from "@workspace/db/schema/systemErrorEvents";
import { clerkClient, getAuth } from "@clerk/express";
import {
  DeleteAdminUserBody,
  DeleteAdminUserParams,
  DeleteAdminUserResponse,
  ExportAdminAuditQueryParams,
  ListAdminFeedbackQueryParams,
  ListAdminUserSessionsParams,
  ListAdminUserSessionsResponse,
  RevokeAdminUserSessionBody,
  RevokeAdminUserSessionParams,
  RevokeAdminUserSessionResponse,
  UpdateAdminFeedbackTriageBody,
  UpdateAdminFeedbackTriageParams,
  UpdateAdminFeedbackTriageResponse,
} from "@workspace/api-zod";
import { sessionRevocationBlock } from "../lib/adminSessionPolicy";
import { hasAdminAccess, requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";
import { getUserDeletionBlock } from "../lib/adminUserDeletionPolicy";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();
const USER_PAGE_SIZE = 30;
const USER_EXPORT_PAGE_SIZE = 500;
const MAX_USER_EXPORT_PAGES = 50;
const USER_SORTS = new Set([
  "-created_at",
  "created_at",
  "-last_sign_in_at",
  "last_sign_in_at",
  "first_name",
  "-first_name",
]);

function adminUserSummary(user: Awaited<ReturnType<typeof clerkClient.users.getUser>>) {
  const email = user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId);
  return {
    id: user.id,
    email: email?.emailAddress ?? null,
    name: [user.firstName, user.lastName].filter(Boolean).join(" ") || "Traveler",
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    username: user.username ?? null,
    createdAt: user.createdAt,
    lastSignInAt: user.lastSignInAt,
    banned: user.banned,
    locked: user.locked,
    emailVerified: email?.verification?.status === "verified",
  };
}

function escapeCsv(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function requireSameOriginAdminMutation(
  req: import("express").Request,
  res: import("express").Response,
  next: import("express").NextFunction,
): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin)))
    || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function primaryEmail(user: Awaited<ReturnType<typeof clerkClient.users.getUser>>): string | null {
  return user.emailAddresses
    .find((address) => address.id === user.primaryEmailAddressId)
    ?.emailAddress ?? null;
}

router.get("/admin/access", requireAuth, async (req, res): Promise<void> => {
  try {
    res.json({ canAdmin: await hasAdminAccess(requireUserId(req)) });
  } catch (error) {
    req.log.error({ err: error }, "Admin access check failed");
    res.status(503).json({ error: "Admin access could not be checked right now." });
  }
});

router.get("/admin/feedback", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const parsedQuery = ListAdminFeedbackQueryParams.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({ error: "Choose a valid page and feedback status." });
    return;
  }
  const page = Math.min(parsedQuery.data.page ?? 0, 100_000);
  const status = parsedQuery.data.status ?? "all";
  const filter = status === "all" ? undefined : eq(siteFeedbackTable.status, status);
  const pageSize = 30;

  try {
    const [entries, [summary]] = await Promise.all([
      db.select({
        id: siteFeedbackTable.id,
        rating: siteFeedbackTable.rating,
        comment: siteFeedbackTable.comment,
        createdAt: siteFeedbackTable.createdAt,
        status: siteFeedbackTable.status,
        priority: siteFeedbackTable.priority,
        internalNote: siteFeedbackTable.internalNote,
        assignedToUserId: siteFeedbackTable.assignedToUserId,
        updatedAt: siteFeedbackTable.updatedAt,
      })
        .from(siteFeedbackTable)
        .where(filter)
        .orderBy(desc(siteFeedbackTable.createdAt), desc(siteFeedbackTable.id))
        .limit(pageSize)
        .offset(page * pageSize),
      db.select({
        total: count(),
        ratedCount: sql<number>`count(${siteFeedbackTable.rating})`,
        averageRating: sql<string | null>`avg(${siteFeedbackTable.rating})`,
      }).from(siteFeedbackTable).where(filter),
    ]);

    const ratedCount = Number(summary?.ratedCount ?? 0);
    res.json({
      entries,
      total: Number(summary?.total ?? 0),
      page,
      pageSize,
      ratedCount,
      averageRating: ratedCount ? Number(summary.averageRating) : null,
    });
  } catch (error) {
    req.log.error({ err: error }, "Admin feedback list could not be loaded");
    res.status(503).json({ error: "Visitor feedback is temporarily unavailable." });
  }
});

router.patch("/admin/feedback/:id", requireAuth, requireAdmin, requireSameOriginAdminMutation, async (req, res): Promise<void> => {
  const params = UpdateAdminFeedbackTriageParams.safeParse(req.params);
  const body = UpdateAdminFeedbackTriageBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Choose a valid status, priority and note up to 2000 characters." });
    return;
  }
  const actor = requireUserId(req);
  const [entry] = await db.update(siteFeedbackTable)
    .set({
      status: body.data.status,
      priority: body.data.priority,
      internalNote: body.data.internalNote?.trim() || null,
      ...(body.data.assignment === "me" ? { assignedToUserId: actor }
        : body.data.assignment === "unassigned" ? { assignedToUserId: null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(siteFeedbackTable.id, params.data.id))
    .returning();
  if (!entry) {
    res.status(404).json({ error: "Feedback not found." });
    return;
  }
  await writeAdminAuditEvent(actor, "feedback.triage", String(entry.id));
  res.json(UpdateAdminFeedbackTriageResponse.parse(entry));
});

router.get("/admin/overview", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const now = new Date();
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const [
      [profiles],
      [trips],
      [reviews],
      [posts],
      [photos],
      [pendingReports],
      [activeErrors],
      [recentErrors],
      usersPage,
      recentRegistrations,
      databaseResult,
    ] = await Promise.all([
      db.select({ total: count() }).from(travelerProfilesTable),
      db.select({ total: count() }).from(tripsTable),
      db.select({ total: count() }).from(reviewsTable).where(eq(reviewsTable.isHidden, false)),
      db.select({ total: count() }).from(forumPostsTable).where(eq(forumPostsTable.isHidden, false)),
      db.select({ total: count() }).from(travelerPhotosTable),
      db.select({ total: count() }).from(contentReportsTable).where(eq(contentReportsTable.status, "pending")),
      db.select({ total: count() }).from(systemErrorEventsTable).where(isNull(systemErrorEventsTable.resolvedAt)),
      db.select({ total: count() }).from(systemErrorEventsTable).where(gte(systemErrorEventsTable.lastSeenAt, since)),
      clerkClient.users.getUserList({ limit: 1 }),
      clerkClient.users.getUserList({ limit: 8, orderBy: "-created_at" }),
      db.execute(sql`select 1`),
    ]);
    res.json({
      users: usersPage.totalCount,
      travelerProfiles: Number(profiles?.total ?? 0),
      tripPlans: Number(trips?.total ?? 0),
      publishedReviews: Number(reviews?.total ?? 0),
      discussions: Number(posts?.total ?? 0),
      travelerPhotos: Number(photos?.total ?? 0),
      pendingReports: Number(pendingReports?.total ?? 0),
      activeErrors: Number(activeErrors?.total ?? 0),
      errorsLast24Hours: Number(recentErrors?.total ?? 0),
      recentRegistrations: recentRegistrations.data.map((user) => ({
        id: user.id,
        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || "Traveler",
        email: user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId)?.emailAddress ?? null,
        createdAt: user.createdAt,
      })),
      system: {
        database: databaseResult ? "healthy" : "unavailable",
        uptimeSeconds: Math.round(process.uptime()),
        heapUsedBytes: process.memoryUsage().heapUsed,
        emailAlertsConfigured: process.env.NODE_ENV === "production"
          && Boolean(process.env.AUTH_EMAIL_FROM?.trim())
          && Boolean(process.env.ADMIN_EMAILS?.trim()),
      },
    });
  } catch (error) {
    req.log.error({ err: error }, "Admin overview could not be loaded");
    res.status(503).json({ error: "Admin overview is temporarily unavailable." });
  }
});

router.get("/admin/users", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const rawPage = Number(req.query.page ?? 0);
    const page = Number.isInteger(rawPage) ? Math.max(0, Math.min(rawPage, 10_000)) : 0;
    const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
    const status = typeof req.query.status === "string" ? req.query.status : "all";
    const sort = typeof req.query.sort === "string" ? req.query.sort : "-created_at";
    if (!["all", "active", "suspended"].includes(status) || !USER_SORTS.has(sort)) {
      res.status(400).json({ error: "Choose a valid account filter and sort order." });
      return;
    }
    const users = await clerkClient.users.getUserList({
      limit: USER_PAGE_SIZE,
      offset: page * USER_PAGE_SIZE,
      ...(query ? { query } : {}),
      ...(status === "all" ? {} : { banned: status === "suspended" }),
      orderBy: sort as "-created_at" | "created_at" | "-last_sign_in_at" | "last_sign_in_at" | "first_name" | "-first_name",
    });
    res.json({
      users: users.data.map(adminUserSummary),
      total: users.totalCount,
      page,
      pageSize: USER_PAGE_SIZE,
    });
  } catch (error) {
    req.log.error({ err: error }, "Admin user list could not be loaded");
    res.status(503).json({ error: "The user directory is temporarily unavailable." });
  }
});

router.get("/admin/users/export", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const status = typeof req.query.status === "string" ? req.query.status : "all";
  const sort = typeof req.query.sort === "string" ? req.query.sort : "-created_at";
  if (!["all", "active", "suspended"].includes(status) || !USER_SORTS.has(sort)) {
    res.status(400).json({ error: "Choose a valid account filter and sort order." });
    return;
  }
  try {
    const firstPage = await clerkClient.users.getUserList({
      limit: USER_EXPORT_PAGE_SIZE,
      offset: 0,
      ...(query ? { query } : {}),
      ...(status === "all" ? {} : { banned: status === "suspended" }),
      orderBy: sort as "-created_at" | "created_at" | "-last_sign_in_at" | "last_sign_in_at" | "first_name" | "-first_name",
    });
    const pageCount = Math.min(Math.ceil(firstPage.totalCount / USER_EXPORT_PAGE_SIZE), MAX_USER_EXPORT_PAGES);
    if (firstPage.totalCount > pageCount * USER_EXPORT_PAGE_SIZE) {
      res.status(413).json({ error: "This export is larger than the safe limit. Narrow the search first." });
      return;
    }
    const pages = [firstPage];
    for (let page = 1; page < pageCount; page += 1) {
      pages.push(await clerkClient.users.getUserList({
        limit: USER_EXPORT_PAGE_SIZE,
        offset: page * USER_EXPORT_PAGE_SIZE,
        ...(query ? { query } : {}),
        ...(status === "all" ? {} : { banned: status === "suspended" }),
        orderBy: sort as "-created_at" | "created_at" | "-last_sign_in_at" | "last_sign_in_at" | "first_name" | "-first_name",
      }));
    }
    const rows = [
      ["User ID", "Name", "Username", "Email", "Email verified", "Status", "Registered", "Last sign-in"],
      ...pages.flatMap((page) => page.data.map((user) => {
        const summary = adminUserSummary(user);
        return [
          summary.id,
          summary.name,
          summary.username,
          summary.email,
          summary.emailVerified ? "Yes" : "No",
          summary.banned ? "Suspended" : summary.locked ? "Locked" : "Active",
          new Date(summary.createdAt).toISOString(),
          summary.lastSignInAt ? new Date(summary.lastSignInAt).toISOString() : "",
        ];
      })),
    ];
    const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    await writeAdminAuditEvent(requireUserId(req), "user.export", `${firstPage.totalCount} accounts`);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="bangkok-transit-guide-users.csv"');
    res.send(`\uFEFF${csv}`);
  } catch (error) {
    req.log.error({ err: error }, "Admin user export failed");
    res.status(503).json({ error: "The user export could not be generated." });
  }
});

router.get("/admin/users/:userId/sessions", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const params = ListAdminUserSessionsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid account identifier." });
    return;
  }
  try {
    const result = await clerkClient.sessions.getSessionList({ userId: params.data.userId, status: "active", limit: 100 });
    const currentSessionId = getAuth(req).sessionId;
    res.json(ListAdminUserSessionsResponse.parse({
      sessions: result.data.map((session) => ({
        id: session.id,
        status: session.status,
        createdAt: session.createdAt,
        lastActiveAt: session.lastActiveAt,
        expiresAt: session.expireAt,
        isCurrent: session.id === currentSessionId,
      })),
      total: result.totalCount,
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin active session lookup failed");
    res.status(503).json({ error: "Active sessions could not be retrieved from the identity provider." });
  }
});

router.post("/admin/users/:userId/sessions/:sessionId/revoke", requireAuth, requireAdmin, requireSameOriginAdminMutation, async (req, res): Promise<void> => {
  const params = RevokeAdminUserSessionParams.safeParse(req.params);
  const body = RevokeAdminUserSessionBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "A valid account, session and explicit confirmation are required." });
    return;
  }
  try {
    const session = await clerkClient.sessions.getSession(params.data.sessionId);
    const block = sessionRevocationBlock({
      requestedUserId: params.data.userId,
      ownerUserId: session.userId,
      sessionId: session.id,
      currentSessionId: getAuth(req).sessionId,
      status: session.status,
    });
    if (block) {
      res.status(block.status).json({ error: block.error });
      return;
    }
    await clerkClient.sessions.revokeSession(session.id);
    await writeAdminAuditEvent(requireUserId(req), "session.revoke", params.data.userId);
    res.json(RevokeAdminUserSessionResponse.parse({ id: session.id, success: true }));
  } catch (error) {
    req.log.error({ err: error }, "Admin session revocation failed");
    res.status(503).json({ error: "The session could not be revoked. Refresh its status before trying again." });
  }
});

router.post("/admin/users/invitations", requireAuth, requireAdmin, requireSameOriginAdminMutation, async (req, res): Promise<void> => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  try {
    const requestOrigin = req.get("origin");
    const redirectOrigin = requestOrigin && isAllowedOrigin(requestOrigin)
      ? requestOrigin
      : "https://bangkoktransitguide.replit.app";
    const invitation = await clerkClient.invitations.createInvitation({
      emailAddress: email,
      redirectUrl: new URL("/sign-up", redirectOrigin).toString(),
    });
    await writeAdminAuditEvent(requireUserId(req), "user.invite", invitation.id);
    res.status(201).json({ id: invitation.id, email: invitation.emailAddress });
  } catch (error) {
    req.log.error({ err: error }, "Admin user invitation failed");
    res.status(503).json({ error: "The invitation could not be sent. Check that the address is not already registered." });
  }
});

router.patch("/admin/users/:userId/profile", requireAuth, requireAdmin, requireSameOriginAdminMutation, async (req, res): Promise<void> => {
  const rawUserId = req.params.userId;
  const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId;
  const firstName = typeof req.body?.firstName === "string" ? req.body.firstName.trim() : null;
  const lastName = typeof req.body?.lastName === "string" ? req.body.lastName.trim() : null;
  if (!userId || firstName === null || lastName === null || firstName.length > 100 || lastName.length > 100) {
    res.status(400).json({ error: "Enter valid first and last names, up to 100 characters each." });
    return;
  }
  try {
    const updated = await clerkClient.users.updateUser(userId, {
      firstName: firstName || undefined,
      lastName: lastName || undefined,
    });
    await writeAdminAuditEvent(requireUserId(req), "user.profile_update", userId);
    res.json(adminUserSummary(updated));
  } catch (error) {
    req.log.error({ err: error }, "Admin user profile update failed");
    res.status(503).json({ error: "The traveler profile could not be updated." });
  }
});

router.post("/admin/users/:userId/delete", requireAuth, requireAdmin, requireSameOriginAdminMutation, async (req, res): Promise<void> => {
  const params = DeleteAdminUserParams.safeParse(req.params);
  const body = DeleteAdminUserBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "A valid account and typed email confirmation are required." });
    return;
  }

  const actorUserId = requireUserId(req);
  let operationBanned = false;
  let privateDataRemoved = false;
  try {
    const target = await clerkClient.users.getUser(params.data.userId);
    const targetEmail = primaryEmail(target);
    const targetIsAdmin = await hasAdminAccess(target.id);
    const block = getUserDeletionBlock({
      actorUserId,
      targetUserId: target.id,
      targetEmail,
      confirmation: body.data.confirmation,
      targetIsAdmin,
    });
    if (block) {
      res.status(block.status).json({ error: block.error });
      return;
    }

    const anonymousUserId = `former_${randomUUID()}`;
    if (!target.banned) {
      await clerkClient.users.banUser(target.id);
      operationBanned = true;
    }

    const unclaimedUploads = await db.select({ objectPath: photoUploadsTable.objectPath })
      .from(photoUploadsTable)
      .where(and(
        eq(photoUploadsTable.ownerId, target.id),
        isNull(photoUploadsTable.claimedAt),
      ));
    for (const upload of unclaimedUploads) {
      const objectPath = objectStorage.normalizeObjectEntityPath(upload.objectPath);
      if (!objectPath.startsWith("/objects/")) {
        throw new Error("An unclaimed upload has an unsupported storage path.");
      }
      try {
        await objectStorage.deleteObjectEntity(objectPath);
      } catch (error) {
        if (!(error instanceof ObjectNotFoundError)) throw error;
      }
    }

    await db.transaction(async (tx) => {
      await tx.update(reviewsTable)
        .set({ userId: anonymousUserId })
        .where(eq(reviewsTable.userId, target.id));
      await tx.update(forumPostsTable)
        .set({ userId: anonymousUserId })
        .where(eq(forumPostsTable.userId, target.id));
      await tx.update(forumCommentsTable)
        .set({ userId: anonymousUserId })
        .where(eq(forumCommentsTable.userId, target.id));
      await tx.update(travelerPhotosTable)
        .set({ userId: anonymousUserId })
        .where(eq(travelerPhotosTable.userId, target.id));
      await tx.delete(photoUploadsTable).where(and(
        eq(photoUploadsTable.ownerId, target.id),
        isNull(photoUploadsTable.claimedAt),
      ));
      await tx.update(photoUploadsTable)
        .set({ ownerId: anonymousUserId })
        .where(eq(photoUploadsTable.ownerId, target.id));

      await tx.delete(travelerProfilesTable).where(eq(travelerProfilesTable.userId, target.id));
      await tx.delete(tripsTable).where(eq(tripsTable.ownerId, target.id));
      await tx.delete(favoritesTable).where(eq(favoritesTable.userId, target.id));
      await tx.delete(mapSavedLocationsTable).where(eq(mapSavedLocationsTable.userId, target.id));
      await tx.delete(pointEventsTable).where(eq(pointEventsTable.userId, target.id));
      await tx.delete(travelerPhotoLikesTable).where(eq(travelerPhotoLikesTable.userId, target.id));
      await tx.delete(siteNotificationReadsTable).where(eq(siteNotificationReadsTable.userId, target.id));
      await tx.delete(contentReportsTable).where(eq(contentReportsTable.reporterUserId, target.id));
      await tx.update(adminAuditEventsTable)
        .set({ subjectUserId: anonymousUserId })
        .where(eq(adminAuditEventsTable.subjectUserId, target.id));
    });
    privateDataRemoved = true;

    await writeAdminAuditEvent(actorUserId, "user.delete", anonymousUserId);
    await clerkClient.users.deleteUser(target.id);
    res.json(DeleteAdminUserResponse.parse({
      success: true,
      publicContributionsAnonymized: true,
    }));
  } catch (error) {
    if (!privateDataRemoved && operationBanned) {
      try {
        await clerkClient.users.unbanUser(params.data.userId);
      } catch (unbanError) {
        req.log.error({ err: unbanError }, "Account deletion failed and temporary suspension could not be reversed");
      }
    }
    req.log.error({ err: error, privateDataRemoved }, "Admin account deletion failed");
    res.status(503).json({
      error: privateDataRemoved
        ? "Private data was removed and public contributions anonymized, but the identity account remains suspended. Retry deletion to finish."
        : "The account was not deleted. Please retry after checking storage and identity-provider availability.",
    });
  }
});

router.post("/admin/users/:userId/:action", requireAuth, requireAdmin, requireSameOriginAdminMutation, async (req, res): Promise<void> => {
  const rawUserId = req.params.userId;
  const rawAction = req.params.action;
  const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId;
  const action = Array.isArray(rawAction) ? rawAction[0] : rawAction;
  if (!userId || !/^(ban|unban)$/.test(action ?? "")) {
    res.status(400).json({ error: "Invalid user action." });
    return;
  }
  try {
    const target = await clerkClient.users.getUser(userId);
    const targetEmail = primaryEmail(target)?.trim().toLowerCase();
    const adminEmails = new Set((process.env.ADMIN_EMAILS ?? "")
      .split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
    if (targetEmail && adminEmails.has(targetEmail)) {
      res.status(409).json({ error: "An admin account cannot be suspended from this panel." });
      return;
    }

    if (action === "ban") await clerkClient.users.banUser(userId);
    else await clerkClient.users.unbanUser(userId);

    await writeAdminAuditEvent(
      requireUserId(req),
      action === "ban" ? "user.suspend" : "user.restore",
      userId,
    );
    res.json({ success: true });
  } catch (error) {
    req.log.error({ err: error, action }, "Admin user action failed");
    res.status(503).json({ error: "The account change could not be completed." });
  }
});

router.get("/admin/errors", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  const events = await db.select().from(systemErrorEventsTable)
    .orderBy(desc(systemErrorEventsTable.resolvedAt), desc(systemErrorEventsTable.lastSeenAt))
    .limit(100);
  res.json({ events });
});

router.post("/admin/errors/:id/resolve", requireAuth, requireAdmin, requireSameOriginAdminMutation, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: "Invalid error event." });
    return;
  }
  const [event] = await db.update(systemErrorEventsTable)
    .set({ resolvedAt: new Date(), resolvedByUserId: requireUserId(req) })
    .where(eq(systemErrorEventsTable.id, id))
    .returning({ id: systemErrorEventsTable.id });
  if (!event) {
    res.status(404).json({ error: "Error event not found." });
    return;
  }
  await writeAdminAuditEvent(requireUserId(req), "error.resolve", String(id));
  res.json({ success: true });
});

router.get("/admin/audit", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  const events = await db.select().from(adminAuditEventsTable)
    .orderBy(desc(adminAuditEventsTable.createdAt))
    .limit(100);
  res.json({ events });
});

router.get("/admin/audit/export", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const query = ExportAdminAuditQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Choose a report range between 1 and 90 days." });
    return;
  }
  const days = query.data.days ?? 30;
  const events = await db.select().from(adminAuditEventsTable)
    .where(gte(adminAuditEventsTable.createdAt, new Date(Date.now() - days * 86_400_000)))
    .orderBy(desc(adminAuditEventsTable.createdAt))
    .limit(10_000);
  const rows = [
    ["Time", "Action", "Administrator ID", "Target"],
    ...events.map((event) => [event.createdAt.toISOString(), event.action, event.actorUserId, event.subjectUserId ?? ""]),
  ];
  await writeAdminAuditEvent(requireUserId(req), "audit.export", `${days} days, ${events.length} rows`);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="bangkok-admin-audit.csv"');
  res.send(`\uFEFF${rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n")}`);
});

export default router;
