import { Router, type IRouter } from "express";
import { db, assetsTable, alertsTable } from "@workspace/db";
import { sql, eq, and, or, ilike, desc } from "drizzle-orm";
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
  const { hostname, ipAddress, operatingSystem, agentInstalled, openServices } = req.body;
  if (!hostname || !ipAddress) { res.status(400).json({ error: "Hostname and IP required" }); return; }

  let services: string[] = [];
  if (Array.isArray(openServices)) services = openServices;
  else if (typeof openServices === "string") services = openServices.split(",").map(s => s.trim()).filter(Boolean);

  const [asset] = await db.insert(assetsTable).values({
    hostname: hostname.trim(),
    ipAddress: ipAddress.trim(),
    operatingSystem: operatingSystem ? operatingSystem.trim() : null,
    agentInstalled: agentInstalled ?? false,
    openServices: services,
    status: "online",
    riskScore: 0,
    lastSeen: new Date(),
  }).returning();

  res.status(201).json(asset);
});

router.post("/assets/auto-discover", requireAuth, async (_req, res): Promise<void> => {
  try {
    const alerts = await db.select({
      srcIp: alertsTable.srcIp,
      destIp: alertsTable.destIp,
      source: alertsTable.source,
      severity: alertsTable.severity,
    }).from(alertsTable);

    const existingAssets = await db.select({ ip: assetsTable.ipAddress }).from(assetsTable);
    const existingIps = new Set(existingAssets.map((a) => a.ip));

    const newlyAdded: any[] = [];

    // Tally alert counts per IP to compute realistic initial risk score
    const ipAlertStats: Record<string, { count: number; maxSeverity: string; isTarget: boolean }> = {};

    for (const a of alerts) {
      if (a.destIp && a.destIp !== "0.0.0.0" && a.destIp !== "8.8.8.8" && !a.destIp.startsWith("ff02:") && !a.destIp.includes(":")) {
        if (!ipAlertStats[a.destIp]) ipAlertStats[a.destIp] = { count: 0, maxSeverity: "low", isTarget: true };
        ipAlertStats[a.destIp].count++;
        if (a.severity === "critical") ipAlertStats[a.destIp].maxSeverity = "critical";
        else if (a.severity === "high" && ipAlertStats[a.destIp].maxSeverity !== "critical") ipAlertStats[a.destIp].maxSeverity = "high";
      }
      if (a.srcIp && a.srcIp.startsWith("192.168.")) {
        if (!ipAlertStats[a.srcIp]) ipAlertStats[a.srcIp] = { count: 0, maxSeverity: "medium", isTarget: false };
        ipAlertStats[a.srcIp].count++;
      }
    }

    for (const [ip, stats] of Object.entries(ipAlertStats)) {
      if (!existingIps.has(ip)) {
        let hostname = `host-${ip.replace(/\./g, "-")}`;
        let os = "Linux / Ubuntu";
        let openServices = ["SSH", "HTTP"];

        if (ip === "192.168.56.3") {
          hostname = "ubuntu-victim-srv01";
          os = "Ubuntu 22.04 LTS (Monitored Victim)";
          openServices = ["HTTP 80", "Elasticsearch 9200", "SSH 22"];
        } else if (ip === "192.168.56.106") {
          hostname = "kali-redteam-box";
          os = "Kali Linux (Attacker Node)";
          openServices = ["Metasploit", "Nmap"];
        } else if (ip.startsWith("192.168.1.")) {
          hostname = `workstation-${ip.split(".").pop()}`;
          os = "Windows 11 Pro";
          openServices = ["RDP", "SMB"];
        }

        const calculatedRisk = Math.min(100, stats.count * 8 + (stats.maxSeverity === "critical" ? 40 : 20));

        const [created] = await db.insert(assetsTable).values({
          hostname,
          ipAddress: ip,
          operatingSystem: os,
          status: calculatedRisk >= 60 ? "at_risk" : "online",
          riskScore: calculatedRisk,
          agentInstalled: ip === "192.168.56.3",
          openServices,
          lastSeen: new Date(),
        }).returning();

        newlyAdded.push(created);
        existingIps.add(ip);
      }
    }

    res.json({
      success: true,
      discoveredCount: newlyAdded.length,
      discoveredAssets: newlyAdded,
      message: newlyAdded.length > 0
        ? `Successfully discovered and provisioned ${newlyAdded.length} active host(s) from network alerts.`
        : "All active network endpoints are already registered in the asset inventory.",
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to auto-discover network assets" });
  }
});

router.get("/assets/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [asset] = await db.select().from(assetsTable).where(eq(assetsTable.id, id));
  if (!asset) { res.status(404).json({ error: "Asset not found" }); return; }

  // Query recent alerts targeting or originating from this asset
  const recentAlerts = await db.select().from(alertsTable)
    .where(or(eq(alertsTable.destIp, asset.ipAddress), eq(alertsTable.srcIp, asset.ipAddress)))
    .orderBy(desc(alertsTable.createdAt))
    .limit(10);

  // Compute live alert metrics for this asset
  let criticalCount = 0;
  let highCount = 0;
  let mediumCount = 0;
  let lowCount = 0;

  for (const a of recentAlerts) {
    if (a.severity === "critical") criticalCount++;
    else if (a.severity === "high") highCount++;
    else if (a.severity === "medium") mediumCount++;
    else lowCount++;
  }

  res.json({
    asset,
    recentAlerts,
    stats: {
      totalAlerts: recentAlerts.length,
      critical: criticalCount,
      high: highCount,
      medium: mediumCount,
      low: lowCount,
    },
  });
});

router.patch("/assets/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const { hostname, ipAddress, operatingSystem, status, riskScore, agentInstalled, openServices } = req.body;
  const updates: any = {};
  if (hostname) updates.hostname = hostname;
  if (ipAddress) updates.ipAddress = ipAddress;
  if (operatingSystem !== undefined) updates.operatingSystem = operatingSystem;
  if (status) updates.status = status;
  if (riskScore !== undefined) updates.riskScore = riskScore;
  if (agentInstalled !== undefined) updates.agentInstalled = agentInstalled;
  if (Array.isArray(openServices)) updates.openServices = openServices;

  const [asset] = await db.update(assetsTable).set(updates).where(eq(assetsTable.id, id)).returning();
  if (!asset) { res.status(404).json({ error: "Asset not found" }); return; }
  res.json(asset);
});

router.delete("/assets/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [asset] = await db.select().from(assetsTable).where(eq(assetsTable.id, id));
  if (!asset) { res.status(404).json({ error: "Asset not found" }); return; }

  await db.delete(assetsTable).where(eq(assetsTable.id, id));
  res.json({ success: true, message: `Asset '${asset.hostname}' decommissioned successfully.` });
});

export default router;
