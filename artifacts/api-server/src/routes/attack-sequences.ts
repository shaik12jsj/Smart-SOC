import { Router, type IRouter } from "express";

import {
  db,
  alertsTable,
} from "@workspace/db";

import {
  attackSequencesTable,
  attackSequenceAlertsTable,
} from "@workspace/db";

import {
  and,
  desc,
  eq,
} from "drizzle-orm";

import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

/**
 * GET /attack-sequences
 *
 * Returns recent attack sequences.
 */
router.get(
  "/attack-sequences",
  requireAuth,
  async (_req, res): Promise<void> => {
    const sequences = await db
      .select()
      .from(attackSequencesTable)
      .orderBy(desc(attackSequencesTable.lastSeenAt))
      .limit(100);

    res.json(
      sequences.map((sequence) => ({
        ...sequence,
        mitreTactics: sequence.mitreTactics
          ? JSON.parse(sequence.mitreTactics)
          : [],
        mitreTechniques:
          sequence.mitreTechniques
            ? JSON.parse(sequence.mitreTechniques)
            : [],
      })),
    );
  },
);

/**
 * GET /attack-sequences/:id
 *
 * Returns an attack sequence and all linked alerts.
 */
router.get(
  "/attack-sequences/:id",
  requireAuth,
  async (req, res): Promise<void> => {
    const sequenceId = Number(req.params.id);

    if (!Number.isInteger(sequenceId)) {
      res.status(400).json({
        error: "Invalid attack sequence ID",
      });
      return;
    }

    const sequences = await db
      .select()
      .from(attackSequencesTable)
      .where(
        eq(
          attackSequencesTable.id,
          sequenceId,
        ),
      )
      .limit(1);

    if (sequences.length === 0) {
      res.status(404).json({
        error: "Attack sequence not found",
      });
      return;
    }

    const sequence = sequences[0];

    const linkedAlerts = await db
      .select({
        relationshipType:
          attackSequenceAlertsTable.relationshipType,
        linkedAt:
          attackSequenceAlertsTable.createdAt,
        alert: alertsTable,
      })
      .from(attackSequenceAlertsTable)
      .innerJoin(
        alertsTable,
        eq(
          attackSequenceAlertsTable.alertId,
          alertsTable.id,
        ),
      )
      .where(
        eq(
          attackSequenceAlertsTable.sequenceId,
          sequenceId,
        ),
      )
      .orderBy(desc(alertsTable.createdAt));

    res.json({
      ...sequence,
      mitreTactics: sequence.mitreTactics
        ? JSON.parse(sequence.mitreTactics)
        : [],
      mitreTechniques:
        sequence.mitreTechniques
          ? JSON.parse(sequence.mitreTechniques)
          : [],
      alerts: linkedAlerts,
    });
  },
);

export default router;