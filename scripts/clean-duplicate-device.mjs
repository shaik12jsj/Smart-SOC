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

  // 1. Reassign any events from device 8 to device 3 (the physical Mantra MFS100)
  await client.query("UPDATE iot_device_events SET device_id = 3 WHERE device_id = 8");
  await client.query("DELETE FROM iot_device_telemetry WHERE device_id = 8");
  await client.query("DELETE FROM iot_devices WHERE id = 8");

  // 2. Set clean name on physical Mantra scanner (ID: 3)
  await client.query("UPDATE iot_devices SET name = 'Mantra MFS100 Optical Scanner' WHERE id = 3");

  console.log("✅ Duplicate Mantra removed. Only physical Mantra MFS100 scanner (ID 3) remains.");
  await client.end();
}

main();
