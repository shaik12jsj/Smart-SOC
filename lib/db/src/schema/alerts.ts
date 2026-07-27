import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const alertsTable = pgTable("alerts", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  severity: text("severity", { enum: ["critical", "high", "medium", "low"] }).notNull(),
  status: text("status", { enum: ["open", "in_progress", "closed", "escalated"] }).notNull().default("open"),
  source: text("source", { enum: ["suricata", "wazuh", "filebeat", "manual"] }).notNull(),
  srcIp: text("src_ip"),
  destIp: text("dest_ip"),
  destPort: integer("dest_port"),
  protocol: text("protocol"),
  assignedTo: integer("assigned_to"),
  incidentId: integer("incident_id"),
  rawLog: text("raw_log"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertAlertSchema = createInsertSchema(alertsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Alert = typeof alertsTable.$inferSelect;
