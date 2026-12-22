export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface SecurityEventInput {
  source: string;
  eventType: string;
  severity: string;
  description?: string | null;
  srcIp?: string | null;
  destIp?: string | null;
  destPort?: number | null;
  protocol?: string | null;
}

export interface RiskAssessment {
  score: number;
  level: RiskLevel;
  shouldAlert: boolean;
  reason: string;
}

function containsAny(value: string, patterns: string[]): boolean {
  const normalized = value.toLowerCase();

  return patterns.some((pattern) =>
    normalized.includes(pattern.toLowerCase())
  );
}

export function assessRisk(
  event: SecurityEventInput
): RiskAssessment {
  const eventText = [
    event.eventType,
    event.description || "",
  ].join(" ");

  let score: number;
  let reason: string;

  /*
   * =========================================================
   * 1. KNOWN HIGH-RISK DETECTIONS
   * =========================================================
   *
   * Detection-specific rules take priority over the raw
   * severity reported by Suricata/Wazuh.
   */

  // Exploitation / RCE / injection
  if (
    containsAny(eventText, [
      "exploit",
      "exploitation",
      "remote code execution",
      "rce",
      "sql injection",
      "command injection",
      "code execution",
    ])
  ) {
    score = 90;
    reason = "Potential exploitation activity detected";
  }

  // Brute force / credential attacks
  else if (
    containsAny(eventText, [
      "brute force",
      "bruteforce",
      "credential stuffing",
      "multiple authentication failures",
      "multiple failed logins",
      "missed the password",
      "authentication attack",
      "password attack",
      "login attack",
    ])
  ) {
    score = 80;
    reason = "Possible authentication attack detected";
  }

  // Reconnaissance / scanning
  else if (
    containsAny(eventText, [
      "nmap",
      "port scan",
      "portscan",
      "network scan",
      "scan detected",
      "reconnaissance",
      "recon",
    ])
  ) {
    score = 70;
    reason = "Network reconnaissance or port scanning detected";
  }

  /*
   * =========================================================
   * 2. LOW-RISK NETWORK ACTIVITY
   * =========================================================
   */

  // ICMP
  else if (
    containsAny(eventText, [
      "icmp detected",
      "icmp",
    ])
  ) {
    score = 5;
    reason = "Low-risk ICMP network activity detected";
  }

  // DHCP / hostname discovery
  else if (
    containsAny(eventText, [
      "dhcp",
      "kali linux hostname",
      "hostname in dhcp",
    ])
  ) {
    score = 10;
    reason = "Low-risk network discovery event";
  }

  // Routine host port/package telemetry (Wazuh Rule 533 / 2904)
  else if (
    containsAny(eventText, [
      "listened ports status",
      "netstat) changed",
      "dpkg (debian package)",
    ])
  ) {
    score = 15;
    reason = "Routine host port or package state change";
  }

  /*
   * =========================================================
   * 3. UNKNOWN EVENTS
   * =========================================================
   *
   * For detections that SmartSOC does not recognize yet,
   * use the sensor's severity as a fallback.
   */

  else {
    const sensorSeverity = event.severity.toLowerCase();

    if (sensorSeverity === "critical") {
      score = 90;
      reason = "Sensor reported critical severity";
    } else if (sensorSeverity === "high") {
      score = 75;
      reason = "Sensor reported high severity";
    } else if (sensorSeverity === "medium") {
      score = 50;
      reason = "Sensor reported medium severity";
    } else {
      score = 20;
      reason = "Low-confidence security event";
    }
  }

  /*
   * =========================================================
   * 4. SMARTSOC RISK LEVEL
   * =========================================================
   *
   * 0–29   → LOW
   * 30–59  → MEDIUM
   * 60–79  → HIGH
   * 80–100 → CRITICAL
   */

  let level: RiskLevel;

  if (score >= 80) {
    level = "critical";
  } else if (score >= 60) {
    level = "high";
  } else if (score >= 30) {
    level = "medium";
  } else {
    level = "low";
  }

  /*
   * =========================================================
   * 5. ALERT DECISION
   * =========================================================
   *
   * Low-risk activity stays in security_events.
   * Medium and above becomes a SmartSOC alert.
   */

  const shouldAlert =
    level === "medium" ||
    level === "high" ||
    level === "critical";

  return {
    score,
    level,
    shouldAlert,
    reason,
  };
}