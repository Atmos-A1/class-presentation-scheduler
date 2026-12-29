// Server-only usage persistence. Kept out of the "use server" actions module
// so the public recorder is reachable only via the /api/usage beacon route.
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { usage_daily, usage_events } from "@/db/schema";
import {
  dailyCutoff,
  rawCutoff,
  validateUsageEvent,
} from "@/lib/usage";

const PRUNE_INTERVAL_MS = 3_600_000;
let lastPruneAt = 0;

// shortcut: retention prunes opportunistically (at most hourly per instance)
// on beacon/report calls; upgrade to a scheduled cleanup if traffic stops.
async function pruneIfDue(now: Date): Promise<void> {
  if (!db) return;
  if (now.getTime() - lastPruneAt < PRUNE_INTERVAL_MS) return;
  lastPruneAt = now.getTime();
  await db.delete(usage_events).where(lt(usage_events.created_at, rawCutoff(now)));
  await db.delete(usage_daily).where(lt(usage_daily.day, dailyCutoff(now)));
}

export async function recordUsageEvent(input: unknown): Promise<boolean> {
  const event = validateUsageEvent(input);
  if (!event || !db) return false;
  const now = new Date();
  const nowIso = now.toISOString();
  const day = nowIso.slice(0, 10);
  const duration = event.durationMs ?? 0;
  try {
    await db.insert(usage_events).values({
      kind: event.kind,
      path: event.path,
      label: event.label,
      duration_ms: event.durationMs,
      created_at: nowIso,
    });
    await db
      .insert(usage_daily)
      .values({
        day,
        kind: event.kind,
        path: event.path,
        label: event.label,
        event_count: 1,
        total_duration_ms: duration,
        updated_at: nowIso,
      })
      .onConflictDoUpdate({
        target: [usage_daily.day, usage_daily.kind, usage_daily.path, usage_daily.label],
        set: {
          event_count: sql`${usage_daily.event_count} + 1`,
          total_duration_ms: sql`${usage_daily.total_duration_ms} + ${duration}`,
          updated_at: nowIso,
        },
      });
    await pruneIfDue(now);
    return true;
  } catch {
    return false;
  }
}

export async function pruneUsageRetention(): Promise<void> {
  if (!db) return;
  const now = new Date();
  try {
    await db.delete(usage_events).where(lt(usage_events.created_at, rawCutoff(now)));
    await db.delete(usage_daily).where(lt(usage_daily.day, dailyCutoff(now)));
    lastPruneAt = now.getTime();
  } catch {
    // Report still renders from retained rows.
  }
}

export async function loadUsageRows(): Promise<
  Array<{ kind: string; path: string; label: string; durationMs: number | null }>
> {
  if (!db) return [];
  const cutoff = rawCutoff(new Date());
  return db
    .select({
      kind: usage_events.kind,
      path: usage_events.path,
      label: usage_events.label,
      durationMs: usage_events.duration_ms,
    })
    .from(usage_events)
    .where(gte(usage_events.created_at, cutoff))
    .limit(5000);
}

export async function loadDailyPageViews(): Promise<number> {
  if (!db) return 0;
  const cutoff = dailyCutoff(new Date());
  const daily = await db
    .select({ event_count: usage_daily.event_count })
    .from(usage_daily)
    .where(and(eq(usage_daily.kind, "page_view"), gte(usage_daily.day, cutoff)));
  return daily.reduce((sum, row) => sum + row.event_count, 0);
}
