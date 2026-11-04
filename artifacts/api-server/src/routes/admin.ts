import { count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  contentReportsTable,
  db,
  forumPostsTable,
  reviewsTable,
  siteFeedbackTable,
  travelerPhotosTable,
  travelerProfilesTable,
  tripsTable,
} from "@workspace/db";
import { adminAuditEventsTable } from "@workspace/db/schema/adminAuditEvents";
import { systemErrorEventsTable } from "@workspace/db/schema/systemErrorEvents";
import { clerkClient } from "@clerk/express";
import { hasAdminAccess, requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";

const router: IRouter = Router();
const USER_PAGE_SIZE = 30;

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
  const rawPage = Number(req.query.page ?? 0);
  const page = Number.isSafeInteger(rawPage) ? Math.max(0, Math.min(rawPage, 100_000)) : 0;
  const pageSize = 30;

  try {
    const [entries, [summary]] = await Promise.all([
      db.select({
        id: siteFeedbackTable.id,
        rating: siteFeedbackTable.rating,
        comment: siteFeedbackTable.comment,
        createdAt: siteFeedbackTable.createdAt,
      })
        .from(siteFeedbackTable)
        .orderBy(desc(siteFeedbackTable.createdAt), desc(siteFeedbackTable.id))
        .limit(pageSize)
        .offset(page * pageSize),
      db.select({
        total: count(),
        ratedCount: sql<number>`count(${siteFeedbackTable.rating})`,
        averageRating: sql<string | null>`avg(${siteFeedbackTable.rating})`,
      }).from(siteFeedbackTable),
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
    const users = await clerkClient.users.getUserList({
      limit: USER_PAGE_SIZE,
      offset: page * USER_PAGE_SIZE,
      ...(query ? { query } : {}),
      orderBy: "-created_at",
    });
    res.json({
      users: users.data.map((user) => ({
        id: user.id,
        email: primaryEmail(user),
        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || "Traveler",
        createdAt: user.createdAt,
        lastSignInAt: user.lastSignInAt,
        banned: user.banned,
      })),
      total: users.totalCount,
      page,
      pageSize: USER_PAGE_SIZE,
    });
  } catch (error) {
    req.log.error({ err: error }, "Admin user list could not be loaded");
    res.status(503).json({ error: "The user directory is temporarily unavailable." });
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

export default router;
