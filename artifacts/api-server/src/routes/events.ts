import { Router, type IRouter } from "express";

import {
  db,
  securityEventsTable,
  alertsTable,
  timelineEventsTable,
} from "@workspace/db";

import { desc, eq, and, isNull, sql } from "drizzle-orm";

import { requireAuth } from "../lib/auth";
import { assessRisk, type RiskLevel } from "../services/risk-engine";
import { correlateAlertIntoAttackSequence } from "../services/attack-sequence-engine";

const router: IRouter = Router();

/**
 * ------------------------------------------------------------
 * Helper: Get analyst-friendly alert title
 * ------------------------------------------------------------
 *
 * Wazuh authentication events can have different rule
 * descriptions:
 *
 * 5710 → non-existent user
 * 5503 → login failed
 * 5712 → brute force
 * 2502 → repeated password failure
 *
 * SmartSOC correlates these into one authentication attack.
 *
 * Instead of using whichever Wazuh event arrived first as
 * the alert title, use a normalized SOC-friendly title.
 */
function getAlertTitle(
  source: string,
  correlationFamily: string,
  eventType: string,
): string {
  if (source === "suricata" && correlationFamily === "nmap-port-scan") {
    return "Nmap Port Scan Detected";
  }

  if (source === "wazuh") {
    if (correlationFamily === "ssh-brute-force") {
      return "SSH Brute-Force Attack";
    }
    if (correlationFamily === "ssh-login-failure") {
      return "SSH Failed Login Attempt";
    }
  }

  return eventType;
}

const SEVERITY_RANK: Record<RiskLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

function maxSeverity(existing: string | null | undefined, incoming: RiskLevel): RiskLevel {
  const existingRank = SEVERITY_RANK[(existing || "").toLowerCase() as RiskLevel] || 0;
  const incomingRank = SEVERITY_RANK[incoming] || 0;
  if (existingRank > incomingRank) {
    return existing!.toLowerCase() as RiskLevel;
  }
  return incoming;
}

function getCleanAlertDescription(
  source: string,
  correlationFamily: string,
  description: string | null | undefined,
): string {
  const raw = (description || `Security event detected by ${source}`).trim();
  if (source === "suricata" && correlationFamily === "nmap-port-scan") {
    const sidMatch = raw.match(/SID\s*\d+/i);
    return sidMatch
      ? `Nmap network port and service reconnaissance probe detected | ${sidMatch[0].toUpperCase()}`
      : "Nmap network port and service reconnaissance probe detected";
  }
  return raw;
}

/**
 * GET /events
 *
 * Returns recent normalized security events.
 */
router.get("/events", requireAuth, async (req, res): Promise<void> => {
  const limit = Math.min(
    parseInt((req.query.limit as string) || "50", 10),
    200,
  );

  const source = req.query.source as string | undefined;

  if (source) {
    const events = await db
      .select()
      .from(securityEventsTable)
      .where(eq(securityEventsTable.source, source as any))
      .orderBy(desc(securityEventsTable.timestamp), desc(securityEventsTable.id))
      .limit(limit);

    res.json(events);
    return;
  }

  const events = await db
    .select()
    .from(securityEventsTable)
    .orderBy(desc(securityEventsTable.timestamp), desc(securityEventsTable.id))
    .limit(limit);

  res.json(events);
});

/**
 * POST /events/ingest
 *
 * Receives security events from the SOC collector.
 *
 * Flow:
 *
 * Suricata/Wazuh
 *       ↓
 * SOC Collector
 *       ↓
 * /events/ingest
 *       ↓
 * security_events
 *       ↓
 * Risk Engine
 *       ↓
 * ┌───────────────┬────────────────┐
 * │ LOW           │ MEDIUM/HIGH/   │
 * │               │ CRITICAL       │
 * │ Event only    │ Alert          │
 * └───────────────┴────────────────┘
 *
 * Alert correlation:
 *
 * Suricata:
 * Same source + event type + source IP + destination IP
 * within 10 minutes → same alert + timeline occurrence.
 *
 * Wazuh:
 * Authentication-related events from the same source/destination
 * within 10 minutes are correlated into the same alert, even when
 * Wazuh rule IDs/event descriptions differ.
 *
 * PostgreSQL advisory locking is used to prevent
 * concurrent ingestion requests from creating duplicate alerts.
 */
