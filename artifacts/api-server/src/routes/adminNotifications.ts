import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  ArchiveAdminNotificationParams,
  CreateAdminNotificationBody,
  CreateAdminNotificationResponse,
  ListAdminNotificationsResponse,
  ListMyNotificationsResponse,
  MarkMyNotificationReadParams,
  UpdateAdminNotificationBody,
  UpdateAdminNotificationResponse,
  UpdateAdminNotificationParams,
} from "@workspace/api-zod";
import { db, siteNotificationReadsTable, siteNotificationsTable } from "@workspace/db";
import { requireAdmin, requireAuth, requireUserId } from "../middlewares/auth";
import { writeAdminAuditEvent } from "../lib/errorMonitoring";
import { isAllowedOrigin } from "../lib/originPolicy";

const router: IRouter = Router();

function sameOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get("origin");
  if ((origin && (origin === "null" || !isAllowedOrigin(origin))) || req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
}

function toAdminResponse(item: typeof siteNotificationsTable.$inferSelect, readCount: number) {
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    status: item.archivedAt ? "archived" : item.status,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    publishedAt: item.publishedAt?.toISOString() ?? null,
    expiresAt: item.expiresAt?.toISOString() ?? null,
    readCount,
  };
}

router.get("/notifications", requireAuth, async (req, res): Promise<void> => {
  try {
    const now = new Date();
    const userId = requireUserId(req);
    const rows = await db.select({
      id: siteNotificationsTable.id,
      title: siteNotificationsTable.title,
      body: siteNotificationsTable.body,
      createdAt: siteNotificationsTable.createdAt,
      readAt: siteNotificationReadsTable.readAt,
    }).from(siteNotificationsTable)
      .leftJoin(siteNotificationReadsTable, and(
        eq(siteNotificationReadsTable.notificationId, siteNotificationsTable.id),
        eq(siteNotificationReadsTable.userId, userId),
      ))
      .where(and(
        eq(siteNotificationsTable.status, "published"),
        isNull(siteNotificationsTable.archivedAt),
        or(isNull(siteNotificationsTable.expiresAt), gt(siteNotificationsTable.expiresAt, now)),
      ))
      .orderBy(desc(siteNotificationsTable.publishedAt), desc(siteNotificationsTable.id))
      .limit(100);
    const [unread] = await db.select({
      count: sql<number>`count(*)::int`,
    }).from(siteNotificationsTable)
      .leftJoin(siteNotificationReadsTable, and(
        eq(siteNotificationReadsTable.notificationId, siteNotificationsTable.id),
        eq(siteNotificationReadsTable.userId, userId),
      ))
      .where(and(
        eq(siteNotificationsTable.status, "published"),
        isNull(siteNotificationsTable.archivedAt),
        or(isNull(siteNotificationsTable.expiresAt), gt(siteNotificationsTable.expiresAt, now)),
        isNull(siteNotificationReadsTable.id),
      ));
    const items = rows.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
      readAt: item.readAt?.toISOString() ?? null,
    }));
    res.setHeader("Cache-Control", "private, no-store");
    res.json(ListMyNotificationsResponse.parse({
      items,
      unreadCount: unread?.count ?? 0,
    }));
  } catch (error) {
    req.log.error({ err: error }, "User notifications list failed");
    res.status(503).json({ error: "Notifications are temporarily unavailable." });
  }
});

router.post("/notifications/:id/read", requireAuth, async (req, res): Promise<void> => {
  const params = MarkMyNotificationReadParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [item] = await db.select({ id: siteNotificationsTable.id })
    .from(siteNotificationsTable)
    .where(and(
      eq(siteNotificationsTable.id, params.data.id),
      eq(siteNotificationsTable.status, "published"),
      isNull(siteNotificationsTable.archivedAt),
      or(isNull(siteNotificationsTable.expiresAt), gt(siteNotificationsTable.expiresAt, new Date())),
    ))
    .limit(1);
  if (!item) {
    res.status(404).json({ error: "Notification not found." });
    return;
  }
  await db.insert(siteNotificationReadsTable).values({
    notificationId: item.id,
    userId: requireUserId(req),
  }).onConflictDoNothing();
  res.json({ success: true });
});

