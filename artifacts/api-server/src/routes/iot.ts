import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  db,
  iotDevicesTable,
  iotDeviceEventsTable,
  iotDeviceTelemetryTable,
  usersTable,
} from "@workspace/db";
import { eq, desc, and, sql } from "drizzle-orm";
import { requireAuth, verifyToken } from "../lib/auth";
import { logger } from "../lib/logger";

const router: IRouter = Router();

/**
 * Middleware: Accepts either a valid JWT Bearer token (analyst/admin)
 * or a valid X-IOT-DEVICE-KEY / X-SOC-INGEST-KEY (local hardware bridge).
 */
function requireAuthOrBridgeKey(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const payload = verifyToken(token);
    if (payload) {
      next();
      return;
    }
  }

  const bridgeKey = req.header("X-IOT-DEVICE-KEY") || req.header("X-SOC-INGEST-KEY");
  const expectedKey = process.env.IOT_DEVICE_KEY || process.env.SOC_INGEST_KEY || "smartsoc_iot_bridge_secret";
  if (bridgeKey && (bridgeKey === expectedKey || bridgeKey === process.env.SOC_INGEST_KEY)) {
    next();
    return;
  }

  res.status(401).json({ error: "Unauthorized: Invalid auth token or device key" });
}

/**
 * Strict Admin Authorization Middleware
 * Enforces that only authenticated users with role === 'admin' can perform destructive
 * or reconfiguration operations on IoT devices.
 */
async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Administrator authorization token required" });
    return;
  }

  const token = authHeader.slice(7);
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: "Unauthorized: Invalid or expired session token" });
    return;
  }

  try {
    const [user] = await db
      .select({ id: usersTable.id, name: usersTable.name, role: usersTable.role, isActive: usersTable.isActive })
      .from(usersTable)
      .where(eq(usersTable.id, payload.userId));

    if (!user || !user.isActive) {
      res.status(401).json({ error: "User account not found or disabled" });
      return;
    }

    if (user.role !== "admin") {
      logger.warn({ userId: user.id, role: user.role, path: req.originalUrl }, "Non-admin attempted privileged IoT operation");
      res.status(403).json({ error: "Access Denied: Only administrators can modify or delete IoT hardware devices." });
      return;
    }

    (req as any).user = user;
    next();
  } catch (err) {
    logger.error({ err }, "Admin authorization verification failed");
    res.status(500).json({ error: "Failed to verify administrative authorization" });
  }
}

/**
 * Strict Biometric Privacy Guard
 * Rejects any request containing raw fingerprint images, templates, or binary buffers.
 */
function enforceBiometricPrivacy(req: Request, res: Response, next: NextFunction): void {
  const forbiddenKeys = [
    "fingerprint", "rawdata", "raw_data", "isotemplate", "iso_template",
    "ansitemplate", "ansi_template", "isoimage", "iso_image",
    "wsqimage", "wsq_image", "template", "fingerimage", "finger_image"
  ];

  const checkObject = (obj: any): string | null => {
    if (!obj || typeof obj !== "object") return null;
    for (const key of Object.keys(obj)) {
      if (forbiddenKeys.includes(key.toLowerCase())) {
        return key;
      }
      if (typeof obj[key] === "object") {
        const found = checkObject(obj[key]);
        if (found) return found;
      }
    }
    return null;
  };

  const violated = checkObject(req.body);
  if (violated) {
    logger.warn({ key: violated }, "Blocked biometric data payload submission");
    res.status(400).json({
      error: `Biometric privacy violation: field '${violated}' is strictly prohibited. Only sanitized metadata is permitted.`,
    });
    return;
  }

  next();
}

/**
 * ------------------------------------------------------------
 * 1. GET /devices - List all registered IoT devices with summary
 * ------------------------------------------------------------
 */
router.get("/devices", requireAuthOrBridgeKey, async (_req, res): Promise<void> => {
  try {
    const devices = await db
      .select()
      .from(iotDevicesTable)
      .orderBy(desc(iotDevicesTable.createdAt));

    let online = 0;
    let offline = 0;
    let errorCount = 0;

    for (const d of devices) {
      if (d.connectionStatus === "online") online++;
      else if (d.connectionStatus === "error") errorCount++;
      else offline++;
    }

    res.json({
      devices,
      summary: {
        total: devices.length,
        online,
        offline,
        error: errorCount,
      },
    });
  } catch (error) {
    logger.error({ error }, "Failed to fetch IoT devices");
    res.status(500).json({ error: "Failed to fetch IoT devices" });
  }
});

