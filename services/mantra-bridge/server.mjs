import http from "node:http";
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
function invokeMantraCli(action = "status", timeout = 10000) {
  return new Promise((resolve) => {
    const args = [
      "-NoProfile",
      "-ExecutionPolicy", "Bypass",
      "-File", SCRIPT_PATH,
      "-Action", action,
      "-Timeout", String(timeout),
    ];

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
          eventType: isSuccess ? "capture_success" : "capture_failed",
          status: isSuccess ? "success" : "error",
          sanitizedMessage: isSuccess
            ? `MFS100 fingerprint scanned successfully (Quality: ${captureResult.quality}%, NFIQ: ${captureResult.nfiq})`
            : `MFS100 scan failed: ${captureResult.error || "Timeout"}`,
          metadata: {
            quality: captureResult.quality,
            nfiq: captureResult.nfiq,
            durationMs: captureResult.durationMs,
          },
        }),
      });

      // 2. Record telemetry metric if quality available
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
  }
}

// Background sync loop: check hardware and send heartbeat every 5s
setInterval(async () => {
  const status = await invokeMantraCli("status", 5000);
  lastKnownStatus = status;
  await syncHeartbeat(status);
}, 5000);

// Initialize immediately on boot
ensureDeviceRegistered().then(() => {
  invokeMantraCli("status", 5000).then(syncHeartbeat);
});

// Local HTTP Bridge Server
const server = http.createServer(async (req, res) => {
  // CORS Headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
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
    const status = await invokeMantraCli("status", 5000);
    lastKnownStatus = status;
    await syncHeartbeat(status);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(status));
    return;
  }

  if (req.method === "POST" && url.pathname === "/capture") {
    console.log("[Mantra Bridge] Received capture request...");
    const captureResult = await invokeMantraCli("capture", 12000);
    console.log("[Mantra Bridge] Capture result:", captureResult);

    // Sync sanitized audit event to SmartSOC API
    await recordCaptureResult(captureResult);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(captureResult));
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

