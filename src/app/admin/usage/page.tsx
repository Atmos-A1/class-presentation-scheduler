"use client";

import { useEffect, useState } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { C2_COPY } from "@/content/copy";
import { getUsageReport, type UsageReport } from "@/actions/usage";

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export default function AdminUsagePage() {
  const [report, setReport] = useState<UsageReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const usage = C2_COPY.admin.usage;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getUsageReport();
        if (!cancelled) setReport(data);
      } catch {
        if (!cancelled) setError("Could not load usage counts. Sign in again and retry.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <C2Page courseTitle="Usage" idPrefix="admin-usage" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">{usage.title}</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <p className="c2-muted-text">{usage.note}</p>
        <p className="c2-muted-text">{usage.rangeNote}</p>
        {error && <p className="c2-error" role="alert">{error}</p>}
        {!report && !error && <p className="c2-muted-text">Loading usage counts…</p>}
        {report && (
          <>
            <div className="c2-admin-metrics" aria-label={usage.title}>
              <div className="c2-metric-card">
                <span className="c2-form-label">{usage.pageViews}</span>
                <strong>{report.pageViews}</strong>
                <span className="c2-metric-note">
                  {report.dailyViews} page views in retained daily totals
                </span>
              </div>
              <div className="c2-metric-card">
                <span className="c2-form-label">{usage.clicks}</span>
                <strong>{report.clicks}</strong>
              </div>
              <div className="c2-metric-card">
                <span className="c2-form-label">{usage.avgTime}</span>
                <strong>{formatMs(report.avgDurationMs)}</strong>
                <span className="c2-metric-note">
                  {usage.totalTime}: {formatMs(report.totalDurationMs)}
                </span>
              </div>
            </div>

            {report.pageViews === 0 && report.clicks === 0 ? (
              <p className="c2-empty-state">{usage.empty}</p>
            ) : (
              <>
                <h2 className="c2-heading-large">{usage.topPages}</h2>
                <ul>
                  {report.topPages.map((page) => (
                    <li key={page.path} className="c2-form-row">
                      <span>
                        {page.path} — {page.views} {usage.columnViews} · {page.clicks}{" "}
                        {usage.columnClicks} · {usage.columnTime} {formatMs(page.avgMs)}
                      </span>
                    </li>
                  ))}
                </ul>

                <h2 className="c2-heading-large">{usage.topLabels}</h2>
                {report.topLabels.length === 0 ? (
                  <p className="c2-empty-state">No taps recorded yet.</p>
                ) : (
                  <ul>
                    {report.topLabels.map((item) => (
                      <li key={item.label} className="c2-form-row">
                        <span>
                          {item.label} — {item.count} {usage.columnCount}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            <h2 className="c2-heading-large">{usage.improvements}</h2>
            <ul>
              {report.improvements.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </C2Page>
  );
}
