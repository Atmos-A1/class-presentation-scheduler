"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import {
  assignTopicsToPresenters,
  listActivePresenters,
  listActiveTopics,
} from "@/actions/topics";
import { acceptStage1Draw, getDrawDraft, listSprints } from "@/actions/sprints";
import { validateStage1Assignments, validateStage1Counts } from "@/lib/m3-rules";

interface SprintLite {
  id: string;
  name: string;
  status: string;
  draw_topic_accepted_at: string | null;
}

interface Topic {
  id: string;
  title: string;
  discipline: string;
}

interface Presenter {
  id: string;
  name: string;
}

interface Assignment {
  topicId: string;
  presenterId: string;
}

function parseDraft(value: unknown): Assignment[] {
  if (!Array.isArray(value)) return [];
  const out: Assignment[] = [];
  for (const item of value) {
    if (
      typeof item === "object" &&
      item !== null &&
      typeof (item as Record<string, unknown>).topicId === "string" &&
      typeof (item as Record<string, unknown>).presenterId === "string"
    ) {
      const record = item as Record<string, unknown>;
      out.push({ topicId: record.topicId as string, presenterId: record.presenterId as string });
    }
  }
  return out;
}

export default function Stage1DrawPage() {
  const router = useRouter();
  const [sprints, setSprints] = useState<SprintLite[]>([]);
  const [sprintId, setSprintId] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [presenters, setPresenters] = useState<Presenter[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [acceptedAt, setAcceptedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function loadSprint(id: string, list: SprintLite[]) {
    setSprintId(id);
    setError(null);
    setMessage(null);
    setAcceptedAt(list.find((row) => row.id === id)?.draw_topic_accepted_at ?? null);
    if (!id) {
      setTopics([]);
      setPresenters([]);
      setAssignments([]);
      return;
    }
    try {
      const [topicRows, presenterRows, draft] = await Promise.all([
        listActiveTopics(id),
        listActivePresenters(),
        getDrawDraft(id, "topic"),
      ]);
      setTopics(topicRows);
      setPresenters(presenterRows);
      setAssignments(parseDraft(draft));
    } catch {
      setError("Could not load the sprint. Sign in again and retry.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = (await listSprints()) as SprintLite[];
        if (cancelled) return;
        setSprints(list);
        const wanted = new URLSearchParams(window.location.search).get("sprint") ?? "";
        const first = list.find((row) => row.id === wanted) ?? list[0];
        if (first) {
          const [topicRows, presenterRows, draft] = await Promise.all([
            listActiveTopics(first.id),
            listActivePresenters(),
            getDrawDraft(first.id, "topic"),
          ]);
          if (cancelled) return;
          setSprintId(first.id);
          setAcceptedAt(first.draw_topic_accepted_at);
          setTopics(topicRows);
          setPresenters(presenterRows);
          setAssignments(parseDraft(draft));
        }
      } catch {
        if (!cancelled) setError("Could not load the sprint. Sign in again and retry.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function draw() {
    const countErrors = validateStage1Counts(topics.length, presenters.length);
    if (countErrors.length > 0) {
      setError(countErrors.join(" "));
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await assignTopicsToPresenters(
        topics.length,
        presenters.length,
        topics,
        presenters,
      );
      setAssignments(result);
      setMessage("Preview generated. Accept to save it, or rerun.");
    } catch {
      setError("Draw failed. Check topics, presenters, and the DeepSeek configuration.");
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    if (!sprintId || assignments.length === 0) return;
    if (
      assignments.length !== topics.length ||
      !validateStage1Assignments(assignments, topics.length, presenters.length)
    ) {
      setError("Assignments must cover every topic and stay balanced (1–2 topics per presenter).");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await acceptStage1Draw(sprintId, assignments);
      const list = (await listSprints()) as SprintLite[];
      setSprints(list);
      const accepted = list.find((row) => row.id === sprintId)?.draw_topic_accepted_at ?? null;
      setAcceptedAt(result.success ? accepted : acceptedAt);
      if (result.success) {
        setMessage("Stage 1 accepted and persisted.");
        router.push(`/admin/sprint-dates?sprint=${sprintId}&accepted=stage1`);
      } else {
        setError(result.error ?? "Accept failed.");
      }
    } catch {
      setError("Accept failed. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const presenterById = new Map(presenters.map((presenter) => [presenter.id, presenter]));

  return (
    <C2Page courseTitle="Stage 1 Draw" idPrefix="admin-stage1" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Stage 1: Topics → Presenters</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        {loaded && sprints.length === 0 ? (
          <>
            {error && (
              <p className="c2-error" role="alert">
                {error}
              </p>
            )}
            {!error && <p className="c2-empty-state">No sprints yet. Create a sprint first.</p>}
          </>
        ) : (
          <>
            <div className="c2-form-group">
              <label htmlFor="stage1-sprint" className="c2-form-label">
                Sprint
              </label>
              <select
                id="stage1-sprint"
                className="c2-input"
                value={sprintId}
                onChange={(event) => {
                  const id = event.target.value;
                  setBusy(true);
                  void (async () => {
                    try {
                      await loadSprint(id, sprints);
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

            <p className="c2-muted-text">
              {topics.length} topics · {presenters.length} presenters. Balanced allocation: 1–2 topics per presenter, every presenter gets at least one.
            </p>
            <p className="c2-muted-text">
              {acceptedAt ? `Stage 1 accepted at ${acceptedAt}.` : "Stage 1 is not accepted yet."}
            </p>

            {error && <p className="c2-error" role="alert">{error}</p>}
            {message && <p className="c2-success" role="status">{message}</p>}

            <div className="c2-btn-group">
              <button
                type="button"
                className="c2-btn c2-btn--primary"
                onClick={() => void draw()}
                disabled={busy || topics.length === 0 || presenters.length === 0}
              >
                {busy ? "Working…" : assignments.length > 0 ? "Rerun Stage 1 Draw" : "Start Stage 1 Draw"}
              </button>
              {assignments.length > 0 && (
                <button
                  type="button"
                  className="c2-btn c2-btn--secondary"
                  onClick={() => void accept()}
                  disabled={busy}
                >
                  Accept Stage 1
                </button>
              )}
            </div>

            {assignments.length > 0 && (
              <section aria-label="Stage 1 preview">
                <h2 className="c2-heading-large">Preview ({assignments.length} assignments)</h2>
                <ul>
                  {assignments.map((assignment) => (
                    <li key={assignment.topicId} className="c2-form-row">
                      <span>
                        {topicById.get(assignment.topicId)?.title ?? assignment.topicId} →{" "}
                        {presenterById.get(assignment.presenterId)?.name ?? assignment.presenterId}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </C2Page>
  );
}
