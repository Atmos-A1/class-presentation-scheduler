"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import {
  assignPairsToDates,
  listActivePresenters,
  listActiveTopics,
} from "@/actions/topics";
import {
  acceptStage2Draw,
  acceptStage2Undated,
  getDrawDraft,
  listSprintDates,
  listSlots,
  listSprints,
  overrideStage2Draw,
} from "@/actions/sprints";
import { validateStage2 } from "@/lib/m3-rules";
import { formatFullDate } from "@/lib/schedule";

interface SprintLite {
  id: string;
  name: string;
  status: string;
  draw_topic_accepted_at: string | null;
  draw_date_accepted_at: string | null;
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

interface DateSlot {
  id: string;
  date: string;
  position: number;
}

interface SlotRow {
  id: string;
  topic_id: string;
  presenter_id: string;
  presentation_date: string | null;
}

interface Assignment {
  topicId: string;
  presenterId: string;
  dateId: string;
}

function parsePairs(
  value: unknown,
): Array<{ topicId: string; presenterId: string }> {
  if (!Array.isArray(value)) return [];
  const out: Array<{ topicId: string; presenterId: string }> = [];
  for (const item of value) {
    if (
      typeof item === "object" &&
      item !== null &&
      typeof (item as Record<string, unknown>).topicId === "string" &&
      typeof (item as Record<string, unknown>).presenterId === "string"
    ) {
      const record = item as Record<string, unknown>;
      out.push({
        topicId: record.topicId as string,
        presenterId: record.presenterId as string,
      });
    }
  }
  return out;
}

export default function Stage2DrawPage() {
  const router = useRouter();
  const [sprints, setSprints] = useState<SprintLite[]>([]);
  const [sprintId, setSprintId] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [presenters, setPresenters] = useState<Presenter[]>([]);
  const [pairs, setPairs] = useState<Array<{ topicId: string; presenterId: string }>>([]);
  const [dates, setDates] = useState<DateSlot[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [slotRows, setSlotRows] = useState<SlotRow[]>([]);
  const [swapA, setSwapA] = useState("");
  const [swapB, setSwapB] = useState("");
  const [moveSlot, setMoveSlot] = useState("");
  const [moveDate, setMoveDate] = useState("");
  const [acceptedAt, setAcceptedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  async function hydrate(id: string, list: SprintLite[]) {
    setSprintId(id);
    setError(null);
    setMessage(null);
    setAssignments([]);
    setSlotRows([]);
    const sprint = list.find((row) => row.id === id);
    setAcceptedAt(sprint?.draw_date_accepted_at ?? null);
    if (!id) {
      setTopics([]);
      setPresenters([]);
      setPairs([]);
      setDates([]);
      setSwapA("");
      setSwapB("");
      setMoveSlot("");
      setMoveDate("");
      return;
    }
    try {
      const [topicRows, presenterRows, stage1Draft, dateRows, slots] = await Promise.all([
        listActiveTopics(id),
        listActivePresenters(),
        getDrawDraft(id, "topic"),
        listSprintDates(id),
        listSlots(id),
      ]);
      setTopics(topicRows);
      setPresenters(presenterRows);
      setPairs(sprint?.draw_topic_accepted_at ? parsePairs(stage1Draft) : []);
      setDates(dateRows);
      setSlotRows(slots.filter((row) => Boolean(row.presentation_date)));
      setSwapA((prev) => slots.some((row) => row.id === prev) ? prev : (slots[0]?.id ?? ""));
      setSwapB((prev) => slots.some((row) => row.id === prev) ? prev : (slots[1]?.id ?? ""));
      setMoveSlot((prev) => slots.some((row) => row.id === prev) ? prev : (slots[0]?.id ?? ""));
      setMoveDate((prev) => dateRows.some((row) => row.id === prev) ? prev : (dateRows[0]?.id ?? ""));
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
        if (first) await hydrate(first.id, list);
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

  async function selectSprint(id: string) {
    setBusy(true);
    try {
      await hydrate(id, sprints);
    } finally {
      setBusy(false);
    }
  }

  async function draw() {
    if (pairs.length !== dates.length) {
      setError(`Date count (${dates.length}) must equal accepted pair count (${pairs.length}).`);
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await assignPairsToDates(pairs, dates);
      if (result.error) {
        setError(result.error);
        return;
      }
      setAssignments(result.assignments);
      setMessage("Preview generated. Accept to save it, or rerun.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Draw failed.");
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    if (!sprintId || assignments.length === 0) return;
    const presenterNames = Object.fromEntries(
      presenters.map((presenter) => [presenter.id, presenter.name]),
    );
    const validationErrors = validateStage2(assignments, dates, pairs, presenterNames);
    if (validationErrors.length > 0) {
      setError(validationErrors.join(" "));
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await acceptStage2Draw(sprintId, assignments, false);
      const list = (await listSprints()) as SprintLite[];
      setSprints(list);
      setAcceptedAt(
        result.success
          ? (list.find((row) => row.id === sprintId)?.draw_date_accepted_at ?? null)
          : acceptedAt,
      );
      if (result.success) {
        setMessage("Stage 2 accepted and slots scheduled.");
        router.push(`/admin/sprint-lifecycle?sprint=${sprintId}&accepted=stage2`);
      } else {
        setError(result.error ?? "Accept failed.");
      }
    } catch {
      setError("Accept failed. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function acceptUndated() {
    if (!sprintId || pairs.length === 0) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await acceptStage2Undated(sprintId);
      if (!result.success) {
        setError(result.error ?? "Accept failed.");
        return;
      }
      const list = (await listSprints()) as SprintLite[];
      setSprints(list);
      setAcceptedAt(list.find((row) => row.id === sprintId)?.draw_date_accepted_at ?? null);
      setMessage("Stage 2 accepted without dates.");
    } catch {
      setError("Accept failed. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function handleOverride(
    override:
      | { kind: "swapTopics"; slotAId: string; slotBId: string }
      | { kind: "movePairToDate"; slotId: string; targetDateId: string },
    confirmed = false,
  ) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await overrideStage2Draw(sprintId, override, confirmed);
      if (result.requiresConfirmation) {
        setConfirmation({
          message: result.error ?? "This will clear completion. Confirm to continue.",
          onConfirm: async () => {
            setConfirmation(null);
            await handleOverride(override, true);
          },
        });
        return;
      }
      if (!result.success) {
        setError(result.error ?? "Override failed.");
        return;
      }
      await hydrate(sprintId, sprints);
      setMessage(
        override.kind === "swapTopics"
          ? "Topics swapped and saved."
          : "Pair moved to the selected date and saved.",
      );
    } catch {
      setError("Override failed. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }

  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const presenterById = new Map(presenters.map((presenter) => [presenter.id, presenter]));
  const dateById = new Map(dates.map((date) => [date.id, date]));
  const archived = sprints.find((row) => row.id === sprintId)?.status === "archived";
  const moveSlotDate = slotRows.find((row) => row.id === moveSlot)?.presentation_date ?? null;
  const moveIsNoop = Boolean(moveDate && moveSlotDate && dateById.get(moveDate)?.date === moveSlotDate);

  return (
    <C2Page courseTitle="Stage 2 Draw" idPrefix="admin-stage2" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Stage 2: Pairs → Dates</h1>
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
              <label htmlFor="stage2-sprint" className="c2-form-label">
                Sprint
              </label>
              <select
                id="stage2-sprint"
                className="c2-input"
                value={sprintId}
                onChange={(event) => void selectSprint(event.target.value)}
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
              {pairs.length} accepted pairs · {dates.length} dates. Each date gets exactly one
              accepted topic/presenter pair.
            </p>
            <p className="c2-muted-text">
              {acceptedAt
                ? `Stage 2 accepted at ${acceptedAt}.`
                : "Stage 2 is not accepted yet."}
            </p>

            {error && (
              <p className="c2-error" role="alert" aria-live="assertive">
                {error}
              </p>
            )}
            {message && <p className="c2-success" role="status">{message}</p>}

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

            <div className="c2-btn-group">
              <button
                type="button"
                className="c2-btn c2-btn--primary"
                onClick={() => void draw()}
                disabled={busy || pairs.length === 0 || dates.length === 0 || pairs.length !== dates.length}
              >
                {busy ? "Working…" : assignments.length > 0 ? "Rerun Stage 2 Draw" : "Start Stage 2 Draw"}
              </button>
              {dates.length === 0 && pairs.length > 0 && (
                <button
                  type="button"
                  className="c2-btn c2-btn--primary"
                  onClick={() => void acceptUndated()}
                  disabled={busy}
                >
                  {busy ? "Working…" : "Accept Stage 2 without dates"}
                </button>
              )}
              {assignments.length > 0 && (
                <button
                  type="button"
                  className="c2-btn c2-btn--secondary"
                  onClick={() => void accept()}
                  disabled={busy}
                >
                  Accept Stage 2
                </button>
              )}
            </div>

            {acceptedAt && slotRows.length > 0 && (
              <section className="c2-form-card" aria-label="Manual Stage 2 override">
                <h2 className="c2-heading-large">Manual override</h2>
                <p className="c2-muted-text">
                  Swap topics between two presenters or move a pair to another date.
                  Constraints are re-validated and every override is logged.
                </p>
                <div className="c2-form-row">
                  <div className="c2-form-group">
                    <label htmlFor="override-slot-a" className="c2-form-label">First slot</label>
                    <select
                      id="override-slot-a"
                      className="c2-input"
                      value={swapA}
                      onChange={(event) => setSwapA(event.target.value)}
                      disabled={busy}
                    >
                      {slotRows.map((row) => (
                        <option key={row.id} value={row.id}>
                          {presenterById.get(row.presenter_id)?.name ?? row.presenter_id} —{" "}
                          {topicById.get(row.topic_id)?.title ?? row.topic_id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="c2-form-group">
                    <label htmlFor="override-slot-b" className="c2-form-label">Second slot</label>
                    <select
                      id="override-slot-b"
                      className="c2-input"
                      value={swapB}
                      onChange={(event) => setSwapB(event.target.value)}
                      disabled={busy}
                    >
                      {slotRows.map((row) => (
                        <option key={row.id} value={row.id}>
                          {presenterById.get(row.presenter_id)?.name ?? row.presenter_id} —{" "}
                          {topicById.get(row.topic_id)?.title ?? row.topic_id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="c2-btn c2-btn--secondary"
                    disabled={busy || archived || !swapA || !swapB || swapA === swapB}
                    onClick={() => void handleOverride({ kind: "swapTopics", slotAId: swapA, slotBId: swapB })}
                  >
                    Swap topics
                  </button>
                </div>
                <div className="c2-form-row">
                  <div className="c2-form-group">
                    <label htmlFor="override-move-slot" className="c2-form-label">Pair to move</label>
                    <select
                      id="override-move-slot"
                      className="c2-input"
                      value={moveSlot}
                      onChange={(event) => setMoveSlot(event.target.value)}
                      disabled={busy}
                    >
                      {slotRows.map((row) => (
                        <option key={row.id} value={row.id}>
                          {formatFullDate(row.presentation_date ?? "")} —{" "}
                          {topicById.get(row.topic_id)?.title ?? row.topic_id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="c2-form-group">
                    <label htmlFor="override-move-date" className="c2-form-label">Target date</label>
                    <select
                      id="override-move-date"
                      className="c2-input"
                      value={moveDate}
                      onChange={(event) => setMoveDate(event.target.value)}
                      disabled={busy}
                    >
                      {dates.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.date} ({formatFullDate(row.date)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="c2-btn c2-btn--secondary"
                    disabled={busy || archived || !moveSlot || !moveDate || moveIsNoop}
                    onClick={() => void handleOverride({ kind: "movePairToDate", slotId: moveSlot, targetDateId: moveDate })}
                  >
                    Move pair to date
                  </button>
                </div>
              </section>
            )}

            {pairs.length === 0 && (
              <p className="c2-empty-state">
                Accept Stage 1 first, then generate at least one sprint date.
              </p>
            )}

            {assignments.length > 0 && (
              <section aria-label="Stage 2 preview">
                <h2 className="c2-heading-large">Preview ({assignments.length} slots)</h2>
                <ul>
                  {assignments.map((assignment) => (
                    <li key={`${assignment.dateId}-${assignment.topicId}`} className="c2-form-row">
                      <span>
                        {formatFullDate(dateById.get(assignment.dateId)?.date ?? "")} —{" "}
                        {topicById.get(assignment.topicId)?.title ?? assignment.topicId} —{" "}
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
