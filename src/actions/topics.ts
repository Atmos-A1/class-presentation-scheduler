"use server";

// Server Actions: topic bank, topic generation (DeepSeek with local fallback),
// and two-stage draw helpers. See ADR-004, ADR-013.

import { and, eq, isNull } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db";
import { presenters, sprints, topics } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import {
  validateStage1Assignments,
  validateStage1Counts,
  validateStage2,
} from "@/lib/m3-rules";
import { PUBLIC_SCHEDULE_TAG } from "@/lib/public-schedule";
import { requireAdmin } from "@/lib/require-admin";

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

const isTopicDraft = (value: unknown): value is { title: string; discipline: string } =>
  isRecord(value) && typeof value.title === "string" && typeof value.discipline === "string";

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

export async function generateTopics(
  prompt: string,
  count: number = 30,
): Promise<Array<{ title: string; discipline: string }>> {
  await requireAdmin();
  if (!Number.isInteger(count) || count < 1 || count > 60) {
    throw new Error("Count must be a whole number between 1 and 60.");
  }
  const guidance = prompt.trim() || "general computing and software topics";
  const raw = await deepseek(
    `Generate ${count} unique academic presentation topics related to: ${guidance}. ` +
      `For each topic, provide only the title and its primary discipline (choose from: ${DISCIPLINES.join(", ")}). ` +
      `Return a JSON array of {"title": string, "discipline": string} objects, no prose, no extra text.`,
  );
  const parsed = parseJsonArray(raw);
  if (!Array.isArray(parsed) || !parsed.every(isTopicDraft)) {
    throw new Error("Invalid DeepSeek response format.");
  }
  return parsed.slice(0, count).map((topic) => ({
    title: topic.title.trim(),
    discipline: asDiscipline(topic.discipline),
  }));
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
): Promise<Array<{ topicId: string; presenterId: string; dateId: string }>> {
  await requireAdmin();
  if (pairs.length === 0) throw new Error("Stage 1 must be accepted before Stage 2.");
  if (dates.length === 0) throw new Error("No dates found for this sprint.");
  if (pairs.length !== dates.length) {
    throw new Error(`Date count (${dates.length}) must equal pair count (${pairs.length}).`);
  }

  if (process.env.DEEPSEEK_API_KEY) {
    try {
      const prompt =
        `Assign each accepted presenter+topic pair to exactly one date. Every date gets one pair. ` +
        `Pairs: ${pairs.map((p) => `${p.topicId}:${p.presenterId}`).join("; ")}. ` +
        `Dates (IDs): ${dates.map((d) => `${d.id}: ${d.date}`).join("; ")}. ` +
        `Return a JSON array of {"topicId": string, "presenterId": string, "dateId": string} objects, no prose.`;
      const parsed = parseJsonArray(await deepseek(prompt));
      if (Array.isArray(parsed) && parsed.every(isRecord)) {
        const assignments: Array<{ topicId: string; presenterId: string; dateId: string }> = [];
        for (const item of parsed) {
          if (
            typeof item.topicId !== "string" ||
            typeof item.presenterId !== "string" ||
            typeof item.dateId !== "string"
          ) {
            continue;
          }
          assignments.push({
            topicId: item.topicId,
            presenterId: item.presenterId,
            dateId: item.dateId,
          });
        }
        if (validateStage2(assignments, dates, pairs).length === 0) {
          return assignments;
        }
      }
    } catch {
      // Fall through to the local random pairing.
    }
  }

  const shuffledPairs = shuffle(pairs);
  return dates.map((date, index) => ({
    topicId: shuffledPairs[index].topicId,
    presenterId: shuffledPairs[index].presenterId,
    dateId: date.id,
  }));
}

// ---- Topic CRUD ----

export async function listTopics(sprintId: string): Promise<Array<{
  id: string;
  sprint_id: string;
  title: string;
  description: string;
  discipline: string;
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
        position: r.position,
        removed_at: r.removed_at,
      }))
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  } catch {
    return [];
  }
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
  if (!db) return { success: false, error: "Database not configured." };
  try {
    const [sprint] = await db.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1);
    if (!sprint) return { success: false, error: "Sprint not found." };
    if (sprint.status === "archived") {
      return { success: false, error: "Archived sprints are read-only. Reopen the sprint to make changes." };
    }
    const existing = await db
      .select({ position: topics.position })
      .from(topics)
      .where(eq(topics.sprint_id, sprintId));
    const nextPosition = existing.reduce((max, row) => Math.max(max, row.position ?? 0), 0) + 1;
    const now = new Date().toISOString();
    const [row] = await db
      .insert(topics)
      .values({
        sprint_id: sprintId,
        title: cleanTitle,
        description: description?.trim() || "",
        discipline: asDiscipline(discipline?.trim() || "Software Development"),
        position: nextPosition,
        created_at: now,
        updated_at: now,
      })
      .returning({ id: topics.id });
    await writeAuditLog("topic.add", sprintId, { title: cleanTitle, discipline });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true, id: row.id };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB insert failed." };
  }
}

export async function removeTopic(topicId: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  try {
    const [topic] = await db.select().from(topics).where(eq(topics.id, topicId)).limit(1);
    if (!topic) return { success: false, error: "Topic not found." };
    const [sprint] = await db.select().from(sprints).where(eq(sprints.id, topic.sprint_id)).limit(1);
    if (sprint?.status === "archived") {
      return { success: false, error: "Archived sprints are read-only. Reopen the sprint to make changes." };
    }
    await db
      .update(topics)
      .set({ removed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .where(eq(topics.id, topicId));
    await writeAuditLog("topic.remove", topic.sprint_id, { topicId, title: topic.title });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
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
    const existingTitles = mode === "merge"
      ? new Set(targetRows.map((t) => t.title.trim()))
      : new Set<string>();
    const toCopy = sourceRows.filter((t) => !existingTitles.has(t.title.trim()));
    const skipped = sourceRows.length - toCopy.length;
    const startPosition = mode === "replace"
      ? 0
      : targetRows.reduce((max, row) => Math.max(max, row.position ?? 0), 0);
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      if (mode === "replace") {
        await tx
          .update(topics)
          .set({ removed_at: now, updated_at: now })
          .where(and(eq(topics.sprint_id, targetSprintId), isNull(topics.removed_at)));
      }
      if (toCopy.length > 0) {
        await tx.insert(topics).values(
          toCopy.map((t, index) => ({
            sprint_id: targetSprintId,
            title: t.title,
            description: t.description,
            discipline: asDiscipline(t.discipline),
            position: startPosition + index + 1,
            created_at: now,
            updated_at: now,
          })),
        );
      }
    });
    await writeAuditLog("topics.copy", targetSprintId, {
      sourceSprintId,
      mode,
      added: toCopy.length,
      skipped,
    });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true, added: toCopy.length, skipped };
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
