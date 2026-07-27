import { Router, type IRouter } from "express";
import { db, incidentsTable, incidentNotesTable, usersTable, alertsTable, timelineEventsTable } from "@workspace/db";
import { sql, eq, and, ilike, inArray, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/incidents", requireAuth, async (req, res): Promise<void> => {
  const { status, priority, search } = req.query;
  const page = Math.max(1, parseInt(req.query.page as string || "1", 10));
  const limit = Math.min(100, parseInt(req.query.limit as string || "20", 10));
  const offset = (page - 1) * limit;

  const conditions: any[] = [];
  if (status) conditions.push(eq(incidentsTable.status, status as any));
  if (priority) conditions.push(eq(incidentsTable.priority, priority as any));
  if (search) conditions.push(ilike(incidentsTable.title, `%${search}%`));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(incidentsTable).where(where);
  const incidents = await db.select().from(incidentsTable).where(where).orderBy(desc(incidentsTable.createdAt)).limit(limit).offset(offset);

  const userIds = [...new Set(incidents.map(i => i.assignedTo).filter(Boolean))] as number[];
  const users = userIds.length > 0 ? await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, userIds)) : [];
  const userMap = Object.fromEntries(users.map(u => [u.id, u.name]));

  res.json({
    data: incidents.map(i => ({ ...i, assigneeName: i.assignedTo ? userMap[i.assignedTo] || null : null })),
    total: count,
    page,
    limit,
  });
});

router.post("/incidents", requireAuth, async (req, res): Promise<void> => {
  const { title, description, priority, assignedTo, alertId } = req.body;
  if (!title || !priority) {
    res.status(400).json({ error: "Title and priority required" });
    return;
  }
  const incidentNumber = `INC-${Date.now().toString(36).toUpperCase()}`;
  const [incident] = await db.insert(incidentsTable).values({
    incidentNumber,
    title,
    description,
    priority,
    assignedTo: assignedTo || null,
    alertId: alertId || null,
    status: "open",
  }).returning();
  res.status(201).json(incident);
});

router.get("/incidents/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [incident] = await db.select().from(incidentsTable).where(eq(incidentsTable.id, id));
  if (!incident) { res.status(404).json({ error: "Incident not found" }); return; }

  const notes = await db.select().from(incidentNotesTable)
    .where(eq(incidentNotesTable.incidentId, id))
    .orderBy(desc(incidentNotesTable.createdAt));

  const timeline = await db.select().from(timelineEventsTable)
    .where(and(eq(timelineEventsTable.entityType, "incident"), eq(timelineEventsTable.entityId, id)))
    .orderBy(desc(timelineEventsTable.createdAt));

  let assigneeName: string | null = null;
  if (incident.assignedTo) {
    const [u] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, incident.assignedTo));
    assigneeName = u?.name || null;
  }

  const relatedAlerts = incident.alertId
    ? await db.select().from(alertsTable).where(eq(alertsTable.id, incident.alertId))
    : [];

  res.json({
    ...incident,
    assigneeName,
    notes: notes.map(n => ({
      id: n.id,
      content: n.content,
      authorId: n.authorId,
      authorName: null,
      createdAt: n.createdAt,
    })),
    timeline: timeline.map(t => ({
      id: t.id,
      timestamp: t.createdAt,
      action: t.action,
      description: t.description,
      userId: t.userId,
      userName: null,
    })),
    evidence: [],
    relatedAlerts,
  });
});

router.patch("/incidents/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const { title, description, status, priority, assignedTo, resolution } = req.body;
  const updates: any = { updatedAt: new Date() };
  if (title) updates.title = title;
  if (description !== undefined) updates.description = description;
  if (status) { updates.status = status; if (status === "resolved" || status === "closed") updates.resolvedAt = new Date(); }
  if (priority) updates.priority = priority;
  if (assignedTo !== undefined) updates.assignedTo = assignedTo;
  if (resolution !== undefined) updates.resolution = resolution;

  const [incident] = await db.update(incidentsTable).set(updates).where(eq(incidentsTable.id, id)).returning();
  if (!incident) { res.status(404).json({ error: "Incident not found" }); return; }

  const user = (req as any).user;
  await db.insert(timelineEventsTable).values({
    entityType: "incident",
    entityId: id,
    action: "updated",
    description: `Incident ${status ? `status changed to ${status}` : "updated"}`,
    userId: user.id,
  });

  res.json(incident);
});

router.post("/incidents/:id/notes", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const { content } = req.body;
  if (content == null) { res.status(400).json({ error: "Content required" }); return; }

  const user = (req as any).user;
  const [note] = await db.insert(incidentNotesTable).values({
    incidentId: id,
    content,
    authorId: user.id,
  }).returning();

  res.status(201).json({
    id: note.id,
    content: note.content,
    authorId: note.authorId,
    authorName: user.name,
    createdAt: note.createdAt,
  });
});

export default router;
