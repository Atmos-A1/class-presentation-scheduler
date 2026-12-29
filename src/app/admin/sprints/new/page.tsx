"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { DateWindowPicker } from "@/components/admin/date-window-picker";
import { createSprint, listSprints } from "@/actions/sprints";
import { getSiteSettings } from "@/actions/settings";
import { listPublicHolidays } from "@/actions/holidays";
import { getTodayInTimeZone } from "@/lib/schedule";
import { normalizeWeekdays } from "@/lib/settings";

export default function NewSprintPage() {
  const router = useRouter();
  const [name, setName] = useState("Sprint 1");
  const [startDate, setStartDate] = useState("");
  const [minDate, setMinDate] = useState("");
  const [maxDate, setMaxDate] = useState("");
  const [activeWeekdays, setActiveWeekdays] = useState<string[]>([
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
  ]);
  const [holidays, setHolidays] = useState<Array<{ id: string; date: string; name: string }>>([]);
  const [topicTarget, setTopicTarget] = useState(30);
  const [suggestionLoaded, setSuggestionLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [rows, settings, holidayRows] = await Promise.all([
          listSprints(),
          getSiteSettings(),
          listPublicHolidays(),
        ]);
        if (cancelled) return;
        const today = getTodayInTimeZone(new Date(), "Africa/Lagos");
        setMinDate(today);
        setMaxDate(`${today.slice(0, 4)}-12-31`);
        setActiveWeekdays(
          normalizeWeekdays(settings?.active_weekdays ?? "Mon,Tue,Wed,Thu,Fri"),
        );
        setHolidays(holidayRows);
        const numbers = rows
          .map((row) => /^Sprint (\d+)$/.exec(row.name)?.[1])
          .filter((value): value is string => Boolean(value))
          .map(Number);
        const next = (numbers.length > 0 ? Math.max(...numbers) : 0) + 1;
        if (!editedRef.current) setName(`Sprint ${next}`);
      } catch {
        if (!cancelled) setError("Could not check the next sprint number. Sign in again and retry.");
      } finally {
        if (!cancelled) setSuggestionLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("name", name);
    formData.set("startDate", startDate);
    formData.set("topicTarget", String(topicTarget));
    try {
      const result = await createSprint(formData);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      const sprintId =
        "sprintId" in result && typeof result.sprintId === "string"
          ? result.sprintId
          : null;
      router.push(
        sprintId ? `/admin/topics?sprint=${sprintId}&created=1` : "/admin/topics",
      );
      router.refresh();
    } catch {
      setError("Could not create the sprint. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <C2Page courseTitle="New Sprint" idPrefix="admin-sprint-new" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">New Sprint</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <form onSubmit={handleSubmit} className="c2-form-card">
          <div className="c2-form-group">
            <label htmlFor="sprint-name" className="c2-form-label">
              Sprint name
            </label>
            <input
              id="sprint-name"
              name="name"
              type="text"
              required
              className="c2-input"
              value={name}
              onChange={(event) => {
                editedRef.current = true;
                setName(event.target.value);
              }}
            />
            {!suggestionLoaded && <span className="c2-muted-text">Checking next sprint number…</span>}
          </div>
          <div className="c2-form-group">
            <label htmlFor="topic-target" className="c2-form-label">
              Topic target
            </label>
            <input
              id="topic-target"
              name="topicTarget"
              type="number"
              min="1"
              className="c2-input"
              value={topicTarget}
              onChange={(event) => setTopicTarget(Number(event.target.value))}
              required
            />
          </div>
          <div className="c2-form-group">
            <label htmlFor="start-date" className="c2-form-label">
              Start date
            </label>
            <DateWindowPicker
              id="start-date"
              value={startDate}
              onChange={setStartDate}
              minDate={minDate}
              maxDate={maxDate}
              activeWeekdays={activeWeekdays}
              holidays={holidays}
              disabled={busy}
            />
            <p className="c2-muted-text">
              The window is up to 30 active weekdays. Weekends and public holidays do not count.
            </p>
          </div>
          {error && <p className="c2-error" role="alert">{error}</p>}
          <button type="submit" className="c2-btn c2-btn--primary" disabled={busy}>
            {busy ? "Creating…" : "Create sprint"}
          </button>{" "}
          <Link href="/admin/sprints" className="c2-btn c2-btn--secondary">
            Cancel
          </Link>
        </form>
      </div>
    </C2Page>
  );
}
