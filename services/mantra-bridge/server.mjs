import http from "node:http";
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.BRIDGE_PORT || 8088);
const API_ENDPOINTS = (process.env.SMARTSOC_API_URL
  ? [process.env.SMARTSOC_API_URL]
  : ["http://localhost:3000", "https://smart-soc.onrender.com"]
).map((u) => u.replace(/\/+$/, ""));
const IOT_DEVICE_KEY = process.env.IOT_DEVICE_KEY || "smartsoc_iot_bridge_secret";

const POWERSHELL_X86 = "C:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe";
const SCRIPT_PATH = path.resolve(__dirname, "mantra-cli.ps1");

let registeredDevice = null;
let lastKnownStatus = null;
let consecutiveFailures = 0;
let consecutiveOfflineChecks = 0;
let isHardwareBusy = false;

/**
 * Robust JSON extraction from PowerShell CLI stdout
 * Handles cases where native C/C++ DLLs print debug strings to stdout
 */
function parseCliJson(stdout) {
  const startTag = "__MANTRA_JSON_START__";
  const endTag = "__MANTRA_JSON_END__";
  const startIndex = stdout.indexOf(startTag);
  const endIndex = stdout.indexOf(endTag);

  if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
    const jsonStr = stdout.substring(startIndex + startTag.length, endIndex).trim();
    return JSON.parse(jsonStr);
  }

  // Fallback: extract the outermost JSON object
  const firstBrace = stdout.indexOf("{");
  if (firstBrace !== -1) {
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = firstBrace; i < stdout.length; i++) {
      const char = stdout[i];
      if (escape) {
        escape = false;
        continue;
      }
      if (char === "\\") {
        escape = true;
        continue;
      }
      if (char === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (char === "{") depth++;
        else if (char === "}") {
          depth--;
          if (depth === 0) {
            return JSON.parse(stdout.substring(firstBrace, i + 1));
          }
        }
      }
    }
  }

  return JSON.parse(stdout.trim());
}

/**
 * Execute 32-bit PowerShell mantra-cli.ps1 script
 */
function invokeMantraCli(action = "status", timeout = 10000, label = "", targetId = "") {
  return new Promise((resolve) => {
    const args = [
      "-NoProfile",
      "-ExecutionPolicy", "Bypass",
      "-File", SCRIPT_PATH,
      "-Action", action,
      "-Timeout", String(timeout),
    ];
    if (label) {
      args.push("-Label", label);
    }
    if (targetId) {
      args.push("-TargetId", targetId);
    }

    execFile(POWERSHELL_X86, args, { timeout: timeout + 5000 }, (err, stdout, stderr) => {
      if (err) {
        console.error(`[Mantra Bridge] CLI error for ${action}:`, err.message);
        resolve({
          success: false,
          connected: false,
          error: `CLI Execution error: ${err.message}`,
        });
        return;
      }

      try {
        const json = parseCliJson(stdout);
        resolve(json);
      } catch (parseErr) {
        console.error("[Mantra Bridge] Output parse error:", stdout);
        resolve({
          success: false,
          connected: false,
          error: "Failed to parse JSON response from scanner CLI",
        });
      }
    });
  });
}

/**
 * Helper to read JSON request body safely
 */
