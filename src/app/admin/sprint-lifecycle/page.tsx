"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { C2_COPY } from "@/content/copy";
import {
  archiveSprintAction,
  completeSlotDb,
  getPublishGate,
  listSlots,
  listSprints,
  publishSprintAction,
  reopenSprintAction,
  undoSlotCompletion,
  unpublishSprintAction,
} from "@/actions/sprints";

interface SprintLite {
  id: string;
  name: string;
  status: string;
  topic_target: number | null;
  draw_topic_accepted_at: string | null;
  draw_date_accepted_at: string | null;
}

interface SlotLite {
  id: string;
  presentation_date: string | null;
  completed_at: string | null;
}

interface GateState {
  canPublish: boolean;
  reasons: string[];
  slotCount: number;
  filledSlotCount: number;
  topicCount: number;
  stage1Accepted: boolean;
  stage2Accepted: boolean;
}

export default function SprintLifecyclePage() {
  const [sprints, setSprints] = useState<SprintLite[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [slots, setSlots] = useState<SlotLite[]>([]);
  const [gate, setGate] = useState<GateState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(id?: string) {
    try {
      const list = (await listSprints()) as SprintLite[];
      setSprints(list);
      const target = id ?? selectedId ?? list[0]?.id ?? "";
      setSelectedId(target);
      if (!target) {
        setSlots([]);
        setGate(null);
        return;
      }
      const [slotRows, gateState] = await Promise.all([listSlots(target), getPublishGate(target)]);
      setSlots(slotRows as SlotLite[]);
      setGate(gateState);
    } catch {
      setError("Could not load the sprint. Sign in again and retry.");
    } finally {
      setLoaded(true);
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
        const target = list.find((row) => row.id === wanted)?.id ?? list[0]?.id ?? "";
        if (new URLSearchParams(window.location.search).get("accepted") === "stage2") {
          setMessage("Stage 2 accepted and slots scheduled.");
        }
        setSelectedId(target);
        if (target) {
          const [slotRows, gateState] = await Promise.all([listSlots(target), getPublishGate(target)]);
          if (!cancelled) {
            setSlots(slotRows as SlotLite[]);
            setGate(gateState);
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

  async function run(
    action: () => Promise<{ success: boolean; error?: string }>,
    okMessage: string,
  ) {
    setBusy(true);
    setError(null);
    setMessage(null);
    let succeeded = false;
    try {
      const result = await action();
      if (!result.success) {
        setError(result.error ?? "Action failed.");
        return;
      }
      setMessage(okMessage);
      succeeded = true;
    } catch {
      setError("Action failed. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
    if (succeeded) await load(selectedId);
  }

  const sprint = sprints.find((row) => row.id === selectedId) ?? null;
  const completedCount = slots.filter((slot) => slot.completed_at).length;

  if (loaded && sprints.length === 0) {
    return (
      <C2Page courseTitle="Sprint Lifecycle" idPrefix="admin-lifecycle" variant="admin">
        <div className="c2-page-header">
          <h1 className="c2-heading-xlarge">Sprint Lifecycle</h1>
        </div>
        <div className="c2-form-screen">
          <AdminNav />
          {error && (
            <p className="c2-error" role="alert">
              {error}
            </p>
          )}
          {!error && <p className="c2-empty-state">No sprints yet. Create one first.</p>}
          <Link href="/admin/sprints/new" className="c2-btn c2-btn--primary">
            New sprint
          </Link>
        </div>
      </C2Page>
    );
  }

  return (
    <C2Page courseTitle="Sprint Lifecycle" idPrefix="admin-lifecycle" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Sprint Lifecycle</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <div className="c2-form-group">
          <label htmlFor="lifecycle-sprint" className="c2-form-label">
            Sprint
          </label>
          <select
            id="lifecycle-sprint"
            className="c2-input"
            value={selectedId}
            onChange={(event) => {
              setBusy(true);
              void (async () => {
                try {
                  await load(event.target.value);
                } finally {
                  setBusy(false);
                }
              })();
            }}
            disabled={busy}
          >
            {sprints.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name} ({row.status})
              </option>
            ))}
          </select>
        </div>

        {sprint && (
          <>
            <h2 className="c2-heading-large">{sprint.name}</h2>
            <p className="c2-muted-text">
              Status:{" "}
              <span className={`c2-badge c2-badge--${sprint.status}`}>
                {sprint.status}
              </span>
            </p>
            <p className="c2-muted-text">Stage 1 accepted: {sprint.draw_topic_accepted_at ?? "—"}</p>
            <p className="c2-muted-text">Stage 2 accepted: {sprint.draw_date_accepted_at ?? "—"}</p>
            {gate && (
              <>
                <p className="c2-muted-text">
                  Topics: {gate.topicCount} · Slots: {gate.filledSlotCount}/{gate.slotCount} scheduled
                </p>
                {gate.canPublish ? (
                  <p className="c2-success" role="status">Publish gate passes.</p>
                ) : (
                  <ul className="c2-muted-text">
                    {gate.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}
                {gate.filledSlotCount < gate.slotCount && (
                  <p className="c2-muted-text">
                    Dates are not assigned for every slot yet. Until Stage 2 assigns them, the
                    public page shows who presents what with dates to be announced.
                  </p>
                )}
              </>
            )}

            <div className="c2-btn-group">
              <button
                type="button"
                onClick={() => void run(() => publishSprintAction(sprint.id), "Published.")}
                className="c2-btn c2-btn--primary"
                disabled={busy || sprint.status !== "draft" || !gate?.canPublish}
              >
                Publish
              </button>
              <button
                type="button"
                onClick={() => void run(() => unpublishSprintAction(sprint.id), "Unpublished to draft.")}
                className="c2-btn c2-btn--secondary"
                disabled={busy || sprint.status !== "published"}
              >
                Unpublish
              </button>
              <button
                type="button"
                onClick={() => void run(() => archiveSprintAction(sprint.id), "Archived with snapshots.")}
                className="c2-btn c2-btn--secondary"
                disabled={busy || sprint.status !== "published"}
              >
                Archive
              </button>
              <ConfirmButton
                label={C2_COPY.admin.confirm.reopen.label}
                confirmLabel={C2_COPY.admin.confirm.reopen.confirmLabel}
                cancelLabel={C2_COPY.admin.confirm.cancel}
                message={C2_COPY.admin.confirm.reopen.message(sprint.name)}
                className="c2-btn c2-btn--secondary"
                disabled={busy || sprint.status !== "archived"}
                onConfirm={() => run(() => reopenSprintAction(sprint.id), "Reopened to published.")}
              />
            </div>

            <h2 className="c2-heading-large">
              Slots ({completedCount}/{slots.length} completed)
            </h2>
            {slots.length === 0 ? (
              <p className="c2-empty-state">
                No slots yet. Accept Stage 1 to create topic/presenter slots; Stage 2 assigns their dates.
              </p>
            ) : (
              <ul>
                {slots.map((slot) => (
                  <li key={slot.id} className="c2-form-row">
                    <span>
                      {slot.presentation_date ?? "No date"}{" "}
                      <span
                        className={`c2-badge${slot.completed_at ? " c2-badge--done" : ""}`}
                      >
                        {slot.completed_at ? "done" : "pending"}
                      </span>
                    </span>
                    {slot.completed_at ? (
                      <ConfirmButton
                        label={C2_COPY.admin.confirm.undo.label}
                        confirmLabel={C2_COPY.admin.confirm.undo.confirmLabel}
                        cancelLabel={C2_COPY.admin.confirm.cancel}
                        message={C2_COPY.admin.confirm.undo.message(slot.presentation_date ?? "this slot")}
                        className="c2-btn c2-btn--secondary"
                        disabled={busy || sprint.status === "archived"}
                        onConfirm={() =>
                          run(() => undoSlotCompletion(slot.id), "Slot completion undone.")
                        }
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void run(
                            () => completeSlotDb(slot.id, new Date().toISOString()),
                            "Slot completed.",
                          )
                        }
                        className="c2-btn c2-btn--secondary"
                        disabled={busy || sprint.status === "archived"}
                      >
                        Mark complete
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {error && <p className="c2-error" role="alert">{error}</p>}
        {message && <p className="c2-success" role="status">{message}</p>}
      </div>
    </C2Page>
  );
}