/**
 * ------------------------------------------------------------
 * 2. GET /devices/:id - Retrieve specific IoT device details
 * ------------------------------------------------------------
 */
router.get("/devices/:id", requireAuthOrBridgeKey, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  try {
    const [device] = await db
      .select()
      .from(iotDevicesTable)
      .where(eq(iotDevicesTable.id, id));

    if (!device) {
      res.status(404).json({ error: "Device not found" });
      return;
    }

    // Fetch recent 15 events
    const recentEvents = await db
      .select()
      .from(iotDeviceEventsTable)
      .where(eq(iotDeviceEventsTable.deviceId, id))
      .orderBy(desc(iotDeviceEventsTable.timestamp))
      .limit(15);

    // Fetch recent 20 telemetry items
    const recentTelemetry = await db
      .select()
      .from(iotDeviceTelemetryTable)
      .where(eq(iotDeviceTelemetryTable.deviceId, id))
      .orderBy(desc(iotDeviceTelemetryTable.recordedAt))
      .limit(20);

    res.json({
      device,
      recentEvents,
      recentTelemetry,
    });
  } catch (error) {
    logger.error({ error, id }, "Failed to fetch device details");
    res.status(500).json({ error: "Failed to fetch device details" });
  }
});

/**
 * ------------------------------------------------------------
 * 3. GET /devices/:id/events - Paginated device activity log
 * ------------------------------------------------------------
 */
router.get("/devices/:id/events", requireAuthOrBridgeKey, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
  const limit = Math.min(100, parseInt((req.query.limit as string) || "20", 10));
  const offset = (page - 1) * limit;

  try {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(iotDeviceEventsTable)
      .where(eq(iotDeviceEventsTable.deviceId, id));

    const events = await db
      .select()
      .from(iotDeviceEventsTable)
      .where(eq(iotDeviceEventsTable.deviceId, id))
      .orderBy(desc(iotDeviceEventsTable.timestamp))
      .limit(limit)
      .offset(offset);

    res.json({
      data: events,
      total: count,
      page,
      limit,
    });
  } catch (error) {
    logger.error({ error, id }, "Failed to fetch device events");
    res.status(500).json({ error: "Failed to fetch device events" });
  }
});

/**
 * ------------------------------------------------------------
 * 4. GET /devices/:id/telemetry - Numeric telemetry metrics
 * ------------------------------------------------------------
 */
router.get("/devices/:id/telemetry", requireAuthOrBridgeKey, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  const metric = req.query.metric as string | undefined;
  const limit = Math.min(100, parseInt((req.query.limit as string) || "50", 10));

  try {
    const conditions = [eq(iotDeviceTelemetryTable.deviceId, id)];
    if (metric) {
      conditions.push(eq(iotDeviceTelemetryTable.metricName, metric));
    }

    const telemetry = await db
      .select()
      .from(iotDeviceTelemetryTable)
      .where(and(...conditions))
      .orderBy(desc(iotDeviceTelemetryTable.recordedAt))
      .limit(limit);

    res.json({
      deviceId: id,
      data: telemetry.reverse(), // ascending order for chart display
    });
  } catch (error) {
    logger.error({ error, id }, "Failed to fetch device telemetry");
    res.status(500).json({ error: "Failed to fetch device telemetry" });
  }
});

/**
 * ------------------------------------------------------------
 * 5. POST /devices - Register or update an IoT Device
 * ------------------------------------------------------------
 */
