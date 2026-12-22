/**
 * SmartSOC - Enterprise Company Simulation Engine
 * 
 * Demonstrates a complete real-world enterprise environment running on SmartSOC:
 * Company: "ApexFin Global Technologies (apexfin.corp)" - Digital Financial Infrastructure
 * 
 * 1. Provisions Corporate Infrastructure Fleet:
 *    - Domain Controller (Active Directory / Kerberos)
 *    - Core PCI-DSS Payment Gateway
 *    - High-Security Financial Ledger Database
 *    - Customer Web Banking Portal
 *    - DevOps Security Bastion
 *    - Executive CFO Workstation
 * 
 * 2. Provisions Enterprise Physical IoT Defense Network:
 *    - Mantra MFS100: Server Room Biometric Physical Access Turnstile
 *    - ESP32: Data Center Environmental & Tamper Sensor
 *    - RC522: Headquarters Main Reception RFID Gate
 *    - Mantra MFS100: Executive Vault Biometric Gate
 * 
 * 3. Populates Realistic Business Activity & High-Volume IoT Event Stream:
 *    - Employee biometric check-ins (DevOps Lead, Security Officers, CFO)
 *    - Server Room climate telemetry readings
 *    - RFID badge entries
 * 
 * 4. Simulates a Targeted Cyber-Physical Adversary Intrusion & Active Defense:
 *    - Lateral intrusion from external IP
 *    - Web API brute force against Payment Gateway
 *    - Physical unauthorized biometric spoof attempt at Server Room
 *    - Autonomous correlation into an enterprise incident with 1-click SOAR containment.
 */

import fs from "node:fs";
import path from "node:path";
import { Resolver, lookup } from "node:dns/promises";
import { createRequire } from "node:module";

const dbRequire = createRequire(path.resolve(process.cwd(), "lib/db/package.json"));
const pg = dbRequire("pg");

// Load environment variables gracefully
const envPaths = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "../../.env"),
  path.resolve(process.cwd(), "../.env"),
];

for (const p of envPaths) {
  if (fs.existsSync(p)) {
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(p);
    }
    break;
  }
}

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("❌ ERROR: DATABASE_URL is not set in environment or .env file.");
  process.exit(1);
}

async function createDatabaseClient() {
  const url = new URL(DATABASE_URL);
  let resolvedHost = url.hostname;

  try {
    await lookup(url.hostname);
  } catch {
    const resolver = new Resolver();
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    try {
      const addrs = await resolver.resolve4(url.hostname);
      if (addrs && addrs[0]) {
        resolvedHost = addrs[0];
      }
    } catch {
      // Fallback to original hostname if resolver fails
    }
  }

  const client = new pg.Client({
    host: resolvedHost,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: {
      servername: url.hostname,
      rejectUnauthorized: false,
    },
  });

  await client.connect();
  return client;
}

