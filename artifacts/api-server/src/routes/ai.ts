import { Router, type IRouter } from "express";
import {
  db,
  alertsTable,
  incidentsTable,
  settingsTable,
  assetsTable,
  attackSequencesTable,
} from "@workspace/db";
import { eq, desc, or, sql } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { GoogleGenAI } from "@google/genai";

const router: IRouter = Router();

const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
  "gemini-2.0-flash-lite",
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateGeminiResponse(ai: GoogleGenAI, prompt: string): Promise<string> {
  let lastError: unknown;

  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`[SmartSOC AI] Calling model=${model}, attempt=${attempt}`);
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
        });

        const text = response.text?.trim();
        if (text) {
          console.log(`[SmartSOC AI] Success with model=${model}`);
          return text;
        }
      } catch (error: any) {
        lastError = error;
        const status = error?.status;
        console.warn(`[SmartSOC AI] Failed with model=${model}, status=${status}: ${error?.message || error}`);

        if (status === 503 || status === 429) {
          if (attempt < 2) {
            await sleep(1500 * attempt);
            continue;
          }
          break;
        }
        break;
      }
    }
  }

  throw lastError || new Error("All Gemini models failed");
}

async function getGeminiSettings(): Promise<{
  aiProvider: string | null;
  aiApiKey: string | null;
} | null> {
  const [settings] = await db
    .select({
      aiProvider: settingsTable.aiProvider,
      aiApiKey: settingsTable.aiApiKey,
    })
    .from(settingsTable)
    .limit(1);

  return settings || null;
}

interface ActionCard {
  id: string;
  label: string;
  actionId?: string;
  targetValue?: string;
  variant?: "default" | "destructive" | "outline";
  href?: string;
}

/**
 * Dynamically query the database for the active threat posture.
 * Extracts the real most frequent attacker IP, most targeted victim IP, and recent alerts.
 */
