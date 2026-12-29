"use client";

import Link from "next/link";
import { useEffect, useState, type ReactElement } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { C2_COPY } from "@/content/copy";
import { listSlots, listSprints } from "@/actions/sprints";
import { formatSprintRange } from "@/lib/schedule";

interface SprintRow {
  id: string;
  name: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  published_at: string | null;
  archived_at: string | null;
  removed_at: string | null;
}

interface SprintCard extends SprintRow {
  done: number;
  total: number;
}

function compareDated(a: SprintRow, b: SprintRow): number {
  const aDated = Boolean(a.start_date);
  const bDated = Boolean(b.start_date);
  if (aDated && !bDated) return -1;
  if (!aDated && bDated) return 1;
  if (aDated && bDated) {
    return (a.start_date ?? "").localeCompare(b.start_date ?? "");
  }
  return (a.published_at ?? "").localeCompare(b.published_at ?? "");
}

function SprintCardView({ sprint }: { sprint: SprintCard }): ReactElement {
  const dash = C2_COPY.admin.dashboard;
  const range =
    sprint.start_date && sprint.end_date
      ? formatSprintRange(sprint.start_date, sprint.end_date)
      : dash.noDates;
  return (
    <div className="c2-metric-card">
      <span className="c2-form-label">
        {sprint.name}{" "}
        <span className={`c2-badge c2-badge--${sprint.status}`}>{sprint.status}</span>
        {sprint.removed_at ? (
          <span className="c2-badge c2-badge--removed">{dash.removedTag}</span>
        ) : null}
      </span>
      <span className="c2-metric-note">
        {range} · {dash.slotsProgress(sprint.done, sprint.total)}
      </span>
      <span className="c2-btn-group">
        <Link href={`/admin/sprint-lifecycle?sprint=${sprint.id}`} className="c2-btn c2-btn--secondary">
          {dash.openLifecycle}
        </Link>
        <Link href={`/admin/topics?sprint=${sprint.id}`} className="c2-btn c2-btn--secondary">
          {dash.openTopics}
        </Link>
      </span>
    </div>
  );
}


export default function AdminDashboardPage() {
  const [cards, setCards] = useState<SprintCard[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dash = C2_COPY.admin.dashboard;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = (await listSprints()) as SprintRow[];
        const withSlots = await Promise.all(
          rows.map(async (row) => {
            try {
              const slots = await listSlots(row.id);
              return {
                ...row,
                done: slots.filter((slot) => slot.completed_at).length,
                total: slots.length,
              };
            } catch {
              return { ...row, done: 0, total: 0 };
            }
          }),
        );
        if (!cancelled) setCards(withSlots);
      } catch {
        if (!cancelled) setError("Could not load sprints. Sign in again and retry.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const live = cards.filter((c) => !c.removed_at);
  const published = live.filter((c) => c.status === "published").sort(compareDated);
  const current = published[0] ?? null;
  const scheduled = [
    ...live.filter((c) => c.status === "draft"),
    ...published.slice(1),
  ].sort(compareDated);
  const past = cards
    .filter((c) => c.removed_at || c.status === "archived")
    .sort(
      (a, b) =>
        (b.archived_at ?? b.published_at ?? "").localeCompare(
          a.archived_at ?? a.published_at ?? "",
        ),
    );

  return (
    <C2Page courseTitle="Admin Dashboard" idPrefix="admin-home" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Admin Dashboard</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <p className="c2-muted-text">{C2_COPY.admin.dashboardStartNote}</p>
        {error && <p className="c2-error" role="alert">{error}</p>}
        {!loaded && !error && <p className="c2-muted-text">Loading sprints…</p>}

        {loaded && (
          <>
            <section aria-label={dash.currentTitle}>
              <p className="c2-kicker">{dash.currentKicker}</p>
              <h2 className="c2-heading-large">{dash.currentTitle}</h2>
              {current ? (
                <div className="c2-admin-metrics">
                  <SprintCardView sprint={current} />
                </div>
              ) : (
                <p className="c2-empty-state">{dash.currentEmpty}</p>
              )}
            </section>

            <section aria-label={dash.scheduledTitle}>
              <p className="c2-kicker">{dash.scheduledKicker}</p>
              <h2 className="c2-heading-large">{dash.scheduledTitle}</h2>
              {scheduled.length > 0 ? (
                <div className="c2-admin-metrics">
                  {scheduled.map((sprint) => (
                    <SprintCardView key={sprint.id} sprint={sprint} />
                  ))}
                </div>
              ) : (
                <p className="c2-empty-state">{dash.scheduledEmpty}</p>
              )}
            </section>

            <section aria-label={dash.pastTitle}>
              <p className="c2-kicker">{dash.pastKicker}</p>
              <h2 className="c2-heading-large">{dash.pastTitle}</h2>
              {past.length > 0 ? (
                <div className="c2-admin-metrics">
                  {past.map((sprint) => (
                    <SprintCardView key={sprint.id} sprint={sprint} />
                  ))}
                </div>
              ) : (
                <p className="c2-empty-state">{dash.pastEmpty}</p>
              )}
            </section>

            <p className="c2-muted-text">
              <Link href="/admin/usage">{dash.usageLink}</Link>
            </p>
          </>
        )}

        <nav aria-label={C2_COPY.admin.dashboardWorkflowAria} className="c2-admin-metrics">
          {C2_COPY.admin.sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="c2-metric-card"
            >
              <span className="c2-form-label">{section.label}</span>
              <span className="c2-metric-note">{section.note}</span>
            </Link>
          ))}
        </nav>
      </div>
    </C2Page>
  );
}
