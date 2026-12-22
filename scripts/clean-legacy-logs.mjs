import path from "node:path";
import { Resolver, lookup } from "node:dns/promises";
import { createRequire } from "node:module";
import fs from "node:fs";

const dbRequire = createRequire(path.resolve(process.cwd(), "lib/db/package.json"));
const pg = dbRequire("pg");
if (fs.existsSync(".env")) process.loadEnvFile(".env");

async function run() {
  const url = new URL(process.env.DATABASE_URL);
  let resolvedHost = url.hostname;
  const resolver = new Resolver();
  resolver.setServers(["1.1.1.1", "8.8.8.8"]);
  try {
    const addrs = await resolver.resolve4(url.hostname);
    if (addrs && addrs[0]) resolvedHost = addrs[0];
  } catch {}

  const client = new pg.Client({
    host: resolvedHost,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: { servername: url.hostname, rejectUnauthorized: false },
  });
  await client.connect();

  // 1. Remove connect/disconnect spam
  const delConn = await client.query("DELETE FROM iot_device_events WHERE event_type IN ('connect', 'disconnect')");
  console.log("Purged connect/disconnect spam:", delConn.rowCount);

  // 2. Remove legacy synthetic events that had mismatched future timestamps (between ID 149 and 232)
  const delSynthetic = await client.query("DELETE FROM iot_device_events WHERE id BETWEEN 149 AND 232 OR sanitized_message LIKE '%Employee #%' OR sanitized_message LIKE '%Dual-Auth%'");
  console.log("Purged legacy synthetic mismatch events:", delSynthetic.rowCount);

  // 3. Check remaining events
  const remaining = await client.query("SELECT id, timestamp, event_type, sanitized_message FROM iot_device_events ORDER BY timestamp DESC, id DESC LIMIT 20");
  console.table(remaining.rows.map(r => ({ id: r.id, time: r.timestamp.toISOString(), type: r.event_type, msg: r.sanitized_message.substring(0, 50) })));

  const count = await client.query("SELECT count(*)::int as c FROM iot_device_events");
  console.log("Remaining clean Mantra events:", count.rows[0].c);

  await client.end();
}
run().catch(console.error);
