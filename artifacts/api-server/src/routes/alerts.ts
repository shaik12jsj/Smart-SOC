import { Router, type IRouter } from "express";
import { db, alertsTable, usersTable, securityEventsTable, timelineEventsTable, incidentsTable } from "@workspace/db";
import { sql, eq, and, ilike, inArray, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/alerts", requireAuth, async (req, res): Promise<void> => {
  const { severity, status, source, search } = req.query;
  const page = Math.max(1, parseInt(req.query.page as string || "1", 10));
  const limit = Math.min(100, parseInt(req.query.limit as string || "20", 10));
  const offset = (page - 1) * limit;

  const conditions: any[] = [];
  if (severity) conditions.push(eq(alertsTable.severity, severity as any));
  if (status) conditions.push(eq(alertsTable.status, status as any));
  if (source) conditions.push(eq(alertsTable.source, source as any));
  if (search) conditions.push(ilike(alertsTable.title, `%${search}%`));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(alertsTable).where(where);
  const alerts = await db
    .select()
    .from(alertsTable)
    .where(where)
    .orderBy(desc(alertsTable.updatedAt), desc(alertsTable.id))
    .limit(limit)
    .offset(offset);

  // Enrich with assignee name
  const userIds = [...new Set(alerts.map(a => a.assignedTo).filter(Boolean))] as number[];
  const users = userIds.length > 0 ? await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, userIds)) : [];
  const userMap = Object.fromEntries(users.map(u => [u.id, u.name]));

  res.json({
    data: alerts.map(a => ({ ...a, assigneeName: a.assignedTo ? userMap[a.assignedTo] || null : null })),
    total: count,
    page,
    limit,
  });
});

router.get("/alerts/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [alert] = await db.select().from(alertsTable).where(eq(alertsTable.id, id));
  if (!alert) { res.status(404).json({ error: "Alert not found" }); return; }

  const relatedEvents = await db.select().from(securityEventsTable)
    .where(alert.srcIp ? eq(securityEventsTable.srcIp, alert.srcIp) : sql`false`)
    .orderBy(desc(securityEventsTable.timestamp))
    .limit(10);

  const timeline = await db.select().from(timelineEventsTable)
    .where(and(eq(timelineEventsTable.entityType, "alert"), eq(timelineEventsTable.entityId, id)))
    .orderBy(desc(timelineEventsTable.createdAt));

  let assigneeName: string | null = null;
  if (alert.assignedTo) {
    const [u] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, alert.assignedTo));
    assigneeName = u?.name || null;
  }

  res.json({
    ...alert,
    assigneeName,
    relatedEvents,
    timeline: timeline.map(t => ({
      id: t.id,
      timestamp: t.createdAt,
      action: t.action,
      description: t.description,
      userId: t.userId,
      userName: null,
    })),
  });
});

router.patch("/alerts/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const { status, assignedTo, description } = req.body;
  const updates: any = { updatedAt: new Date() };
  if (status) updates.status = status;
  if (assignedTo !== undefined) updates.assignedTo = assignedTo;
  if (description !== undefined) updates.description = description;

  const [alert] = await db.update(alertsTable).set(updates).where(eq(alertsTable.id, id)).returning();
  if (!alert) { res.status(404).json({ error: "Alert not found" }); return; }

  const user = (req as any).user;
  await db.insert(timelineEventsTable).values({
    entityType: "alert",
    entityId: id,
    action: "updated",
    description: `Alert ${status ? `status changed to ${status}` : "updated"}`,
    userId: user.id,
  });

  res.json(alert);
});

router.post("/alerts/:id/escalate", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [alert] = await db.select().from(alertsTable).where(eq(alertsTable.id, id));
  if (!alert) { res.status(404).json({ error: "Alert not found" }); return; }

  const incidentNumber = `INC-${Date.now().toString(36).toUpperCase()}`;
  const [incident] = await db.insert(incidentsTable).values({
    incidentNumber,
    title: `Incident from Alert: ${alert.title}`,
    description: alert.description,
    status: "open",
    priority: alert.severity as any,
    alertId: alert.id,
    assignedTo: alert.assignedTo,
  }).returning();

  await db.update(alertsTable).set({ status: "escalated", incidentId: incident.id, updatedAt: new Date() }).where(eq(alertsTable.id, id));

  res.status(201).json(incident);
});

router.get("/alerts/:id/timeline", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const timeline = await db.select().from(timelineEventsTable)
    .where(and(eq(timelineEventsTable.entityType, "alert"), eq(timelineEventsTable.entityId, id)))
    .orderBy(desc(timelineEventsTable.createdAt));

  res.json(timeline.map(t => ({
    id: t.id,
    timestamp: t.createdAt,
    action: t.action,
    description: t.description,
    userId: t.userId,
    userName: null,
  })));
});

export default router;
