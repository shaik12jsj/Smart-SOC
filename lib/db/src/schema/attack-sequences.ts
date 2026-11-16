import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  real,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const attackSequencesTable = pgTable("attack_sequences", {
  id: serial("id").primaryKey(),

  sequenceNumber: text("sequence_number").notNull().unique(),

  title: text("title").notNull(),

  description: text("description"),

  status: text("status", {
    enum: [
      "active",
      "investigating",
      "contained",
      "resolved",
      "closed",
    ],
  })
    .notNull()
    .default("active"),

  severity: text("severity", {
    enum: ["critical", "high", "medium", "low"],
  })
    .notNull()
    .default("low"),

  riskScore: integer("risk_score").notNull().default(0),

  confidence: real("confidence").notNull().default(0),

  primarySrcIp: text("primary_src_ip"),

  primaryDestIp: text("primary_dest_ip"),

  mitreTactics: text("mitre_tactics"),

  mitreTechniques: text("mitre_techniques"),

  startedAt: timestamp("started_at").notNull().defaultNow(),

  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),

  createdAt: timestamp("created_at").notNull().defaultNow(),

  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertAttackSequenceSchema = createInsertSchema(
  attackSequencesTable,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertAttackSequence = z.infer<
  typeof insertAttackSequenceSchema
>;

export type AttackSequence =
  typeof attackSequencesTable.$inferSelect;