router.get("/admin/notifications", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    const notifications = await db.select().from(siteNotificationsTable)
      .orderBy(desc(siteNotificationsTable.createdAt))
      .limit(200);
    const ids = notifications.map((item) => item.id);
    const counts = ids.length
      ? await db.select({
        id: siteNotificationReadsTable.notificationId,
        count: sql<number>`count(*)::int`,
      }).from(siteNotificationReadsTable)
        .where(inArray(siteNotificationReadsTable.notificationId, ids))
        .groupBy(siteNotificationReadsTable.notificationId)
      : [];
    const countById = new Map(counts.map((item) => [item.id, item.count]));
    res.json(ListAdminNotificationsResponse.parse({
      items: notifications.map((item) => toAdminResponse(item, countById.get(item.id) ?? 0)),
    }));
  } catch (error) {
    req.log.error({ err: error }, "Admin notifications list failed");
    res.status(503).json({ error: "Notification history is temporarily unavailable." });
  }
});

router.post("/admin/notifications", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const parsed = CreateAdminNotificationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const expiresAt = parsed.data.expiresAt ?? null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    res.status(400).json({ error: "Expiry must be a valid date." });
    return;
  }
  try {
    const userId = requireUserId(req);
    const now = new Date();
    const [item] = await db.insert(siteNotificationsTable).values({
      title: parsed.data.title.trim(),
      body: parsed.data.body.trim(),
      status: parsed.data.status,
      createdBy: userId,
      publishedAt: parsed.data.status === "published" ? now : null,
      expiresAt,
    }).returning();
    await writeAdminAuditEvent(userId, parsed.data.status === "published" ? "notification.published" : "notification.drafted", String(item.id));
    res.status(201).json(CreateAdminNotificationResponse.parse(toAdminResponse(item, 0)));
  } catch (error) {
    req.log.error({ err: error }, "Admin notification creation failed");
    res.status(503).json({ error: "The notification could not be created." });
  }
});

router.patch("/admin/notifications/:id", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const params = UpdateAdminNotificationParams.safeParse(req.params);
  const parsed = UpdateAdminNotificationBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [previous] = await db.select().from(siteNotificationsTable)
    .where(and(eq(siteNotificationsTable.id, params.data.id), isNull(siteNotificationsTable.archivedAt)))
    .limit(1);
  if (!previous) {
    res.status(404).json({ error: "Notification not found." });
    return;
  }
  const expiresAt = parsed.data.expiresAt ?? null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    res.status(400).json({ error: "Expiry must be a valid date." });
    return;
  }
  const now = new Date();
  const publishedAt = parsed.data.status === "published"
    ? previous.publishedAt ?? now
    : null;
  const [item] = await db.update(siteNotificationsTable).set({
    title: parsed.data.title.trim(),
    body: parsed.data.body.trim(),
    status: parsed.data.status,
    updatedAt: now,
    publishedAt,
    expiresAt,
  }).where(eq(siteNotificationsTable.id, params.data.id)).returning();
  await writeAdminAuditEvent(requireUserId(req), parsed.data.status === "published" ? "notification.updated" : "notification.unpublished", String(item.id));
  const [count] = await db.select({ count: sql<number>`count(*)::int` })
    .from(siteNotificationReadsTable)
    .where(eq(siteNotificationReadsTable.notificationId, item.id));
  res.json(UpdateAdminNotificationResponse.parse(toAdminResponse(item, count?.count ?? 0)));
});

router.delete("/admin/notifications/:id", requireAuth, requireAdmin, sameOrigin, async (req, res): Promise<void> => {
  const params = ArchiveAdminNotificationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [item] = await db.update(siteNotificationsTable).set({
    archivedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(eq(siteNotificationsTable.id, params.data.id), isNull(siteNotificationsTable.archivedAt)))
    .returning({ id: siteNotificationsTable.id });
  if (!item) {
    res.status(404).json({ error: "Notification not found." });
    return;
  }
  await writeAdminAuditEvent(requireUserId(req), "notification.archived", String(item.id));
  res.sendStatus(204);
});

export default router;
