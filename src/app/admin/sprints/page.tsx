"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { C2_COPY } from "@/content/copy";
import { listSprints, removeSprint, restoreSprint } from "@/actions/sprints";
import { formatSprintRange } from "@/lib/schedule";

interface SprintRow {
  id: string;
  name: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  removed_at: string | null;
}

export default function SprintsPage() {
  const [sprints, setSprints] = useState<SprintRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listSprints();
        if (!cancelled) setSprints(rows);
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

  async function handleRemove(id: string) {
    if (busy) return;
    const previous = sprints;
    const target = sprints.find((row) => row.id === id);
    // Drafts hard-delete; others soft-remove. Drop/mark locally first.
    if (target?.status === "draft") {
      setSprints((rows) => rows.filter((row) => row.id !== id));
    } else {
      setSprints((rows) =>
        rows.map((row) => (row.id === id ? { ...row, removed_at: new Date().toISOString() } : row)),
      );
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await removeSprint(id);
      if (!result.success) {
        setSprints(previous);
        setError(result.error ?? "Could not remove sprint.");
        return;
      }
      setMessage(result.soft ? "Sprint removed (restorable)." : "Draft sprint deleted.");
    } catch {
      setSprints(previous);
      setError("Could not remove sprint. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(id: string) {
    if (busy) return;
    const previous = sprints;
    setSprints((rows) =>
      rows.map((row) => (row.id === id ? { ...row, removed_at: null } : row)),
    );
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await restoreSprint(id);
      if (!result.success) {
        setSprints(previous);
        setError(result.error ?? "Could not restore sprint.");
        return;
      }
      setMessage("Sprint restored.");
    } catch {
      setSprints(previous);
      setError("Could not restore sprint. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <C2Page courseTitle="Sprints" idPrefix="admin-sprints" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Sprints</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <Link href="/admin/sprints/new" className="c2-btn c2-btn--primary">
          New sprint
        </Link>
        {error && <p className="c2-error" role="alert">{error}</p>}
        {message && <p className="c2-success" role="status">{message}</p>}
        {!loaded ? (
          <p className="c2-muted-text">Loading sprints…</p>
        ) : sprints.length === 0 && !error ? (
          <p className="c2-empty-state" id="sprints-empty">
            No sprints yet. Create your first sprint to get started.
          </p>
        ) : (
          <ul>
            {sprints.map((sprint) => (
              <li key={sprint.id} className="c2-form-row">
                <span>
                  {sprint.name}{" "}
                  <span className={`c2-badge c2-badge--${sprint.status}`}>
                    {sprint.status}
                  </span>
                  {sprint.start_date && sprint.end_date
                    ? ` · ${formatSprintRange(sprint.start_date, sprint.end_date)}`
                    : " · no date range"}
                  {sprint.removed_at ? " · removed" : ""}
                </span>
                {sprint.removed_at ? (
                  <button
                    type="button"
                    className="c2-btn c2-btn--secondary"
                    disabled={busy}
                    onClick={() => void handleRestore(sprint.id)}
                  >
                    Restore
                  </button>
                ) : sprint.status === "draft" ? (
                  <ConfirmButton
                    label={C2_COPY.admin.confirm.deleteDraft.label}
                    confirmLabel={C2_COPY.admin.confirm.deleteDraft.confirmLabel}
                    cancelLabel={C2_COPY.admin.confirm.cancel}
                    message={C2_COPY.admin.confirm.deleteDraft.message(sprint.name)}
                    className="c2-btn c2-btn--danger"
                    disabled={busy}
                    onConfirm={() => handleRemove(sprint.id)}
                  />
                ) : (
                  <ConfirmButton
                    label={C2_COPY.admin.confirm.removeSprint.label}
                    confirmLabel={C2_COPY.admin.confirm.removeSprint.confirmLabel}
                    cancelLabel={C2_COPY.admin.confirm.cancel}
                    message={C2_COPY.admin.confirm.removeSprint.message(sprint.name)}
                    className="c2-btn c2-btn--secondary"
                    disabled={busy}
                    onConfirm={() => handleRemove(sprint.id)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </C2Page>
  );
}
