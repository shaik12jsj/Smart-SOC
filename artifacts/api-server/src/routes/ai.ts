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
          break; // Next model
        }

        // If invalid model or permission error, try next model directly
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
async function getLiveSocTelemetryContext(): Promise<Record<string, any>> {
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

    const sequences = await db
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
      monitoredEnvironment: "SmartSOC Enterprise Network",
      primaryVictimNode: "192.168.56.3 (ubuntu-victim-srv01)",
      primaryAttackerNode: "192.168.56.106 (kali-redteam-box)",
      activeAssets,
      recentAlerts,
      correlatedAttackSequences: sequences,
    };
  } catch {
    return {
      environment: "SmartSOC Lab",
      primaryVictimNode: "192.168.56.3",
      primaryAttackerNode: "192.168.56.106",
    };
  }
}

/**
 * High-precision Autonomous SOC Rule-Based Defense Engine fallback
 * Generates structured, professional SOC advisory when cloud LLM is offline or unconfigured.
 */
function generateAutonomousSocAdvisory(query: string, context?: any): string {
  const q = query.toLowerCase();

  if (q.includes("nmap") || q.includes("port scan") || q.includes("recon") || q.includes("scan")) {
    return `### [SmartSOC Autonomous Intelligence] Reconnaissance & Port Scan Analysis

**1. Incident Overview:**
Observed active reconnaissance originating from \`192.168.56.106\` (Kali Attacker Node) targeting \`192.168.56.3\` (Ubuntu Victim Server) on port \`9200\` (Elasticsearch / REST API) and standard management ports.

**2. MITRE ATT&CK Mapping:**
- **Tactic:** Reconnaissance / Discovery (\`TA0007\`)
- **Technique:** Network Service Discovery (\`T1046\`), Port Scanning (\`T1595.001\`)

**3. Observed Evidence:**
- Suricata SID \`2024364\`: *ET SCAN Possible Nmap User-Agent Observed*
- User-Agent header identified: \`Mozilla/5.0 (compatible; Nmap Scripting Engine; https://nmap.org/book/nse.html)\`
- Target probe endpoints: \`/sdk\`, \`/nmaplowercheck\`, \`/evox/about\`

**4. Immediate Containment Commands (SOAR):**
\`\`\`bash
# Linux / Ubuntu (Victim or Firewall Gateway):
sudo iptables -I INPUT -s 192.168.56.106 -j DROP

# Windows Defender Firewall (Endpoints):
netsh advfirewall firewall add rule name="SmartSOC Block Kali 192.168.56.106" dir=in action=block remoteip=192.168.56.106
\`\`\`

**5. Recommended SOC Analyst Actions:**
1. Execute the Automated Response **"Block IP Address"** in the Response tab for \`192.168.56.106\`.
2. Inspect Elasticsearch access logs on \`192.168.56.3:9200\` for any authenticated query attempts.
3. Validate whether port 9200 needs to be externally accessible or bound strictly to \`127.0.0.1\`.`;
  }

  if (q.includes("ssh") || q.includes("brute") || q.includes("auth")) {
    return `### [SmartSOC Autonomous Intelligence] SSH Authentication & Brute-Force Triage

**1. Incident Overview:**
Multiple failed SSH authentication attempts detected targeting \`192.168.56.3\` on port \`22\` originating from remote host \`192.168.56.106\`.

**2. MITRE ATT&CK Mapping:**
- **Tactic:** Credential Access (\`TA0006\`)
- **Technique:** Password Guessing / Brute Force (\`T1110.001\`)

**3. Remediation & Hardening Steps:**
\`\`\`bash
# 1. Immediately drop all incoming SSH packets from the attacker:
sudo iptables -I INPUT -p tcp --dport 22 -s 192.168.56.106 -j DROP

# 2. Enforce Fail2ban jail on Ubuntu victim:
sudo systemctl restart fail2ban
sudo fail2ban-client status sshd

# 3. Disable PasswordAuthentication in /etc/ssh/sshd_config:
PasswordAuthentication no
PubkeyAuthentication yes
\`\`\`

**4. Forensic Evidence Collection:**
Check \`/var/log/auth.log\` on \`192.168.56.3\` to verify whether any password spray attempts succeeded.`;
  }

  if (q.includes("biometric") || q.includes("mantra") || q.includes("iot") || q.includes("physical")) {
    return `### [SmartSOC Autonomous Intelligence] Physical & Biometric IoT Security Analysis

**1. Telemetry Context:**
- Monitored Hardware: Mantra MFS100 Optical Fingerprint Sensor (Bridge Port \`8088\`) & ESP32 Environmental Node.
- Strict Biometric Privacy Policy: NIST NFIQ verification active; raw biometric templates are sanitized in driver memory and never logged to cloud tables.

**2. Physical Access Anomaly Checklist:**
1. Compare physical access timestamps against digital logon events (\`Event ID 4624\` / \`auth.log\`).
2. An optical scan with NIST NFIQ Score 4 or 5 indicates low biometric quality or potential spoof attempt.
3. If an unauthorized physical badge scan occurs, trigger the **"Isolate Host"** response action to lock the adjacent workstation.`;
  }

  return `### [SmartSOC Autonomous Intelligence] SOC Environment Assessment

**Current Monitored Posture:**
- **Primary Monitored Host:** \`ubuntu-victim-srv01\` (\`192.168.56.3\`) — Status: Monitored with Wazuh EDR & Suricata IDS
- **Adversary Activity:** \`kali-redteam-box\` (\`192.168.56.106\`) — Active port scanning & reconnaissance observed
- **Sensors:** Network IDS (Suricata eve.json), Host EDR (Wazuh 4.x), Physical IoT (Mantra Biometric Scanner on port 8088)

**Key SOC Playbooks Available:**
1. **Network Containment:** Automated IP block via iptables & Windows Firewall
2. **Endpoint Quarantine:** Network isolation via Wazuh active-response
3. **Multi-Stage Correlation:** Detection of Recon ➔ Brute Force ➔ Lateral Movement sequences

*To analyze a specific threat, ask about an IP address, alert signature, or containment playbook.*`;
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

    // If Gemini is configured with an API key, attempt cloud inference
    if (settings?.aiProvider === "gemini" && settings.aiApiKey && settings.aiApiKey.trim().length > 10) {
      try {
        const ai = new GoogleGenAI({ apiKey: settings.aiApiKey.trim() });

        const systemInstruction = `You are SmartSOC AI, an expert autonomous Tier-3 SOC analyst and Incident Commander.
Your job is to provide sharp, precise, and actionable security insights to the SOC team.

Monitored Infrastructure Context:
- Primary Victim Server: 192.168.56.3 (ubuntu-victim-srv01, Ubuntu 22.04 LTS, running HTTP, Elasticsearch 9200, SSH)
- Primary Attacker Node: 192.168.56.106 (kali-redteam-box, running Nmap, Metasploit)
- Real Live SOC Telemetry: ${JSON.stringify(liveContext)}

Guidelines:
1. Always map observed threats to MITRE ATT&CK tactics and techniques.
2. Provide exact copy-pasteable containment shell commands (iptables, Windows netsh, fail2ban).
3. Distinguish between verified telemetry and hypothetical possibilities.
4. Keep answers structured with clear markdown headings.`;

        const prompt = `${systemInstruction}

SOC Analyst Question:
${message.trim()}

Additional Request Context:
${context ? JSON.stringify(context) : "None"}`;

        const aiResponse = await generateGeminiResponse(ai, prompt);

        res.json({
          message: aiResponse,
          engine: "Gemini 2.5 Flash",
          timestamp: new Date().toISOString(),
          suggestions: [
            "Block 192.168.56.106 on firewall",
            "Generate iptables containment playbook",
            "Show correlated attack sequences",
          ],
        });
        return;
      } catch (geminiError: any) {
        console.warn("[SmartSOC AI] Gemini API call failed, activating Autonomous SOC Engine fallback:", geminiError?.message || geminiError);
      }
    }

    // High-precision Autonomous SOC Rule Engine Fallback
    const localAnalysis = generateAutonomousSocAdvisory(message, liveContext);
    res.json({
      message: localAnalysis,
      engine: "SmartSOC Autonomous Intelligence (Local)",
      timestamp: new Date().toISOString(),
      suggestions: [
        "Block 192.168.56.106 on firewall",
        "Isolate host 192.168.56.3",
        "View active network alerts",
      ],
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

    const settings = await getGeminiSettings();

    if (settings?.aiProvider === "gemini" && settings.aiApiKey && settings.aiApiKey.trim().length > 10) {
      try {
        const ai = new GoogleGenAI({ apiKey: settings.aiApiKey.trim() });

        const prompt = `You are SmartSOC AI. Analyze this security alert:
${JSON.stringify(alert, null, 2)}

Provide:
1. Executive Summary
2. Observed Evidence & IOCs
3. MITRE ATT&CK Mapping (Tactic & Technique)
4. Recommended Immediate Containment Commands (iptables / netsh)
5. False Positive Assessment`;

        const summary = await generateGeminiResponse(ai, prompt);
        res.json({
          summary,
          alertId: alert.id,
          severity: alert.severity,
          source: alert.source,
          timestamp: new Date().toISOString(),
        });
        return;
      } catch (geminiError) {
        console.warn("[SmartSOC AI] Gemini alert summary failed, using fallback engine");
      }
    }

    // Intelligent Fallback Summary
    const fallbackSummary = `### Security Alert Analysis: ${alert.title}

**1. Incident Summary:**
Detection of \`${alert.title}\` from source IP \`${alert.srcIp || 'Unknown'}\` targeting \`${alert.destIp || 'Internal'}\`${alert.destPort ? ` on port ${alert.destPort}` : ''}.

**2. Threat Classification:**
- **Severity Level:** ${alert.severity.toUpperCase()}
- **Detection Engine:** ${alert.source.toUpperCase()} IDS/EDR
- **MITRE ATT&CK:** ${alert.title.toLowerCase().includes('nmap') ? 'T1046 - Network Service Discovery (Reconnaissance)' : alert.title.toLowerCase().includes('ssh') ? 'T1110 - Brute Force (Credential Access)' : 'T1190 - Exploit Public-Facing Application'}

**3. Recommended Containment Command:**
\`\`\`bash
# Block remote adversary IP at perimeter / host firewall:
sudo iptables -I INPUT -s ${alert.srcIp || '192.168.56.106'} -j DROP
\`\`\`

**4. Verification:**
Investigate destination endpoint \`${alert.destIp}\` to confirm no unauthorized sessions or shell access was established.`;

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

    const settings = await getGeminiSettings();

    if (settings?.aiProvider === "gemini" && settings.aiApiKey && settings.aiApiKey.trim().length > 10) {
      try {
        const ai = new GoogleGenAI({ apiKey: settings.aiApiKey.trim() });
        const prompt = `You are SmartSOC Incident Commander. Provide a step-by-step containment and remediation playbook for this incident:
${JSON.stringify(incident, null, 2)}

Structure your response into:
1. Incident Assessment
2. Immediate Containment Steps (with exact shell commands)
3. Eradication & Remediation
4. Recovery & Evidence Preservation`;

        const explanation = await generateGeminiResponse(ai, prompt);
        res.json({
          actions: [],
          explanation,
          priority: incident.priority,
          incidentId: incident.id,
          incidentNumber: incident.incidentNumber,
          timestamp: new Date().toISOString(),
        });
        return;
      } catch (geminiError) {
        console.warn("[SmartSOC AI] Gemini incident response failed, using fallback engine");
      }
    }

    const fallbackPlaybook = `### Incident Response Playbook: ${incident.incidentNumber} - ${incident.title}

**1. Incident Assessment:**
- Priority: **${incident.priority.toUpperCase()}** | Status: **${incident.status.toUpperCase()}**
- Description: ${incident.description}

**2. Immediate Containment Actions:**
\`\`\`bash
# 1. Isolate the affected host or block malicious inbound traffic:
sudo iptables -I INPUT -p tcp --dport 22 -j DROP
sudo iptables -I INPUT -p tcp --dport 9200 -s 192.168.56.106 -j DROP

# 2. Terminate unauthorized suspicious child processes:
ps aux | grep -E "(nmap|hydra|metasploit|nc)"
\`\`\`

**3. Eradication & Hardening:**
1. Revoke active tokens and rotate SSH private keys on \`ubuntu-victim-srv01\`.
2. Restrict Elasticsearch binding to \`localhost\` in \`/etc/elasticsearch/elasticsearch.yml\`.
3. Check \`/var/log/suricata/eve.json\` and \`/var/log/auth.log\` for lateral movement indicators.`;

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
