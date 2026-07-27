import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const iocsTable = pgTable("iocs", {
  id: serial("id").primaryKey(),
  value: text("value").notNull(),
  type: text("type", { enum: ["ip", "domain", "hash", "url"] }).notNull(),
  riskLevel: text("risk_level", { enum: ["critical", "high", "medium", "low"] }).notNull(),
  description: text("description"),
  country: text("country"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertIocSchema = createInsertSchema(iocsTable).omit({ id: true, createdAt: true });
export type InsertIoc = z.infer<typeof insertIocSchema>;
export type Ioc = typeof iocsTable.$inferSelect;
