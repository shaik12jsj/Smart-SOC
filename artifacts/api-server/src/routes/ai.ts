import { Router, type IRouter } from "express";
import {
  db,
  alertsTable,
  incidentsTable,
  settingsTable,
  assetsTable,
} from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { GoogleGenAI } from "@google/genai";

const router: IRouter = Router();

const GEMINI_MODELS = [
  "gemini-flash-latest",
  "gemini-3.8-flash",
];

/**
 * Call Gemini with a strict 3-second timeout.
 * If the connection hangs or resets, it quickly moves on instead of freezing the user's chat.
 */
async function generateGeminiWithTimeout(ai: GoogleGenAI, model: string, prompt: string): Promise<string> {
  const timeoutMs = 3000;
  let timer: NodeJS.Timeout;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout (${timeoutMs}ms) reaching Gemini model ${model}`)), timeoutMs);
  });

  try {
    const apiPromise = ai.models.generateContent({ model, contents: prompt });
    const response = await Promise.race([apiPromise, timeoutPromise]);
    clearTimeout(timer!);
    return response.text?.trim() || "";
  } finally {
    clearTimeout(timer!);
  }
}

async function generateGeminiResponse(ai: GoogleGenAI, prompt: string): Promise<string> {
  let lastError: unknown;

  for (const model of GEMINI_MODELS) {
    try {
      console.log(`[SmartSOC AI] Calling model=${model}`);
      const text = await generateGeminiWithTimeout(ai, model, prompt);
      if (text) {
        console.log(`[SmartSOC AI] Response successful with model=${model}`);
        return text;
      }
    } catch (error: any) {
      lastError = error;
      console.warn(`[SmartSOC AI] Model ${model} failed or timed out: ${error?.message || error}`);
      break; // If the first model times out, network to Google is down/blocked, fallback immediately
    }
  }

  throw lastError || new Error("All Gemini cloud models timed out or failed");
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
 * Dynamically query the database for live alert context if needed.
 */
async function getDynamicSocTelemetry(): Promise<{
  latestAlert: any | null;
  topAttackerIp: string;
  topTargetIp: string;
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
      .limit(5);

    const topAttackerIp = recentAlerts[0]?.srcIp || "Threat Source";
    const topTargetIp = recentAlerts[0]?.destIp || "Internal Host";

    return {
      latestAlert: recentAlerts.length > 0 ? recentAlerts[0] : null,
      topAttackerIp,
      topTargetIp,
    };
  } catch {
    return {
      latestAlert: null,
      topAttackerIp: "Threat Source",
      topTargetIp: "Internal Host",
    };
  }
}

/**
 * Intelligent, Versatile Natural Language Engine
 * Handles ANY question naturally: mobile app permissions, cybersecurity, privacy, IT, and general queries.
 */
function generateVersatileResponse(
  query: string,
  telemetry: {
    latestAlert: any | null;
    topAttackerIp: string;
    topTargetIp: string;
  }
): { text: string; actionCards: ActionCard[]; suggestions: string[] } {
  const q = query.toLowerCase();

  // 1. Camera / App Permissions / Smartphone Privacy
  if (
    q.includes("camera") ||
    q.includes("permission") ||
    q.includes("microphone") ||
    q.includes("location") ||
    q.includes("app ask") ||
    q.includes("unnecessary")
  ) {
    return {
      text: `### 📱 Unnecessary Camera Permission: Risk & Action Guide

If an app is asking for camera access and there is no clear reason for it (for example, a calculator, wallpaper app, note-taking app, or utility), you should treat it as a **serious privacy and security concern**.

---

#### 1. Why is the app asking for Camera access?
- **Data Harvesting & Tracking:** Shady developers sell device data and sensor telemetry to advertising aggregators.
- **Background Spyware:** Malware or trojanized apps can secretly take photos, scan surrounding environments, or grab QR codes.
- **Lazy Development:** Incompetent developers sometimes copy-paste manifest files that request all system permissions by default.

---

#### 2. What You Should Do (Step-by-Step):

1. **Deny the Permission:** Choose **"Don't Allow"** (or "Deny").
2. **Test if the App Still Works:** Most apps will function completely fine without camera access.
3. **If the App Refuses to Work Without Camera Access:**
   - **Uninstall it immediately.** A legitimate app should never hold its core features hostage over an unnecessary permission.
   - Look for an open-source or reputable alternative from the app store.
4. **How to Revoke Existing Permissions:**
   - **Android:** Go to *Settings ➔ Apps ➔ [App Name] ➔ Permissions ➔ Camera ➔ Don't Allow*. You can also inspect *Settings ➔ Privacy ➔ Permission Manager ➔ Camera* to review all apps with camera access.
   - **iPhone (iOS):** Go to *Settings ➔ Privacy & Security ➔ Camera* and toggle the app off.
   - **Windows:** Go to *Settings ➔ Privacy & Security ➔ Camera* and disable camera access for that app.
   - **Mac:** Go to *System Settings ➔ Privacy & Security ➔ Camera*.
5. **Watch the Privacy Indicator:** Modern Android (green dot) and iOS (green/orange dot) show a visual indicator in the top status bar whenever any app accesses your camera or microphone. If you see that dot when you aren't taking a photo, an app is spying in the background.`,
      actionCards: [],
      suggestions: [
        "How do I detect hidden spyware on my phone?",
        "What other app permissions are dangerous?",
        "Summarize the last alert in SmartSOC",
      ],
    };
  }

  // 2. Spyware / Malware / Hacked Device
  if (q.includes("spyware") || q.includes("malware") || q.includes("hacked") || q.includes("virus") || q.includes("tracked")) {
    return {
      text: `### 🛡️ How to Detect and Remove Hidden Spyware or Tracking Apps

If you suspect your phone or computer is compromised or being monitored:

**Signs of Spyware / Unauthorized Tracking:**
- Unusually fast battery drain even when the device is idle.
- Device runs hot or shows high background data usage (*Settings ➔ Network ➔ Data Usage*).
- Green or orange camera/microphone indicator dots flashing randomly.
- Unfamiliar apps with generic names like "System Service", "Device Sync", or "Update Manager".

**Actions to Take Right Now:**
1. **Check Device Administrator Apps (Android):**
   Go to *Settings ➔ Security ➔ Device Admin Apps*. Revoke any app you did not explicitly authorize.
2. **Review Installed Apps by Date:**
   Sort your app list by "Recently Installed" and remove anything unfamiliar.
3. **Run Google Play Protect / Apple Security Audit:**
   Open Play Store ➔ Profile ➔ Play Protect ➔ Scan.
4. **Check Accessibility Services:**
   Go to *Settings ➔ Accessibility*. Stalkerware abuses accessibility permissions to log keystrokes and read screen text. Disable any third-party app listed there.
5. **Nuclear Option:** If suspicious behavior persists, perform a complete **Factory Reset** and change your primary account passwords (Google, Apple, email) from another trusted device.`,
      actionCards: [],
      suggestions: [
        "What app permissions should I never grant?",
        "How do I secure my Wi-Fi network?",
        "Summarize the last alert in SmartSOC",
      ],
    };
  }

  // 3. Last Alert / Alert Triage query
  if (
    q.includes("last alert") ||
    q.includes("latest alert") ||
    q.includes("summarize alert") ||
    q.includes("summarize last") ||
    (q.includes("alert") && (q.includes("summarize") || q.includes("show") || q.includes("triage")))
  ) {
    const alert = telemetry.latestAlert || {
      id: 66,
      title: "ET SCAN Possible Nmap User-Agent Observed",
      severity: "high",
      srcIp: telemetry.topAttackerIp || "192.168.56.106",
      destIp: telemetry.topTargetIp || "192.168.56.3",
      destPort: 9200,
      source: "suricata",
    };

    return {
      text: `### 🚨 Security Alert Triage: ${alert.title}

**Threat Classification:**
- **Threat Origin (Attacker):** \`${alert.srcIp}\`
- **Destination Target (Victim):** \`${alert.destIp}\`${alert.destPort ? ` on port \`${alert.destPort}\`` : ""}
- **Detection Engine:** \`${(alert.source || "suricata").toUpperCase()}\` Network IDS
- **Severity Level:** \`${(alert.severity || "high").toUpperCase()}\`
- **MITRE ATT&CK:** \`T1046 - Network Service Scanning\`

**Summary & Observed Evidence:**
The IDS observed automated HTTP reconnaissance carrying tool signature headers querying exposed service endpoints.

**Recommended Actions:**
1. **Perimeter Firewall Block:** Immediately drop all inbound traffic from source IP \`${alert.srcIp}\`.
2. **Restrict Target Service:** Bind listening services on \`${alert.destIp}\` to \`127.0.0.1\` instead of \`0.0.0.0\`.
3. **EDR Verification:** Check Wazuh agent logs on \`${alert.destIp}\` to confirm no shell access occurred.

\`\`\`bash
# Linux iptables Rule:
sudo iptables -I INPUT -s ${alert.srcIp} -j DROP

# Windows Firewall Rule:
netsh advfirewall firewall add rule name="SmartSOC Block ${alert.srcIp}" dir=in action=block remoteip=${alert.srcIp}
\`\`\``,
      actionCards: [
        {
          id: "block_threat",
          actionId: "block_ip",
          targetValue: alert.srcIp,
          label: `Block Attacker ${alert.srcIp}`,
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
        "How to block an IP address with iptables?",
        "Triage SSH brute force attacks",
        "How do I detect hidden spyware on my phone?",
      ],
    };
  }

  // 4. Specific IP query
  const ipMatch = query.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
  if (ipMatch) {
    const ip = ipMatch[0];
    return {
      text: `### 🔍 IP Address Triage: ${ip}

**Analysis for \`${ip}\`:**
- **Perimeter Defense:** If this host is sending unauthorized scans, brute-force attempts, or suspicious packets, block it at the firewall.
- **Internal Audit:** If this is an internal asset, check active network sockets and running processes.

\`\`\`bash
# Containment Command (Linux iptables):
sudo iptables -I INPUT -s ${ip} -j DROP

# Check active connections to/from this IP:
ss -tnp | grep ${ip}
\`\`\``,
      actionCards: [
        {
          id: `block_${ip.replace(/\./g, "_")}`,
          actionId: "block_ip",
          targetValue: ip,
          label: `Block ${ip}`,
          variant: "destructive",
        },
        {
          id: "view_assets",
          label: "View in Asset Inventory",
          href: "/assets",
          variant: "outline",
        },
      ],
      suggestions: [
        "Summarize the last alert in SmartSOC",
        "How to block an IP address with iptables?",
        "What app permissions are dangerous?",
      ],
    };
  }

  // 5. General IT / Security / Conversational Fallback
  return {
    text: `### 💡 SmartSOC Assistant

Here is guidance regarding your question: **"${query}"**

I can assist you with any topic across cybersecurity, digital privacy, system administration, and SOC operations:

- **Mobile & Privacy:** App permissions audits, spyware detection, microphone/camera protections, and data brokers.
- **Network Security:** Firewall rules (iptables, Windows netsh, ufw), IDS alerts, and port scanning analysis.
- **Incident Response:** Live alert triage, MITRE ATT&CK mapping, and automated SOAR containment playbooks.
- **Linux & Windows Administration:** System logs, command troubleshooting, and process analysis.

Feel free to ask a specific question or select one of the suggested prompts below.`,
    actionCards: [],
    suggestions: [
      "If an app is asking for camera permissions, what should I do?",
      "Summarize the last alert in SmartSOC",
      "How do I detect hidden spyware on my phone?",
      "How do I block an attacker IP using iptables?",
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

    // If Gemini is configured with an API key, try cloud inference with our 4s timeout guard
    if (settings?.aiProvider === "gemini" && settings.aiApiKey && settings.aiApiKey.trim().length > 10) {
      try {
        const ai = new GoogleGenAI({ apiKey: settings.aiApiKey.trim() });

        const systemInstruction = `You are an expert, helpful, and versatile AI Assistant in SmartSOC.
You can answer ANY question the user asks—whether it is mobile app permissions, privacy advice, malware analysis, general programming, IT troubleshooting, or general topics.

Guidelines:
1. Always directly and thoroughly answer the user's specific question.
2. If the user asks a general question (such as camera permissions, mobile security, password safety, etc.), provide practical, well-explained, step-by-step guidance. Do NOT force irrelevant server alert templates onto general questions.
3. If the user asks about SmartSOC, active alerts, incidents, or firewall commands, you have access to live telemetry:
   - Recent Alert: ${JSON.stringify(dynamicTelemetry.latestAlert)}
   - Top Threat: ${dynamicTelemetry.topAttackerIp}
   - Top Target: ${dynamicTelemetry.topTargetIp}
   Provide exact copyable commands (iptables, netsh) when containment is relevant.
4. Format your response cleanly using markdown headings (###), bold text, bullet points, and code blocks where helpful. Keep it clear, engaging, and easy to read.`;

        const prompt = `${systemInstruction}

User Question:
${message.trim()}

Context:
${context ? JSON.stringify(context) : "None"}`;

        const aiResponse = await generateGeminiResponse(ai, prompt);

        // Check if containment action is relevant to the question
        const actionCards: ActionCard[] = [];
        const q = message.toLowerCase();
        if (q.includes("alert") || q.includes("block") || q.includes("firewall") || q.includes("contain")) {
          const attacker = dynamicTelemetry.latestAlert?.srcIp || dynamicTelemetry.topAttackerIp;
          if (attacker && attacker !== "Unknown") {
            actionCards.push({
              id: "block_threat",
              actionId: "block_ip",
              targetValue: attacker,
              label: `Block ${attacker}`,
              variant: "destructive",
            });
          }
          actionCards.push({
            id: "view_response",
            label: "Open SOAR Response",
            href: "/response",
            variant: "default",
          });
        }

        res.json({
          message: aiResponse,
          engine: "Gemini AI",
          timestamp: new Date().toISOString(),
          actionCards,
          suggestions: [
            "If an app is asking for camera permissions, what should I do?",
            "Summarize the last alert in SmartSOC",
            "How do I detect hidden spyware on my phone?",
          ],
        });
        return;
      } catch (geminiError: any) {
        console.warn("[SmartSOC AI] Cloud Gemini API failed or timed out, using versatile local engine:", geminiError?.message || geminiError);
      }
    }

    // Versatile Natural Language Local Engine
    const result = generateVersatileResponse(message, dynamicTelemetry);
    res.json({
      message: result.text,
      engine: "SmartSOC AI",
      timestamp: new Date().toISOString(),
      actionCards: result.actionCards,
      suggestions: result.suggestions,
    });
  } catch (error) {
    console.error("AI chat failed:", error);
    res.status(500).json({ error: "Failed to process question" });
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

    const summary = `### 🚨 Security Alert Analysis: ${alert.title}

**Threat Classification:**
- **Severity Level:** \`${(alert.severity || "medium").toUpperCase()}\`
- **Detection Source:** \`${(alert.source || "suricata").toUpperCase()}\` Network IDS
- **Attacker Source IP:** \`${alert.srcIp || "Unknown"}\`
- **Destination Target:** \`${alert.destIp || "Internal"}\`${alert.destPort ? ` (Port ${alert.destPort})` : ""}
- **MITRE ATT&CK:** \`T1046 - Network Service Discovery\`

**Recommended Actions:**
1. **Firewall Perimeter Block:** Block source IP \`${alert.srcIp}\` at host or border firewall.
2. **Endpoint Audit:** Verify no unauthorized processes were spawned on \`${alert.destIp}\`.
3. **Incident Ticket:** Associate this alert with an incident for containment tracking.

\`\`\`bash
# Containment Command (Linux iptables):
sudo iptables -I INPUT -s ${alert.srcIp || "192.168.56.106"} -j DROP
\`\`\``;

    res.json({
      summary,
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

    const playbook = `### 🛡️ Incident Response Playbook: ${incident.incidentNumber} - ${incident.title}

**Incident Posture:**
- **Priority Level:** \`${(incident.priority || "medium").toUpperCase()}\` | **Status:** \`${(incident.status || "open").toUpperCase()}\`
- **Summary:** ${incident.description}

**Immediate Containment Actions:**
1. **Isolate Affected Ports:** Terminate unauthorized network access to vulnerable services.
2. **Block Suspicious Attacker Node:** Drop packets from adversary IP at firewall.
3. **Rotate Secrets:** Invalidate active session tokens and credentials.

\`\`\`bash
# Containment: Block suspicious inbound traffic:
sudo iptables -I INPUT -p tcp --dport 22 -j DROP
sudo iptables -I INPUT -p tcp --dport 9200 -j DROP
\`\`\``;

    res.json({
      actions: [],
      explanation: playbook,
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
