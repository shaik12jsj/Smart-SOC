import {
  pgTable,
  serial,
  integer,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

import { attackSequencesTable } from "./attack-sequences";
import { alertsTable } from "./alerts";

export const attackSequenceAlertsTable = pgTable(
  "attack_sequence_alerts",
  {
    id: serial("id").primaryKey(),

    sequenceId: integer("sequence_id")
      .notNull()
      .references(() => attackSequencesTable.id, {
        onDelete: "cascade",
      }),

    alertId: integer("alert_id")
      .notNull()
      .references(() => alertsTable.id, {
        onDelete: "cascade",
      }),

    relationshipType: text("relationship_type").notNull(),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
);

export const insertAttackSequenceAlertSchema = createInsertSchema(
  attackSequenceAlertsTable,
).omit({
  id: true,
  createdAt: true,
});

export type InsertAttackSequenceAlert = z.infer<
  typeof insertAttackSequenceAlertSchema
>;

export type AttackSequenceAlert =
  typeof attackSequenceAlertsTable.$inferSelect;