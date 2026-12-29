"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { DateWindowPicker } from "@/components/admin/date-window-picker";
import {
  addSprintDate,
  attachDatesToSlots,
  generateSprintDates,
  listSprintDates,
  listSlots,
  listSprints,
  removeSprintDate,
} from "@/actions/sprints";
import { formatFullDate, getTodayInTimeZone } from "@/lib/schedule";
import { listPublicHolidays } from "@/actions/holidays";
import { getSiteSettings } from "@/actions/settings";
import { normalizeWeekdays } from "@/lib/settings";

interface SprintLite {
  id: string;
  name: string;
  status: string;
}

interface DateRow {
  id: string;
  date: string;
  position: number;
}

interface SlotRow {
  id: string;
  presentation_date: string | null;
  completed_at: string | null;
}

const DATE_WARNING =
  "Editing dates clears Stage 2 acceptance. Stage 1 topic→presenter assignments stay accepted and unchanged. Rerun and re-accept Stage 2 to publish.";

export default function SprintDatesPage() {
  const [sprints, setSprints] = useState<SprintLite[]>([]);
  const [sprintId, setSprintId] = useState("");
  const [dates, setDates] = useState<DateRow[]>([]);
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [holidays, setHolidays] = useState<Array<{ id: string; date: string; name: string }>>([]);
  const [activeWeekdays, setActiveWeekdays] = useState<string[]>([
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
  ]);
  const [startDate, setStartDate] = useState("");
  const [minDate, setMinDate] = useState("");
  const [maxDate, setMaxDate] = useState("");
  const [newDate, setNewDate] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  async function selectSprint(id: string) {
    setSprintId(id);
    setError(null);
    setMessage(null);
    if (!id) {
      setDates([]);
      setSlots([]);
      return;
    }
    try {
      const [dateRows, slotRows, holidayRows, settings] = await Promise.all([
        listSprintDates(id),
        listSlots(id),
        listPublicHolidays(),
        getSiteSettings(),
      ]);
      setDates(dateRows);
      setSlots(slotRows);
      setHolidays(holidayRows);
      setActiveWeekdays(
        normalizeWeekdays(settings?.active_weekdays ?? "Mon,Tue,Wed,Thu,Fri"),
      );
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
        const today = getTodayInTimeZone(new Date(), "Africa/Lagos");
        setMinDate(today);
        setMaxDate(`${today.slice(0, 4)}-12-31`);
        setSprints(list);
        const params = new URLSearchParams(window.location.search);
        const wanted = params.get("sprint") ?? "";
        const first = list.find((row) => row.id === wanted) ?? list[0];
        if (params.get("accepted") === "stage1") {
          setMessage("Stage 1 accepted and persisted. Generate or edit the date list, then continue to Stage 2.");
        }
        if (first) {
          setSprintId(first.id);
          const [rows, slotRows, holidayRows, settings] = await Promise.all([
            listSprintDates(first.id),
            listSlots(first.id),
            listPublicHolidays(),
            getSiteSettings(),
          ]);
          if (!cancelled) {
            setDates(rows);
            setSlots(slotRows);
            setHolidays(holidayRows);
            setActiveWeekdays(
              normalizeWeekdays(settings?.active_weekdays ?? "Mon,Tue,Wed,Thu,Fri"),
            );
          }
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

  async function handleGenerate(event?: React.FormEvent<HTMLFormElement>, confirmed = false) {
    if (event) event.preventDefault();
    if (!sprintId || !startDate) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const formData = new FormData();
    formData.set("sprintId", sprintId);
    formData.set("startDate", startDate);
    if (confirmed) formData.set("confirmClearCompletion", "1");
    try {
      const result = await generateSprintDates(formData);
      if (result.requiresConfirmation) {
        setConfirmation({
          message: result.error ?? "This will clear completion. Confirm to continue.",
          onConfirm: async () => {
            setConfirmation(null);
            await handleGenerate(undefined, true);
          },
        });
        return;
      }
      if (!result.success) {
        setError(result.error ?? "Could not generate dates.");
        return;
      }
      setMessage(`Generated ${result.count ?? 0} dates. ${DATE_WARNING}`);
      const [dateRows, slotRows] = await Promise.all([
        listSprintDates(sprintId),
        listSlots(sprintId),
      ]);
      setDates(dateRows);
      setSlots(slotRows);
    } catch {
      setError("Could not generate dates. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd(event?: React.FormEvent<HTMLFormElement>, confirmed = false) {
    if (event) event.preventDefault();
    if (!sprintId || !newDate) return;
    const formData = new FormData();
    formData.set("sprintId", sprintId);
    formData.set("date", newDate);
    if (confirmed) formData.set("confirmClearCompletion", "1");
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await addSprintDate(formData);
      if (result.requiresConfirmation) {
        setConfirmation({
          message: result.error ?? "This will clear completion. Confirm to continue.",
          onConfirm: async () => {
            setConfirmation(null);
            await handleAdd(undefined, true);
          },
        });
        return;
      }
      if (!result.success) {
        setError(result.error ?? "Action failed.");
        return;
      }
      setMessage(`Added ${newDate}. ${DATE_WARNING}`);
      const [dateRows, slotRows] = await Promise.all([
        listSprintDates(sprintId),
        listSlots(sprintId),
      ]);
      setDates(dateRows);
      setSlots(slotRows);
      setNewDate("");
    } catch {
      setError("Action failed. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAttachDates() {
    if (!sprintId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await attachDatesToSlots(sprintId, true);
      if (!result.success) {
        setError(result.error ?? "Could not attach dates.");
        return;
      }
      setMessage("Dates attached to slots.");
      const [dateRows, slotRows] = await Promise.all([
        listSprintDates(sprintId),
        listSlots(sprintId),
      ]);
      setDates(dateRows);
      setSlots(slotRows);
    } catch {
      setError("Could not attach dates. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveDate(dateId: string, confirmed = false) {
    if (!sprintId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await removeSprintDate(dateId, confirmed);
      if (result.requiresConfirmation) {
        setConfirmation({
          message: result.error ?? "This will clear completion. Confirm to continue.",
          onConfirm: async () => {
            setConfirmation(null);
            await handleRemoveDate(dateId, true);
          },
        });
        return;
      }
      if (!result.success) {
        setError(result.error ?? "Action failed.");
        return;
      }
      setMessage(`Removed date. ${DATE_WARNING}`);
      const [dateRows, slotRows] = await Promise.all([
        listSprintDates(sprintId),
        listSlots(sprintId),
      ]);
      setDates(dateRows);
      setSlots(slotRows);
    } catch {
      setError("Action failed. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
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
                  await selectSprint(id);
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

        <form onSubmit={(e) => void handleGenerate(e)} className="c2-form-card">
          <div className="c2-form-row">
            <div className="c2-form-group">
              <label htmlFor="dates-start" className="c2-form-label">
                Start date
              </label>
              <DateWindowPicker
                id="dates-start"
                value={startDate}
                onChange={setStartDate}
                minDate={minDate}
                maxDate={maxDate}
                activeWeekdays={activeWeekdays}
                holidays={holidays}
                disabled={busy || !sprintId}
              />
              <p className="c2-muted-text">
                Window contains 30 active weekdays; weekends and holidays do not count.
              </p>
            </div>
          </div>
          <button type="submit" className="c2-btn c2-btn--primary" disabled={busy || !sprintId}>
            Generate dates from range
          </button>
        </form>

        <form onSubmit={(e) => void handleAdd(e)} className="c2-form-row">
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
        {(() => {
          const holidayMap = new Map(holidays.map((h) => [h.date, h.name]));
          const affected = dates.filter((row) => holidayMap.has(row.date));
          if (affected.length === 0) return null;
          return (
            <div className="c2-error" role="alert">
              <p>
                Holiday warning: {affected.length} date{affected.length === 1 ? "" : "s"} fall on
                a public holiday. Nothing was moved or removed.
              </p>
              <ul>
                {affected.map((row) => (
                  <li key={row.id}>
                    {row.date} — {holidayMap.get(row.date)}
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}
        {confirmation && (
          <div className="c2-form-card" role="alert">
            <p>{confirmation.message}</p>
            <div className="c2-btn-group">
              <button
                type="button"
                className="c2-btn c2-btn--secondary"
                onClick={() => setConfirmation(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="c2-btn c2-btn--danger"
                onClick={() => void confirmation.onConfirm()}
              >
                Confirm
              </button>
            </div>
          </div>
        )}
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
            No dates configured. Generate weekday dates from a date range or add individual dates.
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
                  onClick={() => void handleRemoveDate(row.id, false)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        {sprintId && slots.length > 0 && slots.every((slot) => !slot.presentation_date) && (
          <section aria-label="Attach dates to slots">
            <h2 className="c2-heading-large">Attach dates to slots</h2>
            <p className="c2-muted-text">
              {slots.length} slot{slots.length === 1 ? "" : "s"} waiting for {dates.length} date
              {dates.length === 1 ? "" : "s"}. Dates attach in the existing slot order; topics,
              presenters, status and completion stay unchanged.
            </p>
            <ConfirmButton
              label="Attach dates to slots"
              confirmLabel="Confirm attach"
              cancelLabel="Cancel"
              message={`Attach ${dates.length} date${dates.length === 1 ? "" : "s"} to ${slots.length} existing slot${slots.length === 1 ? "" : "s"} in their current order?`}
              className="c2-btn c2-btn--primary"
              disabled={busy || dates.length === 0}
              onConfirm={handleAttachDates}
            />
          </section>
        )}
      </div>
    </C2Page>
  );
}
