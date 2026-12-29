/* eslint-disable @typescript-eslint/no-require-imports */
// eslint-disable @typescript-eslint/no-require-imports
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const guard = require("./db-target-guard.cjs");

if (fs.existsSync(".env.test")) {
  process.loadEnvFile(".env.test");
}

guard.assertSafeDatabaseTarget(process.env.DATABASE_URL, process.env.ALLOW_LIVE_DB === "1");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required. Put it in .env.test.");
  process.exit(1);
}

const result = spawnSync("psql", [process.env.DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-f", "drizzle/rls-policies.sql"], {
  stdio: "inherit",
});
process.exit(result.status ?? 0);
