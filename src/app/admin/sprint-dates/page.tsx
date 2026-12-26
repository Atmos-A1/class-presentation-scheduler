"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import {
  addSprintDate,
  generateSprintDates,
  listSprintDates,
  listSprints,
  removeSprintDate,
} from "@/actions/sprints";
import { formatFullDate } from "@/lib/schedule";

interface SprintLite {
  id: string;
  name: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
}

interface DateRow {
  id: string;
  date: string;
  position: number;
}

const DATE_WARNING =
  "Editing dates clears Stage 2 acceptance. Stage 1 topic→presenter assignments stay accepted and unchanged. Rerun and re-accept Stage 2 to publish.";

export default function SprintDatesPage() {
  const [sprints, setSprints] = useState<SprintLite[]>([]);
  const [sprintId, setSprintId] = useState("");
  const [dates, setDates] = useState<DateRow[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [newDate, setNewDate] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function selectSprint(id: string, list: SprintLite[]) {
    setSprintId(id);
    setError(null);
    setMessage(null);
    if (!id) {
      setDates([]);
      return;
    }
    const sprint = list.find((row) => row.id === id);
    setStartDate(sprint?.start_date ?? "");
    setEndDate(sprint?.end_date ?? "");
    try {
      setDates(await listSprintDates(id));
    } catch {
      setError("Could not load sprint dates. Sign in again and retry.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = (await listSprints()) as SprintLite[];
        if (cancelled) return;
        setSprints(list);
        const params = new URLSearchParams(window.location.search);
        const wanted = params.get("sprint") ?? "";
        const first = list.find((row) => row.id === wanted) ?? list[0];
        if (params.get("accepted") === "stage1") {
          setMessage("Stage 1 accepted and persisted. Generate or edit the date list, then continue to Stage 2.");
        }
        if (first) {
          setSprintId(first.id);
          setStartDate(first.start_date ?? "");
          setEndDate(first.end_date ?? "");
          const rows = await listSprintDates(first.id);
          if (!cancelled) setDates(rows);
        }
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

  async function run(
    action: () => Promise<{ success: boolean; error?: string }>,
    okMessage: string,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await action();
      if (!result.success) {
        setError(result.error ?? "Action failed.");
        return false;
      }
      setMessage(okMessage);
      if (sprintId) setDates(await listSprintDates(sprintId));
      return true;
    } catch {
      setError("Action failed. Sign in again and retry.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sprintId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const formData = new FormData();
    formData.set("sprintId", sprintId);
    formData.set("startDate", startDate);
    formData.set("endDate", endDate);
    try {
      const result = await generateSprintDates(formData);
      if (!result.success) {
        setError(result.error ?? "Could not generate dates.");
        return;
      }
      setMessage(`Generated ${result.count ?? 0} dates. ${DATE_WARNING}`);
      setDates(await listSprintDates(sprintId));
    } catch {
      setError("Could not generate dates. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sprintId || !newDate) return;
    const formData = new FormData();
    formData.set("sprintId", sprintId);
    formData.set("date", newDate);
    const ok = await run(() => addSprintDate(formData), `Added ${newDate}. ${DATE_WARNING}`);
    if (ok) setNewDate("");
  }

  if (loaded && sprints.length === 0) {
    return (
      <C2Page courseTitle="Sprint Dates" idPrefix="admin-dates" variant="admin">
        <div className="c2-page-header">
          <h1 className="c2-heading-xlarge">Sprint Dates</h1>
        </div>
        <div className="c2-form-screen">
          <AdminNav />
          {error && (
            <p className="c2-error" role="alert">
              {error}
            </p>
          )}
          {!error && <p className="c2-empty-state">No sprints yet. Create a sprint first.</p>}
        </div>
      </C2Page>
    );
  }

  return (
    <C2Page courseTitle="Sprint Dates" idPrefix="admin-dates" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Sprint Dates</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <div className="c2-form-group">
          <label htmlFor="dates-sprint" className="c2-form-label">
            Sprint
          </label>
          <select
            id="dates-sprint"
            className="c2-input"
            value={sprintId}
            onChange={(event) => {
              const id = event.target.value;
              setBusy(true);
              void (async () => {
                try {
                  await selectSprint(id, sprints);
                } finally {
                  setBusy(false);
                }
              })();
            }}
            disabled={busy}
          >
            {sprints.map((sprint) => (
              <option key={sprint.id} value={sprint.id}>
                {sprint.name} ({sprint.status})
              </option>
            ))}
          </select>
        </div>

        <p className="c2-muted-text">{DATE_WARNING}</p>

        <form onSubmit={handleGenerate} className="c2-form-card">
          <div className="c2-form-row">
            <div className="c2-form-group">
              <label htmlFor="dates-start" className="c2-form-label">
                Start date
              </label>
              <input
                id="dates-start"
                type="date"
                className="c2-input"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
              />
            </div>
            <div className="c2-form-group">
              <label htmlFor="dates-end" className="c2-form-label">
                End date
              </label>
              <input
                id="dates-end"
                type="date"
                className="c2-input"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                required
              />
            </div>
          </div>
          <button type="submit" className="c2-btn c2-btn--primary" disabled={busy || !sprintId}>
            Generate dates from range
          </button>
        </form>

        <form onSubmit={handleAdd} className="c2-form-row">
          <label htmlFor="dates-add" className="c2-form-label">
            Add one date
          </label>
          <input
            id="dates-add"
            type="date"
            className="c2-input"
            value={newDate}
            onChange={(event) => setNewDate(event.target.value)}
          />
          <button
            type="submit"
            className="c2-btn c2-btn--secondary"
            disabled={busy || !newDate || !sprintId}
          >
            Add date
          </button>
        </form>

        {error && <p className="c2-error" role="alert">{error}</p>}
        {message && <p className="c2-success" role="status">{message}</p>}
        {sprintId && dates.length > 0 && (
          <div className="c2-btn-group">
            <Link
              href={`/admin/stage-2?sprint=${sprintId}`}
              className="c2-btn c2-btn--secondary"
            >
              Continue to Stage 2
            </Link>
          </div>
        )}

        <h2 className="c2-heading-large">Date list ({dates.length})</h2>
        {dates.length === 0 ? (
          <p className="c2-empty-state" id="dates-empty">
            No dates configured. Generate weekday dates from the sprint range or add individual dates.
          </p>
        ) : (
          <ul>
            {dates.map((row) => (
              <li key={row.id} className="c2-form-row">
                <span>
                  {row.position}. {row.date} ({formatFullDate(row.date)})
                </span>
                <button
                  type="button"
                  className="c2-btn c2-btn--secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(() => removeSprintDate(row.id), `Removed ${row.date}. ${DATE_WARNING}`)
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </C2Page>
  );
}
