import { Router, type IRouter } from "express";
import { db, reportsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/reports", requireAuth, async (_req, res): Promise<void> => {
  const reports = await db.select().from(reportsTable).orderBy(desc(reportsTable.createdAt));
  res.json(reports);
});

router.post("/reports", requireAuth, async (req, res): Promise<void> => {
  const { type, incidentId, dateFrom, dateTo } = req.body;
  if (!type) { res.status(400).json({ error: "Report type required" }); return; }

  const user = (req as any).user;
  const titleMap: Record<string, string> = {
    daily: "Daily Security Report",
    weekly: "Weekly Security Summary",
    monthly: "Monthly Security Report",
    incident: `Incident Report${incidentId ? ` #${incidentId}` : ""}`,
    executive: "Executive Security Summary",
  };

  const [report] = await db.insert(reportsTable).values({
    title: titleMap[type] || `${type} Report`,
    type,
    status: "generating",
    fileUrl: null,
    createdBy: user.id,
  }).returning();

  // Simulate async report generation
  const reportId = report.id;
  setTimeout(async () => {
    try {
      await db.update(reportsTable)
        .set({ status: "ready", fileUrl: `/api/reports/${reportId}/download` })
        .where(eq(reportsTable.id, reportId));
    } catch (_) { /* ignore */ }
  }, 3000);

  res.status(201).json(report);
});

export default router;
