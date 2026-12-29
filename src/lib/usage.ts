// Anonymous usage helpers: validation, path/label normalization, aggregation.
// No identifiers, IPs, user agents, cookies or free-text content are ever stored.

export const USAGE_KINDS = ["page_view", "click", "time_on_page"] as const;
export type UsageKind = (typeof USAGE_KINDS)[number];

export interface UsageEventInput {
  kind: UsageKind;
  path: string;
  label: string;
  durationMs: number | null;
}

const LABEL_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;
const UUID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export const RAW_TTL_DAYS = 30;
export const DAILY_TTL_DAYS = 365;

/**
 * Allowlist of path buckets. Anything else (arbitrary 404 paths, token-bearing
 * URLs, sprint ids) is dropped so no free text is ever stored.
 */
export function normalizeUsagePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const path = raw.split(/[?#]/)[0].trim();
  if (!path.startsWith("/") || path.length > 120 || /\s/.test(path)) return null;
  if (path === "/") return "/";
  if (path === "/archive") return "/archive";
  if (path.startsWith("/archive/")) return "/archive/detail";
  if (path === "/admin" || path.startsWith("/admin/")) return "/admin";
  if (UUID_PATTERN.test(path)) return null;
  return null;
}

const ALLOWED_LABELS = new Set([
  "slot-open",
  "nav-archive",
  "nav-current",
  "admin",
  "theme-toggle",
  "sheet-close",
  "button",
]);

/** Only the tracker's closed label set survives; anything else is bucketed. */
export function normalizeUsageLabel(raw: unknown): string {
  if (typeof raw !== "string") return "other";
  const label = raw.trim().toLowerCase();
  return LABEL_PATTERN.test(label) && ALLOWED_LABELS.has(label) ? label : "other";
}

export function validateUsageEvent(input: unknown): UsageEventInput | null {
  if (typeof input !== "object" || input === null) return null;
  const record = input as Record<string, unknown>;
  const kind = record.kind;
  if (kind !== "page_view" && kind !== "click" && kind !== "time_on_page") return null;
  const path = normalizeUsagePath(record.path);
  if (!path) return null;
  let durationMs: number | null = null;
  if (kind === "time_on_page") {
    const raw = record.durationMs;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) return null;
    durationMs = Math.min(Math.round(raw), 86_400_000);
  }
  return {
    kind,
    path,
    label: kind === "click" ? normalizeUsageLabel(record.label) : "",
    durationMs,
  };
}

export function rawCutoff(now: Date): string {
  return new Date(now.getTime() - RAW_TTL_DAYS * 86_400_000).toISOString();
}

export function dailyCutoff(now: Date): string {
  return new Date(now.getTime() - DAILY_TTL_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

export interface UsageRow {
  kind: string;
  path: string;
  label: string;
  durationMs: number | null;
}

export interface UsageSummary {
  pageViews: number;
  clicks: number;
  totalDurationMs: number;
  avgDurationMs: number;
  topPages: Array<{ path: string; views: number; clicks: number; avgMs: number }>;
  topLabels: Array<{ label: string; count: number }>;
  improvements: string[];
}

export function summarizeUsage(rows: UsageRow[]): UsageSummary {
  let pageViews = 0;
  let clicks = 0;
  let totalDurationMs = 0;
  let timed = 0;
  const pages = new Map<string, { views: number; clicks: number; ms: number; timed: number }>();
  const labels = new Map<string, number>();

  for (const row of rows) {
    const page = pages.get(row.path) ?? { views: 0, clicks: 0, ms: 0, timed: 0 };
    if (row.kind === "page_view") {
      pageViews += 1;
      page.views += 1;
    } else if (row.kind === "click") {
      clicks += 1;
      page.clicks += 1;
      if (row.label) labels.set(row.label, (labels.get(row.label) ?? 0) + 1);
    } else if (row.kind === "time_on_page" && typeof row.durationMs === "number") {
      totalDurationMs += row.durationMs;
      timed += 1;
      page.ms += row.durationMs;
      page.timed += 1;
    }
    pages.set(row.path, page);
  }

  const topPages = [...pages.entries()]
    .map(([path, v]) => ({
      path,
      views: v.views,
      clicks: v.clicks,
      avgMs: v.timed > 0 ? Math.round(v.ms / v.timed) : 0,
    }))
    .sort((a, b) => b.views - a.views || b.clicks - a.clicks)
    .slice(0, 10);
  const topLabels = [...labels.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const improvements: string[] = [];
  const mostViewed = topPages[0];
  if (mostViewed && mostViewed.views > 0) {
    improvements.push(
      `Most students land on ${mostViewed.path} (${mostViewed.views} views in the last 30 days) — keep its current-sprint link first and uncluttered.`,
    );
  }
  const slotOpens = labels.get("slot-open") ?? 0;
  if (slotOpens > 0) {
    improvements.push(
      `"slot-open" was tapped ${slotOpens} times — topic briefs are doing real work, so keep brief text short and scannable.`,
    );
  }
  const slowPage = [...topPages]
    .filter((page) => page.avgMs >= 60_000)
    .sort((a, b) => b.avgMs - a.avgMs)[0];
  if (slowPage) {
    improvements.push(
      `Students spend the longest on ${slowPage.path} (avg ${Math.round(slowPage.avgMs / 1000)}s) — a good place for the next-to-present spotlight.`,
    );
  }
  if (pageViews > 0 && clicks === 0) {
    improvements.push(
      "No taps were recorded yet — check that slot rows and archive links are obvious on phones.",
    );
  }
  if (improvements.length === 0) {
    improvements.push(
      "No usage recorded yet. Once students visit, this page will suggest where the timetable helps or gets in the way.",
    );
  }

  return {
    pageViews,
    clicks,
    totalDurationMs,
    avgDurationMs: timed > 0 ? Math.round(totalDurationMs / timed) : 0,
    topPages,
    topLabels,
    improvements,
  };
}
