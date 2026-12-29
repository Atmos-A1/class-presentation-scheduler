"use server";

// Server Actions: topic bank, topic generation (DeepSeek with local fallback),
// and two-stage draw helpers. See ADR-004, ADR-013.

import { and, eq, inArray, isNull } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db";
import { presenters, slots, sprints, topic_generation_state, topics } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import {
  arrangeStage2Assignments,
  validateStage1Assignments,
  validateStage1Counts,
} from "@/lib/m3-rules";
import { PUBLIC_SCHEDULE_TAG } from "@/lib/public-schedule";
import { requireAdmin } from "@/lib/require-admin";
import {
  generateTopicDrafts,
  type GeneratedTopic,
} from "@/lib/topic-generation";
import {
  INITIAL_TOPIC_STATE,
  disciplineForArea,
  isTopicArea,
  planTopicBatch,
  type TopicArea,
  type TopicSlot,
} from "@/lib/topic-planning";
import type { TopicLike } from "@/lib/topic-dedupe";

const DISCIPLINES = [
  "Computing Systems",
  "Data Networks",
  "Software Development",
  "Human-Computer Interaction",
  "Visual Design",
  "Audio Production",
  "Information Management",
  "Security and Privacy",
] as const;
type Discipline = (typeof DISCIPLINES)[number];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function parseJsonArray(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(cleaned);
}

