import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { Resolver, lookup } from "node:dns/promises";
import * as schema from "./schema";

const { Pool } = pg;

// Neon PostgreSQL stores `timestamp without time zone` (OID 1114) in UTC (GMT).
// Parse OID 1114 explicitly as UTC so host OS local timezones (e.g. IST +05:30)
// do not shift stored timestamps backward by 5h 30m when reading.
pg.types.setTypeParser(1114, (str: string) =>
  new Date(str.endsWith("Z") || /[+-]\d{2}(:?\d{2})?$/.test(str) ? str : `${str.replace(" ", "T")}Z`),
);

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const databaseUrl = new URL(connectionString);
let databaseHost: string | undefined;

try {
  await lookup(databaseUrl.hostname);
} catch (systemDnsError) {
  const resolver = new Resolver();
  resolver.setServers([process.env.DATABASE_DNS_SERVER || "1.1.1.1"]);

  let addresses: string[];
  try {
    addresses = await resolver.resolve4(databaseUrl.hostname);
  } catch (fallbackDnsError) {
    throw new Error(
      "Could not resolve the database hostname using system or fallback DNS.",
      { cause: fallbackDnsError },
    );
  }

  databaseHost = addresses[0];
  if (!databaseHost) {
    throw new Error("DNS returned no IPv4 addresses for the database hostname.", {
      cause: systemDnsError,
    });
  }

  console.warn(
    "System DNS could not resolve the database hostname; using the configured DNS fallback.",
  );
}

const sslMode = databaseUrl.searchParams.get("sslmode") ?? process.env.PGSSLMODE;
const sslSetting = databaseUrl.searchParams.get("ssl");
const sslEnabled = sslMode
  ? sslMode !== "disable"
  : sslSetting === "true" || sslSetting === "1";
const poolConfig = databaseHost
  ? {
      host: databaseHost,
      port: Number(databaseUrl.port || 5432),
      user: decodeURIComponent(databaseUrl.username),
      password: decodeURIComponent(databaseUrl.password),
      database: decodeURIComponent(databaseUrl.pathname.slice(1)),
      ...(sslEnabled
        ? {
            ssl: {
              servername: databaseUrl.hostname,
              rejectUnauthorized: sslMode !== "no-verify",
            },
          }
        : sslMode === "disable" || sslSetting === "false" || sslSetting === "0"
          ? { ssl: false }
          : {}),
    }
  : { connectionString };

export const pool = new Pool(poolConfig);

export const db = drizzle(pool, { schema });

export * from "./schema";

// Explicit attack-sequence exports
export {
  attackSequencesTable,
} from "./schema/attack-sequences";

export {
  attackSequenceAlertsTable,
} from "./schema/attack-sequence-alerts";
