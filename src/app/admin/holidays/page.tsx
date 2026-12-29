"use client";

import { useEffect, useState } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { C2_COPY } from "@/content/copy";
import {
  addPublicHoliday,
  listHolidayConflicts,
  listPublicHolidays,
  removePublicHoliday,
  type HolidayConflict,
} from "@/actions/holidays";

interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

export default function HolidaysPage() {
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [conflicts, setConflicts] = useState<HolidayConflict[]>([]);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const [rows, conflictRows] = await Promise.all([
        listPublicHolidays(),
        listHolidayConflicts(),
      ]);
      setHolidays(rows);
      setConflicts(conflictRows);
    } catch {
      setError("Could not load holidays. Sign in again and retry.");
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [rows, conflictRows] = await Promise.all([
          listPublicHolidays(),
          listHolidayConflicts(),
        ]);
        if (cancelled) return;
        setHolidays(rows);
        setConflicts(conflictRows);
      } catch {
        if (!cancelled) setError("Could not load holidays. Sign in again and retry.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date || !name.trim() || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const formData = new FormData();
    formData.set("date", date);
    formData.set("name", name);
    try {
      const result = await addPublicHoliday(formData);
      if (!result.success) {
        setError(result.error ?? "Could not add the holiday.");
        return;
      }
      setDate("");
      setName("");
      setMessage("Public holiday added. Existing dates were not moved or removed.");
      await refresh();
    } catch {
      setError("Could not add the holiday. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(id: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await removePublicHoliday(id);
      if (!result.success) {
        setError(result.error ?? "Could not remove the holiday.");
        return;
      }
      setMessage("Public holiday removed.");
      await refresh();
    } catch {
      setError("Could not remove the holiday. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <C2Page courseTitle="Holidays" idPrefix="admin-holidays" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">{C2_COPY.admin.sections.find((s) => s.href === "/admin/holidays")?.label ?? "Holidays"}</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <p className="c2-muted-text">
          Global public holidays do not count towards the 30-weekday sprint window and cannot be
          scheduled. Adding a holiday later only warns about existing dates; nothing is moved or
          removed automatically.
        </p>
        {message && <p className="c2-success" role="status">{message}</p>}
        {error && <p className="c2-error" role="alert">{error}</p>}

        <form onSubmit={handleAdd} className="c2-form-card">
          <h2 className="c2-heading-large">Add a public holiday</h2>
          <div className="c2-form-row">
            <div className="c2-form-group">
              <label htmlFor="holiday-date" className="c2-form-label">Date</label>
              <input
                id="holiday-date"
                type="date"
                className="c2-input"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                disabled={busy}
                required
              />
            </div>
            <div className="c2-form-group">
              <label htmlFor="holiday-name" className="c2-form-label">Name</label>
              <input
                id="holiday-name"
                type="text"
                className="c2-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={busy}
                required
              />
            </div>
          </div>
          <button
            type="submit"
            className="c2-btn c2-btn--primary"
            disabled={busy || !date || !name.trim()}
          >
            Add holiday
          </button>
        </form>

        {!loaded ? (
          <p className="c2-muted-text">Loading holidays…</p>
        ) : holidays.length === 0 ? (
          <p className="c2-empty-state">No public holidays configured yet.</p>
        ) : (
          <ul>
            {holidays.map((holiday) => (
              <li key={holiday.id} className="c2-form-row">
                <span>
                  {holiday.date} — {holiday.name}
                </span>
                <ConfirmButton
                  label="Remove"
                  confirmLabel="Confirm remove"
                  cancelLabel="Cancel"
                  message={`Remove ${holiday.name} on ${holiday.date}? Existing scheduled dates will remain in place.`}
                  className="c2-btn c2-btn--secondary"
                  disabled={busy}
                  onConfirm={() => handleRemove(holiday.id)}
                />
              </li>
            ))}
          </ul>
        )}

        <section aria-label="Holiday warnings">
          <h2 className="c2-heading-large">Existing date warnings</h2>
          {conflicts.length === 0 ? (
            <p className="c2-empty-state">No existing sprint dates fall on a public holiday.</p>
          ) : (
            <>
              <p className="c2-error" role="alert">
                {conflicts.length} existing date{conflicts.length === 1 ? "" : "s"} fall on a
                public holiday. Nothing was moved or removed; review them on Sprint Dates.
              </p>
              <ul>
                {conflicts.map((conflict) => (
                  <li
                    key={`${conflict.holidayId}-${conflict.sprintId}-${conflict.date}`}
                    className="c2-form-row"
                  >
                    <span>
                      {conflict.date} · {conflict.holidayName} · {conflict.sprintName}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </C2Page>
  );
}
