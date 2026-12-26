"use client";

import { useEffect, useState } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { getSiteSettings, updateSiteSettings } from "@/actions/settings";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function SettingsPage() {
  const [courseTitle, setCourseTitle] = useState("");
  const [timezone, setTimezone] = useState("Africa/Lagos");
  const [weekdays, setWeekdays] = useState<string[]>(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  const [revealLeadDays, setRevealLeadDays] = useState(3);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const settings = await getSiteSettings();
        if (cancelled) return;
        if (settings) {
          setCourseTitle(settings.course_title);
          setTimezone(settings.timezone);
          setWeekdays(
            settings.active_weekdays
              .split(",")
              .map((day) => day.trim())
              .filter(Boolean),
          );
          setRevealLeadDays(settings.reveal_lead_days);
        } else if (!cancelled) {
          setError("Could not load settings. Sign in again and retry.");
          setLoadFailed(true);
        }
      } catch {
        if (!cancelled) {
          setError("Could not load settings. Sign in again and retry.");
          setLoadFailed(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleWeekday(day: string) {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    const formData = new FormData();
    formData.set("course_title", courseTitle);
    formData.set("timezone", timezone);
    formData.set("active_weekdays", weekdays.join(","));
    formData.set("reveal_lead_days", String(revealLeadDays));
    try {
      const result = await updateSiteSettings(formData);
      if (result.success) setMessage("Settings saved.");
      else setError(result.error ?? "Could not save settings.");
    } catch {
      setError("Could not save settings. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <C2Page courseTitle="Settings" idPrefix="admin-settings" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Settings</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        {loading ? (
          <p className="c2-muted-text">Loading settings…</p>
        ) : loadFailed ? (
          <p className="c2-error" role="alert">
            {error ?? "Could not load settings. Sign in again and retry."}
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="c2-form-card">
            <div className="c2-form-group">
              <label htmlFor="course-title" className="c2-form-label">
                Course title
              </label>
              <input
                id="course-title"
                name="course_title"
                type="text"
                className="c2-input"
                value={courseTitle}
                onChange={(event) => setCourseTitle(event.target.value)}
                required
              />
            </div>
            <div className="c2-form-group">
              <label htmlFor="timezone" className="c2-form-label">
                Timezone (IANA)
              </label>
              <input
                id="timezone"
                name="timezone"
                type="text"
                className="c2-input"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                required
              />
            </div>
            <fieldset className="c2-form-group">
              <legend className="c2-form-label">Active weekdays</legend>
              <div className="c2-form-checks">
                {WEEKDAYS.map((day) => (
                  <label key={day} className="c2-form-check">
                    <input
                      type="checkbox"
                      checked={weekdays.includes(day)}
                      onChange={() => toggleWeekday(day)}
                    />
                    {day}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="c2-form-group">
              <label htmlFor="reveal-lead-days" className="c2-form-label">
                Up Next reveal lead days
              </label>
              <input
                id="reveal-lead-days"
                name="reveal_lead_days"
                type="number"
                min="0"
                max="30"
                className="c2-input"
                value={revealLeadDays}
                onChange={(event) => setRevealLeadDays(Number(event.target.value))}
                required
              />
            </div>
            {error && <p className="c2-error" role="alert">{error}</p>}
            {message && <p className="c2-success" role="status">{message}</p>}
            <button type="submit" className="c2-btn c2-btn--primary" disabled={busy}>
              {busy ? "Saving…" : "Save settings"}
            </button>
          </form>
        )}
      </div>
    </C2Page>
  );
}
