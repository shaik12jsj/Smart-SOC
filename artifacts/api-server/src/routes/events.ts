import { Router, type IRouter } from "express";
import { db, securityEventsTable } from "@workspace/db";
import { sql, eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/events", requireAuth, async (req, res): Promise<void> => {
  const limit = Math.min(parseInt(req.query.limit as string || "50", 10), 200);
  const source = req.query.source as string | undefined;

  let query = db.select().from(securityEventsTable);
  if (source) {
    const events = await db.select().from(securityEventsTable)
      .where(eq(securityEventsTable.source, source as any))
      .orderBy(sql`timestamp desc`)
      .limit(limit);
    res.json(events);
    return;
  }

  const events = await db.select().from(securityEventsTable)
    .orderBy(sql`timestamp desc`)
    .limit(limit);

  res.json(events);
});

export default router;
