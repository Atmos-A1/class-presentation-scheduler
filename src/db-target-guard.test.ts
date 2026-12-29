import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";

const guardScript = "scripts/db-target-guard.cjs";

describe("database target guard", () => {
  it("refuses the live Supabase project", () => {
    const result = spawnSync(process.execPath, [guardScript], {
      env: {
        ...process.env,
        DATABASE_URL: "postgresql://postgres.tmlgwctkuksqhzrcjeol:secret@db.tmlgwctkuksqhzrcjeol.supabase.co:5432/postgres",
        ALLOW_LIVE_DB: undefined,
      },
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Refusing to use the live Supabase project");
  });

  it("allows a non-live Supabase project", () => {
    const result = spawnSync(process.execPath, [guardScript], {
      env: {
        ...process.env,
        DATABASE_URL: "postgresql://postgres.devref:secret@db.devref.supabase.co:5432/postgres",
        ALLOW_LIVE_DB: undefined,
      },
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
  });
});