router.post("/devices", requireAuthOrBridgeKey, enforceBiometricPrivacy, async (req, res): Promise<void> => {
  const {
    deviceId,
    name,
    deviceType,
    manufacturer,
    model,
    serialNumber,
    capabilities,
    metadata,
  } = req.body;

  if (!deviceId || !name || !deviceType || !manufacturer || !model) {
    res.status(400).json({
      error: "Missing required fields: deviceId, name, deviceType, manufacturer, and model are required.",
    });
    return;
  }

  try {
    const [existing] = await db
      .select()
      .from(iotDevicesTable)
      .where(eq(iotDevicesTable.deviceId, deviceId));

    if (existing) {
      const [updated] = await db
        .update(iotDevicesTable)
        .set({
          name,
          deviceType,
          manufacturer,
          model,
          serialNumber: serialNumber || existing.serialNumber,
          capabilities: capabilities || existing.capabilities,
          metadata: metadata || existing.metadata,
          updatedAt: new Date(),
        })
        .where(eq(iotDevicesTable.id, existing.id))
        .returning();

      res.json({ device: updated, isNew: false });
      return;
    }

    const [created] = await db
      .insert(iotDevicesTable)
      .values({
        deviceId,
        name,
        deviceType,
        manufacturer,
        model,
        serialNumber: serialNumber || null,
        capabilities: capabilities || [],
        metadata: metadata || {},
        connectionStatus: "offline",
        healthStatus: "healthy",
      })
      .returning();

    // Log initial provisioning event
    await db.insert(iotDeviceEventsTable).values({
      deviceId: created.id,
      eventType: "provision",
      status: "info",
      sanitizedMessage: `Device registered: ${name} (${manufacturer} ${model})`,
      metadata: { deviceId, model },
    });

    res.status(201).json({ device: created, isNew: true });
  } catch (error) {
    logger.error({ error }, "Failed to register IoT device");
    res.status(500).json({ error: "Failed to register IoT device" });
  }
});

/**
 * ------------------------------------------------------------
 * 6. POST /devices/:id/heartbeat - Bridge connection heartbeat
 * ------------------------------------------------------------
 */
router.post("/devices/:id/heartbeat", requireAuthOrBridgeKey, enforceBiometricPrivacy, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  const {
    connectionStatus,
    healthStatus,
    serialNumber,
    metadata,
  } = req.body;

  if (!connectionStatus || !["online", "offline", "error"].includes(connectionStatus)) {
    res.status(400).json({ error: "Valid connectionStatus ('online', 'offline', 'error') is required." });
    return;
  }

  try {
    const [device] = await db
      .select()
      .from(iotDevicesTable)
      .where(eq(iotDevicesTable.id, id));

    if (!device) {
      res.status(404).json({ error: "Device not found" });
      return;
    }

    const now = new Date();
    const statusChanged = device.connectionStatus !== connectionStatus;

    const [updated] = await db
      .update(iotDevicesTable)
      .set({
        connectionStatus: connectionStatus as "online" | "offline" | "error",
        healthStatus: (healthStatus as "healthy" | "degraded" | "unknown") || device.healthStatus,
        serialNumber: serialNumber || device.serialNumber,
        metadata: metadata ? { ...(device.metadata || {}), ...metadata } : device.metadata,
        lastSeen: now,
        updatedAt: now,
      })
      .where(eq(iotDevicesTable.id, id))
      .returning();

    // Log connection transition event if status changed
    if (statusChanged) {
      await db.insert(iotDeviceEventsTable).values({
        deviceId: id,
        eventType: connectionStatus === "online" ? "connect" : connectionStatus === "offline" ? "disconnect" : "error",
        status: connectionStatus === "online" ? "success" : connectionStatus === "offline" ? "info" : "error",
        sanitizedMessage: `Device connection state changed to ${connectionStatus.toUpperCase()}`,
        metadata: { previousStatus: device.connectionStatus, newStatus: connectionStatus },
      });
    }

    res.json({ success: true, device: updated });
  } catch (error) {
    logger.error({ error, id }, "Failed to process heartbeat");
    res.status(500).json({ error: "Failed to process heartbeat" });
  }
});

/**
 * ------------------------------------------------------------
 * 7. POST /devices/:id/events - Record sanitized hardware event
 * ------------------------------------------------------------
 */
router.post("/devices/:id/events", requireAuthOrBridgeKey, enforceBiometricPrivacy, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  const { eventType, status, sanitizedMessage, metadata } = req.body;
  if (!eventType || !sanitizedMessage) {
    res.status(400).json({ error: "eventType and sanitizedMessage are required." });
    return;
  }

  try {
    const [event] = await db
      .insert(iotDeviceEventsTable)
      .values({
        deviceId: id,
        eventType,
        status: (status as "info" | "success" | "warning" | "error") || "info",
        sanitizedMessage,
        metadata: metadata || {},
      })
      .returning();

    // Also update lastSeen on the device
    await db
      .update(iotDevicesTable)
      .set({ lastSeen: new Date(), updatedAt: new Date() })
      .where(eq(iotDevicesTable.id, id));

    res.status(201).json({ success: true, event });
  } catch (error) {
    logger.error({ error, id }, "Failed to record IoT device event");
    res.status(500).json({ error: "Failed to record IoT device event" });
  }
});

