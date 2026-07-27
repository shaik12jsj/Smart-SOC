import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const securityEventsTable = pgTable("security_events", {
  id: serial("id").primaryKey(),
  source: text("source", { enum: ["suricata", "wazuh", "filebeat"] }).notNull(),
  eventType: text("event_type").notNull(),
  srcIp: text("src_ip"),
  destIp: text("dest_ip"),
  destPort: integer("dest_port"),
  protocol: text("protocol"),
  severity: text("severity", { enum: ["critical", "high", "medium", "low", "info"] }).notNull().default("info"),
  description: text("description"),
  rawLog: text("raw_log"),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const insertSecurityEventSchema = createInsertSchema(securityEventsTable).omit({ id: true });
export type InsertSecurityEvent = z.infer<typeof insertSecurityEventSchema>;
export type SecurityEvent = typeof securityEventsTable.$inferSelect;
