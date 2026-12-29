import { existsSync } from "node:fs";

if (existsSync(".env.test")) {
  process.loadEnvFile(".env.test");
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const guard = require("../../scripts/db-target-guard.cjs");
guard.assertSafeDatabaseTarget(process.env.DATABASE_URL, process.env.ALLOW_LIVE_DB === "1");
