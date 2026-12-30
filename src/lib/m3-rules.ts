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
    // Stage 2 has one date per accepted pair, so a presenter can occupy at most
    // ceil(topicCount / 2) slots without sitting next to themselves. Balanced
    // allocation only violates this when one presenter gets more than that.
    const maxBalanced = Math.ceil(topicCount / presenterCount);
    const maxNoBackToBack = Math.ceil(topicCount / 2);
    if (maxBalanced > maxNoBackToBack) {
      errors.push(
        "With one presenter, at most one topic can be assigned because no presenter may present back to back.",
      );
    }
  }
  return errors;
}

export function validateStage1BackToBackFeasibility(
  assignments: Array<{ topicId: string; presenterId: string }>,
  topicCount: number,
  presenterNames: Record<string, string> = {},
): string[] {
  const counts = new Map<string, number>();
  for (const assignment of assignments) {
    counts.set(assignment.presenterId, (counts.get(assignment.presenterId) ?? 0) + 1);
  }
  const maxAllowed = Math.ceil(topicCount / 2);
  const errors: string[] = [];
  for (const [presenterId, count] of counts) {
    if (count > maxAllowed) {
      const name = presenterNames[presenterId] ?? presenterId;
      errors.push(
        `No valid date order is possible: ${name} has ${count} topics, but at most ${maxAllowed} can be scheduled without presenting back to back. Redistribute topics or reduce that presenter's topics.`,
      );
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
// one pair per date, and every date gets exactly one pair. The order is segmented:
// with N presenters and D dates (N <= D <= 2N), days 1..N present everyone once,
// days 1..D-N are the presenters Stage 1 gave two topics, and days N+1..D repeat
// those presenters in an independent shuffle. No presenter talks back-to-back.
export interface Stage2DateLike {
  id: string;
  date?: string;
  position?: number;
}

export interface BackToBackConflict {
  presenterId: string;
  firstDateId: string;
  secondDateId: string;
  firstDate: string;
  secondDate: string;
}

function orderedDates<T extends Stage2DateLike>(dates: T[]): T[] {
  return dates
    .map((date, index) => ({ date, index }))
    .sort((a, b) => {
      const aPos = typeof a.date.position === "number" ? a.date.position : a.index;
      const bPos = typeof b.date.position === "number" ? b.date.position : b.index;
      return (
        aPos - bPos ||
        (a.date.date ?? "").localeCompare(b.date.date ?? "") ||
        a.index - b.index
      );
    })
    .map((entry) => entry.date);
}

function presenterCounts(pairs: Array<{ presenterId: string }>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const pair of pairs) {
    counts.set(pair.presenterId, (counts.get(pair.presenterId) ?? 0) + 1);
  }
  return counts;
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function presenterName(presenterNames: Record<string, string>, presenterId: string): string {
  return presenterNames[presenterId] ?? presenterId;
}

export function findBackToBackConflicts(
  assignments: Array<{ presenterId: string; dateId: string }>,
  dates: Stage2DateLike[],
): BackToBackConflict[] {
  const ordered = orderedDates(dates);
  const presenterByDate = new Map<string, string>();
  for (const assignment of assignments) {
    if (!presenterByDate.has(assignment.dateId)) {
      presenterByDate.set(assignment.dateId, assignment.presenterId);
    }
  }
  const conflicts: BackToBackConflict[] = [];
  for (let i = 1; i < ordered.length; i += 1) {
    const first = ordered[i - 1];
    const second = ordered[i];
    const firstPresenter = presenterByDate.get(first.id);
    const secondPresenter = presenterByDate.get(second.id);
    if (firstPresenter && firstPresenter === secondPresenter) {
      conflicts.push({
        presenterId: firstPresenter,
        firstDateId: first.id,
        secondDateId: second.id,
        firstDate: first.date ?? first.id,
        secondDate: second.date ?? second.id,
      });
    }
  }
  return conflicts;
}

export function validateNoBackToBack(
  assignments: Array<{ presenterId: string; dateId: string }>,
  dates: Stage2DateLike[],
  presenterNames: Record<string, string> = {},
): string[] {
  return findBackToBackConflicts(assignments, dates).map((conflict) => {
    const name = presenterNames[conflict.presenterId] ?? conflict.presenterId;
    return `Back-to-back presenting is not allowed: ${name} is assigned to ${conflict.firstDate} and ${conflict.secondDate}.`;
  });
}

export function validateStage2(
  assignments: Array<{ topicId: string; presenterId: string; dateId: string }>,
  dates: Stage2DateLike[],
  stage1Pairs: Array<{ topicId: string; presenterId: string }>,
  presenterNames: Record<string, string> = {},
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

  // Segmented order: days 1..N everyone once, the opening D-N days are the
  // two-topic presenters, and days N+1..D repeat them (any order).
  if (dates.length > 0 && stage1Pairs.length > 0 && assignments.length === dates.length) {
    const counts = presenterCounts(stage1Pairs);
    const presenterCount = counts.size;
    const repeatCount = dates.length - presenterCount;
    const doubles = new Set(
      [...counts.entries()].filter(([, count]) => count === 2).map(([id]) => id),
    );
    const overAssigned = [...counts.entries()].filter(([, count]) => count > 2);
    if (repeatCount < 0 || doubles.size !== repeatCount) {
      for (const [presenterId, count] of overAssigned) {
        errors.push(
          `${presenterName(presenterNames, presenterId)} has ${count} Stage 1 topics; a segmented Stage 2 order needs 1–2 topics per presenter.`,
        );
      }
      if (overAssigned.length === 0) {
        errors.push(
          `Stage 1 assignments do not fit a segmented Stage 2 order for ${dates.length} dates and ${presenterCount} presenters.`,
        );
      }
    } else {
      const presenterByDate = new Map<string, string>();
      for (const a of assignments) {
        if (!presenterByDate.has(a.dateId)) presenterByDate.set(a.dateId, a.presenterId);
      }
      const sequence = orderedDates(dates).map((d) => presenterByDate.get(d.id));
      if (sequence.every((presenterId): presenterId is string => typeof presenterId === "string")) {
        const firstSegment = sequence.slice(0, presenterCount);
        const repeatSegment = sequence.slice(presenterCount);
        const seenFirst = new Set<string>();
        const duplicateFirst = new Set<string>();
        for (const presenterId of firstSegment) {
          if (seenFirst.has(presenterId)) duplicateFirst.add(presenterId);
          seenFirst.add(presenterId);
        }
        for (const presenterId of duplicateFirst) {
          errors.push(
            `${presenterName(presenterNames, presenterId)} presents more than once in the first ${presenterCount} days, before everyone has presented once.`,
          );
        }
        for (const presenterId of counts.keys()) {
          if (!seenFirst.has(presenterId)) {
            errors.push(
              `${presenterName(presenterNames, presenterId)} does not present in the first ${presenterCount} days.`,
            );
          }
        }
        if (repeatCount > 0) {
          for (const presenterId of new Set(sequence.slice(0, repeatCount))) {
            if (!doubles.has(presenterId)) {
              errors.push(
                `${presenterName(presenterNames, presenterId)} presents in the opening days but has only one Stage 1 topic; those days are for presenters with two topics.`,
              );
            }
          }
          const seenRepeats = new Set<string>();
          const duplicateRepeats = new Set<string>();
          for (const presenterId of repeatSegment) {
            if (seenRepeats.has(presenterId)) duplicateRepeats.add(presenterId);
            seenRepeats.add(presenterId);
            if (!doubles.has(presenterId)) {
              errors.push(
                `${presenterName(presenterNames, presenterId)} has one Stage 1 topic but presents again in the repeat days; repeat days are only for presenters with two topics.`,
              );
            }
          }
          for (const presenterId of duplicateRepeats) {
            errors.push(
              `${presenterName(presenterNames, presenterId)} presents more than once in the repeat days.`,
            );
          }
          for (const presenterId of doubles) {
            if (!seenRepeats.has(presenterId)) {
              errors.push(
                `${presenterName(presenterNames, presenterId)} has two Stage 1 topics but does not repeat in the repeat days.`,
              );
            }
          }
        }
      }
    }
  }

  errors.push(...validateNoBackToBack(assignments, dates, presenterNames));
  return errors;
}

/**
 * Arranges accepted pairs into the segmented order: days 1..N present everyone
 * once (two-topic presenters first), days N+1..D repeat the two-topic presenters
 * in an independent shuffle. Within each segment presenters are distinct, so the
 * only possible back-to-back talk is across the segment boundary, which the
 * repeat shuffle rejects.
 */
export function arrangeStage2Assignments(
  pairs: Array<{ topicId: string; presenterId: string }>,
  dates: Stage2DateLike[],
  presenterNames: Record<string, string> = {},
  random: () => number = Math.random,
): { assignments: Array<{ topicId: string; presenterId: string; dateId: string }>; error: string | null } {
  if (pairs.length === 0) return { assignments: [], error: "Stage 1 must be accepted before Stage 2." };
  if (dates.length === 0) return { assignments: [], error: "No dates found for this sprint." };
  if (pairs.length !== dates.length) {
    return {
      assignments: [],
      error: `Date count (${dates.length}) must equal pair count (${pairs.length}).`,
    };
  }
  const ordered = orderedDates(dates);
  const counts = presenterCounts(pairs);
  for (const [presenterId, count] of counts) {
    if (count > 2) {
      const name = presenterName(presenterNames, presenterId);
      return {
        assignments: [],
        error: `${name} has ${count} topics; a segmented Stage 2 order needs 1–2 topics per presenter. Redistribute topics among presenters.`,
      };
    }
  }
  const presenterCount = counts.size;
  const repeatCount = ordered.length - presenterCount;
  const doubles = [...counts.entries()].filter(([, count]) => count === 2).map(([id]) => id);
  const singles = [...counts.entries()].filter(([, count]) => count === 1).map(([id]) => id);
  if (repeatCount < 0 || doubles.length !== repeatCount) {
    return {
      assignments: [],
      error:
        "Stage 1 assignments do not fit a segmented Stage 2 order for these dates. Redistribute topics among presenters.",
    };
  }

  const pairsByPresenter = new Map<string, Array<{ topicId: string; presenterId: string }>>();
  for (const pair of pairs) {
    const list = pairsByPresenter.get(pair.presenterId) ?? [];
    list.push(pair);
    pairsByPresenter.set(pair.presenterId, list);
  }
  // For two-topic presenters the shuffle decides which topic comes first.
  const firstByPresenter = new Map<string, { topicId: string; presenterId: string }>();
  const repeatByPresenter = new Map<string, { topicId: string; presenterId: string }>();
  for (const presenterId of doubles) {
    const [first, repeat] = shuffled(pairsByPresenter.get(presenterId)!, random);
    firstByPresenter.set(presenterId, first);
    repeatByPresenter.set(presenterId, repeat);
  }

  const segment1 = [
    ...shuffled(doubles, random).map((presenterId) => firstByPresenter.get(presenterId)!),
    ...shuffled(singles, random).map((presenterId) => pairsByPresenter.get(presenterId)![0]),
  ];

  let repeatIds = shuffled(doubles, random);
  if (repeatIds.length > 0) {
    const lastFirstPresenter = segment1[segment1.length - 1].presenterId;
    let attempts = 0;
    while (repeatIds[0] === lastFirstPresenter && attempts < 20) {
      repeatIds = shuffled(doubles, random);
      attempts += 1;
    }
    if (repeatIds[0] === lastFirstPresenter) {
      if (repeatIds.length === 1) {
        const name = presenterName(presenterNames, repeatIds[0]);
        return {
          assignments: [],
          error: `No arrangement avoids back-to-back presentations: ${name} is the only presenter and would present on consecutive days. Redistribute topics among presenters.`,
        };
      }
      // Rotating puts a different (distinct) presenter first, clearing the boundary.
      repeatIds = [...repeatIds.slice(1), repeatIds[0]];
    }
  }

  const sequence = [...segment1, ...repeatIds.map((presenterId) => repeatByPresenter.get(presenterId)!)];
  const arranged = sequence.map((pair, index) => ({ ...pair, dateId: ordered[index].id }));
  const errors = validateStage2(arranged, ordered, pairs, presenterNames);
  if (errors.length > 0) return { assignments: [], error: errors.join(" ") };
  return { assignments: arranged, error: null };
}

/** Orders accepted pairs into the segmented Stage 2 order (undated Stage 2). */
export function arrangeStage2Sequence(
  pairs: Array<{ topicId: string; presenterId: string }>,
  presenterNames: Record<string, string> = {},
  random: () => number = Math.random,
): { sequence: Array<{ topicId: string; presenterId: string }>; error: string | null } {
  if (pairs.length === 0) {
    return { sequence: [], error: "Stage 1 must be accepted before Stage 2." };
  }
  const pseudoDates = pairs.map((_, index) => ({
    id: `slot-${index + 1}`,
    date: "",
    position: index + 1,
  }));
  const arranged = arrangeStage2Assignments(pairs, pseudoDates, presenterNames, random);
  if (arranged.error) return { sequence: [], error: arranged.error };
  return {
    sequence: arranged.assignments.map((assignment) => ({
      topicId: assignment.topicId,
      presenterId: assignment.presenterId,
    })),
    error: null,
  };
}

export interface AttachmentSlot {
  id: string;
  topicId: string;
  presenterId: string;
}

export interface AttachmentDate {
  id: string;
  date: string;
}

/** Pairs ordered slots with ordered dates without reshuffling or clearing completion. */
export function planDateAttachment(
  slots: AttachmentSlot[],
  dates: AttachmentDate[],
  presenterNames: Record<string, string> = {},
): {
  attachments: Array<{ slotId: string; dateId: string; date: string }>;
  error: string | null;
} {
  if (slots.length === 0) {
    return { attachments: [], error: "No slots exist to attach dates to." };
  }
  if (dates.length < slots.length) {
    return {
      attachments: [],
      error: `Not enough dates: ${slots.length} slots need ${slots.length} dates, but only ${dates.length} found. Nothing changed.`,
    };
  }
  if (dates.length > slots.length) {
    return {
      attachments: [],
      error: `Too many dates: ${dates.length} dates for ${slots.length} slots. Remove extra dates before attaching. Nothing changed.`,
    };
  }
  for (let i = 1; i < slots.length; i += 1) {
    if (slots[i].presenterId === slots[i - 1].presenterId) {
      const name = presenterNames[slots[i].presenterId] ?? slots[i].presenterId;
      return {
        attachments: [],
        error: `No back-to-back presenting: ${name} would present on consecutive dates. Change the slot order before attaching dates. Nothing changed.`,
      };
    }
  }
  const segmentErrors = validateStage2(
    slots.map((slot, index) => ({
      topicId: slot.topicId,
      presenterId: slot.presenterId,
      dateId: dates[index].id,
    })),
    dates,
    slots.map((slot) => ({ topicId: slot.topicId, presenterId: slot.presenterId })),
    presenterNames,
  );
  if (segmentErrors.length > 0) {
    return {
      attachments: [],
      error: `${segmentErrors[0]} Change the slot order before attaching dates. Nothing changed.`,
    };
  }
  return {
    attachments: slots.map((slot, index) => ({
      slotId: slot.id,
      dateId: dates[index].id,
      date: dates[index].date,
    })),
    error: null,
  };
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
