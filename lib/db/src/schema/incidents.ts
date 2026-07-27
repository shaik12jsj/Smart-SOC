import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const incidentsTable = pgTable("incidents", {
  id: serial("id").primaryKey(),
  incidentNumber: text("incident_number").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status", { enum: ["open", "investigating", "contained", "resolved", "closed"] }).notNull().default("open"),
  priority: text("priority", { enum: ["critical", "high", "medium", "low"] }).notNull(),
  assignedTo: integer("assigned_to"),
  alertId: integer("alert_id"),
  resolution: text("resolution"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

export const incidentNotesTable = pgTable("incident_notes", {
  id: serial("id").primaryKey(),
  incidentId: integer("incident_id").notNull(),
  content: text("content").notNull(),
  authorId: integer("author_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertIncidentSchema = createInsertSchema(incidentsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertIncident = z.infer<typeof insertIncidentSchema>;
export type Incident = typeof incidentsTable.$inferSelect;
