import path from "node:path";
import { Resolver, lookup } from "node:dns/promises";
import { createRequire } from "node:module";
import fs from "node:fs";

const dbRequire = createRequire(path.resolve(process.cwd(), "lib/db/package.json"));
const pg = dbRequire("pg");

if (fs.existsSync(".env")) {
  process.loadEnvFile(".env");
}

async function main() {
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

  // 1. Remove telemetry from ESP32 & RFID
  const delTelem = await client.query("DELETE FROM iot_device_telemetry WHERE device_id != 3");
  console.log(`Deleted ${delTelem.rowCount} telemetry rows from simulated devices.`);

  // 2. Remove events from ESP32 & RFID
  const delEvts = await client.query("DELETE FROM iot_device_events WHERE device_id != 3");
  console.log(`Deleted ${delEvts.rowCount} events from simulated devices.`);

  // 3. Delete non-Mantra devices
  const delDevs = await client.query("DELETE FROM iot_devices WHERE id != 3");
  console.log(`Deleted ${delDevs.rowCount} simulated devices.`);

  // 4. Update Mantra MFS100 to pristine state
  await client.query(`
    UPDATE iot_devices 
    SET 
      name = 'Mantra MFS100 Optical Scanner',
      device_id = 'MANTRA-MFS100-USB',
      connection_status = 'online',
      health_status = 'healthy',
      updated_at = NOW()
    WHERE id = 3
  `);

  // 5. Query and list remaining fleet
  const remaining = await client.query("SELECT id, device_id, name, device_type, connection_status FROM iot_devices");
  console.log("\nActive Hardware Fleet in Database:");
  console.table(remaining.rows);

  const eventCount = await client.query("SELECT count(*)::int as count FROM iot_device_events WHERE device_id = 3");
  console.log(`Remaining Mantra MFS100 forensic events: ${eventCount.rows[0].count}`);

  await client.end();
}

main().catch(console.error);
