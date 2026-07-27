import { Router, type IRouter } from "express";
import { db, assetsTable } from "@workspace/db";
import { sql, eq, and, ilike, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/assets/summary", requireAuth, async (req, res): Promise<void> => {
  const [summary] = await db.select({
    online: sql<number>`count(*) filter (where status = 'online')::int`,
    offline: sql<number>`count(*) filter (where status = 'offline')::int`,
    atRisk: sql<number>`count(*) filter (where status = 'at_risk')::int`,
    avgRiskScore: sql<number>`coalesce(avg(risk_score), 0)`,
  }).from(assetsTable);

  res.json({
    online: summary.online || 0,
    offline: summary.offline || 0,
    atRisk: summary.atRisk || 0,
    avgRiskScore: Math.round((summary.avgRiskScore || 0) * 10) / 10,
  });
});

router.get("/assets", requireAuth, async (req, res): Promise<void> => {
  const { status, search } = req.query;
  const page = Math.max(1, parseInt(req.query.page as string || "1", 10));
  const limit = Math.min(100, parseInt(req.query.limit as string || "20", 10));
  const offset = (page - 1) * limit;

  const conditions: any[] = [];
  if (status) conditions.push(eq(assetsTable.status, status as any));
  if (search) conditions.push(ilike(assetsTable.hostname, `%${search}%`));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(assetsTable).where(where);
  const assets = await db.select().from(assetsTable).where(where).orderBy(desc(assetsTable.riskScore)).limit(limit).offset(offset);

  res.json({ data: assets, total: count, page, limit });
});

router.post("/assets", requireAuth, async (req, res): Promise<void> => {
  const { hostname, ipAddress, operatingSystem, agentInstalled } = req.body;
  if (!hostname || !ipAddress) { res.status(400).json({ error: "Hostname and IP required" }); return; }

  const [asset] = await db.insert(assetsTable).values({
    hostname,
    ipAddress,
    operatingSystem: operatingSystem || null,
    agentInstalled: agentInstalled ?? false,
    status: "online",
    riskScore: 0,
  }).returning();
  res.status(201).json(asset);
});

router.get("/assets/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [asset] = await db.select().from(assetsTable).where(eq(assetsTable.id, id));
  if (!asset) { res.status(404).json({ error: "Asset not found" }); return; }
  res.json(asset);
});

router.patch("/assets/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const { hostname, ipAddress, operatingSystem, status, riskScore, agentInstalled } = req.body;
  const updates: any = {};
  if (hostname) updates.hostname = hostname;
  if (ipAddress) updates.ipAddress = ipAddress;
  if (operatingSystem !== undefined) updates.operatingSystem = operatingSystem;
  if (status) updates.status = status;
  if (riskScore !== undefined) updates.riskScore = riskScore;
  if (agentInstalled !== undefined) updates.agentInstalled = agentInstalled;

  const [asset] = await db.update(assetsTable).set(updates).where(eq(assetsTable.id, id)).returning();
  if (!asset) { res.status(404).json({ error: "Asset not found" }); return; }
  res.json(asset);
});

export default router;
