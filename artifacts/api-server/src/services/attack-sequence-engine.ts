import {
  db,
  alertsTable,
  attackSequencesTable,
  attackSequenceAlertsTable,
} from "@workspace/db";
import {
  and,
  desc,
  eq,
  gt,
  or,
  sql,
} from "drizzle-orm";

const CROSS_SOURCE_WINDOW_MS = 10 * 60 * 1000;

type AlertLike = {
  id: number;
  title: string;
  description: string | null;
  severity: "critical" | "high" | "medium" | "low";
  status: "open" | "in_progress" | "closed" | "escalated";
  source: "suricata" | "wazuh" | "filebeat" | "manual";
  srcIp: string | null;
  destIp: string | null;
  destPort: number | null;
  protocol: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type AttackMapping = {
  tactic: string;
  technique: string;
  techniqueName: string;
};

type CorrelationEvidence = {
  alert: AlertLike;
  score: number;
  mappings: AttackMapping[];
};

function containsAny(text: string, patterns: string[]): boolean {
  const normalized = text.toLowerCase();

  return patterns.some((pattern) =>
    normalized.includes(pattern.toLowerCase()),
  );
}

/**
 * Maps observed security behavior to MITRE ATT&CK concepts.
 *
 * This is deliberately evidence-based. SmartSOC does not invent
 * attack stages; it maps recognizable behavior to ATT&CK terminology.
 */
function mapAlertToMitre(alert: AlertLike): AttackMapping[] {
  const text = [
    alert.title,
    alert.description || "",
  ].join(" ");

  const mappings: AttackMapping[] = [];

  if (
    containsAny(text, [
      "nmap",
      "port scan",
      "portscan",
      "network scan",
      "network service scanning",
      "reconnaissance",
    ])
  ) {
    mappings.push({
      tactic: "Discovery",
      technique: "T1046",
      techniqueName: "Network Service Scanning",
    });
  }

  if (
    containsAny(text, [
      "brute force",
      "bruteforce",
      "credential stuffing",
      "login failed",
      "failed login",
      "failed logins",
      "authentication attack",
      "password attack",
      "missed the password",
      "non-existent user",
      "non existent user",
    ])
  ) {
    mappings.push({
      tactic: "Credential Access",
      technique: "T1110",
      techniqueName: "Brute Force",
    });
  }

  if (
    containsAny(text, [
      "exploit",
      "exploitation",
      "remote code execution",
      "rce",
      "sql injection",
      "command injection",
      "code execution",
    ])
  ) {
    mappings.push({
      tactic: "Initial Access",
      technique: "T1190",
      techniqueName: "Exploit Public-Facing Application",
    });
  }

  return mappings;
}

function getSeverityScore(
  severity: AlertLike["severity"],
): number {
  switch (severity) {
    case "critical":
      return 90;
    case "high":
      return 75;
    case "medium":
      return 50;
    default:
      return 20;
  }
}

function calculateCorrelationConfidence(
  currentAlert: AlertLike,
  candidate: AlertLike,
  currentMappings: AttackMapping[],
  candidateMappings: AttackMapping[],
): number {
  let confidence = 0.45;

  // Strong evidence: same attacker.
  if (
    currentAlert.srcIp &&
    candidate.srcIp &&
    currentAlert.srcIp === candidate.srcIp
  ) {
    confidence += 0.20;
  }

  // Strong evidence: same target.
  if (
    currentAlert.destIp &&
    candidate.destIp &&
    currentAlert.destIp === candidate.destIp
  ) {
    confidence += 0.15;
  }

  // Strong evidence: different security sensors.
  if (currentAlert.source !== candidate.source) {
    confidence += 0.10;
  }

  // Different ATT&CK behaviors strengthen a multi-stage sequence.
  const currentTechniques = new Set(
    currentMappings.map((mapping) => mapping.technique),
  );

  const candidateTechniques = new Set(
    candidateMappings.map((mapping) => mapping.technique),
  );

  const hasDifferentTechnique = [...currentTechniques].some(
    (technique) => !candidateTechniques.has(technique),
  );

  if (hasDifferentTechnique) {
    confidence += 0.05;
  }

  return Math.min(0.99, Number(confidence.toFixed(2)));
}

function getSequenceTitle(mappings: AttackMapping[]): string {
  const tactics = [
    ...new Set(mappings.map((mapping) => mapping.tactic)),
  ];

  if (
    tactics.includes("Discovery") &&
    tactics.includes("Credential Access")
  ) {
    return "Multi-Stage Network Attack";
  }

  if (tactics.includes("Credential Access")) {
    return "Credential Access Attack Sequence";
  }

  if (tactics.includes("Discovery")) {
    return "Network Reconnaissance Sequence";
  }

  return "Correlated Security Attack Sequence";
}

function getSequenceDescription(
  mappings: AttackMapping[],
): string {
  const uniqueMappings = new Map<string, AttackMapping>();

  for (const mapping of mappings) {
    uniqueMappings.set(
      `${mapping.technique}:${mapping.techniqueName}`,
      mapping,
    );
  }

  const techniques = [...uniqueMappings.values()];

  if (techniques.length === 0) {
    return "Correlated security activity detected across multiple telemetry sources.";
  }

  return (
    "SmartSOC correlated activity across multiple security telemetry sources. " +
    `Observed ATT&CK behaviors: ${techniques
      .map(
        (mapping) =>
          `${mapping.technique} (${mapping.techniqueName})`,
      )
      .join(", ")}.`
  );
}

function getHighestSeverity(
  alerts: AlertLike[],
): AlertLike["severity"] {
  const ranking: Record<AlertLike["severity"], number> = {
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };

  return alerts.reduce(
    (highest, alert) =>
      ranking[alert.severity] > ranking[highest]
        ? alert.severity
        : highest,
    "low" as AlertLike["severity"],
  );
}

function getHighestRiskScore(alerts: AlertLike[]): number {
  return Math.min(
    100,
    Math.max(
      ...alerts.map((alert) =>
        getSeverityScore(alert.severity),
      ),
    ),
  );
}

/**
 * Correlates a newly created/updated alert with recent alerts
 * from different telemetry sources.
 */
export async function correlateAlertIntoAttackSequence(
  currentAlert: AlertLike,
): Promise<{
  correlated: boolean;
  sequenceId: number | null;
  confidence: number | null;
}> {
  // We only want real sensor alerts participating in attack sequences.
  if (
    currentAlert.source === "manual" ||
    !currentAlert.srcIp ||
    !currentAlert.destIp
  ) {
    return {
      correlated: false,
      sequenceId: null,
      confidence: null,
    };
  }

  /*
   * Explicitly narrow the nullable IP values after the guard.
   * This prevents Drizzle eq() from receiving string | null.
   */
  const currentSrcIp = currentAlert.srcIp;
  const currentDestIp = currentAlert.destIp;

  const currentTime =
    currentAlert.updatedAt ?? currentAlert.createdAt;

  const windowStart = new Date(
    currentTime.getTime() - CROSS_SOURCE_WINDOW_MS,
  );

  /*
   * Find recent alerts from another telemetry source.
   *
   * We deliberately exclude the current alert source because the
   * existing events.ts logic already handles same-source correlation.
   */
  const candidates = await db
    .select()
    .from(alertsTable)
    .where(
      and(
        gt(alertsTable.updatedAt, windowStart),
        or(
          eq(alertsTable.status, "open"),
          eq(alertsTable.status, "in_progress"),
          eq(alertsTable.status, "escalated"),
        ),
        or(
          eq(alertsTable.srcIp, currentSrcIp),
          eq(alertsTable.destIp, currentDestIp),
        ),
      ),
    )
    .orderBy(desc(alertsTable.updatedAt))
    .limit(50);

  const crossSourceCandidates = candidates.filter(
    (candidate) =>
      candidate.id !== currentAlert.id &&
      candidate.source !== currentAlert.source &&
      candidate.source !== "manual" &&
      (
        candidate.srcIp === currentSrcIp ||
        candidate.destIp === currentDestIp
      ),
  );

  if (crossSourceCandidates.length === 0) {
    return {
      correlated: false,
      sequenceId: null,
      confidence: null,
    };
  }

  const currentMappings = mapAlertToMitre(currentAlert);

  /*
   * If neither alert contains recognizable ATT&CK behavior,
   * don't manufacture an attack sequence simply because two
   * alerts share an IP address.
   */
  if (currentMappings.length === 0) {
    return {
      correlated: false,
      sequenceId: null,
      confidence: null,
    };
  }

  const evidence: CorrelationEvidence[] = [];

  for (const candidate of crossSourceCandidates) {
    const candidateMappings = mapAlertToMitre(candidate);

    if (candidateMappings.length === 0) {
      continue;
    }

    const confidence = calculateCorrelationConfidence(
      currentAlert,
      candidate,
      currentMappings,
      candidateMappings,
    );

    /*
     * Require reasonably strong evidence before creating
     * a sequence.
     */
    if (confidence < 0.70) {
      continue;
    }

    evidence.push({
      alert: candidate,
      score: confidence,
      mappings: candidateMappings,
    });
  }

  if (evidence.length === 0) {
    return {
      correlated: false,
      sequenceId: null,
      confidence: null,
    };
  }

  const bestEvidence = evidence.sort(
    (a, b) => b.score - a.score,
  )[0];

  const allAlerts = [
    currentAlert,
    ...evidence.map((item) => item.alert),
  ];

  const allMappings = [
    ...currentMappings,
    ...evidence.flatMap((item) => item.mappings),
  ];

  const uniqueTactics = [
    ...new Set(allMappings.map((mapping) => mapping.tactic)),
  ];

  const uniqueTechniques = [
    ...new Set(
      allMappings.map(
        (mapping) =>
          `${mapping.technique} - ${mapping.techniqueName}`,
      ),
    ),
  ];

  const highestSeverity = getHighestSeverity(allAlerts);

  /*
   * Sequence risk is based on the strongest participating alert.
   * A cross-source correlation receives a modest confidence bonus,
   * but SmartSOC never exceeds 100.
   */
  const riskScore = Math.min(
    100,
    getHighestRiskScore(allAlerts) +
      (uniqueTactics.length > 1 ? 10 : 5),
  );

  const sequenceDescription =
    getSequenceDescription(allMappings);

  const sequenceTitle = getSequenceTitle(allMappings);

  /*
   * Prevent concurrent requests from creating two sequences
   * for the same attacker/target pair.
   */
  const sequenceLockKey = [
    currentSrcIp,
    currentDestIp,
  ].join("|");

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${sequenceLockKey}))`,
    );

    const existingSequences = await tx
      .select()
      .from(attackSequencesTable)
      .where(
        and(
          or(
            eq(
              attackSequencesTable.primarySrcIp,
              currentSrcIp,
            ),
            eq(
              attackSequencesTable.primaryDestIp,
              currentDestIp,
            ),
          ),
          or(
            eq(attackSequencesTable.status, "active"),
            eq(
              attackSequencesTable.status,
              "investigating",
            ),
            eq(
              attackSequencesTable.status,
              "contained",
            ),
          ),
        ),
      )
      .orderBy(desc(attackSequencesTable.lastSeenAt))
      .limit(10);

    const matchingSequence = existingSequences.find(
      (sequence) => {
        const lastSeen = sequence.lastSeenAt.getTime();

        return (
          Math.abs(
            currentTime.getTime() - lastSeen,
          ) <= CROSS_SOURCE_WINDOW_MS &&
          (
            sequence.primarySrcIp === currentSrcIp ||
            sequence.primaryDestIp === currentDestIp
          )
        );
      },
    );

    if (matchingSequence) {
      const sequenceAlerts = await tx
        .select({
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
            matchingSequence.id,
          ),
        );

      const combinedAlerts = [
        ...sequenceAlerts.map((item) => item.alert),
        currentAlert,
      ];

      const combinedRisk = Math.min(
        100,
        Math.max(
          matchingSequence.riskScore,
          getHighestRiskScore(combinedAlerts) +
            (uniqueTactics.length > 1 ? 10 : 5),
        ),
      );

      const existingTactics = matchingSequence.mitreTactics
        ? JSON.parse(matchingSequence.mitreTactics)
        : [];

      const existingTechniques =
        matchingSequence.mitreTechniques
          ? JSON.parse(matchingSequence.mitreTechniques)
          : [];

      const mergedTactics = [
        ...new Set([
          ...existingTactics,
          ...uniqueTactics,
        ]),
      ];

      const mergedTechniques = [
        ...new Set([
          ...existingTechniques,
          ...uniqueTechniques,
        ]),
      ];

      const [updatedSequence] = await tx
        .update(attackSequencesTable)
        .set({
          title: sequenceTitle,
          description: sequenceDescription,
          severity: highestSeverity,
          riskScore: combinedRisk,
          confidence: Math.max(
            matchingSequence.confidence,
            bestEvidence.score,
          ),
          mitreTactics: JSON.stringify(
            mergedTactics,
          ),
          mitreTechniques: JSON.stringify(
            mergedTechniques,
          ),
          lastSeenAt: currentTime,
          updatedAt: new Date(),
        })
        .where(
          eq(
            attackSequencesTable.id,
            matchingSequence.id,
          ),
        )
        .returning();

      const alreadyLinked = await tx
        .select()
        .from(attackSequenceAlertsTable)
        .where(
          and(
            eq(
              attackSequenceAlertsTable.sequenceId,
              matchingSequence.id,
            ),
            eq(
              attackSequenceAlertsTable.alertId,
              currentAlert.id,
            ),
          ),
        )
        .limit(1);

      if (alreadyLinked.length === 0) {
        await tx
          .insert(attackSequenceAlertsTable)
          .values({
            sequenceId: matchingSequence.id,
            alertId: currentAlert.id,
            relationshipType:
              "cross-source-correlated",
          });
      }

      console.log(
        `[ATTACK SEQUENCE UPDATED] ` +
          `Sequence=${matchingSequence.sequenceNumber} | ` +
          `Alert=${currentAlert.id} | ` +
          `Confidence=${bestEvidence.score}`,
      );

      return {
        correlated: true,
        sequenceId: updatedSequence.id,
        confidence: bestEvidence.score,
      };
    }

    const sequenceNumber =
      `AS-${Date.now()}-${currentAlert.id}`;

    const [createdSequence] = await tx
      .insert(attackSequencesTable)
      .values({
        sequenceNumber,
        title: sequenceTitle,
        description: sequenceDescription,
        status: "active",
        severity: highestSeverity,
        riskScore,
        confidence: bestEvidence.score,
        primarySrcIp: currentSrcIp,
        primaryDestIp: currentDestIp,
        mitreTactics: JSON.stringify(
          uniqueTactics,
        ),
        mitreTechniques: JSON.stringify(
          uniqueTechniques,
        ),
        startedAt: bestEvidence.alert.createdAt,
        lastSeenAt: currentTime,
      })
      .returning();

    const alertIds = [
      currentAlert.id,
      ...evidence.map((item) => item.alert.id),
    ];

    const uniqueAlertIds = [
      ...new Set(alertIds),
    ];

    await tx
      .insert(attackSequenceAlertsTable)
      .values(
        uniqueAlertIds.map((alertId) => ({
          sequenceId: createdSequence.id,
          alertId,
          relationshipType:
            "cross-source-correlated",
        })),
      );

    console.log(
      `[ATTACK SEQUENCE CREATED] ` +
        `Sequence=${createdSequence.sequenceNumber} | ` +
        `Alerts=${uniqueAlertIds.join(",")} | ` +
        `Confidence=${bestEvidence.score}`,
    );

    return {
      correlated: true,
      sequenceId: createdSequence.id,
      confidence: bestEvidence.score,
    };
  });
}