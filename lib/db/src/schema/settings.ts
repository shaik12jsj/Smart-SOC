import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),

  // Elasticsearch
  elasticsearchUrl: text("elasticsearch_url"),
  elasticsearchIndex: text("elasticsearch_index"),

  // Wazuh
  wazuhUrl: text("wazuh_url"),
  wazuhUsername: text("wazuh_username"),
  wazuhPassword: text("wazuh_password"),

  // Suricata
  suricataLogPath: text("suricata_log_path"),
  suricataEnabled: boolean("suricata_enabled").notNull().default(false),

  // AI
  aiProvider: text("ai_provider"),
  aiApiKey: text("ai_api_key"),

  // Notifications
  emailNotifications: boolean("email_notifications").notNull().default(true),
  slackNotifications: boolean("slack_notifications").notNull().default(false),

  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
