"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { createSprint, listSprints } from "@/actions/sprints";

export default function NewSprintPage() {
  const router = useRouter();
  const [name, setName] = useState("Sprint 1");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [topicTarget, setTopicTarget] = useState(30);
  const [suggestionLoaded, setSuggestionLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listSprints();
        if (cancelled) return;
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
    formData.set("endDate", endDate);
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
            <input
              id="start-date"
              name="startDate"
              type="date"
              className="c2-input"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              required
            />
          </div>
          <div className="c2-form-group">
            <label htmlFor="end-date" className="c2-form-label">
              End date
            </label>
            <input
              id="end-date"
              name="endDate"
              type="date"
              className="c2-input"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              required
            />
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
