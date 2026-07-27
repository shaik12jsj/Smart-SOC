import { Router, type IRouter } from "express";
import { db, iocsTable } from "@workspace/db";
import { sql, eq, and, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

// Simulated threat intel lookup (in production, would call AbuseIPDB, VirusTotal, OTX)
function simulateThreatLookup(value: string, type: string) {
  const hash = value.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const riskLevels = ["clean", "low", "medium", "high", "critical"];
  const riskLevel = riskLevels[hash % riskLevels.length];
  const countries = ["CN", "RU", "US", "BR", "DE", "KP", "IR"];
  const country = countries[hash % countries.length];
  const isMalicious = riskLevel !== "clean";

  return {
    value,
    type,
    riskLevel,
    country,
    asn: `AS${10000 + (hash % 50000)}`,
    reputation: isMalicious ? Math.floor(20 + (hash % 60)) : Math.floor(80 + (hash % 20)),
    isMalicious,
    lastReported: isMalicious ? new Date(Date.now() - (hash % 7 * 24 * 60 * 60 * 1000)).toISOString() : null,
    tags: isMalicious ? ["scanner", "brute-force", "botnet"].slice(0, (hash % 3) + 1) : [],
    sources: [
      { name: "AbuseIPDB", riskLevel, details: isMalicious ? `Reported ${10 + (hash % 500)} times` : "No reports found" },
      { name: "VirusTotal", riskLevel: riskLevels[(hash + 1) % riskLevels.length], details: isMalicious ? `Detected by ${hash % 30} engines` : "Clean" },
      { name: "AlienVault OTX", riskLevel: riskLevels[(hash + 2) % riskLevels.length], details: isMalicious ? "Known malicious indicator" : "No pulses found" },
    ],
  };
}

router.post("/threat-intel/lookup", requireAuth, async (req, res): Promise<void> => {
  const { value, type } = req.body;
  if (!value || !type) { res.status(400).json({ error: "Value and type required" }); return; }

  const result = simulateThreatLookup(value, type);
  res.json(result);
});

router.get("/threat-intel/iocs", requireAuth, async (req, res): Promise<void> => {
  const { type, riskLevel } = req.query;
  const page = Math.max(1, parseInt(req.query.page as string || "1", 10));
  const limit = Math.min(100, parseInt(req.query.limit as string || "20", 10));
  const offset = (page - 1) * limit;

  const conditions: any[] = [];
  if (type) conditions.push(eq(iocsTable.type, type as any));
  if (riskLevel) conditions.push(eq(iocsTable.riskLevel, riskLevel as any));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(iocsTable).where(where);
  const iocs = await db.select().from(iocsTable).where(where).orderBy(desc(iocsTable.createdAt)).limit(limit).offset(offset);

  res.json({ data: iocs, total: count, page, limit });
});

export default router;
