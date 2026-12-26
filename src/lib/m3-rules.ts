// M3 domain rules: draw validation, publish gate, archive immutability,
// date-edit invalidation, roster removal guards.
// See: runs/m2-gate0-ADRs.md (ADR-004, 005, 007) and runs/m3-decisions-to-lock.md

export type SprintStatus = "draft" | "published" | "archived";

export interface SprintLike {
  id: string;
  status: SprintStatus;
  topic_target: number | null;
  draw_topic_accepted_at: string | null;
  draw_date_accepted_at: string | null;
  removed_at?: string | null;
}

export interface SlotLike {
  id: string;
  sprint_id: string;
  topic_id: string | null;
  presenter_id: string | null;
  presentation_date: string | null;
  presenter_name_snapshot?: string | null;
  topic_title_snapshot?: string | null;
  topic_description_snapshot?: string | null;
  discipline_snapshot?: string | null;
}

export interface SnapshotSource {
  slotId: string;
  presenterName: string;
  topicTitle: string;
  topicDescription: string;
  discipline: string;
}

// ---- Stage 1 validation (ADR-004) ----
// Balanced allocation: 1-2 topics per presenter, every presenter gets >= 1.
// presenterCount <= topicCount <= 2 * presenterCount
export function validateStage1Counts(topicCount: number, presenterCount: number): string[] {
  const errors: string[] = [];
  if (presenterCount <= 0) errors.push("No presenters available.");
  if (topicCount <= 0) errors.push("No topics available.");
  if (presenterCount > 0 && topicCount > 0) {
    if (topicCount < presenterCount) {
      errors.push(`Need at least ${presenterCount} topics for ${presenterCount} presenters.`);
    }
    if (topicCount > 2 * presenterCount) {
      errors.push(`Too many topics: ${topicCount} exceeds 2× presenters (${2 * presenterCount}).`);
    }
  }
  return errors;
}

export function validateStage1Assignments(
  assignments: Array<{ topicId: string; presenterId: string }>,
  topicCount: number,
  presenterCount: number
): boolean {
  if (assignments.length !== topicCount) return false;
  const counts = new Map<string, number>();
  for (const a of assignments) {
    counts.set(a.presenterId, (counts.get(a.presenterId) ?? 0) + 1);
  }
  if (counts.size !== presenterCount) return false;
  const values = [...counts.values()];
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min >= 1 && max <= 2 && max - min <= 1;
}

// ---- Stage 2 validation (ADR-004) ----
// Each accepted Stage 1 pair (topic -> presenter) is assigned to exactly one date,
// one pair per date, and every date gets exactly one pair.
export function validateStage2(
  assignments: Array<{ topicId: string; presenterId: string; dateId: string }>,
  dates: Array<{ id: string }>,
  stage1Pairs: Array<{ topicId: string; presenterId: string }>,
): string[] {
  const errors: string[] = [];
  if (dates.length === 0) errors.push("No dates available for Stage 2.");
  if (stage1Pairs.length === 0) errors.push("Stage 1 must be accepted before Stage 2.");
  if (assignments.length !== dates.length) {
    errors.push(`Need ${dates.length} date assignments (one per date), got ${assignments.length}.`);
  }
  if (assignments.length !== stage1Pairs.length) {
    errors.push(`Need ${stage1Pairs.length} pair assignments (one per accepted pair), got ${assignments.length}.`);
  }

  const dateIds = new Set(dates.map((d) => d.id));
  const seenDates = new Set<string>();
  for (const a of assignments) {
    if (!dateIds.has(a.dateId)) errors.push(`Unknown date assignment: ${a.dateId}`);
    if (seenDates.has(a.dateId)) errors.push(`Duplicate date assignment: ${a.dateId}`);
    seenDates.add(a.dateId);
  }

  const pairKey = (p: { topicId: string; presenterId: string }) => `${p.topicId}:${p.presenterId}`;
  const requiredPairs = new Set(stage1Pairs.map(pairKey));
  const seenPairs = new Set<string>();
  for (const a of assignments) {
    const key = pairKey(a);
    if (!requiredPairs.has(key)) errors.push(`Pair is not an accepted Stage 1 assignment: ${key}`);
    if (seenPairs.has(key)) errors.push(`Duplicate pair assignment: ${key}`);
    seenPairs.add(key);
  }
  for (const key of requiredPairs) {
    if (!seenPairs.has(key)) errors.push(`Accepted pair not assigned to a date: ${key}`);
  }
  return errors;
}

// ---- Publish gate ----
// Option 1 (owner decision): a sprint can go live as soon as Stage 1 has
// assigned topics to presenters. Dates (Stage 2) are not locked in before the
// sprint starts; the public page shows "topics assigned, dates to be announced"
// until every slot is dated.
export interface PublishGateInput {
  stage1Accepted: boolean;
  slotCount: number;
  topicCount: number;
  topicTarget: number | null;
}

export function checkPublishGate(input: PublishGateInput): {
  canPublish: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (!input.stage1Accepted) reasons.push("Accept Stage 1 (assign topics to presenters) first");
  if (input.slotCount === 0) reasons.push("No topic assignments yet");
  if (input.topicTarget !== null && input.topicCount > input.topicTarget) {
    reasons.push(`Topic count (${input.topicCount}) exceeds target (${input.topicTarget})`);
  }
  return { canPublish: reasons.length === 0, reasons };
}

// ---- Archive immutability (ADR-005) ----
export function canEditSprint(sprint: Pick<SprintLike, "status">): boolean {
  return sprint.status !== "archived";
}

export function canEditSprintReason(sprint: Pick<SprintLike, "status">): string | null {
  if (sprint.status === "archived") {
    return "Archived sprints are read-only. Reopen the sprint to make changes.";
  }
  return null;
}

