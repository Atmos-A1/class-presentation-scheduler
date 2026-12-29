// eslint-disable @typescript-eslint/no-require-imports
// Refuses to run database commands against the production Supabase project
// unless ALLOW_LIVE_DB=1 is set explicitly.
const LIVE_PROJECT_REF = "tmlgwctkuksqhzrcjeol";

function databaseProjectRef(databaseUrl) {
  if (!databaseUrl) return null;
  try {
    const url = new URL(databaseUrl);
    const user = decodeURIComponent(url.username || "");
    const userMatch = user.match(/^postgres\.(.+)$/);
    if (userMatch) return userMatch[1];
    const hostMatch = url.hostname.match(/^db\.(.+)\.supabase\.co$/);
    if (hostMatch) return hostMatch[1];
    return null;
  } catch {
    return null;
  }
}

function assertSafeDatabaseTarget(databaseUrl = process.env.DATABASE_URL, allowLive = process.env.ALLOW_LIVE_DB === "1") {
  const ref = databaseProjectRef(databaseUrl);
  if (ref === LIVE_PROJECT_REF && !allowLive) {
    throw new Error(
      "Refusing to use the live Supabase project (tmlgwctkuksqhzrcjeol). " +
        "Use a separate development database, or set ALLOW_LIVE_DB=1 for an explicitly approved live operation.",
    );
  }
  return ref;
}

if (require.main === module) {
  try {
    assertSafeDatabaseTarget();
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

module.exports = { LIVE_PROJECT_REF, databaseProjectRef, assertSafeDatabaseTarget };
