import fs from "node:fs";
import path from "node:path";

// Gracefully load .env if available on disk (local development / test environments)
// In production cloud environments (such as Render), environment variables are provided directly by the container
const candidatePaths = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "../../.env"),
  path.resolve(process.cwd(), "../.env"),
];

for (const candidate of candidatePaths) {
  try {
    if (fs.existsSync(candidate)) {
      if (typeof process.loadEnvFile === "function") {
        process.loadEnvFile(candidate);
      }
      break;
    }
  } catch {
    // Ignore any read errors; fallback to system process.env
  }
}