async function handleEventIngest(req: any, res: any): Promise<void> {
  try {
    /**
     * ------------------------------------------------------------
     * 1. Validate SOC ingestion key
     * ------------------------------------------------------------
     */

    const expectedKey = process.env.SOC_INGEST_KEY;
    const bridgeKey = process.env.IOT_DEVICE_KEY || "smartsoc_iot_bridge_secret";

    if (!expectedKey) {
      res.status(500).json({
        error: "SOC ingestion is not configured",
      });
      return;
    }

    const providedKey =
      req.header("X-SOC-INGEST-KEY") ||
      req.header("X-IOT-DEVICE-KEY");

    if (!providedKey || (providedKey !== expectedKey && providedKey !== bridgeKey)) {
      res.status(401).json({
        error: "Unauthorized",
      });
      return;
    }

    /**
     * ------------------------------------------------------------
     * 2. Extract incoming event
     * ------------------------------------------------------------
     */

    const {
      source,
      eventType,
      srcIp,
      destIp,
      destPort,
      protocol,
      severity,
      description,
      rawLog,
      timestamp,
    } = req.body;

    /**
     * ------------------------------------------------------------
     * 3. Validate required fields
     * ------------------------------------------------------------
     */

    if (!source || !eventType) {
      res.status(400).json({
        error: "source and eventType are required",
      });
      return;
    }

    if (!["suricata", "wazuh", "filebeat"].includes(source)) {
      res.status(400).json({
        error: "Invalid event source",
      });
      return;
    }

    /**
     * ------------------------------------------------------------
     * 4. Normalize sensor severity
     * ------------------------------------------------------------
     */

    const allowedSeverities = [
      "critical",
      "high",
      "medium",
      "low",
      "info",
    ];

    const normalizedSeverity = allowedSeverities.includes(severity)
      ? severity
      : "info";

    /**
     * ------------------------------------------------------------
     * 5. Insert normalized event into security_events
     *
     * Every incoming detection is permanently stored here.
     * ------------------------------------------------------------
     */

    const serverNow = new Date();
    let normalizedTimestamp = serverNow;
    if (timestamp) {
      const parsed = new Date(timestamp);
      if (!isNaN(parsed.getTime())) {
        // Clamp VM clock/timezone skew (> 5 min off server UTC) to real serverNow
        // so live Kali/Ubuntu alerts always surface at the top of Alerts & Dashboard
        const skewMs = Math.abs(serverNow.getTime() - parsed.getTime());
        normalizedTimestamp = skewMs <= 5 * 60 * 1000 ? parsed : serverNow;
      }
    }

    const [event] = await db
      .insert(securityEventsTable)
      .values({
        source,
        eventType,

        srcIp: srcIp || null,

        destIp: destIp || null,

        destPort:
          destPort !== undefined && destPort !== null
            ? Number(destPort)
            : null,

        protocol: protocol || null,

        severity: normalizedSeverity,

        description: description || null,

        rawLog:
          typeof rawLog === "string"
            ? rawLog
            : rawLog
              ? JSON.stringify(rawLog)
              : null,

        timestamp: normalizedTimestamp,
      })
      .returning();

    /**
     * event.timestamp is already a Date from the database.
     */
    const eventTimestamp = event.timestamp;

    /**
     * ------------------------------------------------------------
     * 6. Run SmartSOC Risk Engine
     * ------------------------------------------------------------
     */

    const risk = assessRisk({
      source,
      eventType,
      severity: normalizedSeverity,
      description: description || null,
      srcIp: srcIp || null,
      destIp: destIp || null,

      destPort:
        destPort !== undefined && destPort !== null
          ? Number(destPort)
          : null,

      protocol: protocol || null,
    });

    console.log(
      `[RISK] Event=${event.id} | ${eventType} | ` +
        `Score=${risk.score} | ` +
        `Level=${risk.level.toUpperCase()} | ` +
        `Alert=${risk.shouldAlert}`,
    );

    /**
     * ------------------------------------------------------------
     * 7. LOW-RISK EVENT
     *
     * Low-risk events remain only in security_events.
     * ------------------------------------------------------------
     */

    let alert = null;

    if (!risk.shouldAlert) {
      console.log(
        `[EVENT ONLY] Event ID=${event.id} | ${eventType} | ` +
          `Risk=${risk.level.toUpperCase()} (${risk.score}/100)`,
      );

      res.status(201).json({
        success: true,
        event,
        risk,
        alert: null,
      });
      return;
    }

    /**
     * ------------------------------------------------------------
     * 8. CONCURRENCY-SAFE ALERT CORRELATION
     *
     * Suricata:
     *   source + eventType + srcIp + destIp
     *
     * Wazuh authentication attacks:
     *   source + attack family + srcIp + destIp
     *
     * This allows Wazuh rules such as:
     *
     *   5710 → non-existent user
     *   5503 → login failed
     *   5712 → brute force
     *   2502 → repeated password failure
     *
     * to become timeline events under one SmartSOC alert.
     *
     * PostgreSQL advisory transaction locking prevents
     * concurrent ingestion requests from creating duplicates.
     * ------------------------------------------------------------
     */

    const CORRELATION_WINDOW_MS = 10 * 60 * 1000;

    /**
     * ------------------------------------------------------------
     * Determine the correlation family.
     *
     * Suricata and other sources preserve the existing
     * event-type-based behavior.
     *
     * Wazuh authentication events are grouped together.
     * ------------------------------------------------------------
     */

    let correlationFamily = eventType;

    if (source === "suricata") {
      const text =
        `${eventType} ${description || ""}`.toLowerCase();

      if (
        text.includes("nmap") ||
        text.includes("port scan") ||
        text.includes("portscan")
      ) {
        correlationFamily = "nmap-port-scan";
      }
    }

    if (source === "wazuh") {
      const text =
        `${eventType} ${description || ""}`.toLowerCase();

      if (
        text.includes("brute force") ||
        text.includes("bruteforce") ||
        text.includes("multiple failed logins") ||
        text.includes("multiple authentication failures") ||
        text.includes("missed the password") ||
        text.includes("authentication attack") ||
        text.includes("password attack")
      ) {
        correlationFamily = "ssh-brute-force";
      } else if (
        text.includes("login failed") ||
        text.includes("login using a non-existent user") ||
        text.includes("authentication") ||
        text.includes("password")
      ) {
        correlationFamily = "ssh-login-failure";
      }
    }

    /**
     * Analyst-friendly title for this event family.
     */
    const normalizedAlertTitle = getAlertTitle(
      source,
      correlationFamily,
      eventType,
    );

    /**
     * ------------------------------------------------------------
     * Build deterministic correlation key.
     * ------------------------------------------------------------
     */

    const correlationKey = [
      source,
      correlationFamily,
      srcIp || "",
      destIp || "",
    ].join("|");

    /**
     * Everything involving the matching alert is performed
     * inside one PostgreSQL transaction.
     */

    const correlationResult = await db.transaction(async (tx) => {
      /**
       * ----------------------------------------------------------
       * Acquire PostgreSQL transaction-level advisory lock.
       *
       * hashtext() converts the correlation key into a PostgreSQL
       * integer suitable for pg_advisory_xact_lock().
       *
       * The lock automatically releases when this transaction
       * finishes.
       * ----------------------------------------------------------
       */

      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${correlationKey}))`,
      );

      /**
       * ----------------------------------------------------------
       * Find matching OPEN alerts.
       * ----------------------------------------------------------
       */

      const alertConditions = [
        eq(alertsTable.source, source as any),
        eq(alertsTable.status, "open"),
      ];

      /**
       * Suricata and non-Wazuh events retain the original
       * event-type matching behavior.
       *
       * Wazuh authentication events intentionally do not require
       * the exact Wazuh rule description to match.
       */

      alertConditions.push(
        eq(alertsTable.title, normalizedAlertTitle),
      );

      if (srcIp) {
        alertConditions.push(
          eq(alertsTable.srcIp, srcIp),
        );
      } else {
        alertConditions.push(
          isNull(alertsTable.srcIp),
        );
      }

      if (destIp) {
        alertConditions.push(
          eq(alertsTable.destIp, destIp),
        );
      } else {
        alertConditions.push(
          isNull(alertsTable.destIp),
        );
      }

      const matchingAlerts = await tx
        .select()
        .from(alertsTable)
        .where(and(...alertConditions))
        .orderBy(desc(alertsTable.id))
        .limit(1);

      const existingAlert = matchingAlerts[0];

      /**
       * ----------------------------------------------------------
       * If an open matching alert exists, check its latest
       * detection occurrence from the timeline.
       * ----------------------------------------------------------
       */

      if (existingAlert) {
        const latestDetections = await tx
          .select()
          .from(timelineEventsTable)
          .where(
            and(
              eq(
                timelineEventsTable.entityType,
                "alert",
              ),
              eq(
                timelineEventsTable.entityId,
                existingAlert.id,
              ),
              eq(
                timelineEventsTable.action,
                "detection",
              ),
            ),
          )
          .orderBy(
            desc(timelineEventsTable.createdAt),
            desc(timelineEventsTable.id),
          )
          .limit(1);

        const latestDetection = latestDetections[0];

        if (latestDetection) {
          const lastDetectionTime =
            latestDetection.createdAt.getTime();

          const currentEventTime =
            eventTimestamp.getTime();

          const timeDifference = Math.abs(
            currentEventTime - lastDetectionTime,
          );

          const shouldCorrelate =
            timeDifference <= CORRELATION_WINDOW_MS;

          console.log(
            `[CORRELATION] ` +
              `Alert=${existingAlert.id} | ` +
              `LastDetection=${latestDetection.id} | ` +
              `CurrentEvent=${event.id} | ` +
              `Difference=${Math.round(timeDifference / 1000)}s | ` +
              `Window=600s | ` +
              `Family=${correlationFamily} | ` +
              `Correlated=${shouldCorrelate}`,
          );

          if (shouldCorrelate) {
            /**
             * ----------------------------------------------------
             * CORRELATE WITH EXISTING ALERT
             * ----------------------------------------------------
             */

            const effectiveSeverity = maxSeverity(existingAlert.severity, risk.level);
            const riskLine =
              effectiveSeverity !== risk.level
                ? `SmartSOC Risk: ${effectiveSeverity.toUpperCase()} (Peak preserved; latest event: ${risk.level.toUpperCase()} ${risk.score}/100)`
                : `SmartSOC Risk: ${risk.level.toUpperCase()} (${risk.score}/100)`;

            const cleanDescription = getCleanAlertDescription(source, correlationFamily, description);
            const updatedDescription =
              `${cleanDescription}\n\n` +
              `${riskLine}\n` +
              `Reason: ${risk.reason}\n\n` +
              `Latest detection: ${eventTimestamp.toISOString()}`;

            const [updatedAlert] = await tx
              .update(alertsTable)
              .set({
                /**
                 * Escalate-only severity: preserve the highest severity seen in this correlation window.
                 */
                severity: effectiveSeverity,

                /**
                 * IMPORTANT:
                 * Normalize Wazuh authentication alerts into
                 * an analyst-friendly title.
                 *
                 * Suricata and other alerts keep their original
                 * event title.
                 */
                title: normalizedAlertTitle,

                description: updatedDescription,

                destPort:
                  destPort !== undefined &&
                  destPort !== null
                    ? Number(destPort)
                    : existingAlert.destPort,

                protocol:
                  protocol || existingAlert.protocol,

                rawLog:
                  typeof rawLog === "string"
                    ? rawLog
                    : rawLog
                      ? JSON.stringify(rawLog)
                      : existingAlert.rawLog,

                updatedAt: eventTimestamp,
              })
              .where(
                eq(
                  alertsTable.id,
                  existingAlert.id,
                ),
              )
              .returning();

            /**
             * ----------------------------------------------------
             * Add repeated detection to timeline.
             * ----------------------------------------------------
             */

            await tx
              .insert(timelineEventsTable)
              .values({
                entityType: "alert",
                entityId: existingAlert.id,
                action: "detection",
                description:
                  `Repeated ${source} detection correlated with Alert #${existingAlert.id}. ` +
                  `Event: ${eventType}. ` +
                  `Risk: ${risk.level.toUpperCase()} (${risk.score}/100). ` +
                  `Source: ${srcIp || "unknown"} → ${destIp || "unknown"}.`,
                userId: null,
                createdAt: eventTimestamp,
              });

            console.log(
              `[ALERT CORRELATED] ` +
                `Alert ID=${updatedAlert.id} | ` +
                `${updatedAlert.title} | ` +
                `Family=${correlationFamily} | ` +
                `Risk=${risk.level.toUpperCase()} (${risk.score}/100) | ` +
                `Event=${event.id}`,
            );

            return {
              alert: updatedAlert,
              correlated: true,
            };
          }
        }
      }

      /**
       * ----------------------------------------------------------
       * CREATE NEW ALERT
       *
       * This happens when:
       *
       * - no matching open alert exists
       * - OR latest detection is older than 10 minutes
       * ----------------------------------------------------------
       */

      const [createdAlert] = await tx
        .insert(alertsTable)
        .values({
          /**
           * Use normalized SOC title for Wazuh authentication
           * attacks.
           */
          title: normalizedAlertTitle,

          description:
            `${getCleanAlertDescription(source, correlationFamily, description)}\n\n` +
            `SmartSOC Risk: ${risk.level.toUpperCase()} (${risk.score}/100)\n` +
            `Reason: ${risk.reason}`,

          severity: risk.level,

          status: "open",

          source: source as
            | "suricata"
            | "wazuh"
            | "filebeat"
            | "manual",

          srcIp: srcIp || null,

          destIp: destIp || null,

          destPort:
            destPort !== undefined && destPort !== null
              ? Number(destPort)
              : null,

          protocol: protocol || null,

          rawLog:
            typeof rawLog === "string"
              ? rawLog
              : rawLog
                ? JSON.stringify(rawLog)
                : null,

          createdAt: eventTimestamp,

          updatedAt: eventTimestamp,
        })
        .returning();

      /**
       * ----------------------------------------------------------
       * Add first detection to timeline.
       * ----------------------------------------------------------
       */

      await tx
        .insert(timelineEventsTable)
        .values({
          entityType: "alert",
          entityId: createdAlert.id,
          action: "detection",
          description:
            `Alert created from ${source} detection. ` +
            `Event: ${eventType}. ` +
            `Risk: ${risk.level.toUpperCase()} (${risk.score}/100). ` +
            `Source: ${srcIp || "unknown"} → ${destIp || "unknown"}.`,
          userId: null,
          createdAt: eventTimestamp,
        });

      console.log(
        `[ALERT CREATED] ` +
          `Alert ID=${createdAlert.id} | ` +
          `${createdAlert.title} | ` +
          `Family=${correlationFamily} | ` +
          `Risk=${risk.level.toUpperCase()} (${risk.score}/100) | ` +
          `Event=${event.id}`,
      );

      return {
        alert: createdAlert,
        correlated: false,
      };
    });

    alert = correlationResult.alert;

    let attackSequence = null;
    if (alert) {
      try {
        attackSequence = await correlateAlertIntoAttackSequence(alert);
      } catch (sequenceError) {
        console.error("Attack sequence correlation failed:", sequenceError);
      }
    }

    /**
     * ------------------------------------------------------------
     * 9. Return result
     * ------------------------------------------------------------
     */

    res.status(201).json({
      success: true,
      event,
      risk,
      alert,
      attackSequence,
    });
  } catch (error) {
    console.error(
      "Failed to ingest security event:",
      error,
    );

    res.status(500).json({
      error: "Failed to ingest security event",
    });
  }
}

router.post("/events/ingest", handleEventIngest);
router.post("/events", handleEventIngest);

export default router;