/** Snapshot columns to write on every slot when a sprint archives. */
export function buildArchiveSnapshots(sources: SnapshotSource[]): Array<{
  slotId: string;
  presenter_name_snapshot: string;
  topic_title_snapshot: string;
  topic_description_snapshot: string;
  discipline_snapshot: string;
}> {
  return sources.map((s) => ({
    slotId: s.slotId,
    presenter_name_snapshot: s.presenterName,
    topic_title_snapshot: s.topicTitle,
    topic_description_snapshot: s.topicDescription,
    discipline_snapshot: s.discipline,
  }));
}

/** All slots completed -> sprint is ready to archive. */
export function isReadyToArchive(slots: Array<{ completed_at?: string | null }>): boolean {
  return slots.length > 0 && slots.every((s) => !!s.completed_at);
}

/** Public archive reads must use snapshot columns, never live names. */
export function readArchivedSlot(slot: SlotLike): {
  presenterName: string;
  topicTitle: string;
  topicDescription: string;
  discipline: string;
} | null {
  if (
    slot.presenter_name_snapshot == null ||
    slot.topic_title_snapshot == null ||
    slot.topic_description_snapshot == null ||
    slot.discipline_snapshot == null
  ) {
    return null;
  }
  return {
    presenterName: slot.presenter_name_snapshot,
    topicTitle: slot.topic_title_snapshot,
    topicDescription: slot.topic_description_snapshot,
    discipline: slot.discipline_snapshot,
  };
}

// ---- Date edit invalidation (ADR-007: invalidates Stage 2 only) ----
/** After a date-list change, clear Stage 2 acceptance but keep Stage 1. */
export function invalidateOnDateEdit<T extends Pick<SprintLike, "draw_topic_accepted_at" | "draw_date_accepted_at">>(
  sprint: T
): T {
  return { ...sprint, draw_date_accepted_at: null };
}

// ---- Roster removal guards ----
export interface RemovalGuardInput {
  presenterId: string;
  slots: Array<Pick<SlotLike, "sprint_id" | "presenter_id">>;
  sprints: Array<Pick<SprintLike, "id" | "status" | "draw_topic_accepted_at" | "draw_date_accepted_at">>;
}

export function canRemovePresenter(input: RemovalGuardInput): { allowed: boolean; reason: string | null } {
  const activeSprintIds = new Set(
    input.sprints
      .filter(
        (s) =>
          s.status === "published" ||
          (s.status !== "archived" &&
            (s.draw_topic_accepted_at !== null || s.draw_date_accepted_at !== null))
      )
      .map((s) => s.id)
  );
  const inActiveSlot = input.slots.some(
    (slot) => slot.presenter_id === input.presenterId && activeSprintIds.has(slot.sprint_id)
  );
  if (inActiveSlot) {
    return {
      allowed: false,
      reason: "Cannot remove: presenter is assigned to active sprint slots. Remove from slots first.",
    };
  }
  return { allowed: true, reason: null };
}

/** Hard delete is only allowed for draft sprints. */
export function canHardDeleteSprint(sprint: Pick<SprintLike, "status">): boolean {
  return sprint.status === "draft";
}

// ---- Lifecycle transitions (ADR-004, ADR-005, ADR-014) ----
export interface LifecycleSprint extends SprintLike {
  published_at?: string | null;
  archived_at?: string | null;
}

type SprintAfter<T> = Omit<T, "status"> & LifecycleSprint;

/** Publish is gated: only draft sprints that pass the publish gate. */
export function publishSprint<T extends LifecycleSprint>(
  sprint: T,
  gate: { canPublish: boolean; reasons: string[] },
  now: string
): { sprint: SprintAfter<T>; error: string | null } {
  if (sprint.status !== "draft") {
    return { sprint, error: "Only draft sprints can be published." };
  }
  if (!gate.canPublish) {
    return { sprint, error: gate.reasons.join("; ") };
  }
  return {
    sprint: { ...sprint, status: "published" as const, published_at: now },
    error: null,
  };
}

/** Unpublish returns to draft, hides from public, keeps accepts (ADR-014). */
export function unpublishSprint<T extends LifecycleSprint>(sprint: T): SprintAfter<T> {
  if (sprint.status !== "published") return sprint;
  return { ...sprint, status: "draft" as const, published_at: null };
}

/** Mark a slot completed (idempotent) at the given timestamp. */
export function completeSlot(
  slot: { completed_at?: string | null },
  now: string
): { completed_at: string } {
  return { completed_at: slot.completed_at ?? now };
}

/** Archive requires every slot completed; builds snapshot rows in the same step. */
export function archiveSprint<T extends LifecycleSprint>(
  sprint: T,
  slots: Array<{ completed_at?: string | null; slotId: string }>,
  sources: SnapshotSource[],
  now: string
): { sprint: SprintAfter<T>; snapshots: ReturnType<typeof buildArchiveSnapshots>; error: string | null } {
  if (!isReadyToArchive(slots)) {
    return { sprint, snapshots: [], error: "All slots must be completed before archiving." };
  }
  if (sources.length !== slots.length) {
    return { sprint, snapshots: [], error: "Snapshot data must cover every slot." };
  }
  return {
    sprint: { ...sprint, status: "archived" as const, archived_at: now },
    snapshots: buildArchiveSnapshots(sources),
    error: null,
  };
}

/** Reopen returns an archived sprint to published; snapshots remain but are stale (ADR-005). */
export function reopenSprint<T extends LifecycleSprint>(sprint: T): SprintAfter<T> {
  if (sprint.status !== "archived") return sprint;
  return { ...sprint, status: "published" as const, archived_at: null };
}