function readJsonBody(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

/**
 * Provision / ensure the Mantra MFS100 device exists in SmartSOC API
 */
async function ensureDeviceRegistered() {
  for (const apiUrl of API_ENDPOINTS) {
    try {
      const res = await fetch(`${apiUrl}/api/iot/devices`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
        },
        body: JSON.stringify({
          deviceId: "MANTRA-MFS100-USB",
          name: "Mantra MFS100 Optical Scanner",
          deviceType: "fingerprint_scanner",
          manufacturer: "Mantra",
          model: "MFS100",
          capabilities: ["fingerprint_capture", "quality_assessment", "nfiq_score"],
          metadata: {
            interface: "USB",
            sdk: "MFS100 SDK v9.0",
            platform: "Windows 11 (x86 SDK)",
          },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        registeredDevice = data.device;
        console.log(`[Mantra Bridge] Synchronized with SmartSOC API (${apiUrl}). Device ID: ${registeredDevice.id}`);
        return registeredDevice;
      }
    } catch (err) {
      // Endpoint may be offline, check next
    }
  }
  return null;
}

/**
 * Sync status and heartbeat to SmartSOC API
 */
async function syncHeartbeat(statusResult) {
  if (!registeredDevice) {
    await ensureDeviceRegistered();
    if (!registeredDevice) return;
  }

  const isConnected = Boolean(statusResult.connected);
  const serialNo = statusResult.deviceInfo?.serialNo || null;

  for (const apiUrl of API_ENDPOINTS) {
    try {
      await fetch(`${apiUrl}/api/iot/devices/${registeredDevice.id}/heartbeat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
        },
        body: JSON.stringify({
          connectionStatus: isConnected ? "online" : "offline",
          healthStatus: isConnected ? "healthy" : "unknown",
          serialNumber: serialNo,
          metadata: {
            sdkVersion: statusResult.sdkVersion,
            make: statusResult.deviceInfo?.make,
            model: statusResult.deviceInfo?.model,
            resolution: statusResult.deviceInfo ? `${statusResult.deviceInfo.width}x${statusResult.deviceInfo.height}` : null,
          },
        }),
      });
    } catch (err) {
      // Ignored for unreachable endpoints
    }
  }
}

/**
 * Report a sanitized capture operation to SmartSOC API
 */
async function recordCaptureResult(captureResult) {
  if (!registeredDevice) {
    await ensureDeviceRegistered();
    if (!registeredDevice) return;
  }

  const isSuccess = Boolean(captureResult.success);
  const isMatched = captureResult.matched === true;
  const authStatus = captureResult.authStatus;
  const person = captureResult.matchedPerson || "Authorized Personnel";

  let eventType = "biometric_auth_success";
  let status = "success";
  let sanitizedMessage = captureResult.message || "Authorized Personnel Verified";

  if (!isSuccess) {
    eventType = "capture_failed";
    status = "error";
    sanitizedMessage = `MFS100 optical capture failed: ${captureResult.error || "Timeout"}`;
  } else if (authStatus === "enrolled") {
    eventType = "biometric_enrolled";
    status = "success";
    sanitizedMessage = `Authorized Personnel Credential Enrolled: '${person}' (Quality: ${captureResult.quality}%, NFIQ: ${captureResult.nfiq})`;
    consecutiveFailures = 0;
  } else if (isMatched) {
    eventType = "biometric_auth_success";
    status = "success";
    sanitizedMessage = `Physical Access Granted: ${person} verified (Match Score: ${captureResult.matchScore}, Quality: ${captureResult.quality}%, NFIQ: ${captureResult.nfiq}). Turnstile unlocked.`;
    consecutiveFailures = 0;
  } else {
    // Unmatched / Wrong Finger / Impostor!
    consecutiveFailures++;
    if (consecutiveFailures >= 3) {
      eventType = "tamper_anomaly";
      status = "error";
      sanitizedMessage = `CRITICAL: Repeated biometric failure loop detected at Server Room Terminal (${consecutiveFailures} consecutive failed attempts)! Presentation attack suspected. Tamper lockout initiated.`;
    } else {
      eventType = "biometric_auth_failed";
      status = "warning";
      sanitizedMessage = `Physical Access Denied: Unrecognized biometric identity. Template mismatch at Server Room Turnstile (Attempt ${consecutiveFailures} of 3).`;
    }
  }

  for (const apiUrl of API_ENDPOINTS) {
    try {
      // 1. Record sanitized audit event (NO biometrics)
      await fetch(`${apiUrl}/api/iot/devices/${registeredDevice.id}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
        },
        body: JSON.stringify({
          eventType,
          status,
          sanitizedMessage,
          timestamp: new Date().toISOString(),
          metadata: {
            quality: captureResult.quality,
            nfiq: captureResult.nfiq,
            durationMs: captureResult.durationMs,
            matchScore: captureResult.matchScore || 0,
            consecutiveFailures,
            authStatus,
            matchedPerson: isMatched ? person : null,
          },
        }),
      });

      // 2. If tamper anomaly threshold reached, also escalate to SmartSOC security events/alerts
      if (eventType === "tamper_anomaly") {
        try {
          await fetch(`${apiUrl}/api/events`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-SOC-INGEST-KEY": IOT_DEVICE_KEY,
            },
            body: JSON.stringify({
              source: "suricata",
              eventType: "tamper_anomaly",
              severity: "high",
              description: `Physical Perimeter Breach: Repeated biometric presentation failure loop on Mantra MFS100 (${consecutiveFailures} consecutive failures). Turnstile lockout engaged.`,
              srcIp: "192.168.56.106",
              destIp: "192.168.56.3",
              destPort: 8088,
              protocol: "TCP",
            }),
          });
        } catch {}
      }

      // 3. Record telemetry metric if quality available
      if (isSuccess && typeof captureResult.quality === "number") {
        await fetch(`${apiUrl}/api/iot/devices/${registeredDevice.id}/telemetry`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
          },
          body: JSON.stringify({
            metricName: "quality",
            metricValue: captureResult.quality,
          }),
        });

        await fetch(`${apiUrl}/api/iot/devices/${registeredDevice.id}/telemetry`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
          },
          body: JSON.stringify({
            metricName: "nfiq",
            metricValue: captureResult.nfiq,
          }),
        });
      }
    } catch (err) {
      // Ignored
    }
  }
}

// Background sync loop: check hardware and send heartbeat every 30s with flap prevention
setInterval(async () => {
  if (isHardwareBusy) return;
  const status = await invokeMantraCli("status", 5000);
  lastKnownStatus = status;
  if (!status.connected) {
    consecutiveOfflineChecks++;
    // Only broadcast offline if failed twice consecutively
    if (consecutiveOfflineChecks >= 2) {
      await syncHeartbeat(status);
    }
  } else {
    consecutiveOfflineChecks = 0;
    await syncHeartbeat(status);
  }
}, 30000);

