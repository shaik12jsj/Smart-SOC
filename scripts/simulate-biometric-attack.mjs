import fs from "node:fs";
import path from "node:path";
import { Resolver, lookup } from "node:dns/promises";
import { createRequire } from "node:module";

const dbRequire = createRequire(path.resolve(process.cwd(), "lib/db/package.json"));
const pg = dbRequire("pg");

if (fs.existsSync(".env")) {
  process.loadEnvFile(".env");
}

async function createClient() {
  const url = new URL(process.env.DATABASE_URL);
  let resolvedHost = url.hostname;
  try {
    await lookup(url.hostname);
  } catch {
    const resolver = new Resolver();
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    try {
      const addrs = await resolver.resolve4(url.hostname);
      if (addrs && addrs[0]) resolvedHost = addrs[0];
    } catch {}
  }

  const client = new pg.Client({
    host: resolvedHost,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: { servername: url.hostname, rejectUnauthorized: false },
  });

  await client.connect();
  return client;
}

async function main() {
  console.log("\n=======================================================");
  console.log("🚨 SMARTSOC PHYSICAL BIOMETRIC ATTACK & TAMPER TEST");
  console.log("🎯 Target Hardware: Mantra MFS100 Optical Scanner (USB)");
  console.log("📍 Location: Server Room Primary Perimeter Turnstile");
  console.log("=======================================================\n");

  const client = await createClient();
  const now = new Date();

  // Find physical Mantra device
  const devRes = await client.query("SELECT id, name, device_id FROM iot_devices WHERE id = 3");
  if (devRes.rows.length === 0) {
    console.error("❌ Mantra device (ID 3) not found in database.");
    await client.end();
    return;
  }
  const device = devRes.rows[0];

  console.log(`[1/4] ⚠️ Attempt 1: Rogue user attempts access with unauthorized print...`);
  await client.query(`
    INSERT INTO iot_device_events (device_id, event_type, status, sanitized_message, metadata, timestamp)
    VALUES ($1, $2, $3, $4, $5, $6)
  `, [
    device.id,
    "biometric_auth_failed",
    "warning",
    "Physical access denied: Unknown biometric profile scanned at Server Room Entrance",
    JSON.stringify({ quality: 44, nfiq: 4, attempt: 1, terminal: "Turnstile Gate 1", adversarySubnet: "192.168.56.106" }),
    new Date(Date.now() - 30000).toISOString(),
  ]);
  console.log("   ➔ Logged warning: Biometric mismatch (NFIQ: 4, Quality: 44%)");

  console.log(`\n[2/4] ⚠️ Attempt 2: Second consecutive mismatch (suspected synthetic silicon fingerprint)...`);
  await client.query(`
    INSERT INTO iot_device_events (device_id, event_type, status, sanitized_message, metadata, timestamp)
    VALUES ($1, $2, $3, $4, $5, $6)
  `, [
    device.id,
    "biometric_auth_failed",
    "warning",
    "Physical access denied: Consecutive biometric verification failure (Adversary Subnet 192.168.56.106)",
    JSON.stringify({ quality: 39, nfiq: 5, attempt: 2, adversarySubnet: "192.168.56.106", spoofScore: 0.88 }),
    new Date(Date.now() - 15000).toISOString(),
  ]);
  console.log("   ➔ Logged warning: Repeated mismatch (Spoof Score: 0.88)");

  console.log(`\n[3/4] 💥 Attempt 3: Presentation Attack Threshold Exceeded (Tamper Anomaly)...`);
  await client.query(`
    INSERT INTO iot_device_events (device_id, event_type, status, sanitized_message, metadata, timestamp)
    VALUES ($1, $2, $3, $4, $5, $6)
  `, [
    device.id,
    "tamper_anomaly",
    "error",
    "CRITICAL: Repeated biometric failure loop detected (Possible synthetic silicon fingerprint spoof)",
    JSON.stringify({
      consecutiveFailures: 3,
      lockoutActivated: true,
      alertEscalatedToSOAR: true,
      adversarySubnet: "192.168.56.106",
      hardwareBridgePort: 8088,
    }),
    new Date(Date.now() - 5000).toISOString(),
  ]);
  console.log("   ➔ Logged critical error: Tamper Anomaly (Lockout Activated)");

  console.log(`\n[4/4] 🛡️ Escalating to SmartSOC Alerts & SOAR Incident...`);
  const rawLog = JSON.stringify({
    source: "mantra_biometric_bridge",
    deviceId: device.device_id,
    terminal: "Server Room Entrance",
    event: "consecutive_biometric_tamper_loop",
    consecutiveFailures: 3,
    hardwareBridge: "http://127.0.0.1:8088",
    adversaryIp: "192.168.56.106",
    timestamp: now.toISOString(),
  });

  const alertRes = await client.query(`
    INSERT INTO alerts (title, description, severity, status, source, src_ip, dest_ip, dest_port, protocol, raw_log, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11)
    RETURNING id, title
  `, [
    "Mantra MFS100: Physical Biometric Spoof & Tamper Loop Detected",
    "Physical security breach attempt: 3 consecutive failed scans detected on Mantra MFS100 optical scanner at Server Room Entry. Anomaly correlates with active reconnaissance on subnet 192.168.56.106.",
    "high",
    "open",
    "suricata", // source enum friendly
    "192.168.56.106",
    "192.168.56.3",
    8088,
    "TCP",
    rawLog,
    now.toISOString(),
  ]);

  const alertId = alertRes.rows[0].id;
  console.log(`   ➔ Security Alert Created: [Alert #${alertId}] "${alertRes.rows[0].title}"`);

  // Update Mantra device state to degraded/warning briefly to reflect physical tamper
  await client.query(`
    UPDATE iot_devices 
    SET health_status = 'degraded', updated_at = NOW() 
    WHERE id = 3
  `);

  console.log("\n=======================================================");
  console.log("✅ BIOMETRIC ATTACK TEST COMPLETE!");
  console.log("👉 Go to your browser:");
  console.log("   1. Check 'IoT Devices -> Activity & Forensic Logs' tab to see red tamper logs.");
  console.log(`   2. Check 'Alerts' tab to see Alert #${alertId} generated in real-time.`);
  console.log("   3. Click on the Alert to see AI Triage & SOAR Containment Playbook!");
  console.log("=======================================================\n");

  await client.end();
}

main().catch(console.error);
