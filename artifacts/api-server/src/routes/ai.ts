import { Router, type IRouter } from "express";
import { db, alertsTable, incidentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

const ATTACK_TYPES = [
  "Port Scan", "SQL Injection", "Brute Force SSH", "DDoS", "Malware C2",
  "Data Exfiltration", "Privilege Escalation", "Lateral Movement", "Phishing",
  "Web Application Attack", "Ransomware", "Cryptomining",
];

const MITRE_TACTICS = [
  "TA0001 - Initial Access", "TA0002 - Execution", "TA0003 - Persistence",
  "TA0004 - Privilege Escalation", "TA0005 - Defense Evasion", "TA0006 - Credential Access",
  "TA0007 - Discovery", "TA0008 - Lateral Movement", "TA0009 - Collection",
  "TA0010 - Exfiltration", "TA0011 - Command and Control", "TA0040 - Impact",
];

const SOC_RESPONSES: Record<string, string> = {
  "what is sql injection": "SQL Injection is an attack technique where malicious SQL statements are inserted into entry fields for execution. Attackers exploit vulnerabilities in web applications to manipulate backend databases, potentially accessing, modifying, or deleting data.",
  "explain mitre": "The MITRE ATT&CK framework is a globally-accessible knowledge base of adversary tactics and techniques. It covers 14 tactical categories from Initial Access through Impact, helping SOC teams understand and categorize threat actor behavior.",
  "how to investigate": "Investigation steps: 1) Collect all artifacts (logs, network captures, memory dumps). 2) Establish timeline. 3) Identify IOCs. 4) Map to MITRE ATT&CK. 5) Determine scope and impact. 6) Contain and eradicate. 7) Recover systems. 8) Document lessons learned.",
};

router.post("/ai/chat", requireAuth, async (req, res): Promise<void> => {
  const { message, context } = req.body;
  if (!message) { res.status(400).json({ error: "Message required" }); return; }

  const lower = message.toLowerCase();
  let responseMessage = "";
  let suggestions: string[] = [];

  // Check for known topics
  for (const [key, val] of Object.entries(SOC_RESPONSES)) {
    if (lower.includes(key.split(" ")[1] || key)) {
      responseMessage = val;
      break;
    }
  }

  if (!responseMessage) {
    if (lower.includes("alert") || lower.includes("threat")) {
      responseMessage = "Based on the current threat landscape, I recommend reviewing your open critical and high severity alerts first. Focus on alerts from external IPs targeting authentication services — these often indicate brute force or credential stuffing campaigns. Cross-reference source IPs against threat intelligence feeds before concluding.";
      suggestions = ["Show me critical alerts", "Look up this IP", "Create an incident"];
    } else if (lower.includes("incident") || lower.includes("respond")) {
      responseMessage = "For incident response, follow the PICERL methodology: Preparation, Identification, Containment, Eradication, Recovery, and Lessons Learned. First, ensure the scope is fully understood before containment to avoid tipping off the adversary. Isolate affected systems, then begin forensic collection.";
      suggestions = ["Suggest containment steps", "Generate incident report", "Map to MITRE ATT&CK"];
    } else if (lower.includes("false positive") || lower.includes("fp")) {
      responseMessage = "To determine if an alert is a false positive: 1) Validate the alert source and rule logic. 2) Check if the source IP/user has a known legitimate use case. 3) Review surrounding context — time of day, volume, related events. 4) Compare against baseline behavior. If confirmed FP, close the alert and consider tuning the detection rule.";
      suggestions = ["Close as false positive", "Tune detection rule", "Review similar alerts"];
    } else {
      responseMessage = `I understand you're asking about: "${message}". As your SOC AI assistant, I can help analyze threats, explain attack techniques, suggest investigation steps, and recommend response actions. For best results, reference specific alert IDs, IP addresses, or incident numbers in your questions.`;
      suggestions = ["Summarize latest alerts", "Suggest response playbook", "Explain attack techniques"];
    }
  }

  res.json({
    message: responseMessage,
    timestamp: new Date().toISOString(),
    suggestions,
  });
});

router.post("/ai/summarize-alert/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [alert] = await db.select().from(alertsTable).where(eq(alertsTable.id, id));
  if (!alert) { res.status(404).json({ error: "Alert not found" }); return; }

  const hash = id + alert.title.length;
  const attackType = ATTACK_TYPES[hash % ATTACK_TYPES.length];
  const mitreTactic = MITRE_TACTICS[hash % MITRE_TACTICS.length];
  const isFP = alert.severity === "low" && hash % 4 === 0;

  const summary = `This ${alert.severity.toUpperCase()} severity alert indicates a possible **${attackType}** originating from ${alert.srcIp || "unknown source"}${alert.destIp ? ` targeting ${alert.destIp}` : ""}${alert.destPort ? `:${alert.destPort}` : ""}. Detected by ${alert.source.toUpperCase()}, this activity maps to ${mitreTactic} in the MITRE ATT&CK framework. ${isFP ? "Preliminary analysis suggests this may be a false positive — verify against baseline behavior before taking action." : "Immediate investigation is recommended. Correlate with other events from the same source IP and review authentication logs."}`;

  res.json({
    summary,
    attackType,
    severity: alert.severity,
    mitreTactic,
    recommendedActions: [
      "Block source IP at perimeter firewall",
      "Review authentication logs for the target system",
      `Search for other events from ${alert.srcIp || "this source"}`,
      "Escalate to Tier 2 analyst if confirmed malicious",
      "Document findings in incident report",
    ],
    isFalsePositive: isFP,
  });
});

router.post("/ai/suggest-response/:incidentId", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.incidentId) ? req.params.incidentId[0] : req.params.incidentId;
  const incidentId = parseInt(raw, 10);
  if (isNaN(incidentId)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const [incident] = await db.select().from(incidentsTable).where(eq(incidentsTable.id, incidentId));
  if (!incident) { res.status(404).json({ error: "Incident not found" }); return; }

  const actions = [
    "Isolate affected hosts from network immediately",
    "Capture memory dump and forensic image of affected systems",
    "Revoke and rotate compromised credentials",
    "Block identified malicious IPs and domains at firewall",
    "Notify stakeholders and escalate per IR policy",
    "Preserve all evidence: logs, network captures, disk images",
    "Scan lateral movement paths for additional compromised systems",
    "Deploy EDR hunt query across fleet to find similar IOCs",
  ];

  res.json({
    actions: actions.slice(0, 5),
    explanation: `For this ${incident.priority.toUpperCase()} priority incident (${incident.incidentNumber}), immediate containment is the top priority. Focus on preventing further spread before beginning eradication activities. The suggested actions follow the NIST SP 800-61 incident response lifecycle.`,
    priority: incident.priority,
  });
});

export default router;