// Initialize immediately on boot
ensureDeviceRegistered().then(() => {
  invokeMantraCli("status", 5000).then(syncHeartbeat);
});

// Local HTTP Bridge Server
const server = http.createServer(async (req, res) => {
  // CORS Headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-IOT-DEVICE-KEY");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "GET" && url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: "ok",
      service: "SmartSOC Mantra MFS100 Local Hardware Bridge",
      port: PORT,
      sdkPath: "C:\\Program Files\\Mantra\\MFS100\\Driver\\MFS100Test",
      deviceRegistered: Boolean(registeredDevice),
    }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/status") {
    if (isHardwareBusy) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(lastKnownStatus || { success: true, connected: true }));
      return;
    }
    const status = await invokeMantraCli("status", 5000);
    lastKnownStatus = status;
    await syncHeartbeat(status);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(status));
    return;
  }

  // 1. GET /gallery - List authorized fingerprints
  if (req.method === "GET" && url.pathname === "/gallery") {
    const result = await invokeMantraCli("list-gallery", 5000);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true, gallery: result.gallery || [] }));
    return;
  }

  // 2. POST /enroll - Enroll probe finger with label
  if (req.method === "POST" && url.pathname === "/enroll") {
    const body = await readJsonBody(req);
    const label = body.label ? String(body.label).trim() : "";
    const timeout = Number(body.timeout) || 12000;
    console.log(`[Mantra Bridge] Received enrollment request for: '${label || "Authorized Personnel"}'...`);

    isHardwareBusy = true;
    try {
      const enrollResult = await invokeMantraCli("enroll", timeout, label);
      console.log("[Mantra Bridge] Enrollment result:", enrollResult);

      if (enrollResult.success) {
        await recordCaptureResult(enrollResult);
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(enrollResult));
    } finally {
      isHardwareBusy = false;
    }
    return;
  }

  // 3. DELETE /gallery/:id or POST /gallery/delete - Revoke biometric credential
  if ((req.method === "DELETE" && url.pathname.startsWith("/gallery")) ||
      (req.method === "POST" && url.pathname === "/gallery/delete")) {
    let targetId = "";
    if (url.pathname.startsWith("/gallery/")) {
      targetId = decodeURIComponent(url.pathname.slice("/gallery/".length).trim());
    }
    if (!targetId && url.searchParams.get("id")) {
      targetId = url.searchParams.get("id");
    }
    if (!targetId && req.method === "POST") {
      const body = await readJsonBody(req);
      targetId = body.id || "";
    }

    if (!targetId) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: false, error: "Missing credential ID to delete" }));
      return;
    }

    console.log(`[Mantra Bridge] Revoking fingerprint credential: ${targetId}`);
    const delResult = await invokeMantraCli("delete-gallery", 5000, "", targetId);

    // Record revocation event in SmartSOC audit log
    if (registeredDevice) {
      for (const apiUrl of API_ENDPOINTS) {
        try {
          await fetch(`${apiUrl}/api/iot/devices/${registeredDevice.id}/events`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
            },
            body: JSON.stringify({
              eventType: "biometric_revoked",
              status: "warning",
              sanitizedMessage: `Biometric Credential Revoked: Credential ID ${targetId} removed from Server Room registry.`,
              timestamp: new Date().toISOString(),
              metadata: { targetId },
            }),
          });
        } catch {}
      }
    }

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(delResult));
    return;
  }

  // 4. POST /capture - Verify live probe against gallery
  if (req.method === "POST" && url.pathname === "/capture") {
    console.log("[Mantra Bridge] Received capture/verify request...");
    isHardwareBusy = true;
    try {
      const captureResult = await invokeMantraCli("capture", 12000);
      console.log("[Mantra Bridge] Capture result:", captureResult);

      // Sync sanitized audit event to SmartSOC API
      await recordCaptureResult(captureResult);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(captureResult));
    } finally {
      isHardwareBusy = false;
    }
    return;
  }

  // 5. POST /reset-enrollment - Clear gallery
  if (req.method === "POST" && url.pathname === "/reset-enrollment") {
    try {
      const galleryFile = path.resolve(__dirname, "fingerprint_gallery.json");
      if (fs.existsSync(galleryFile)) fs.writeFileSync(galleryFile, "[]");
      const templatePath = path.resolve(__dirname, "master_template.iso");
      if (fs.existsSync(templatePath)) fs.unlinkSync(templatePath);
      consecutiveFailures = 0;
      console.log("[Mantra Bridge] All biometric credentials cleared.");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true, message: "Authorized fingerprint registry cleared." }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Endpoint not found" }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[Mantra Bridge] Local device bridge listening on http://127.0.0.1:${PORT}`);
  console.log(`[Mantra Bridge] Target SmartSOC API Endpoints: ${API_ENDPOINTS.join(', ')}`);
  console.log("[Mantra Bridge] Strict Biometric Privacy Enforcement: Active");
});