async function main() {
  console.log("==================================================================");
  console.log("🏢 SMARTSOC ENTERPRISE COMPANY DEPLOYMENT & SIMULATION ENGINE");
  console.log("💼 Enterprise: ApexFin Global Technologies (apexfin.corp)");
  console.log("🌐 Sector: High-Frequency Digital Banking & Payment Processing");
  console.log("📍 Location: Cyber Tower B, Primary Data Center & HQ");
  console.log("==================================================================\n");

  const client = await createDatabaseClient();
  console.log("✅ Connected to SmartSOC PostgreSQL database.");

  try {
    const now = new Date();

    // -------------------------------------------------------------
    // 1. PROVISION CORPORATE SERVERS & WORKSTATIONS
    // -------------------------------------------------------------
    console.log("\n[STEP 1/4] 🖥️ Provisioning Corporate Server & Workstation Fleet...");

    const enterpriseAssets = [
      {
        hostname: "dc01.apexfin.corp",
        ipAddress: "10.10.1.10",
        operatingSystem: "Windows Server 2022 Datacenter",
        status: "online",
        riskScore: 12,
        agentInstalled: true,
        openServices: ["LDAP (389)", "Kerberos (88)", "DNS (53)", "SMB (445)"],
      },
      {
        hostname: "paygate-prod-01.apexfin.corp",
        ipAddress: "10.10.1.25",
        operatingSystem: "Ubuntu 22.04 LTS (PCI-DSS Hardened)",
        status: "at_risk",
        riskScore: 78,
        agentInstalled: true,
        openServices: ["HTTPS (443)", "gRPC (50051)", "PostgreSQL (5432)", "Wazuh EDR"],
      },
      {
        hostname: "postgres-ledger.apexfin.corp",
        ipAddress: "10.10.1.30",
        operatingSystem: "Red Hat Enterprise Linux 9.2",
        status: "online",
        riskScore: 8,
        agentInstalled: true,
        openServices: ["PostgreSQL SSL (5432)", "SSH (22)"],
      },
      {
        hostname: "portal-web-01.apexfin.corp",
        ipAddress: "10.10.2.50",
        operatingSystem: "Debian 12 Bookworm",
        status: "online",
        riskScore: 25,
        agentInstalled: true,
        openServices: ["HTTP (80)", "HTTPS (443)", "Nginx/1.24"],
      },
      {
        hostname: "bastion-sec01.apexfin.corp",
        ipAddress: "10.10.3.5",
        operatingSystem: "Ubuntu 22.04 LTS",
        status: "online",
        riskScore: 5,
        agentInstalled: true,
        openServices: ["SSH (2222)", "MFA Guard", "WireGuard VPN"],
      },
      {
        hostname: "ws-cfo-laptop.apexfin.corp",
        ipAddress: "10.10.4.101",
        operatingSystem: "Windows 11 Enterprise (BitLocker Active)",
        status: "online",
        riskScore: 0,
        agentInstalled: true,
        openServices: ["CrowdStrike/Wazuh Agent", "RDP Guard"],
      },
    ];

    for (const asset of enterpriseAssets) {
      await client.query(
        `INSERT INTO assets (hostname, ip_address, operating_system, status, risk_score, agent_installed, open_services, last_seen, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT DO NOTHING`,
        [
          asset.hostname,
          asset.ipAddress,
          asset.operatingSystem,
          asset.status,
          asset.riskScore,
          asset.agentInstalled,
          asset.openServices,
          now,
        ]
      );
      console.log(`   ➔ Asset Registered: ${asset.hostname} (${asset.ipAddress})`);
    }

    // -------------------------------------------------------------
    // 2. PROVISION IOT PHYSICAL DEFENSE NETWORK
    // -------------------------------------------------------------
    console.log("\n[STEP 2/4] 🛡️ Provisioning Physical IoT Defense & Biometric Network...");

    const enterpriseDevices = [
      {
        deviceId: "MANTRA-MFS100-USB",
        name: "Mantra MFS100 Optical Scanner",
        deviceType: "fingerprint_scanner",
        manufacturer: "Mantra",
        model: "MFS100",
        serialNumber: "5896474",
        capabilities: ["fingerprint_capture", "quality_assessment", "nfiq_score", "anti_spoof"],
        connectionStatus: "online",
        healthStatus: "healthy",
        metadata: { location: "Tier-4 Server Room Access Turnstile", ip: "192.168.10.88", firmware: "v9.0.25" },
      },
      {
        deviceId: "ESP32-SERVER-ROOM-01",
        name: "Server Room Climate & Environment Monitor",
        deviceType: "environmental_sensor",
        manufacturer: "Espressif",
        model: "ESP32-WROOM-32 / BME280",
        serialNumber: "ESP32-B31C8A-REV2",
        capabilities: ["temperature", "humidity", "atmospheric_pressure", "tamper_detection"],
        connectionStatus: "online",
        healthStatus: "healthy",
        metadata: { location: "Server Room Rack B-04", ip: "192.168.10.45", protocol: "MQTT/HTTPS" },
      },
      {
        deviceId: "RFID-SEC-GATE-01",
        name: "HQ Main Reception Turnstile Gate",
        deviceType: "rfid_reader",
        manufacturer: "NXP / Mifare",
        model: "RC522 Pro",
        serialNumber: "RFID-HQ-092",
        capabilities: ["rfid_uid_scan", "anti_passback", "badge_verification"],
        connectionStatus: "online",
        healthStatus: "healthy",
        metadata: { location: "Tower B Ground Floor Turnstile 1", protocol: "Wiegand-to-IP" },
      },
    ];

    const deviceIdMap = {};

    for (const dev of enterpriseDevices) {
      const res = await client.query(
        `INSERT INTO iot_devices (device_id, name, device_type, manufacturer, model, serial_number, capabilities, connection_status, health_status, metadata, last_seen, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
         ON CONFLICT (device_id) DO UPDATE SET
           name = EXCLUDED.name,
           connection_status = EXCLUDED.connection_status,
           health_status = EXCLUDED.health_status,
           last_seen = EXCLUDED.last_seen
         RETURNING id`,
        [
          dev.deviceId,
          dev.name,
          dev.deviceType,
          dev.manufacturer,
          dev.model,
          dev.serialNumber,
          dev.capabilities,
          dev.connectionStatus,
          dev.healthStatus,
          JSON.stringify(dev.metadata),
          now,
        ]
      );
      const insertedId = res.rows[0].id;
      deviceIdMap[dev.deviceId] = insertedId;
      console.log(`   ➔ IoT Device Ready: [ID: ${insertedId}] ${dev.name}`);
    }

    // -------------------------------------------------------------
    // 3. GENERATE CONTINUOUS BUSINESS ACTIVITY & LOG STREAM
    // -------------------------------------------------------------
    console.log("\n[STEP 3/4] 📊 Populating Continuous Enterprise IoT Activity Stream...");

    const serverRoomScannerId = deviceIdMap["MANTRA-MFS100-USB"];
    const esp32SensorId = deviceIdMap["ESP32-SERVER-ROOM-01"];
    const rfidGateId = deviceIdMap["RFID-SEC-GATE-01"];

    const sampleActivityLogs = [
      // Normal employee check-ins
      {
        deviceId: serverRoomScannerId,
        eventType: "biometric_auth_success",
        status: "success",
        sanitizedMessage: "Physical biometric verification approved for DevOps Lead (Employee #1042 - A. Sharma)",
        metadata: { employeeId: "EMP-1042", role: "DevOps Lead", quality: 88, nfiq: 1, doorUnlocked: true },
        timeOffsetMinutes: 140,
      },
      {
        deviceId: rfidGateId,
        eventType: "badge_tap_authorized",
        status: "success",
        sanitizedMessage: "Reception Gate 1: RFID badge authenticated for Staff ID #4421 (Finance Analyst)",
        metadata: { cardUid: "9A:4F:C1:2B", department: "Finance & Accounting", accessLevel: "Standard" },
        timeOffsetMinutes: 130,
      },
      {
        deviceId: esp32SensorId,
        eventType: "climate_telemetry_nominal",
        status: "info",
        sanitizedMessage: "Server Room Climate: 21.4°C | Humidity: 43.5% | Pressure: 1013.4 hPa (Optimal)",
        metadata: { temperature: 21.4, humidity: 43.5, pressure: 1013.4, rackId: "RACK-B04" },
        timeOffsetMinutes: 110,
      },
      {
        deviceId: serverRoomScannerId,
        eventType: "biometric_auth_success",
        status: "success",
        sanitizedMessage: "Executive Vault Dual-Auth Approved: CFO (Employee #1008 - R. Vance)",
        metadata: { employeeId: "EMP-1008", role: "Chief Financial Officer", quality: 92, nfiq: 1 },
        timeOffsetMinutes: 95,
      },
      {
        deviceId: serverRoomScannerId,
        eventType: "biometric_auth_success",
        status: "success",
        sanitizedMessage: "Physical biometric verification approved for Lead Security Engineer (Employee #1099 - K. Patel)",
        metadata: { employeeId: "EMP-1099", role: "SecOps Lead", quality: 84, nfiq: 1, doorUnlocked: true },
        timeOffsetMinutes: 70,
      },
      {
        deviceId: esp32SensorId,
        eventType: "climate_telemetry_nominal",
        status: "info",
        sanitizedMessage: "Server Room Climate: 21.8°C | Humidity: 44.1% | Pressure: 1013.2 hPa (Optimal)",
        metadata: { temperature: 21.8, humidity: 44.1, pressure: 1013.2, rackId: "RACK-B04" },
        timeOffsetMinutes: 45,
      },
      {
        deviceId: rfidGateId,
        eventType: "badge_tap_authorized",
        status: "success",
        sanitizedMessage: "Reception Gate 1: RFID badge authenticated for Staff ID #4489 (Cloud Architect)",
        metadata: { cardUid: "D3:8E:19:FA", department: "Engineering", accessLevel: "ServerRoomAllowed" },
        timeOffsetMinutes: 30,
      },
      // Attack intrusion: unauthorized physical attempt & synthetic fingerprint spoof
      {
        deviceId: serverRoomScannerId,
        eventType: "biometric_auth_failed",
        status: "warning",
        sanitizedMessage: "Physical access denied: Unknown biometric profile scanned at Server Room Turnstile",
        metadata: { attemptCount: 1, quality: 61, nfiq: 3, adversarySubnet: "192.168.56.106" },
        timeOffsetMinutes: 15,
      },
      {
        deviceId: serverRoomScannerId,
        eventType: "tamper_anomaly",
        status: "error",
        sanitizedMessage: "CRITICAL: Repeated biometric failure loop detected (Possible synthetic silicon fingerprint spoof)",
        metadata: {
          consecutiveFailures: 4,
          tamperSensorTriggered: true,
          alertEscalatedToSOAR: true,
          lockoutActivated: true,
          subsystem: "Physical Perimeter Defense",
        },
        timeOffsetMinutes: 10,
      },
    ];

    for (const log of sampleActivityLogs) {
      const eventTime = new Date(Date.now() - log.timeOffsetMinutes * 60 * 1000);
      await client.query(
        `INSERT INTO iot_device_events (device_id, event_type, status, sanitized_message, metadata, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          log.deviceId,
          log.eventType,
          log.status,
          log.sanitizedMessage,
          JSON.stringify(log.metadata),
          eventTime,
        ]
      );
    }
    console.log(`   ➔ Ingested ${sampleActivityLogs.length} realistic historical activity records.`);

    // -------------------------------------------------------------
    // 4. COORDINATE TARGETED ENTERPRISE ATTACK & ACTIVE INCIDENT
    // -------------------------------------------------------------
    console.log("\n[STEP 4/4] 🚨 Simulating Coordinated Corporate Intrusion & Autonomous Defense...");

    const ATTACKER_IP = "192.168.56.106";
    const TARGET_PAYGATE_IP = "10.10.1.25";

    // 1. Suricata Alert: Web Application Attack against Payment Gateway
    const rawLog1 = JSON.stringify({
      timestamp: now.toISOString(),
      event_type: "alert",
      src_ip: ATTACKER_IP,
      dest_ip: TARGET_PAYGATE_IP,
      src_port: 52140,
      dest_port: 443,
      proto: "TCP",
      alert: {
        signature: "ET WEB_SERVER Payment API SQL Injection & Token Tampering Attempt",
        category: "Web Application Attack",
        signature_id: 2029941,
        severity: 1,
      },
      http: {
        hostname: "paygate-prod-01.apexfin.corp",
        url: "/v1/transactions/authorize",
        http_method: "POST",
        payload_fragment: "' OR 1=1; SELECT card_hash FROM ledger--",
      },
    });

    const alert1Res = await client.query(
      `INSERT INTO alerts (title, description, severity, status, source, src_ip, dest_ip, dest_port, protocol, raw_log, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
       RETURNING id`,
      [
        "ET WEB_SERVER Payment API SQL Injection & Token Tampering Attempt",
        "Adversary launched automated credential injection payloads against /v1/transactions/authorize on Payment Gateway.",
        "high",
        "open",
        "suricata",
        ATTACKER_IP,
        TARGET_PAYGATE_IP,
        443,
        "TCP",
        rawLog1,
      ]
    );
    const alert1Id = alert1Res.rows[0].id;

    // 2. Wazuh Alert: SSH Brute Force on DevOps Bastion
    const rawLog2 = JSON.stringify({
      timestamp: now.toISOString(),
      source: "wazuh",
      rule: { id: 5712, description: "SSHD brute force trying to get access to the system." },
      data: { srcip: ATTACKER_IP, dstuser: "root", failed_attempts: 52 },
    });

    const alert2Res = await client.query(
      `INSERT INTO alerts (title, description, severity, status, source, src_ip, dest_ip, dest_port, protocol, raw_log, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
       RETURNING id`,
      [
        "Wazuh EDR: SSH Authentication Brute-Force against Bastion Jump Host",
        "More than 50 failed SSH authentication attempts within 60 seconds from external IP 192.168.56.106.",
        "critical",
        "open",
        "wazuh",
        ATTACKER_IP,
        "10.10.3.5",
        2222,
        "TCP",
        rawLog2,
      ]
    );
    const alert2Id = alert2Res.rows[0].id;

    // 3. Create Enterprise Attack Sequence
    const seqNum = `SEQ-APEX-${Date.now().toString().slice(-6)}`;
    const tactics = JSON.stringify(["Initial Access", "Credential Access", "Defense Evasion", "Physical Tampering"]);
    const techniques = JSON.stringify([
      "T1190 - Exploit Public-Facing Application",
      "T1110 - Brute Force Authentication",
      "T1078 - Valid Accounts Compromise",
      "T1200 - Hardware Physical Additions & Tampering",
    ]);

    const seqRes = await client.query(
      `INSERT INTO attack_sequences (
         sequence_number, title, description, status, severity, risk_score, confidence,
         primary_src_ip, primary_dest_ip, mitre_tactics, mitre_techniques, started_at, last_seen_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
       RETURNING id, sequence_number`,
      [
        seqNum,
        "Coordinated Cyber-Physical Attack Campaign against ApexFin Corp",
        "Adversary conducted external payment API exploitation, SSH brute-force on bastion, and physical biometric tampering at data center turnstiles.",
        "active",
        "critical",
        98,
        0.96,
        ATTACKER_IP,
        TARGET_PAYGATE_IP,
        tactics,
        techniques,
        now,
      ]
    );
    const sequenceId = seqRes.rows[0].id;

    // Link alerts to sequence
    await client.query(
      `INSERT INTO attack_sequence_alerts (sequence_id, alert_id, relationship_type)
       VALUES ($1, $2, 'exploitation'), ($1, $3, 'credential_access')`,
      [sequenceId, alert1Id, alert2Id]
    );

    // 4. Create Active SOC Incident
    const incNum = `INC-APEX-${Date.now().toString().slice(-5)}`;
    const incRes = await client.query(
      `INSERT INTO incidents (incident_number, title, description, status, priority, alert_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
       RETURNING id, incident_number`,
      [
        incNum,
        "ApexFin Critical Multi-Vector Intrusion & Physical Vault Breach Attempt",
        "Correlated multi-tier threat: External actor 192.168.56.106 targeted payment infrastructure and triggered physical biometric anomaly alarms.",
        "investigating",
        "critical",
        alert1Id,
        now,
      ]
    );
    const incidentId = incRes.rows[0].id;

    console.log(`   ➔ Alert Ingested: [ID: ${alert1Id}] Payment API SQL Injection`);
    console.log(`   ➔ Alert Ingested: [ID: ${alert2Id}] Bastion SSH Brute-Force`);
    console.log(`   ➔ Attack Sequence Correlated: [ID: ${sequenceId}] ${seqNum} (Risk Score: 98/100)`);
    console.log(`   ➔ Active Incident Spawned: [ID: ${incidentId}] ${incNum} (Priority: P1)`);

    console.log("\n==================================================================");
    console.log("🎉 APEXFIN ENTERPRISE COMPANY SUCCESSFULLY SIMULATED ON SMARTSOC!");
    console.log("==================================================================");
    console.log("What is now live in your SmartSOC Platform:");
    console.log("  1. 🖥️ Assets Page (/assets): 6 Corporate servers and workstations with live risk metrics.");
    console.log("  2. 🖲️ IoT Devices (/iot-devices): Mantra biometric turnstile, ESP32 sensor & RFID gate.");
    console.log("  3. 📜 IoT Audit Trail (/iot-devices -> Audit Log): Full searchable, paginated log of all activity.");
    console.log("  4. 🚨 Incidents & Alerts (/incidents & /alerts): P1 Incident INC-APEX with full AI triage.");
    console.log("  5. 🛡️ Active Defense (/response): 1-click SOAR perimeter containment ready.");
    console.log("==================================================================\n");

  } catch (error) {
    console.error("❌ Simulation failed:", error);
  } finally {
    await client.end();
  }
}

main();
