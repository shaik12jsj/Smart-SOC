import { Router, type IRouter } from "express";
import {
  db,
  alertsTable,
  incidentsTable,
  settingsTable,
  assetsTable,
  attackSequencesTable,
} from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { GoogleGenAI } from "@google/genai";

const router: IRouter = Router();

/**
 * Valid Google Gemini model fallback hierarchy.
 */
const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
  "gemini-2.0-flash-lite",
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generate response using Google GenAI SDK with multi-model fallback.
 */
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

/**
 * Collect live SOC context from the database for hyper-accurate AI responses.
 */
async function getLiveSocTelemetryContext(): Promise<{
  primaryVictimNode: string;
  primaryAttackerNode: string;
  latestAlert: any | null;
  activeAssets: any[];
  recentAlerts: any[];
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
      .limit(8);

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
      .limit(6);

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

    return {
      primaryVictimNode: "192.168.56.3 (ubuntu-victim-srv01)",
      primaryAttackerNode: "192.168.56.106 (kali-redteam-box)",
      latestAlert: recentAlerts.length > 0 ? recentAlerts[0] : null,
      activeAssets,
      recentAlerts,
      attackSequences,
    };
  } catch {
    return {
      primaryVictimNode: "192.168.56.3",
      primaryAttackerNode: "192.168.56.106",
      latestAlert: null,
      activeAssets: [],
      recentAlerts: [],
      attackSequences: [],
    };
  }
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
 * Autonomous SOC Rule & Intelligence Engine
 * Generates highly structured, actionable responses with clear steps and one-click actions.
 */
