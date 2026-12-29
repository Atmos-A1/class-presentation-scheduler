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

const files = [
  "drizzle/0000_sour_wong.sql",
  "drizzle/0001_orion_fixes.sql",
  "drizzle/0002_date_rules.sql",
  "drizzle/0003_slot_order.sql",
  "drizzle/0004_public_holidays.sql",
  "drizzle/rls-policies.sql",
];

for (const file of files) {
  const result = spawnSync("psql", [process.env.DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-f", file], {
    stdio: "inherit",
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
