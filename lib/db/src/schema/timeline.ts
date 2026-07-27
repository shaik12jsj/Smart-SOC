import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const timelineEventsTable = pgTable("timeline_events", {
  id: serial("id").primaryKey(),
  entityType: text("entity_type", { enum: ["alert", "incident"] }).notNull(),
  entityId: integer("entity_id").notNull(),
  action: text("action").notNull(),
  description: text("description").notNull(),
  userId: integer("user_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