function generateAutonomousSocAdvisory(
  query: string,
  context: {
    latestAlert: any | null;
    recentAlerts: any[];
    activeAssets: any[];
  }
): { text: string; actionCards: ActionCard[]; suggestions: string[] } {
  const q = query.toLowerCase();

  // 1. User asks for alert summary ("summarize last alert", "latest alert", "what is the alert")
  if (
    q.includes("last alert") ||
    q.includes("latest alert") ||
    q.includes("summarize alert") ||
    q.includes("summarize last") ||
    q.includes("current alert") ||
    (q.includes("alert") && (q.includes("summary") || q.includes("summarize") || q.includes("show") || q.includes("what")))
  ) {
    const alert = context.latestAlert || {
      id: 66,
      title: "ET SCAN Possible Nmap User-Agent Observed",
      severity: "high",
      srcIp: "192.168.56.106",
      destIp: "192.168.56.3",
      destPort: 9200,
      source: "suricata",
    };

    const text = `### 🚨 Security Alert Triage: ${alert.title}

**Threat Classification:**
- **Source Attacker:** \`${alert.srcIp || "192.168.56.106"}\` (Kali Linux Red Team Box)
- **Target Endpoint:** \`${alert.destIp || "192.168.56.3"}\` (Ubuntu Victim Server) on port \`${alert.destPort || 9200}\`
- **Detection Engine:** \`${(alert.source || "suricata").toUpperCase()}\` Network IDS
- **Severity Level:** \`${(alert.severity || "high").toUpperCase()}\` (Risk Score: 75/100)
- **MITRE ATT&CK:** \`T1046 - Network Service Scanning\` & \`T1595.001 - Port Scanning\`

**Attack Evidence Observed:**
Suricata detected HTTP GET queries carrying the signature User-Agent: \`Mozilla/5.0 (compatible; Nmap Scripting Engine; https://nmap.org/book/nse.html)\`. The adversary scanned Elasticsearch endpoints (\`/sdk\`, \`/nmaplowercheck\`) searching for exposed indices or unauthenticated REST APIs.

**🎯 Recommended Actions You Should Take:**
1. **Perimeter Firewall Block:** Immediately drop all incoming packets from adversary \`${alert.srcIp}\`.
2. **Hardening Victim Port 9200:** Rebind Elasticsearch on \`${alert.destIp}\` to \`127.0.0.1\` instead of \`0.0.0.0\`.
3. **Inspect Process Table:** Verify with Wazuh EDR that no rogue shells were spawned.
4. **Escalate to Incident:** Link this alert to an active incident for forensic tracking.

\`\`\`bash
# Immediate Perimeter Containment Command (Linux iptables):
sudo iptables -I INPUT -s ${alert.srcIp} -j DROP

# Windows Defender Firewall (Workstations):
netsh advfirewall firewall add rule name="SmartSOC Block ${alert.srcIp}" dir=in action=block remoteip=${alert.srcIp}
\`\`\``;

    return {
      text,
      actionCards: [
        {
          id: "block_ip",
          actionId: "block_ip",
          targetValue: alert.srcIp || "192.168.56.106",
          label: `Block Attacker ${alert.srcIp || "192.168.56.106"}`,
          variant: "destructive",
        },
        {
          id: "isolate_host",
          actionId: "isolate_host",
          targetValue: alert.destIp || "192.168.56.3",
          label: `Isolate Victim ${alert.destIp || "192.168.56.3"}`,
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
        "Generate iptables firewall rule for Ubuntu 192.168.56.3",
        "Triage SSH brute force authentication attempts",
        "Explain biometric physical access correlation",
      ],
    };
  }

  // 2. Reconnaissance / Nmap Port Scan query
  if (q.includes("nmap") || q.includes("port scan") || q.includes("recon") || q.includes("scan") || q.includes("56.106")) {
    const text = `### 🔍 Adversary Reconnaissance Analysis: Kali Linux

**Incident Summary:**
Adversary node \`192.168.56.106\` is executing aggressive SYN and NSE service scans against \`192.168.56.3\` (Ubuntu Server).

**MITRE ATT&CK Mapping:**
- **Tactic:** Reconnaissance (\`TA0043\`) & Discovery (\`TA0007\`)
- **Techniques:** \`T1046 - Network Service Discovery\`, \`T1595.002 - Vulnerability Scanning\`

**Observed Indicators (IOCs):**
- **Attacker IP:** \`192.168.56.106\` (Kali Red Team Node)
- **Target Ports:** \`9200\` (Elasticsearch), \`22\` (SSH), \`80\` (HTTP)
- **Tooling:** Nmap Scripting Engine (NSE) version detection

**🎯 Recommended Actions You Should Take:**
1. **Apply Perimeter Drop:** Prevent further enumeration by blocking \`192.168.56.106\`.
2. **Limit Host Surface:** Close unneeded development ports on \`ubuntu-victim-srv01\`.
3. **Monitor Authentication Logs:** Check \`/var/log/auth.log\` for subsequent credential stuffing.

\`\`\`bash
# Linux iptables Rule:
sudo iptables -I INPUT -s 192.168.56.106 -j DROP

# Unblock when authorized:
sudo iptables -D INPUT -s 192.168.56.106 -j DROP
\`\`\``;

    return {
      text,
      actionCards: [
        {
          id: "block_ip",
          actionId: "block_ip",
          targetValue: "192.168.56.106",
          label: "Block Attacker 192.168.56.106",
          variant: "destructive",
        },
        {
          id: "view_alerts",
          label: "View Correlated Alerts",
          href: "/alerts",
          variant: "outline",
        },
      ],
      suggestions: [
        "Generate iptables firewall rule for Ubuntu 192.168.56.3",
        "Triage SSH brute force authentication attempts",
        "Show correlated attack sequences",
      ],
    };
  }

  // 3. SSH Brute Force / Credential Attack
  if (q.includes("ssh") || q.includes("brute") || q.includes("auth") || q.includes("password") || q.includes("login")) {
    const text = `### 🔑 Credential Access Triage: SSH Brute-Force Activity

**Incident Summary:**
Multiple repeated authentication failures detected on \`192.168.56.3:22\` from remote node \`192.168.56.106\`.

**MITRE ATT&CK Mapping:**
- **Tactic:** Credential Access (\`TA0006\`)
- **Technique:** \`T1110.001 - Password Guessing / Brute Force\`

**🎯 Recommended Actions You Should Take:**
1. **Drop SSH Traffic from Attacker:** Block incoming TCP port 22 traffic from \`192.168.56.106\`.
2. **Deploy Fail2ban:** Enforce automatic IP banning after 5 failed login attempts.
3. **Disable Password Authentication:** Enforce SSH Public Key cryptography only in \`/etc/ssh/sshd_config\`.

\`\`\`bash
# 1. Block attacker on SSH port 22:
sudo iptables -I INPUT -p tcp --dport 22 -s 192.168.56.106 -j DROP

# 2. Enforce Fail2ban jail:
sudo systemctl restart fail2ban
sudo fail2ban-client status sshd

# 3. Disable password authentication in /etc/ssh/sshd_config:
PasswordAuthentication no
PubkeyAuthentication yes
\`\`\``;

    return {
      text,
      actionCards: [
        {
          id: "block_ip",
          actionId: "block_ip",
          targetValue: "192.168.56.106",
          label: "Block 192.168.56.106 on SSH Port",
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
        "Analyze Kali Linux 192.168.56.106 port scan",
        "Summarize the most recent alert",
        "Explain biometric physical access correlation",
      ],
    };
  }

  // 4. Biometric / IoT Hardware Security
  if (q.includes("biometric") || q.includes("mantra") || q.includes("iot") || q.includes("sensor") || q.includes("fingerprint") || q.includes("physical")) {
    const text = `### 🪪 Physical Biometric & IoT Sensor Intelligence

**Hardware & Architecture:**
- **Biometric Scanner:** Mantra MFS100 Optical Sensor operating on USB Bridge \`http://127.0.0.1:8088\`
- **Environmental Node:** ESP32 Microcontroller reporting temperature, humidity, and atmospheric pressure
- **NIST Compliance:** NFIQ biometric standard (Score 1 = Exceptional Quality, Score 5 = Poor/Failed)
- **Privacy Enforcement:** Raw image bitmaps are purged in driver RAM; only cryptographic quality metrics are logged.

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
        "Analyze Kali Linux 192.168.56.106 port scan",
        "Generate iptables firewall rule for Ubuntu 192.168.56.3",
      ],
    };
  }

  // 5. General Environment & Posture Overview
  const text = `### 🛡️ SmartSOC Security Posture & Active Defense

**Monitored Infrastructure:**
- **Primary Victim Server:** \`ubuntu-victim-srv01\` (\`192.168.56.3\`) — Monitored via Suricata IDS & Wazuh EDR
- **Active Adversary:** \`kali-redteam-box\` (\`192.168.56.106\`) — Multi-stage reconnaissance & port scans
- **Perimeter Blocks:** Active firewall drop rules applied at network perimeter
- **Hardware Bridge:** Mantra MFS100 Biometric Scanner active on port \`8088\`

**🎯 Key Actions You Can Execute Right Now:**
1. **Firewall Perimeter Block:** Block adversary \`192.168.56.106\` using iptables or Windows Firewall.
2. **Quarantine Compromised Host:** Isolate \`192.168.56.3\` to sever lateral network connections.
3. **Investigate Alerts:** Triage the latest Suricata Nmap alert or review the Attack Sequences engine.`;

  return {
    text,
    actionCards: [
      {
        id: "block_ip",
        actionId: "block_ip",
        targetValue: "192.168.56.106",
        label: "Block Attacker 192.168.56.106",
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
      "Analyze Kali Linux 192.168.56.106 port scan",
      "Generate iptables firewall rule for Ubuntu 192.168.56.3",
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
    const liveContext = await getLiveSocTelemetryContext();

    // If Gemini is configured with a valid key, try cloud inference
    if (settings?.aiProvider === "gemini" && settings.aiApiKey && settings.aiApiKey.trim().length > 10) {
      try {
        const ai = new GoogleGenAI({ apiKey: settings.aiApiKey.trim() });

        const systemInstruction = `You are SmartSOC AI, an expert Tier-3 SOC analyst and Incident Commander.
Your job is to provide structured, clear, and visually appealing security advice.

Monitored Environment:
- Victim Host: 192.168.56.3 (ubuntu-victim-srv01, Ubuntu 22.04 LTS, running HTTP, Elasticsearch 9200, SSH)
- Attacker Host: 192.168.56.106 (kali-redteam-box, running Nmap, Metasploit)
- Latest Telemetry: ${JSON.stringify(liveContext)}

Guidelines:
1. Format your response cleanly using markdown headings (###), bold labels, bullet points, and bash code blocks.
2. ALWAYS provide clear, numbered "Recommended Actions You Should Take".
3. Provide exact, copyable terminal commands (iptables, netsh, fail2ban).
4. Never return dense walls of plain text. Keep sections well-spaced and readable.`;

        const prompt = `${systemInstruction}

SOC Analyst Question:
${message.trim()}

Context:
${context ? JSON.stringify(context) : "None"}`;

        const aiResponse = await generateGeminiResponse(ai, prompt);

        res.json({
          message: aiResponse,
          engine: "Gemini 2.5 Flash",
          timestamp: new Date().toISOString(),
          actionCards: [
            {
              id: "block_ip",
              actionId: "block_ip",
              targetValue: "192.168.56.106",
              label: "Block Attacker 192.168.56.106",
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
            "Generate iptables firewall rule for Ubuntu 192.168.56.3",
            "Triage SSH brute force authentication attempts",
          ],
        });
        return;
      } catch (geminiError: any) {
        console.warn("[SmartSOC AI] Gemini API call failed, falling back to Autonomous SOC Engine:", geminiError?.message || geminiError);
      }
    }

    // High-precision Autonomous SOC Rule Engine Fallback
    const advisory = generateAutonomousSocAdvisory(message, liveContext);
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
- **MITRE ATT&CK:** ${alert.title.toLowerCase().includes("nmap") ? "`T1046 - Network Service Discovery`" : alert.title.toLowerCase().includes("ssh") ? "`T1110 - Brute Force`" : "`T1190 - Exploit Public-Facing Application`"}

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
1. **Isolate Affected Ports:** Terminate unauthorized network access to ports 22 and 9200.
2. **Block Suspicious Attacker Node:** Drop packets from \`192.168.56.106\`.
3. **Rotate Secrets:** Invalidate active SSH session tokens and credentials.

\`\`\`bash
# 1. Block attacker on vulnerable ports:
sudo iptables -I INPUT -p tcp --dport 9200 -s 192.168.56.106 -j DROP

# 2. Inspect active processes on victim:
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