/**
 * ------------------------------------------------------------
 * 8. POST /devices/:id/telemetry - Record numeric telemetry
 * ------------------------------------------------------------
 */
router.post("/devices/:id/telemetry", requireAuthOrBridgeKey, enforceBiometricPrivacy, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  const { metricName, metricValue } = req.body;
  if (!metricName || typeof metricValue !== "number") {
    res.status(400).json({ error: "metricName (string) and metricValue (number) are required." });
    return;
  }

  try {
    const [telemetry] = await db
      .insert(iotDeviceTelemetryTable)
      .values({
        deviceId: id,
        metricName,
        metricValue,
      })
      .returning();

    res.status(201).json({ success: true, telemetry });
  } catch (error) {
    logger.error({ error, id }, "Failed to record IoT telemetry");
    res.status(500).json({ error: "Failed to record IoT telemetry" });
  }
});

/**
 * ------------------------------------------------------------
 * 9. DELETE /devices/:id - Delete an IoT device (Admin Only)
 * ------------------------------------------------------------
 */
router.delete("/devices/:id", requireAdmin, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  try {
    const [device] = await db
      .select()
      .from(iotDevicesTable)
      .where(eq(iotDevicesTable.id, id));

    if (!device) {
      res.status(404).json({ error: "Device not found" });
      return;
    }

    // Cascade delete telemetry and events
    await db.delete(iotDeviceTelemetryTable).where(eq(iotDeviceTelemetryTable.deviceId, id));
    await db.delete(iotDeviceEventsTable).where(eq(iotDeviceEventsTable.deviceId, id));
    await db.delete(iotDevicesTable).where(eq(iotDevicesTable.id, id));

    logger.info({ deviceId: id, name: device.name, deviceIdStr: device.deviceId }, "Admin deleted IoT device");

    res.json({
      success: true,
      message: `Device '${device.name}' (${device.deviceId}) was deleted successfully.`,
    });
  } catch (error) {
    logger.error({ error, id }, "Failed to delete IoT device");
    res.status(500).json({ error: "Failed to delete IoT device" });
  }
});

/**
 * ------------------------------------------------------------
 * 10. PATCH /devices/:id - Update device configuration (Admin Only)
 * ------------------------------------------------------------
 */
router.patch("/devices/:id", requireAdmin, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid device ID" });
    return;
  }

  const { name, manufacturer, model, capabilities, metadata } = req.body;

  try {
    const [device] = await db
      .select()
      .from(iotDevicesTable)
      .where(eq(iotDevicesTable.id, id));

    if (!device) {
      res.status(404).json({ error: "Device not found" });
      return;
    }

    const updates: Record<string, any> = { updatedAt: new Date() };
    if (name && typeof name === "string") updates.name = name.trim();
    if (manufacturer && typeof manufacturer === "string") updates.manufacturer = manufacturer.trim();
    if (model && typeof model === "string") updates.model = model.trim();
    if (Array.isArray(capabilities)) updates.capabilities = capabilities;
    if (metadata && typeof metadata === "object") {
      updates.metadata = { ...(device.metadata || {}), ...metadata };
    }

    const [updated] = await db
      .update(iotDevicesTable)
      .set(updates)
      .where(eq(iotDevicesTable.id, id))
      .returning();

    // Log admin modification event
    await db.insert(iotDeviceEventsTable).values({
      deviceId: id,
      eventType: "config_updated",
      status: "info",
      sanitizedMessage: `Device configuration updated by administrator (${(req as any).user?.name || "Admin"})`,
      metadata: { modifiedFields: Object.keys(updates).filter((k) => k !== "updatedAt") },
    });

    res.json({
      success: true,
      device: updated,
      message: `Device '${updated.name}' configuration updated successfully.`,
    });
  } catch (error) {
    logger.error({ error, id }, "Failed to update IoT device");
    res.status(500).json({ error: "Failed to update IoT device" });
  }
});

export default router;