function asDiscipline(value: string): Discipline {
  return (DISCIPLINES as readonly string[]).includes(value)
    ? (value as Discipline)
    : "Software Development";
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function deepseek(prompt: string): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY is not configured.");
  const response = await fetch("https://api.deepseek.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`DeepSeek API error: ${response.status}`);
  const data: unknown = await response.json();
  if (
    !isRecord(data) ||
    !Array.isArray(data.choices) ||
    !isRecord(data.choices[0]) ||
    !isRecord(data.choices[0].message) ||
    typeof data.choices[0].message.content !== "string"
  ) {
    throw new Error("Unexpected DeepSeek response.");
  }
  return data.choices[0].message.content;
}

// ---- Generate Topics (ADR-013: draft -> review -> save) ----

async function deepseekGeneration(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY is not configured.");
  const response = await fetch("https://api.deepseek.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 1.0,
      max_tokens: 4000,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`DeepSeek API error: ${response.status}`);
  const data: unknown = await response.json();
  if (
    !isRecord(data) ||
    !Array.isArray(data.choices) ||
    !isRecord(data.choices[0]) ||
    !isRecord(data.choices[0].message) ||
    typeof data.choices[0].message.content !== "string"
  ) {
    throw new Error("Unexpected DeepSeek response.");
  }
  return data.choices[0].message.content;
}

async function reserveTopicPlan(count: number): Promise<TopicSlot[]> {
  if (!db) {
    // No DB configured (tests / local preview): plan from a fresh rotation.
    return planTopicBatch(count, INITIAL_TOPIC_STATE).slots;
  }
  const now = new Date().toISOString();
  return db.transaction(async (tx) => {
    await tx
      .insert(topic_generation_state)
      .values({ id: 1, updated_at: now })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(topic_generation_state)
      .where(eq(topic_generation_state.id, 1))
      .for("update");
    if (!row) throw new Error("Topic rotation state is unavailable.");
    const plan = planTopicBatch(count, {
      swebok_weight: row.swebok_weight,
      psychology_weight: row.psychology_weight,
      nigeria_weight: row.nigeria_weight,
      swebok_cursor: row.swebok_cursor,
      psychology_cursor: row.psychology_cursor,
      nigeria_cursor: row.nigeria_cursor,
      angle_cursor: row.angle_cursor,
    });
    await tx
      .update(topic_generation_state)
      .set({ ...plan.nextState, updated_at: now })
      .where(eq(topic_generation_state.id, 1));
    return plan.slots;
  });
}

async function loadExistingTopicsForGeneration(): Promise<TopicLike[]> {
  if (!db) return [];
  const rows = await db
    .select({ title: topics.title, concept: topics.concept })
    .from(topics)
    .where(isNull(topics.removed_at));
  return rows;
}

export async function generateTopics(
  prompt: string,
  count: number = 30,
): Promise<GeneratedTopic[]> {
  await requireAdmin();
  if (!Number.isInteger(count) || count < 1 || count > 60) {
    throw new Error("Count must be a whole number between 1 and 60.");
  }
  const guidance = typeof prompt === "string" ? prompt.trim() : "";
  return generateTopicDrafts(guidance, count, {
    callModel: deepseekGeneration,
    reservePlan: reserveTopicPlan,
    loadExistingTopics: loadExistingTopicsForGeneration,
  });
}

// ---- Stage 1 draw: balanced topic -> presenter allocation ----

export async function assignTopicsToPresenters(
  topicCount: number,
  presenterCount: number,
  topicList: Array<{ id: string; title: string; discipline: string }>,
  presenterList: Array<{ id: string; name: string }>,
): Promise<Array<{ topicId: string; presenterId: string }>> {
  await requireAdmin();
  const countErrors = validateStage1Counts(topicList.length, presenterList.length);
  if (countErrors.length > 0) throw new Error(countErrors.join(" "));

  if (process.env.DEEPSEEK_API_KEY) {
    try {
      const prompt =
        `Assign the following topics to presenters. Each topic must be assigned to exactly one presenter. ` +
        `Distribution must be balanced: 1-2 topics per presenter, counts differ by at most 1, every presenter gets at least one topic. ` +
        `Topics (IDs): ${topicList.map((t) => `${t.id}: ${t.title}`).join("; ")}. ` +
        `Presenters (IDs): ${presenterList.map((p) => `${p.id}: ${p.name}`).join("; ")}. ` +
        `Return a JSON array of {"topicId": string, "presenterId": string} objects, one per topic, no prose.`;
      const parsed = parseJsonArray(await deepseek(prompt));
      if (Array.isArray(parsed) && parsed.every(isRecord)) {
        const topicIds = new Set(topicList.map((t) => t.id));
        const presenterIds = new Set(presenterList.map((p) => p.id));
        const seen = new Set<string>();
        const assignments: Array<{ topicId: string; presenterId: string }> = [];
        for (const item of parsed) {
          if (typeof item.topicId !== "string" || typeof item.presenterId !== "string") continue;
          if (!topicIds.has(item.topicId) || !presenterIds.has(item.presenterId)) continue;
          if (seen.has(item.topicId)) continue;
          seen.add(item.topicId);
          assignments.push({ topicId: item.topicId, presenterId: item.presenterId });
        }
        if (
          assignments.length === topicList.length &&
          validateStage1Assignments(assignments, topicList.length, presenterList.length)
        ) {
          return assignments;
        }
      }
    } catch {
      // Fall through to the local balanced draw when DeepSeek is unavailable.
    }
  }

  const rotatedTopics = shuffle(topicList);
  const rotatedPresenters = shuffle(presenterList);
  // Round-robin over shuffled presenters keeps counts balanced (diff <= 1).
  return rotatedTopics.map((topic, index) => ({
    topicId: topic.id,
    presenterId: rotatedPresenters[index % rotatedPresenters.length].id,
  }));
}

// ---- Stage 2 draw: accepted pair -> date ----

export async function assignPairsToDates(
  pairs: Array<{ topicId: string; presenterId: string }>,
  dates: Array<{ id: string; date: string }>,
): Promise<{
  assignments: Array<{ topicId: string; presenterId: string; dateId: string }>;
  error: string | null;
}> {
  await requireAdmin();
  if (!db) {
    return { assignments: [], error: "Database not configured." };
  }
  if (pairs.length === 0) {
    return { assignments: [], error: "Stage 1 must be accepted before Stage 2." };
  }
  if (dates.length === 0) {
    return { assignments: [], error: "No dates found for this sprint." };
  }
  if (pairs.length !== dates.length) {
    return {
      assignments: [],
      error: `Date count (${dates.length}) must equal pair count (${pairs.length}).`,
    };
  }

  let presenterRows: Array<{ id: string; name: string }> = [];
  try {
    presenterRows = await db
      .select({ id: presenters.id, name: presenters.name })
      .from(presenters)
      .where(isNull(presenters.removed_at));
  } catch (e) {
    return {
      assignments: [],
      error: e instanceof Error ? e.message : "Could not load presenters.",
    };
  }
  const presenterNames = Object.fromEntries(
    presenterRows.map((row) => [row.id, row.name]),
  );

  // Stage 2 is a constraint problem, not a generation task. The deterministic
  // solver already enforces one pair per date and no back-to-back presenters.
  const arranged = arrangeStage2Assignments(pairs, dates, presenterNames);
  if (arranged.error) {
    return { assignments: [], error: arranged.error };
  }
  return { assignments: arranged.assignments, error: null };
}

// ---- Topic CRUD ----

export async function listTopics(sprintId: string): Promise<Array<{
  id: string;
  sprint_id: string;
  title: string;
  description: string;
  discipline: string;
  area: string | null;
  concept: string | null;
  product_link: string | null;
  context: string | null;
  position: number | null;
  removed_at: string | null;
}>> {
  await requireAdmin();
  if (!db) return [];
  try {
    const rows = await db.select().from(topics).where(eq(topics.sprint_id, sprintId));
    return rows
      .map((r) => ({
        id: r.id,
        sprint_id: r.sprint_id,
        title: r.title,
        description: r.description,
        discipline: r.discipline,
        area: r.area,
        concept: r.concept,
        product_link: r.product_link,
        context: r.context,
        position: r.position,
        removed_at: r.removed_at,
      }))
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  } catch {
    return [];
  }
}

type SaveTopicDraft = {
  title: string;
  description?: string;
  discipline?: string;
  area?: string | null;
  concept?: string | null;
  product_link?: string | null;
  context?: string | null;
};

interface PreparedTopic {
  title: string;
  description: string;
  discipline: Discipline;
  area: string | null;
  concept: string | null;
  product_link: string | null;
  context: string | null;
}

async function persistTopicDrafts(
  sprintId: string,
  drafts: SaveTopicDraft[],
): Promise<{
  success: boolean;
  error?: string;
  saved?: number;
  skipped?: number;
  skippedTitles?: string[];
}> {
  if (!db) return { success: false, error: "Database not configured." };
  if (!sprintId) return { success: false, error: "Sprint is required." };
  if (!Array.isArray(drafts) || drafts.length === 0) {
    return { success: false, error: "No drafts to save." };
  }
  if (drafts.length > 200) {
    return { success: false, error: "Save at most 200 topics at once." };
  }
  const prepared: PreparedTopic[] = [];
  for (const draft of drafts) {
    if (!isRecord(draft)) return { success: false, error: "Invalid topic draft." };
    const title = typeof draft.title === "string" ? draft.title.trim() : "";
    if (!title) return { success: false, error: "Title is required." };
    if (title.length > 200) return { success: false, error: "Title must be 200 characters or fewer." };
    const areaRaw = typeof draft.area === "string" ? draft.area.trim() : "";
    let area: TopicArea | null = null;
    if (areaRaw) {
      if (!isTopicArea(areaRaw)) {
        return { success: false, error: "Topic area is not in the allowed taxonomy." };
      }
      area = areaRaw;
    }
    const disciplineRaw = typeof draft.discipline === "string" ? draft.discipline.trim() : "";
    const discipline = asDiscipline(
      disciplineRaw || (area ? disciplineForArea(area) : "Software Development"),
    );
    const concept = typeof draft.concept === "string" ? draft.concept.trim() || null : null;
    const productLink =
      typeof draft.product_link === "string" ? draft.product_link.trim() || null : null;
    const context = typeof draft.context === "string" ? draft.context.trim() || null : null;
    const description = typeof draft.description === "string" ? draft.description.trim() : "";
    prepared.push({
      title,
      description,
      discipline,
      area,
      concept,
      product_link: productLink,
      context,
    });
  }

  try {
    const savedCount = await db.transaction(async (tx) => {
      const [sprint] = await tx
        .select({ id: sprints.id, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!sprint) throw new Error("Sprint not found.");
      if (sprint.status === "archived") {
        throw new Error("Archived sprints are read-only. Reopen the sprint to make changes.");
      }
      const existing = await tx
        .select({ position: topics.position })
        .from(topics)
        .where(eq(topics.sprint_id, sprintId));
      const nextPosition =
        existing.reduce((max, row) => Math.max(max, row.position ?? 0), 0) + 1;
      const now = new Date().toISOString();
      const inserted = await tx
        .insert(topics)
        .values(
          prepared.map((topic, index) => ({
            sprint_id: sprintId,
            title: topic.title,
            description: topic.description,
            discipline: topic.discipline,
            area: topic.area,
            concept: topic.concept,
            product_link: topic.product_link,
            context: topic.context,
            position: nextPosition + index,
            created_at: now,
            updated_at: now,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: topics.id, title: topics.title });
      const insertedKeys = new Set(
        inserted.map((row) => row.title.trim().toLowerCase()),
      );
      return {
        saved: inserted.length,
        // Titles the DB index skipped (already-active duplicates or repeats
        // within the batch), so the UI can keep them in the review list.
        skippedTitles: prepared
          .map((topic) => topic.title.trim().toLowerCase())
          .filter((key) => !insertedKeys.has(key)),
      };
    });
    const skipped = prepared.length - savedCount.saved;
    if (savedCount.saved > 0) {
      await writeAuditLog("topics.save", sprintId, {
        saved: savedCount.saved,
        skipped,
      });
      updateTag(PUBLIC_SCHEDULE_TAG);
    }
    return {
      success: true,
      saved: savedCount.saved,
      skipped,
      skippedTitles: savedCount.skippedTitles,
    };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB insert failed." };
  }
}

/** Save one or many drafts atomically; duplicate active titles are skipped by the DB index. */
export async function saveTopicDrafts(
  sprintId: string,
  drafts: SaveTopicDraft[],
): Promise<{
  success: boolean;
  error?: string;
  saved?: number;
  skipped?: number;
  skippedTitles?: string[];
}> {
  await requireAdmin();
  return persistTopicDrafts(sprintId, drafts);
}

export async function addTopic(
  sprintId: string,
  title: string,
  description: string,
  discipline: string,
): Promise<{ success: boolean; error?: string; id?: string }> {
  await requireAdmin();
  const cleanTitle = title?.trim();
  if (!cleanTitle) return { success: false, error: "Title is required." };
  const result = await persistTopicDrafts(sprintId, [
    { title: cleanTitle, description, discipline },
  ]);
  if (!result.success) return { success: false, error: result.error };
  if ((result.skipped ?? 0) > 0) {
    return { success: false, error: "A topic with that title is already in this sprint." };
  }
  return { success: true };
}

export async function removeTopic(topicId: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  try {
    const result = await db.transaction(async (tx) => {
      const [topic] = await tx.select().from(topics).where(eq(topics.id, topicId)).limit(1);
      if (!topic) return { error: "Topic not found." as const };
      const [sprint] = await tx
        .select({ id: sprints.id, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, topic.sprint_id))
        .limit(1)
        .for("update");
      if (sprint?.status === "archived") {
        return {
          error: "Archived sprints are read-only. Reopen the sprint to make changes." as const,
        };
      }
      const [assigned] = await tx
        .select({ id: slots.id })
        .from(slots)
        .where(eq(slots.topic_id, topicId))
        .limit(1);
      if (assigned) {
        return {
          error:
            "Cannot remove: this topic is assigned to a slot. Unassign or redraw before removing it." as const,
        };
      }
      const now = new Date().toISOString();
      await tx
        .update(topics)
        .set({ removed_at: now, updated_at: now })
        .where(eq(topics.id, topicId));
      return { sprintId: topic.sprint_id, title: topic.title };
    });
    if ("error" in result) return { success: false, error: result.error };
    await writeAuditLog("topic.remove", result.sprintId, { topicId, title: result.title });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

/** Soft-delete every active unassigned topic draft in a sprint. */
export async function deleteAllTopicDrafts(
  sprintId: string,
): Promise<{ success: boolean; error?: string; deleted?: number; kept?: number }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  if (!sprintId) return { success: false, error: "Sprint is required." };
  try {
    const result = await db.transaction(async (tx) => {
      const [sprint] = await tx
        .select({ id: sprints.id, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!sprint) throw new Error("Sprint not found.");
      if (sprint.status === "archived") {
        throw new Error("Archived sprints are read-only. Reopen the sprint to make changes.");
      }
      const active = await tx
        .select({ id: topics.id, title: topics.title })
        .from(topics)
        .where(and(eq(topics.sprint_id, sprintId), isNull(topics.removed_at)));
      if (active.length === 0) return { deleted: 0, kept: 0, removedIds: [] as string[] };
      const assignedRows = await tx
        .select({ topicId: slots.topic_id })
        .from(slots)
        .where(eq(slots.sprint_id, sprintId));
      const assignedIds = new Set(assignedRows.map((row) => row.topicId));
      const removable = active.filter((topic) => !assignedIds.has(topic.id));
      const now = new Date().toISOString();
      if (removable.length > 0) {
        await tx
          .update(topics)
          .set({ removed_at: now, updated_at: now })
          .where(inArray(topics.id, removable.map((topic) => topic.id)));
      }
      return {
        deleted: removable.length,
        kept: active.length - removable.length,
        removedIds: removable.map((topic) => topic.id),
      };
    });
    await writeAuditLog("topics.delete_all_drafts", sprintId, {
      deleted: result.deleted,
      kept: result.kept,
    });
    if (result.deleted > 0) updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true, deleted: result.deleted, kept: result.kept };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Could not delete topic drafts.",
    };
  }
}

/** Copy an active topic bank from another sprint (UC-CPS-06). */
export async function copyTopicsFromSprint(
  sourceSprintId: string,
  targetSprintId: string,
  mode: "merge" | "replace",
): Promise<{ success: boolean; error?: string; added?: number; skipped?: number }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  if (sourceSprintId === targetSprintId) {
    return { success: false, error: "Choose a different source sprint." };
  }
  if (mode !== "merge" && mode !== "replace") {
    return { success: false, error: "Choose merge or replace." };
  }
  try {
    const [sourceRows, targetRows, sourceSprintRows, targetSprintRows] = await Promise.all([
      db.select().from(topics).where(and(eq(topics.sprint_id, sourceSprintId), isNull(topics.removed_at))),
      db.select().from(topics).where(and(eq(topics.sprint_id, targetSprintId), isNull(topics.removed_at))),
      db.select().from(sprints).where(eq(sprints.id, sourceSprintId)).limit(1),
      db.select().from(sprints).where(eq(sprints.id, targetSprintId)).limit(1),
    ]);
    const targetSprint = targetSprintRows[0];
    if (!sourceSprintRows[0] || !targetSprint) {
      return { success: false, error: "Sprint not found." };
    }
    if (targetSprint.status === "archived") {
      return { success: false, error: "Archived sprints are read-only. Reopen the sprint to make changes." };
    }
    if (targetSprint.draw_topic_accepted_at) {
      return { success: false, error: "Stage 1 is already accepted for this sprint. Copy topics before accepting Stage 1." };
    }
    sourceRows.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const titleKey = (title: string) => title.trim().toLowerCase();
    const existingTitles = mode === "merge"
      ? new Set(targetRows.map((t) => titleKey(t.title)))
      : new Set<string>();
    const toCopy = sourceRows.filter((t) => !existingTitles.has(titleKey(t.title)));
    let skipped = sourceRows.length - toCopy.length;
    const startPosition = mode === "replace"
      ? 0
      : targetRows.reduce((max, row) => Math.max(max, row.position ?? 0), 0);
    const now = new Date().toISOString();
    let added = 0;
    await db.transaction(async (tx) => {
      if (mode === "replace") {
        await tx
          .update(topics)
          .set({ removed_at: now, updated_at: now })
          .where(and(eq(topics.sprint_id, targetSprintId), isNull(topics.removed_at)));
      }
      if (toCopy.length > 0) {
        const inserted = await tx
          .insert(topics)
          .values(
            toCopy.map((t, index) => ({
              sprint_id: targetSprintId,
              title: t.title,
              description: t.description,
              discipline: asDiscipline(t.discipline),
              area: t.area,
              concept: t.concept,
              product_link: t.product_link,
              context: t.context,
              position: startPosition + index + 1,
              created_at: now,
              updated_at: now,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: topics.id });
        added = inserted.length;
        skipped += toCopy.length - inserted.length;
      }
    });
    await writeAuditLog("topics.copy", targetSprintId, {
      sourceSprintId,
      mode,
      added,
      skipped,
    });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true, added, skipped };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Could not copy topics." };
  }
}

/** Active presenters for draw pages. */
export async function listActivePresenters(): Promise<Array<{ id: string; name: string }>> {
  await requireAdmin();
  if (!db) return [];
  try {
    const rows = await db
      .select({ id: presenters.id, name: presenters.name })
      .from(presenters)
      .where(isNull(presenters.removed_at));
    return rows;
  } catch {
    return [];
  }
}

/** Active topics for draw pages. */
export async function listActiveTopics(
  sprintId: string,
): Promise<Array<{ id: string; title: string; discipline: string }>> {
  await requireAdmin();
  if (!db) return [];
  try {
    const rows = await db
      .select({ id: topics.id, title: topics.title, discipline: topics.discipline })
      .from(topics)
      .where(and(eq(topics.sprint_id, sprintId), isNull(topics.removed_at)));
    return rows;
  } catch {
    return [];
  }
}
