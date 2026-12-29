"use server";

// Admin usage report. Ingestion lives in src/lib/usage-store.ts behind the
// /api/usage beacon (not a public server action), so this module only reads.

import { requireAdmin } from "@/lib/require-admin";
import {
  loadDailyPageViews,
  loadUsageRows,
  pruneUsageRetention,
} from "@/lib/usage-store";
import { summarizeUsage, type UsageSummary } from "@/lib/usage";

export interface UsageReport extends UsageSummary {
  dailyViews: number;
}

export async function getUsageReport(): Promise<UsageReport> {
  await requireAdmin();
  const empty: UsageReport = {
    pageViews: 0,
    clicks: 0,
    totalDurationMs: 0,
    avgDurationMs: 0,
    topPages: [],
    topLabels: [],
    improvements: summarizeUsage([]).improvements,
    dailyViews: 0,
  };
  try {
    await pruneUsageRetention();
    const rows = await loadUsageRows();
    const summary = summarizeUsage(rows);
    return { ...summary, dailyViews: await loadDailyPageViews() };
  } catch {
    return empty;
  }
}
