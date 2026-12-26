"use client";

import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { useState, useEffect } from "react";
import { listPresenters, addPresenter, removePresenter, renamePresenter } from "@/actions/roster";
interface PresenterRow {
  id: string;
  name: string;
  removed_at: string | null;
}

export default function RosterPage() {
  const [presenters, setPresenters] = useState<PresenterRow[]>([]);
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      const rows = await listPresenters();
      setPresenters(rows);
    } catch {
      setError("Could not load presenters. Sign in again and retry.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listPresenters();
        if (!cancelled) setPresenters(rows);
      } catch {
        if (!cancelled) setError("Could not load presenters. Sign in again and retry.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await addPresenter(name);
      if (!res.success) {
        setError(res.error ?? "Could not add presenter.");
        return;
      }
      setName("");
      await refresh();
    } catch {
      setError("Could not add presenter. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await removePresenter(id);
      if (!res.success) {
        setError(res.error ?? "Could not remove presenter.");
        return;
      }
      await refresh();
    } catch {
      setError("Could not remove presenter. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRename(presenter: PresenterRow) {
    const newName = window.prompt("New name", presenter.name);
    if (!newName || !newName.trim() || newName.trim() === presenter.name) return;
    setBusy(true);
    setError(null);
    try {
      const res = await renamePresenter(presenter.id, newName.trim());
      if (!res.success) {
        setError(res.error ?? "Could not rename presenter.");
        return;
      }
      await refresh();
    } catch {
      setError("Could not rename presenter. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  const active = presenters.filter((p) => !p.removed_at);

  return (
    <C2Page courseTitle="Roster" idPrefix="admin-roster" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Roster</h1>
      </div>

      <div className="c2-form-screen">
        <AdminNav />
        <h2 className="c2-heading-large">Presenters</h2>

        <form onSubmit={handleAdd} className="c2-form-row">
          <div className="c2-form-group">
            <label htmlFor="presenter-name" className="c2-form-label">
              Presenter name
            </label>
            <input
              id="presenter-name"
              name="presenter_name"
              type="text"
              className="c2-input"
              placeholder="Presenter name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
          </div>
          <button type="submit" className="c2-btn c2-btn--primary" disabled={busy || !name.trim()}>
            Add
          </button>
        </form>

        {error && (
          <p className="c2-error" role="alert">
            {error}
          </p>
        )}

        {!loaded ? (
          <p className="c2-muted-text">Loading presenters…</p>
        ) : active.length === 0 && !error ? (
          <p className="c2-empty-state" id="roster-empty">
            No presenters yet. Add presenters who will present topics in sprints.
          </p>
        ) : (
          <ul>
            {active.map((p) => (
              <li key={p.id} className="c2-form-row">
                <span>{p.name}</span>
                <button
                  onClick={() => void handleRename(p)}
                  className="c2-btn c2-btn--secondary"
                  disabled={busy}
                >
                  Rename
                </button>
                <button
                  onClick={() => void handleRemove(p.id)}
                  className="c2-btn c2-btn--secondary"
                  disabled={busy}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="c2-muted-text">
          Presenter names are stored for reference only. Removal is blocked when a presenter is assigned to an active (non-archived, accepted/published) slot.
        </p>
      </div>
    </C2Page>
  );
}