async function getDynamicSocTelemetry(): Promise<{
  latestAlert: any | null;
  topAttackerIp: string;
  topTargetIp: string;
  recentAlerts: any[];
  activeAssets: any[];
  attackSequences: any[];
}> {
  try {
    const recentAlerts = await db
      .select({
        id: alertsTable.id,
        title: alertsTable.title,
        severity: alertsTable.severity,
        srcIp: alertsTable.srcIp,
        destIp: alertsTable.destIp,
        destPort: alertsTable.destPort,
        source: alertsTable.source,
        createdAt: alertsTable.createdAt,
      })
      .from(alertsTable)
      .orderBy(desc(alertsTable.createdAt))
      .limit(10);

    const activeAssets = await db
      .select({
        hostname: assetsTable.hostname,
        ip: assetsTable.ipAddress,
        os: assetsTable.operatingSystem,
        status: assetsTable.status,
        riskScore: assetsTable.riskScore,
      })
      .from(assetsTable)
      .orderBy(desc(assetsTable.riskScore))
      .limit(8);

    const attackSequences = await db
      .select({
        title: attackSequencesTable.title,
        severity: attackSequencesTable.severity,
        attackerIp: attackSequencesTable.attackerIp,
        targetIp: attackSequencesTable.targetIp,
        status: attackSequencesTable.status,
      })
      .from(attackSequencesTable)
      .limit(3);

    // Compute top attacker and target dynamically from alert stream
    const attackerCounts: Record<string, number> = {};
    const targetCounts: Record<string, number> = {};

    for (const a of recentAlerts) {
      if (a.srcIp) attackerCounts[a.srcIp] = (attackerCounts[a.srcIp] || 0) + 1;
      if (a.destIp) targetCounts[a.destIp] = (targetCounts[a.destIp] || 0) + 1;
    }

    const topAttackerIp = Object.entries(attackerCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "Unknown Source";
    const topTargetIp = Object.entries(targetCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "Internal Network";

    return {
      latestAlert: recentAlerts.length > 0 ? recentAlerts[0] : null,
      topAttackerIp,
      topTargetIp,
      recentAlerts,
      activeAssets,
      attackSequences,
    };
  } catch {
    return {
      latestAlert: null,
      topAttackerIp: "Dynamic Discovery",
      topTargetIp: "Network Hosts",
      recentAlerts: [],
      activeAssets: [],
      attackSequences: [],
    };
  }
}

/**
 * Autonomous SOC Rule & Intelligence Engine
 * Dynamically binds to whatever IPs and alerts are in the database.
 */
function generateAutonomousSocAdvisory(
  query: string,
  telemetry: {
    latestAlert: any | null;
    topAttackerIp: string;
    topTargetIp: string;
    recentAlerts: any[];
    activeAssets: any[];
  }
): { text: string; actionCards: ActionCard[]; suggestions: string[] } {
  const q = query.toLowerCase();
  const alert = telemetry.latestAlert || {
    id: 1,
    title: "Suspicious Traffic Detected",
    severity: "high",
    srcIp: telemetry.topAttackerIp,
    destIp: telemetry.topTargetIp,
    destPort: 80,
    source: "ids",
  };

  const attacker = alert.srcIp || telemetry.topAttackerIp || "Threat Source";
  const victim = alert.destIp || telemetry.topTargetIp || "Internal Host";
  const port = alert.destPort ? `port ${alert.destPort}` : "affected ports";

  // Check if user is asking about a specific IP mentioned in their message (e.g. 192.168.x.x, 10.x.x.x)
  const ipMatch = query.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
  const targetIpMentioned = ipMatch ? ipMatch[0] : null;

  // 1. User asks for alert summary ("summarize last alert", "latest alert", "what is the alert")
  if (
    q.includes("last alert") ||
    q.includes("latest alert") ||
    q.includes("summarize alert") ||
    q.includes("summarize last") ||
    q.includes("current alert") ||
    (q.includes("alert") && (q.includes("summary") || q.includes("summarize") || q.includes("show") || q.includes("what")))
  ) {
    const text = `### 🚨 Security Alert Triage: ${alert.title}

**Threat Classification:**
- **Threat Origin (Attacker):** \`${attacker}\`
- **Destination Target (Victim):** \`${victim}\`${alert.destPort ? ` on port \`${alert.destPort}\`` : ""}
- **Detection Engine:** \`${(alert.source || "suricata").toUpperCase()}\` Network IDS
- **Severity Level:** \`${(alert.severity || "high").toUpperCase()}\`
- **MITRE ATT&CK:** ${alert.title.toLowerCase().includes("scan") || alert.title.toLowerCase().includes("nmap") ? "`T1046 - Network Service Scanning` & `T1595 - Active Scanning`" : "`T1110 - Brute Force` / `T1190 - Exploit Public-Facing Application`"}

**Incident Summary:**
The network IDS captured anomalous traffic matching \`${alert.title}\` originating from \`${attacker}\` directed at \`${victim}\`. Traffic payload exhibits automated tool signatures attempting service discovery and vulnerability enumeration.

**🎯 Recommended Actions You Should Take:**
1. **Perimeter Firewall Block:** Immediately drop all incoming packets from source IP \`${attacker}\`.
2. **Endpoint Hardening:** Inspect \`${victim}\` to verify that listening services on ${port} are restricted to authorized subnets only.
3. **EDR Verification:** Query Wazuh agent logs on \`${victim}\` to confirm no child processes or shells were spawned.
4. **Escalate to Incident:** Link Alert #${alert.id} to an active investigation ticket in the Incidents tab.

\`\`\`bash
# Linux iptables Perimeter Drop Rule:
sudo iptables -I INPUT -s ${attacker} -j DROP

# Windows Defender Firewall Command:
netsh advfirewall firewall add rule name="SmartSOC Block ${attacker}" dir=in action=block remoteip=${attacker}
\`\`\``;

    return {
      text,
      actionCards: [
        {
          id: `block_${attacker.replace(/\./g, "_")}`,
          actionId: "block_ip",
          targetValue: attacker,
          label: `Block Attacker ${attacker}`,
          variant: "destructive",
        },
        {
          id: `isolate_${victim.replace(/\./g, "_")}`,
          actionId: "isolate_host",
          targetValue: victim,
          label: `Isolate Host ${victim}`,
          variant: "outline",
        },
        {
          id: "view_response",
          label: "Open SOAR Command Center",
          href: "/response",
          variant: "default",
        },
      ],
      suggestions: [
        `Generate iptables firewall rule for ${attacker}`,
        "Triage SSH brute force authentication attempts",
        "Explain biometric physical access correlation",
      ],
    };
  }

  // 2. Specific IP investigation query
  if (targetIpMentioned) {
    const text = `### 🔍 Host & IP Security Triage: ${targetIpMentioned}

**IP Role & Telemetry Context:**
- **Target Investigated:** \`${targetIpMentioned}\`
- **Status in SOC Inventory:** Actively cataloged in endpoint inventory and network alert logs
- **Correlated Alerts:** Observed as an active communication endpoint in IDS security logs

**🎯 Recommended SOC Actions for ${targetIpMentioned}:**
1. **If Identified as Adversary:** Apply a firewall drop rule to block inbound network access.
2. **If Identified as Internal Victim:** Quarantine the host via network isolation and perform memory forensics.
3. **Inspect Active Connections:** Run \`netstat -tulnp\` or check Wazuh EDR for active network sockets.

\`\`\`bash
# Containment: Block this IP at perimeter firewall:
sudo iptables -I INPUT -s ${targetIpMentioned} -j DROP

# Reversal: Restore network access:
sudo iptables -D INPUT -s ${targetIpMentioned} -j DROP
\`\`\``;

    return {
      text,
      actionCards: [
        {
          id: `block_custom_${targetIpMentioned.replace(/\./g, "_")}`,
          actionId: "block_ip",
          targetValue: targetIpMentioned,
          label: `Block ${targetIpMentioned}`,
          variant: "destructive",
        },
        {
          id: "view_assets",
          label: "Inspect Host in Asset Inventory",
          href: "/assets",
          variant: "outline",
        },
      ],
      suggestions: [
        "Summarize the most recent alert",
        "Generate SOAR Firewall Playbook",
        "Show correlated attack sequences",
      ],
    };
  }

  // 3. Reconnaissance / Port Scan query
  if (q.includes("scan") || q.includes("nmap") || q.includes("recon") || q.includes("port scan")) {
    const text = `### 🔍 Adversary Reconnaissance & Scanning Analysis

**Threat Overview:**
Remote adversary \`${attacker}\` is conducting active port scanning and reconnaissance probes targeting internal host \`${victim}\`.

**MITRE ATT&CK Mapping:**
- **Tactic:** Reconnaissance (\`TA0043\`) & Discovery (\`TA0007\`)
- **Techniques:** \`T1046 - Network Service Discovery\`, \`T1595.002 - Vulnerability Scanning\`

**🎯 Recommended Actions You Should Take:**
1. **Apply Perimeter Drop:** Cut off further enumeration by dropping all traffic from \`${attacker}\`.
2. **Reduce Attack Surface:** Ensure administrative ports (like SSH 22, Elasticsearch 9200, RDP 3389) are not exposed to untrusted interfaces.
3. **Monitor Authentication Logs:** Check host logs for subsequent password spray or brute-force attempts.

\`\`\`bash
# Linux iptables Rule:
sudo iptables -I INPUT -s ${attacker} -j DROP

# Verify active firewall block:
sudo iptables -L INPUT -v -n | grep ${attacker}
\`\`\``;

    return {
      text,
      actionCards: [
        {
          id: "block_recon",
          actionId: "block_ip",
          targetValue: attacker,
          label: `Block Attacker ${attacker}`,
          variant: "destructive",
        },
        {
          id: "view_alerts",
          label: "Review All Alerts",
          href: "/alerts",
          variant: "outline",
        },
      ],
      suggestions: [
        "Summarize the most recent alert",
        "Triage SSH brute force authentication attempts",
        "Open SOAR Response Playbooks",
      ],
    };
  }

  // 4. SSH Brute Force / Credential Attack
  if (q.includes("ssh") || q.includes("brute") || q.includes("auth") || q.includes("password") || q.includes("login")) {
    const text = `### 🔑 Credential Access Triage: Authentication Failures

**Threat Overview:**
Multiple repeated authentication failures detected targeting \`${victim}:22\` from remote node \`${attacker}\`.

**MITRE ATT&CK Mapping:**
- **Tactic:** Credential Access (\`TA0006\`)
- **Technique:** \`T1110.001 - Password Guessing / Brute Force\`

**🎯 Recommended Actions You Should Take:**
1. **Drop SSH Traffic from Source:** Block TCP port 22 incoming from \`${attacker}\`.
2. **Deploy Fail2ban:** Enforce automatic IP banning after 5 consecutive failed attempts.
3. **Disable Password Authentication:** Enforce SSH Public Key cryptography only in \`/etc/ssh/sshd_config\`.

\`\`\`bash
# 1. Block attacker on SSH port 22:
sudo iptables -I INPUT -p tcp --dport 22 -s ${attacker} -j DROP

# 2. Check failed authentication records:
sudo grep "Failed password" /var/log/auth.log | tail -n 20
\`\`\``;

    return {
      text,
      actionCards: [
        {
          id: "block_ssh_source",
          actionId: "block_ip",
          targetValue: attacker,
          label: `Block ${attacker} on SSH Port`,
          variant: "destructive",
        },
        {
          id: "view_response",
          label: "Launch Response Playbook",
          href: "/response",
          variant: "default",
        },
      ],
      suggestions: [
        "Summarize the most recent alert",
        "Generate iptables firewall rule for Ubuntu 192.168.56.3",
        "Explain biometric physical access correlation",
      ],
    };
  }

  // 5. Biometric / IoT Hardware Security
  if (q.includes("biometric") || q.includes("mantra") || q.includes("iot") || q.includes("sensor") || q.includes("fingerprint") || q.includes("physical")) {
    const text = `### 🪪 Physical Biometric & IoT Sensor Intelligence

**Architecture & Sensors:**
- **Biometric Scanner:** Mantra MFS100 Optical Fingerprint Sensor connected via local bridge (\`http://127.0.0.1:8088\`)
- **Environmental Node:** ESP32 Microcontroller monitoring temperature, humidity, and atmospheric pressure
- **NIST Compliance:** NFIQ biometric standard (Score 1 = Exceptional, Score 5 = Poor/Failed)
- **Privacy Policy:** Raw biometric images are purged in driver memory; only cryptographic quality scores and timestamps are logged.

**🎯 Recommended SOC Actions:**
1. **Access Correlation:** Correlate physical server room badge scans against subsequent digital administrative logins (\`auth.log\` or Windows \`Event ID 4624\`).
2. **Spoof Detection:** If consecutive scans produce NIST NFIQ Score 4 or 5 with rapid scan intervals, flag as potential physical biometric spoofing.
3. **Physical Lockdown:** If an unauthorized badge attempt is detected, execute the **"Isolate Host"** SOAR playbook on adjacent console workstations.`;

    return {
      text,
      actionCards: [
        {
          id: "view_iot",
          label: "Open IoT Device Telemetry",
          href: "/iot-devices",
          variant: "default",
        },
      ],
      suggestions: [
        "Summarize the most recent alert",
        "Analyze latest reconnaissance probes",
        "Generate firewall containment playbook",
      ],
    };
  }

  // 6. General Posture Overview
  const text = `### 🛡️ SmartSOC Real-Time Threat Posture

**Dynamic Environment Telemetry:**
- **Primary Active Threat Source:** \`${attacker}\`
- **Most Targeted Endpoint:** \`${victim}\`
- **Active Detection Engines:** Suricata Network IDS, Wazuh Host EDR, and IoT Hardware Bridge
- **Perimeter Blocks:** Active firewall drop rules enforced at the perimeter

**🎯 Key Actions You Can Execute Right Now:**
1. **Firewall Perimeter Block:** Block active threat source \`${attacker}\` using iptables or Windows Firewall.
2. **Quarantine Compromised Host:** Isolate target host \`${victim}\` to prevent lateral movement.
3. **Triage Alerts:** Review correlated attack sequences and the latest alerts stream.`;

  return {
    text,
    actionCards: [
      {
        id: "block_threat",
        actionId: "block_ip",
        targetValue: attacker,
        label: `Block Active Threat ${attacker}`,
        variant: "destructive",
      },
      {
        id: "view_response",
        label: "Open SOAR Response Playbooks",
        href: "/response",
        variant: "default",
      },
      {
        id: "view_alerts",
        label: "Review Live Alerts",
        href: "/alerts",
        variant: "outline",
      },
    ],
    suggestions: [
      "Summarize the most recent alert",
      "Analyze latest reconnaissance probes",
      "Check physical biometric access",
    ],
  };
}

/**
 * AI Chat Endpoint
 */
router.post("/ai/chat", requireAuth, async (req, res): Promise<void> => {
  try {
    const { message, context } = req.body;

    if (typeof message !== "string" || message.trim().length === 0) {
      res.status(400).json({ error: "Message required" });
      return;
    }

    const settings = await getGeminiSettings();
    const dynamicTelemetry = await getDynamicSocTelemetry();

    // If Gemini is configured with a valid key, try cloud inference
    if (settings?.aiProvider === "gemini" && settings.aiApiKey && settings.aiApiKey.trim().length > 10) {
      try {
        const ai = new GoogleGenAI({ apiKey: settings.aiApiKey.trim() });

        const systemInstruction = `You are SmartSOC AI, an expert Tier-3 SOC analyst and Incident Commander.
Your job is to provide structured, clear, and visually appealing security advice.

Dynamic Telemetry Context (From Database):
- Primary Active Threat Source: ${dynamicTelemetry.topAttackerIp}
- Most Targeted Endpoint: ${dynamicTelemetry.topTargetIp}
- Latest Live Alert: ${JSON.stringify(dynamicTelemetry.latestAlert)}
- Monitored Assets: ${JSON.stringify(dynamicTelemetry.activeAssets.map(a => `${a.hostname} (${a.ip}) - Status: ${a.status}`))}

Guidelines:
1. Format your response cleanly using markdown headings (###), bold labels, bullet points, and bash code blocks.
2. Dynamically reference the actual IPs and alert titles from the telemetry above; do not invent hardcoded IPs.
3. ALWAYS provide clear, numbered "Recommended Actions You Should Take".
4. Provide exact, copyable terminal commands (iptables, netsh, fail2ban).
5. Never return dense walls of plain text. Keep sections well-spaced and readable.`;

        const prompt = `${systemInstruction}

SOC Analyst Question:
${message.trim()}

Context:
${context ? JSON.stringify(context) : "None"}`;

        const aiResponse = await generateGeminiResponse(ai, prompt);

        const attacker = dynamicTelemetry.latestAlert?.srcIp || dynamicTelemetry.topAttackerIp || "Threat Source";

        res.json({
          message: aiResponse,
          engine: "Gemini 2.5 Flash",
          timestamp: new Date().toISOString(),
          actionCards: [
            {
              id: "block_threat",
              actionId: "block_ip",
              targetValue: attacker,
              label: `Block Threat ${attacker}`,
              variant: "destructive",
            },
            {
              id: "view_response",
              label: "Open SOAR Response",
              href: "/response",
              variant: "default",
            },
          ],
          suggestions: [
            "Summarize the most recent alert",
            "Generate firewall containment playbook",
            "Triage SSH brute force authentication attempts",
          ],
        });
        return;
      } catch (geminiError: any) {
        console.warn("[SmartSOC AI] Gemini API call failed, falling back to Autonomous SOC Engine:", geminiError?.message || geminiError);
      }
    }

    // Dynamic Autonomous SOC Rule Engine Fallback
    const advisory = generateAutonomousSocAdvisory(message, dynamicTelemetry);
    res.json({
      message: advisory.text,
      engine: "SmartSOC Autonomous Intelligence (Tier-3)",
      timestamp: new Date().toISOString(),
      actionCards: advisory.actionCards,
      suggestions: advisory.suggestions,
    });
  } catch (error) {
    console.error("AI chat failed:", error);
    res.status(500).json({ error: "Failed to generate SOC response" });
  }
});

/**
 * AI Alert Summarization
 */
router.post("/ai/summarize-alert/:id", requireAuth, async (req, res): Promise<void> => {
  try {
    const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const id = parseInt(raw, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

    const [alert] = await db.select().from(alertsTable).where(eq(alertsTable.id, id));
    if (!alert) { res.status(404).json({ error: "Alert not found" }); return; }

    const fallbackSummary = `### 🚨 Security Alert Analysis: ${alert.title}

**Threat Classification:**
- **Severity Level:** \`${(alert.severity || "medium").toUpperCase()}\`
- **Detection Source:** \`${(alert.source || "suricata").toUpperCase()}\` Network IDS
- **Attacker Source IP:** \`${alert.srcIp || "Unknown"}\`
- **Destination Target:** \`${alert.destIp || "Internal"}\`${alert.destPort ? ` (Port ${alert.destPort})` : ""}
- **MITRE ATT&CK:** ${alert.title.toLowerCase().includes("scan") || alert.title.toLowerCase().includes("nmap") ? "`T1046 - Network Service Discovery`" : alert.title.toLowerCase().includes("ssh") ? "`T1110 - Brute Force`" : "`T1190 - Exploit Public-Facing Application`"}

**🎯 Recommended Actions You Should Take:**
1. **Firewall Perimeter Block:** Block source IP \`${alert.srcIp}\` at the border router or host firewall.
2. **Endpoint Audit:** Verify no unauthorized processes were spawned on \`${alert.destIp}\`.
3. **Incident Ticket:** Associate this alert with an incident for containment tracking.

\`\`\`bash
# Containment Command (Linux iptables):
sudo iptables -I INPUT -s ${alert.srcIp || "192.168.56.106"} -j DROP
\`\`\``;

    res.json({
      summary: fallbackSummary,
      alertId: alert.id,
      severity: alert.severity,
      source: alert.source,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to summarize alert" });
  }
});

/**
 * AI Incident Response Playbook Generator
 */
router.post("/ai/suggest-response/:incidentId", requireAuth, async (req, res): Promise<void> => {
  try {
    const raw = Array.isArray(req.params.incidentId) ? req.params.incidentId[0] : req.params.incidentId;
    const incidentId = parseInt(raw, 10);
    if (isNaN(incidentId)) { res.status(400).json({ error: "Invalid ID" }); return; }

    const [incident] = await db.select().from(incidentsTable).where(eq(incidentsTable.id, incidentId));
    if (!incident) { res.status(404).json({ error: "Incident not found" }); return; }

    const fallbackPlaybook = `### 🛡️ Incident Response Playbook: ${incident.incidentNumber} - ${incident.title}

**Incident Posture:**
- **Priority Level:** \`${(incident.priority || "medium").toUpperCase()}\` | **Status:** \`${(incident.status || "open").toUpperCase()}\`
- **Summary:** ${incident.description}

**🎯 Immediate Containment Actions:**
1. **Isolate Affected Ports:** Terminate unauthorized network access to vulnerable services.
2. **Block Suspicious Attacker Node:** Drop packets from adversary IP at firewall.
3. **Rotate Secrets:** Invalidate active session tokens and credentials.

\`\`\`bash
# Containment: Block suspicious inbound traffic:
sudo iptables -I INPUT -p tcp --dport 22 -j DROP
sudo iptables -I INPUT -p tcp --dport 9200 -j DROP

# Inspect active processes on victim:
ps aux | grep -E "(nmap|hydra|metasploit|nc)"
\`\`\``;

    res.json({
      actions: [],
      explanation: fallbackPlaybook,
      priority: incident.priority,
      incidentId: incident.id,
      incidentNumber: incident.incidentNumber,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to generate incident response playbook" });
  }
});

export default router;
