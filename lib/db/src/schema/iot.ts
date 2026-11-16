import { pgTable, serial, text, integer, doublePrecision, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const iotDevicesTable = pgTable("iot_devices", {
  id: serial("id").primaryKey(),
  deviceId: text("device_id").notNull().unique(),
  name: text("name").notNull(),
  deviceType: text("device_type").notNull(),
  manufacturer: text("manufacturer").notNull(),
  model: text("model").notNull(),
  serialNumber: text("serial_number"),
  connectionStatus: text("connection_status", { enum: ["online", "offline", "error"] }).notNull().default("offline"),
  healthStatus: text("health_status", { enum: ["healthy", "degraded", "unknown"] }).notNull().default("unknown"),
  capabilities: text("capabilities").array().notNull().default([]),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  lastSeen: timestamp("last_seen"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const iotDeviceEventsTable = pgTable("iot_device_events", {
  id: serial("id").primaryKey(),
  deviceId: integer("device_id").references(() => iotDevicesTable.id, { onDelete: "cascade" }).notNull(),
  eventType: text("event_type").notNull(),
  status: text("status", { enum: ["info", "success", "warning", "error"] }).notNull().default("info"),
  sanitizedMessage: text("sanitized_message").notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const iotDeviceTelemetryTable = pgTable("iot_device_telemetry", {
  id: serial("id").primaryKey(),
  deviceId: integer("device_id").references(() => iotDevicesTable.id, { onDelete: "cascade" }).notNull(),
  metricName: text("metric_name").notNull(),
  metricValue: doublePrecision("metric_value").notNull(),
  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
});

export const insertIotDeviceSchema = createInsertSchema(iotDevicesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertIotDevice = z.infer<typeof insertIotDeviceSchema>;
export type IotDevice = typeof iotDevicesTable.$inferSelect;

export const insertIotDeviceEventSchema = createInsertSchema(iotDeviceEventsTable).omit({ id: true, timestamp: true });
export type InsertIotDeviceEvent = z.infer<typeof insertIotDeviceEventSchema>;
export type IotDeviceEvent = typeof iotDeviceEventsTable.$inferSelect;

export const insertIotDeviceTelemetrySchema = createInsertSchema(iotDeviceTelemetryTable).omit({ id: true, recordedAt: true });
export type InsertIotDeviceTelemetry = z.infer<typeof insertIotDeviceTelemetrySchema>;
export type IotDeviceTelemetry = typeof iotDeviceTelemetryTable.$inferSelect;

