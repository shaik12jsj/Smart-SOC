import { pgTable, serial, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const responseHistoryTable = pgTable("response_history", {
  id: serial("id").primaryKey(),
  actionId: text("action_id").notNull(),
  actionName: text("action_name").notNull(),
  targetValue: text("target_value").notNull(),
  success: boolean("success").notNull().default(true),
  executedBy: integer("executed_by"),
  reason: text("reason"),
  executedAt: timestamp("executed_at").notNull().defaultNow(),
});

export const reportsTable = pgTable("reports", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  type: text("type", { enum: ["daily", "weekly", "monthly", "incident", "executive"] }).notNull(),
  status: text("status", { enum: ["generating", "ready", "failed"] }).notNull().default("generating"),
  fileUrl: text("file_url"),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertReportSchema = createInsertSchema(reportsTable).omit({ id: true, createdAt: true });
export type InsertReport = z.infer<typeof insertReportSchema>;
export type Report = typeof reportsTable.$inferSelect;
