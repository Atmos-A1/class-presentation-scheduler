"use server";

// Server Actions: sprint CRUD, dates, draws, slots, lifecycle.
// Domain guards from src/lib/m3-rules.ts. Every mutation requires the signed
// owner session and invalidates the public schedule cache tag.

import { and, eq, isNull } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db";
import {
  audit_log,
  draw_drafts,
  presenters,
  public_holidays,
  site_settings,
  slots,
  sprint_dates,
  sprints,
  topics,
} from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import {
  arrangeStage2Sequence,
  checkPublishGate,
  isReadyToArchive,
  planDateAttachment,
  validateStage1Assignments,
  validateStage1BackToBackFeasibility,
  validateStage1Counts,
  validateStage2,
} from "@/lib/m3-rules";
import { PUBLIC_SCHEDULE_TAG } from "@/lib/public-schedule";
import { requireAdmin } from "@/lib/require-admin";
import { addDays, dateRangesFromRows, getWeekdayIndex, isActiveWeekday, isDateInWindow, isHoliday, isValidSprintStartDate, sprintWindowEnd } from "@/lib/schedule";
import { ALLOWED_WEEKDAYS, normalizeWeekdays } from "@/lib/settings";

const nowIso = () => new Date().toISOString();
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  try {
    addDays(value, 0);
    return true;
  } catch {
    return false;
  }
}

async function revalidatePublic(): Promise<void> {
  updateTag(PUBLIC_SCHEDULE_TAG);
}

async function loadSprint(id: string) {
  if (!db) return null;
  const [row] = await db.select().from(sprints).where(eq(sprints.id, id)).limit(1);
  return row ?? null;
}

const ARCHIVED_ERROR = "Archived sprints are read-only. Reopen the sprint to make changes.";
async function loadHolidayDates(): Promise<string[]> {
  if (!db) return [];
  const rows = await db
    .select({ date: public_holidays.date })
    .from(public_holidays)
    .orderBy(public_holidays.date);
  return rows.map((row) => row.date);
}


// ---- Reads ----

export async function listSprints(): Promise<Array<{
  id: string; name: string; status: string; topic_target: number | null;
  start_date: string | null; end_date: string | null;
  date_window_start: string | null; date_window_end: string | null;
  draw_topic_accepted_at: string | null; draw_date_accepted_at: string | null;
  published_at: string | null; archived_at: string | null; removed_at: string | null;
}>> {
  await requireAdmin();
  if (!db) return [];
  try {
    const [rows, dateRows] = await Promise.all([
      db.select().from(sprints),
      db.select({ sprint_id: sprint_dates.sprint_id, date: sprint_dates.date }).from(sprint_dates),
    ]);
    const ranges = dateRangesFromRows(dateRows);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      topic_target: r.topic_target,
      start_date: ranges.get(r.id)?.start ?? null,
      end_date: ranges.get(r.id)?.end ?? null,
      date_window_start: r.date_window_start,
      date_window_end: r.date_window_end,
      draw_topic_accepted_at: r.draw_topic_accepted_at,
      draw_date_accepted_at: r.draw_date_accepted_at,
      published_at: r.published_at,
      archived_at: r.archived_at,
      removed_at: r.removed_at,
    }));
  } catch {
    return [];
  }
}

export async function getSprint(id: string): Promise<{
  id: string; name: string; status: string; topic_target: number | null;
  start_date: string | null; end_date: string | null;
  date_window_start: string | null; date_window_end: string | null;
  draw_topic_accepted_at: string | null; draw_date_accepted_at: string | null;
  published_at: string | null; archived_at: string | null; removed_at: string | null;
} | null> {
  await requireAdmin();
  const r = await loadSprint(id);
  if (!r || !db) return null;
  const dateRows = await db
    .select({ date: sprint_dates.date })
    .from(sprint_dates)
    .where(eq(sprint_dates.sprint_id, id));
  const range = dateRows.length > 0
    ? dateRows.reduce(
        (acc, row) => ({
          start: row.date < acc.start ? row.date : acc.start,
          end: row.date > acc.end ? row.date : acc.end,
        }),
        { start: dateRows[0].date, end: dateRows[0].date },
      )
    : null;
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    topic_target: r.topic_target,
    start_date: range?.start ?? null,
    end_date: range?.end ?? null,
    date_window_start: r.date_window_start,
    date_window_end: r.date_window_end,
    draw_topic_accepted_at: r.draw_topic_accepted_at,
    draw_date_accepted_at: r.draw_date_accepted_at,
    published_at: r.published_at,
    archived_at: r.archived_at,
    removed_at: r.removed_at,
  };
}

export async function listSlots(sprintId: string): Promise<Array<{
  id: string; sprint_id: string; topic_id: string; presenter_id: string;
  presentation_date: string | null; completed_at: string | null;
}>> {
  await requireAdmin();
  if (!db) return [];
  try {
    const rows = await db.select().from(slots).where(eq(slots.sprint_id, sprintId));
    return rows.map((r) => ({
      id: r.id,
      sprint_id: r.sprint_id,
      topic_id: r.topic_id,
      presenter_id: r.presenter_id,
      presentation_date: r.presentation_date,
      completed_at: r.completed_at,
    }));
  } catch {
    return [];
  }
}

export async function listSprintDates(sprintId: string): Promise<Array<{ id: string; date: string; position: number }>> {
  await requireAdmin();
  if (!db) return [];
  try {
    const rows = await db.select().from(sprint_dates).where(eq(sprint_dates.sprint_id, sprintId));
    return rows
      .map((r) => ({ id: r.id, date: r.date, position: r.position }))
      .sort((a, b) => a.position - b.position || a.date.localeCompare(b.date));
  } catch {
    return [];
  }
}

export async function getDrawDraft(
  sprintId: string,
  stage: "topic" | "date",
): Promise<unknown | null> {
  await requireAdmin();
  if (!db) return null;
  try {
    const rows = await db.select().from(draw_drafts).where(eq(draw_drafts.sprint_id, sprintId));
    const row = rows.find((r) => r.stage === stage);
    return row ? row.payload : null;
  } catch {
    return null;
  }
}

export async function getPublishGate(sprintId: string): Promise<{
  canPublish: boolean;
  reasons: string[];
  slotCount: number;
  filledSlotCount: number;
  topicCount: number;
  stage1Accepted: boolean;
  stage2Accepted: boolean;
}> {
  await requireAdmin();
  const empty = {
    canPublish: false,
    reasons: ["Sprint not found"],
    slotCount: 0,
    filledSlotCount: 0,
    topicCount: 0,
    stage1Accepted: false,
    stage2Accepted: false,
  };
  if (!db) return empty;
  const sprint = await loadSprint(sprintId);
  if (!sprint) return empty;
  const [slotRows, topicRows] = await Promise.all([
    db.select().from(slots).where(eq(slots.sprint_id, sprintId)),
    db
      .select()
      .from(topics)
      .where(and(eq(topics.sprint_id, sprintId), isNull(topics.removed_at))),
  ]);
  const filledSlotCount = slotRows.filter((s) => Boolean(s.presentation_date)).length;
  const gate = checkPublishGate({
    stage1Accepted: Boolean(sprint.draw_topic_accepted_at),
    slotCount: slotRows.length,
    topicCount: topicRows.length,
    topicTarget: sprint.topic_target,
  });
  return {
    canPublish: gate.canPublish,
    reasons: gate.reasons,
    slotCount: slotRows.length,
    filledSlotCount,
    topicCount: topicRows.length,
    stage1Accepted: Boolean(sprint.draw_topic_accepted_at),
    stage2Accepted: Boolean(sprint.draw_date_accepted_at),
  };
}

// ---- Sprint CRUD ----

export async function createSprint(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const rawTarget = String(formData.get("topicTarget") ?? "30").trim();
  const startDate = String(formData.get("startDate") ?? "").trim();

  if (!name) return { error: "Sprint name is required." };
  const topicTarget = Number(rawTarget);
  if (!Number.isInteger(topicTarget) || topicTarget <= 0) {
    return { error: "Topic target must be a positive whole number." };
  }
  if (!db) return { error: "Database not configured." };

  const [settings] = await db.select().from(site_settings).limit(1);
  const timeZone = settings?.timezone ?? "Africa/Lagos";
  const activeDays = normalizeWeekdays(settings?.active_weekdays ?? "Mon,Tue,Wed,Thu,Fri");
  const holidays = await loadHolidayDates();
  if (!isValidSprintStartDate(startDate, timeZone, activeDays, holidays)) {
    return { error: "Start date must be an active weekday today or later in the current year." };
  }
  const windowEnd = sprintWindowEnd(startDate, activeDays, holidays);

  try {
    const now = nowIso();
    const [row] = await db
      .insert(sprints)
      .values({
        name,
        topic_target: topicTarget,
        date_window_start: startDate,
        date_window_end: windowEnd,
        created_at: now,
        updated_at: now,
      })
      .returning({ id: sprints.id });
    await writeAuditLog("sprint.create", row.id, { name, topicTarget });
    await revalidatePublic();
    return { success: true, sprintId: row.id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "DB insert failed." };
  }
}

export async function updateSprint(formData: FormData) {
  await requireAdmin();
  const sprintId = String(formData.get("sprintId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!sprintId) return { error: "Sprint is required." };
  if (!name) return { error: "Sprint name is required." };
  if (!db) return { error: "Database not configured." };

  const sprint = await loadSprint(sprintId);
  if (!sprint) return { error: "Sprint not found." };
  if (sprint.status === "archived") return { error: ARCHIVED_ERROR };

  try {
    await db
      .update(sprints)
      .set({ name, updated_at: nowIso() })
      .where(eq(sprints.id, sprintId));
    await writeAuditLog("sprint.update", sprintId, { name });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "DB update failed." };
  }
}

export async function removeSprint(sprintId: string) {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ id: sprints.id, name: sprints.name, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!locked) throw new Error("Sprint not found.");
      if (locked.status === "draft") {
        await tx.delete(sprints).where(eq(sprints.id, sprintId));
        await tx.insert(audit_log).values({
          actor: "owner",
          action: "sprint.delete",
          sprint_id: null,
          payload: { sprintId, name: locked.name } as never,
          created_at: now,
        });
      } else {
        await tx
          .update(sprints)
          .set({ removed_at: now, updated_at: now })
          .where(eq(sprints.id, sprintId));
        await tx.insert(audit_log).values({
          actor: "owner",
          action: "sprint.remove",
          sprint_id: sprintId,
          payload: { name: locked.name } as never,
          created_at: now,
        });
      }
    });
    await revalidatePublic();
    return { success: true, soft: sprint.status !== "draft" };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB delete failed." };
  }
}

/** Clear the Stage 1 draw while keeping every topic in the bank. */
export async function clearStage1Draw(sprintId: string): Promise<{
  success: boolean;
  error?: string;
  deletedSlots?: number;
}> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };
  if (sprint.status === "published") {
    return {
      success: false,
      error: "Cannot clear the draw for a published sprint. Unpublish it first.",
    };
  }
  try {
    const now = nowIso();
    const deletedSlots = await db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ id: sprints.id, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!locked) throw new Error("Sprint not found.");
      if (locked.status === "archived") throw new Error(ARCHIVED_ERROR);
      if (locked.status === "published") {
        throw new Error("Cannot clear the draw for a published sprint. Unpublish it first.");
      }
      const slotRows = await tx.select().from(slots).where(eq(slots.sprint_id, sprintId));
      if (slotRows.some((slot) => !!slot.completed_at)) {
        throw new Error("Cannot clear the draw while completed slots exist.");
      }
      await tx.delete(slots).where(eq(slots.sprint_id, sprintId));
      await tx.delete(draw_drafts).where(eq(draw_drafts.sprint_id, sprintId));
      await tx
        .update(sprints)
        .set({
          draw_topic_accepted_at: null,
          draw_date_accepted_at: null,
          updated_at: now,
        })
        .where(eq(sprints.id, sprintId));
      await tx.insert(audit_log).values({
        actor: "owner",
        action: "stage1.clear",
        sprint_id: sprintId,
        payload: { deletedSlots: slotRows.length } as never,
        created_at: now,
      });
      return slotRows.length;
    });
    await revalidatePublic();
    return { success: true, deletedSlots };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Could not clear the draw." };
  }
}

export async function restoreSprint(sprintId: string) {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") {
    return { success: false, error: "Archived sprints cannot be restored this way." };
  }
  try {
    await db
      .update(sprints)
      .set({ removed_at: null, updated_at: nowIso() })
      .where(eq(sprints.id, sprintId));
    await writeAuditLog("sprint.restore", sprintId, { name: sprint.name });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

export async function setTopicTarget(formData: FormData) {
  await requireAdmin();
  const sprintId = String(formData.get("sprintId") ?? "");
  const target = Number(formData.get("topicTarget"));
  if (!Number.isInteger(target) || target <= 0) {
    return { error: "Topic target must be a positive whole number." };
  }
  if (!db) return { error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { error: "Sprint not found." };
  if (sprint.status === "archived") return { error: ARCHIVED_ERROR };
  try {
    await db
      .update(sprints)
      .set({ topic_target: target, updated_at: nowIso() })
      .where(eq(sprints.id, sprintId));
    await writeAuditLog("sprint.topic_target", sprintId, { topicTarget: target });
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "DB update failed." };
  }
}

export async function setRevealLeadDays(formData: FormData) {
  await requireAdmin();
  const days = Number(formData.get("revealLeadDays"));
  if (!Number.isInteger(days) || days < 0 || days > 30) {
    return { error: "Reveal lead days must be a whole number between 0 and 30." };
  }
  if (!db) return { error: "Database not configured." };
  try {
    const [row] = await db.select().from(site_settings).limit(1);
    if (!row) return { error: "Settings are not configured yet." };
    await db
      .update(site_settings)
      .set({ reveal_lead_days: days, updated_at: nowIso() })
      .where(eq(site_settings.id, row.id));
    await writeAuditLog("settings.reveal_lead_days", null, { revealLeadDays: days });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "DB update failed." };
  }
}

// ---- Sprint dates (ADR-007: date edits invalidate Stage 2 only) ----

export async function generateSprintDates(formData: FormData): Promise<{
  success: boolean;
  error?: string;
  count?: number;
  requiresConfirmation?: boolean;
  affectedCount?: number;
}> {
  await requireAdmin();
  const sprintId = String(formData.get("sprintId") ?? "");
  const startDate = String(formData.get("startDate") ?? "").trim();
  const confirmClear = String(formData.get("confirmClearCompletion") ?? "") === "1";
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };

  const [settings] = await db.select().from(site_settings).limit(1);
  const timeZone = settings?.timezone ?? "Africa/Lagos";
  const activeDays = normalizeWeekdays(settings?.active_weekdays ?? "Mon,Tue,Wed,Thu,Fri");
  const holidays = await loadHolidayDates();
  if (!isValidSprintStartDate(startDate, timeZone, activeDays, holidays)) {
    return { success: false, error: "Start date must be an active weekday today or later in the current year." };
  }
  const endDate = sprintWindowEnd(startDate, activeDays, holidays);

  const slotRows = await db.select().from(slots).where(eq(slots.sprint_id, sprintId));
  const completedCount = slotRows.filter((slot) => !!slot.completed_at).length;
  const hasDatedSlots = slotRows.some((slot) => !!slot.presentation_date);
  if (hasDatedSlots && completedCount > 0 && !confirmClear) {
    return {
      success: false,
      requiresConfirmation: true,
      affectedCount: completedCount,
      error: `This will clear completion for ${completedCount} slot(s). Confirm to continue.`,
    };
  }

  if (activeDays.length === 0) return { success: false, error: "No active weekdays configured." };

  const dates: string[] = [];
  let cursor = startDate;
  for (let i = 0; i < 500 && cursor <= endDate; i += 1) {
    if (activeDays.includes(ALLOWED_WEEKDAYS[getWeekdayIndex(cursor)]) && !holidays.includes(cursor)) {
      dates.push(cursor);
    }
    cursor = addDays(cursor, 1);
  }
  if (dates.length === 0) {
    return { success: false, error: "No active weekdays fall inside that date range." };
  }

  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      await tx.delete(sprint_dates).where(eq(sprint_dates.sprint_id, sprintId));
      await tx.insert(sprint_dates).values(
        dates.map((date, index) => ({ sprint_id: sprintId, date, position: index + 1 })),
      );
      await tx
        .update(sprints)
        .set({
          date_window_start: startDate,
          date_window_end: endDate,
          draw_date_accepted_at: null,
          updated_at: now,
        })
        .where(eq(sprints.id, sprintId));
      await tx
        .delete(draw_drafts)
        .where(and(eq(draw_drafts.sprint_id, sprintId), eq(draw_drafts.stage, "date")));
      if (hasDatedSlots) {
        await tx
          .update(slots)
          .set({ presentation_date: null, completed_at: null, updated_at: now })
          .where(eq(slots.sprint_id, sprintId));
      }
    });
    await writeAuditLog("sprint.dates.generate", sprintId, { startDate, endDate, count: dates.length });
    await revalidatePublic();
    return { success: true, count: dates.length };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

export async function addSprintDate(formData: FormData): Promise<{
  success: boolean;
  error?: string;
  requiresConfirmation?: boolean;
  affectedCount?: number;
}> {
  await requireAdmin();
  const sprintId = String(formData.get("sprintId") ?? "");
  const date = String(formData.get("date") ?? "").trim();
  const confirmClear = String(formData.get("confirmClearCompletion") ?? "") === "1";
  if (!db) return { success: false, error: "Database not configured." };
  if (!isValidIsoDate(date)) return { success: false, error: "Enter a valid date." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };
  if (!sprint.date_window_start || !sprint.date_window_end) {
    return { success: false, error: "Set the sprint date window first." };
  }
  if (!isDateInWindow(date, sprint.date_window_start, sprint.date_window_end)) {
    return { success: false, error: "Date must be inside the sprint's 30-weekday window." };
  }
  const [settings] = await db.select().from(site_settings).limit(1);
  const activeDays = normalizeWeekdays(settings?.active_weekdays ?? "Mon,Tue,Wed,Thu,Fri");
  const holidays = await loadHolidayDates();
  if (!isActiveWeekday(date, activeDays) || isHoliday(date, holidays)) {
    return { success: false, error: "Date must be an active weekday that is not a public holiday." };
  }

  const slotRows = await db.select().from(slots).where(eq(slots.sprint_id, sprintId));
  const completedCount = slotRows.filter((slot) => !!slot.completed_at).length;
  const hasDatedSlots = slotRows.some((slot) => !!slot.presentation_date);
  if (hasDatedSlots && completedCount > 0 && !confirmClear) {
    return {
      success: false,
      requiresConfirmation: true,
      affectedCount: completedCount,
      error: `This will clear completion for ${completedCount} slot(s). Confirm to continue.`,
    };
  }

  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(sprint_dates)
        .where(eq(sprint_dates.sprint_id, sprintId));
      if (existing.some((d) => d.date === date)) {
        throw new Error("That date is already on the list.");
      }
      const [inserted] = await tx
        .insert(sprint_dates)
        .values({ sprint_id: sprintId, date, position: existing.length + 1 })
        .returning({ id: sprint_dates.id });
      const ordered = [
        ...existing.map((d) => ({ id: d.id, date: d.date })),
        { id: inserted.id, date },
      ].sort((a, b) => a.date.localeCompare(b.date));
      for (let i = 0; i < ordered.length; i += 1) {
        await tx
          .update(sprint_dates)
          .set({ position: i + 1 })
          .where(eq(sprint_dates.id, ordered[i].id));
      }
      await tx
        .update(sprints)
        .set({ draw_date_accepted_at: null, updated_at: now })
        .where(eq(sprints.id, sprintId));
      await tx
        .delete(draw_drafts)
        .where(and(eq(draw_drafts.sprint_id, sprintId), eq(draw_drafts.stage, "date")));
      if (hasDatedSlots) {
        await tx
          .update(slots)
          .set({ presentation_date: null, completed_at: null, updated_at: now })
          .where(eq(slots.sprint_id, sprintId));
      }
    });
    await writeAuditLog("sprint.dates.add", sprintId, { date });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

export async function removeSprintDate(
  dateId: string,
  confirmClear = false,
): Promise<{
  success: boolean;
  error?: string;
  requiresConfirmation?: boolean;
  affectedCount?: number;
}> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const [row] = await db.select().from(sprint_dates).where(eq(sprint_dates.id, dateId)).limit(1);
  if (!row) return { success: false, error: "Date not found." };
  const sprint = await loadSprint(row.sprint_id);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };

  const slotRows = await db.select().from(slots).where(eq(slots.sprint_id, row.sprint_id));
  const completedCount = slotRows.filter((slot) => !!slot.completed_at).length;
  const hasDatedSlots = slotRows.some((slot) => !!slot.presentation_date);
  if (hasDatedSlots && completedCount > 0 && !confirmClear) {
    return {
      success: false,
      requiresConfirmation: true,
      affectedCount: completedCount,
      error: `This will clear completion for ${completedCount} slot(s). Confirm to continue.`,
    };
  }
  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      await tx.delete(sprint_dates).where(eq(sprint_dates.id, dateId));
      const remaining = await tx
        .select()
        .from(sprint_dates)
        .where(eq(sprint_dates.sprint_id, row.sprint_id));
      remaining.sort((a, b) => a.date.localeCompare(b.date));
      for (let i = 0; i < remaining.length; i += 1) {
        await tx
          .update(sprint_dates)
          .set({ position: i + 1 })
          .where(eq(sprint_dates.id, remaining[i].id));
      }
      await tx
        .update(sprints)
        .set({ draw_date_accepted_at: null, updated_at: now })
        .where(eq(sprints.id, row.sprint_id));
      await tx
        .delete(draw_drafts)
        .where(and(eq(draw_drafts.sprint_id, row.sprint_id), eq(draw_drafts.stage, "date")));
      if (hasDatedSlots) {
        await tx
          .update(slots)
          .set({ presentation_date: null, completed_at: null, updated_at: now })
          .where(eq(slots.sprint_id, row.sprint_id));
      }
    });
    await writeAuditLog("sprint.dates.remove", row.sprint_id, { date: row.date });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

// ---- Stage 1: topic -> presenter ----

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export async function acceptStage1Draw(
  sprintId: string,
  payload: unknown,
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  if (!Array.isArray(payload)) return { success: false, error: "Invalid Stage 1 payload." };
  const assignments: Array<{ topicId: string; presenterId: string }> = [];
  for (const item of payload) {
    if (
      !isRecord(item) ||
      typeof item.topicId !== "string" ||
      typeof item.presenterId !== "string"
    ) {
      return { success: false, error: "Invalid Stage 1 assignment." };
    }
    assignments.push({ topicId: item.topicId, presenterId: item.presenterId });
  }

  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };

  const [topicRows, presenterRows] = await Promise.all([
    db
      .select()
      .from(topics)
      .where(and(eq(topics.sprint_id, sprintId), isNull(topics.removed_at))),
    db.select().from(presenters).where(isNull(presenters.removed_at)),
  ]);

  const countErrors = validateStage1Counts(topicRows.length, presenterRows.length);
  if (countErrors.length > 0) return { success: false, error: countErrors.join(" ") };

  const topicIds = new Set(topicRows.map((t) => t.id));
  const presenterIds = new Set(presenterRows.map((p) => p.id));
  const seenTopics = new Set<string>();
  for (const a of assignments) {
    if (!topicIds.has(a.topicId)) return { success: false, error: "Assignment references an unknown topic." };
    if (!presenterIds.has(a.presenterId)) return { success: false, error: "Assignment references an unknown presenter." };
    if (seenTopics.has(a.topicId)) return { success: false, error: "Each topic must be assigned exactly once." };
    seenTopics.add(a.topicId);
  }
  if (
    assignments.length !== topicRows.length ||
    !validateStage1Assignments(assignments, topicRows.length, presenterRows.length)
  ) {
    return { success: false, error: "Stage 1 assignments must be balanced: 1–2 topics per presenter." };
  }

  const presenterNames = Object.fromEntries(presenterRows.map((row) => [row.id, row.name]));
  const feasibilityErrors = validateStage1BackToBackFeasibility(
    assignments,
    topicRows.length,
    presenterNames,
  );
  if (feasibilityErrors.length > 0) {
    return { success: false, error: feasibilityErrors.join(" ") };
  }

  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      // Lock the sprint row and re-read active topics inside the transaction
      // so a concurrent topic removal cannot leave slots pointing at a
      // soft-removed topic (removal takes the same sprint lock).
      const [lockedSprint] = await tx
        .select({ id: sprints.id, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!lockedSprint) throw new Error("Sprint not found.");
      if (lockedSprint.status === "archived") throw new Error(ARCHIVED_ERROR);
      const activeTopics = await tx
        .select({ id: topics.id })
        .from(topics)
        .where(and(eq(topics.sprint_id, sprintId), isNull(topics.removed_at)));
      const activeIds = new Set(activeTopics.map((t) => t.id));
      if (assignments.some((a) => !activeIds.has(a.topicId))) {
        throw new Error("Topics changed since the draw. Rerun Stage 1 before accepting.");
      }
      await tx
        .insert(draw_drafts)
        .values({ sprint_id: sprintId, stage: "topic", payload: assignments as never, updated_at: now })
        .onConflictDoUpdate({
          target: [draw_drafts.sprint_id, draw_drafts.stage],
          set: { payload: assignments as never, updated_at: now },
        });
      await tx
        .update(sprints)
        .set({ draw_topic_accepted_at: now, draw_date_accepted_at: null, updated_at: now })
        .where(eq(sprints.id, sprintId));
      await tx
        .delete(draw_drafts)
        .where(and(eq(draw_drafts.sprint_id, sprintId), eq(draw_drafts.stage, "date")));
      // Stage 1 pairs become undated slots immediately so the public page can
      // show who presents what before any dates are assigned.
      await tx.delete(slots).where(eq(slots.sprint_id, sprintId));
      await tx.insert(slots).values(
        assignments.map((a, index) => ({
          sprint_id: sprintId,
          topic_id: a.topicId,
          presenter_id: a.presenterId,
          presentation_date: null,
          position: index + 1,
          created_at: now,
          updated_at: now,
        })),
      );
    });
    await writeAuditLog("stage1.accept", sprintId, { count: assignments.length });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Stage 1 accept failed." };
  }
}

// ---- Stage 2: accepted pair -> date ----

export async function acceptStage2Draw(
  sprintId: string,
  payload: unknown,
  confirmClearCompletion = false,
): Promise<{
  success: boolean;
  error?: string;
  requiresConfirmation?: boolean;
  affectedCount?: number;
}> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  if (!Array.isArray(payload)) return { success: false, error: "Invalid Stage 2 payload." };
  const assignments: Array<{ topicId: string; presenterId: string; dateId: string }> = [];
  for (const item of payload) {
    if (
      !isRecord(item) ||
      typeof item.topicId !== "string" ||
      typeof item.presenterId !== "string" ||
      typeof item.dateId !== "string"
    ) {
      return { success: false, error: "Invalid Stage 2 assignment." };
    }
    assignments.push({
      topicId: item.topicId,
      presenterId: item.presenterId,
      dateId: item.dateId,
    });
  }

  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };
  if (!sprint.draw_topic_accepted_at) {
    return { success: false, error: "Accept Stage 1 before running Stage 2." };
  }

  const [draftRows, dateRows] = await Promise.all([
    db.select().from(draw_drafts).where(eq(draw_drafts.sprint_id, sprintId)),
    db.select().from(sprint_dates).where(eq(sprint_dates.sprint_id, sprintId)),
  ]);
  const topicDraft = draftRows.find((d) => d.stage === "topic");
  const rawPairs = topicDraft?.payload;
  if (!Array.isArray(rawPairs) || rawPairs.length === 0) {
    return { success: false, error: "Accepted Stage 1 assignments were not found." };
  }
  const stage1Pairs: Array<{ topicId: string; presenterId: string }> = [];
  for (const item of rawPairs) {
    if (!isRecord(item) || typeof item.topicId !== "string" || typeof item.presenterId !== "string") {
      return { success: false, error: "Accepted Stage 1 assignments are malformed." };
    }
    stage1Pairs.push({ topicId: item.topicId, presenterId: item.presenterId });
  }

  const [presenterRowsForValidation] = await Promise.all([
    db.select().from(presenters),
  ]);
  const presenterNames = Object.fromEntries(
    presenterRowsForValidation.map((row) => [row.id, row.name]),
  );
  const errors = validateStage2(assignments, dateRows, stage1Pairs, presenterNames);
  if (errors.length > 0) return { success: false, error: errors.join(" ") };

  const dateById = new Map(dateRows.map((d) => [d.id, d.date]));
  const existingSlots = await db.select().from(slots).where(eq(slots.sprint_id, sprintId));
  const existingByKey = new Map(
    existingSlots.map((slot) => [`${slot.topic_id}:${slot.presenter_id}`, slot]),
  );

  let changedCompleted = 0;
  for (const assignment of assignments) {
    const existing = existingByKey.get(`${assignment.topicId}:${assignment.presenterId}`);
    const nextDate = dateById.get(assignment.dateId) ?? null;
    if (existing?.presentation_date && existing.presentation_date !== nextDate && existing.completed_at) {
      changedCompleted += 1;
    }
  }
  if (changedCompleted > 0 && !confirmClearCompletion) {
    return {
      success: false,
      requiresConfirmation: true,
      affectedCount: changedCompleted,
      error: `This will clear completion for ${changedCompleted} slot(s). Confirm to continue.`,
    };
  }

  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      await tx
        .insert(draw_drafts)
        .values({ sprint_id: sprintId, stage: "date", payload: assignments as never, updated_at: now })
        .onConflictDoUpdate({
          target: [draw_drafts.sprint_id, draw_drafts.stage],
          set: { payload: assignments as never, updated_at: now },
        });

      const allowedKeys = new Set(assignments.map((a) => `${a.topicId}:${a.presenterId}`));
      const extraSlots = existingSlots.filter(
        (slot) => !allowedKeys.has(`${slot.topic_id}:${slot.presenter_id}`),
      );
      if (extraSlots.some((slot) => !!slot.completed_at)) {
        throw new Error("Cannot accept Stage 2 while extra completed slots exist.");
      }
      for (const slot of extraSlots) {
        await tx.delete(slots).where(eq(slots.id, slot.id));
      }

      for (let index = 0; index < assignments.length; index += 1) {
        const assignment = assignments[index];
        const existing = existingByKey.get(`${assignment.topicId}:${assignment.presenterId}`);
        const nextDate = dateById.get(assignment.dateId) ?? null;
        if (existing) {
          const keepCompleted =
            !existing.presentation_date ||
            existing.presentation_date === nextDate ||
            !existing.completed_at;
          await tx
            .update(slots)
            .set({
              presentation_date: nextDate,
              position: index + 1,
              completed_at: keepCompleted ? existing.completed_at : null,
              updated_at: now,
            })
            .where(eq(slots.id, existing.id));
        } else {
          await tx.insert(slots).values({
            sprint_id: sprintId,
            topic_id: assignment.topicId,
            presenter_id: assignment.presenterId,
            presentation_date: nextDate,
            position: index + 1,
            completed_at: null,
            created_at: now,
            updated_at: now,
          });
        }
      }

      await tx
        .update(sprints)
        .set({ draw_date_accepted_at: now, updated_at: now })
        .where(eq(sprints.id, sprintId));
    });
    await writeAuditLog("stage2.accept", sprintId, { count: assignments.length });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Stage 2 accept failed." };
  }
}

export async function acceptStage2Undated(
  sprintId: string,
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };
  if (!sprint.draw_topic_accepted_at) {
    return { success: false, error: "Accept Stage 1 before running Stage 2." };
  }

  const [draftRows, dateRows, presenterRows] = await Promise.all([
    db.select().from(draw_drafts).where(eq(draw_drafts.sprint_id, sprintId)),
    db.select().from(sprint_dates).where(eq(sprint_dates.sprint_id, sprintId)),
    db.select().from(presenters).where(isNull(presenters.removed_at)),
  ]);
  if (dateRows.length > 0) {
    return {
      success: false,
      error: "Dates already exist for this sprint; use the dated Stage 2 draw.",
    };
  }
  const topicDraft = draftRows.find((d) => d.stage === "topic");
  const rawPairs = topicDraft?.payload;
  if (!Array.isArray(rawPairs) || rawPairs.length === 0) {
    return { success: false, error: "Accepted Stage 1 assignments were not found." };
  }
  const stage1Pairs: Array<{ topicId: string; presenterId: string }> = [];
  for (const item of rawPairs) {
    if (!isRecord(item) || typeof item.topicId !== "string" || typeof item.presenterId !== "string") {
      return { success: false, error: "Accepted Stage 1 assignments are malformed." };
    }
    stage1Pairs.push({ topicId: item.topicId, presenterId: item.presenterId });
  }
  const presenterNames = Object.fromEntries(presenterRows.map((row) => [row.id, row.name]));
  const arranged = arrangeStage2Sequence(stage1Pairs, presenterNames);
  if (arranged.error) return { success: false, error: arranged.error };

  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      const [lockedSprint] = await tx
        .select({ id: sprints.id, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!lockedSprint) throw new Error("Sprint not found.");
      if (lockedSprint.status === "archived") throw new Error(ARCHIVED_ERROR);

      const existingSlots = await tx.select().from(slots).where(eq(slots.sprint_id, sprintId));
      const existingByKey = new Map(
        existingSlots.map((slot) => [`${slot.topic_id}:${slot.presenter_id}`, slot]),
      );
      const allowedKeys = new Set(
        arranged.sequence.map((pair) => `${pair.topicId}:${pair.presenterId}`),
      );
      const extraSlots = existingSlots.filter(
        (slot) => !allowedKeys.has(`${slot.topic_id}:${slot.presenter_id}`),
      );
      if (extraSlots.some((slot) => !!slot.completed_at)) {
        throw new Error("Cannot accept Stage 2 while extra completed slots exist.");
      }
      for (const slot of extraSlots) {
        await tx.delete(slots).where(eq(slots.id, slot.id));
      }

      for (let index = 0; index < arranged.sequence.length; index += 1) {
        const pair = arranged.sequence[index];
        const existing = existingByKey.get(`${pair.topicId}:${pair.presenterId}`);
        if (existing) {
          await tx
            .update(slots)
            .set({ position: index + 1, presentation_date: null, updated_at: now })
            .where(eq(slots.id, existing.id));
        } else {
          await tx.insert(slots).values({
            sprint_id: sprintId,
            topic_id: pair.topicId,
            presenter_id: pair.presenterId,
            presentation_date: null,
            position: index + 1,
            completed_at: null,
            created_at: now,
            updated_at: now,
          });
        }
      }
      await tx
        .delete(draw_drafts)
        .where(and(eq(draw_drafts.sprint_id, sprintId), eq(draw_drafts.stage, "date")));
      await tx
        .update(sprints)
        .set({ draw_date_accepted_at: now, updated_at: now })
        .where(eq(sprints.id, sprintId));
    });
    await writeAuditLog("stage2.accept_undated", sprintId, { count: arranged.sequence.length });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Stage 2 undated accept failed." };
  }
}

/** Attach the ordered sprint_dates list to existing undated slots in one transaction. */
export async function attachDatesToSlots(
  sprintId: string,
  confirmed = false,
): Promise<{
  success: boolean;
  error?: string;
  requiresConfirmation?: boolean;
  affectedCount?: number;
}> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };

  const [slotRows, dateRows, presenterRows] = await Promise.all([
    db.select().from(slots).where(eq(slots.sprint_id, sprintId)),
    db.select().from(sprint_dates).where(eq(sprint_dates.sprint_id, sprintId)),
    db.select().from(presenters).where(isNull(presenters.removed_at)),
  ]);
  if (slotRows.length === 0) {
    return { success: false, error: "No slots exist to attach dates to." };
  }
  if (slotRows.some((slot) => !!slot.presentation_date)) {
    return {
      success: false,
      error: "Some slots already have dates; use the dated Stage 2 draw to change them.",
    };
  }
  const orderedSlots = [...slotRows].sort(
    (a, b) =>
      (a.position ?? 0) - (b.position ?? 0) ||
      (a.created_at ?? "").localeCompare(b.created_at ?? "") ||
      a.id.localeCompare(b.id),
  );
  const orderedDates = [...dateRows].sort(
    (a, b) => a.position - b.position || a.date.localeCompare(b.date),
  );
  const presenterNames = Object.fromEntries(presenterRows.map((row) => [row.id, row.name]));
  const plan = planDateAttachment(
    orderedSlots.map((slot) => ({
      id: slot.id,
      topicId: slot.topic_id,
      presenterId: slot.presenter_id,
    })),
    orderedDates.map((row) => ({ id: row.id, date: row.date })),
    presenterNames,
  );
  if (plan.error) return { success: false, error: plan.error };
  if (!confirmed) {
    return {
      success: false,
      requiresConfirmation: true,
      affectedCount: plan.attachments.length,
      error: `Attach ${plan.attachments.length} dates to ${orderedSlots.length} existing slots in their current order? Nothing changes until you confirm.`,
    };
  }

  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      const [lockedSprint] = await tx
        .select({ id: sprints.id, status: sprints.status })
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!lockedSprint) throw new Error("Sprint not found.");
      if (lockedSprint.status === "archived") throw new Error(ARCHIVED_ERROR);

      const txSlots = await tx.select().from(slots).where(eq(slots.sprint_id, sprintId));
      const txDates = await tx.select().from(sprint_dates).where(eq(sprint_dates.sprint_id, sprintId));
      if (txSlots.some((slot) => !!slot.presentation_date)) {
        throw new Error("Some slots already have dates; nothing changed.");
      }
      const txOrderedSlots = [...txSlots].sort(
        (a, b) =>
          (a.position ?? 0) - (b.position ?? 0) ||
          (a.created_at ?? "").localeCompare(b.created_at ?? "") ||
          a.id.localeCompare(b.id),
      );
      const txOrderedDates = [...txDates].sort(
        (a, b) => a.position - b.position || a.date.localeCompare(b.date),
      );
      const txPlan = planDateAttachment(
        txOrderedSlots.map((slot) => ({
          id: slot.id,
          topicId: slot.topic_id,
          presenterId: slot.presenter_id,
        })),
        txOrderedDates.map((row) => ({ id: row.id, date: row.date })),
        presenterNames,
      );
      if (txPlan.error) throw new Error(txPlan.error);
      for (const attachment of txPlan.attachments) {
        await tx
          .update(slots)
          .set({ presentation_date: attachment.date, updated_at: now })
          .where(eq(slots.id, attachment.slotId));
      }
      await tx
        .delete(draw_drafts)
        .where(and(eq(draw_drafts.sprint_id, sprintId), eq(draw_drafts.stage, "date")));
      await tx
        .update(sprints)
        .set({ draw_date_accepted_at: now, updated_at: now })
        .where(eq(sprints.id, sprintId));
    });
    await writeAuditLog("sprint.dates.attach", sprintId, {
      count: plan.attachments.length,
    });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Could not attach dates." };
  }
}

export async function overrideStage2Draw(
  sprintId: string,
  override:
    | { kind: "swapTopics"; slotAId: string; slotBId: string }
    | { kind: "movePairToDate"; slotId: string; targetDateId: string },
  confirmClearCompletion = false,
): Promise<{
  success: boolean;
  error?: string;
  requiresConfirmation?: boolean;
  affectedCount?: number;
}> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status === "archived") return { success: false, error: ARCHIVED_ERROR };
  if (!sprint.draw_date_accepted_at) {
    return { success: false, error: "Accept Stage 2 before changing assignments." };
  }

  const [slotRows, dateRows, topicRows, presenterRows] = await Promise.all([
    db.select().from(slots).where(eq(slots.sprint_id, sprintId)),
    db.select().from(sprint_dates).where(eq(sprint_dates.sprint_id, sprintId)),
    db.select().from(topics).where(and(eq(topics.sprint_id, sprintId), isNull(topics.removed_at))),
    db.select().from(presenters).where(isNull(presenters.removed_at)),
  ]);
  const dateByValue = new Map(dateRows.map((d) => [d.date, d.id]));
  const working = slotRows.map((s) => ({
    id: s.id,
    topicId: s.topic_id,
    presenterId: s.presenter_id,
    dateId: s.presentation_date ? (dateByValue.get(s.presentation_date) ?? "") : "",
    completedAt: s.completed_at,
  }));

  let changedCompleted = 0;
  if (override.kind === "swapTopics") {
    const a = working.find((w) => w.id === override.slotAId);
    const b = working.find((w) => w.id === override.slotBId);
    if (a?.completedAt) changedCompleted += 1;
    if (b?.completedAt) changedCompleted += 1;
  } else if (override.kind === "movePairToDate") {
    const moving = working.find((w) => w.id === override.slotId);
    if (moving?.completedAt) changedCompleted += 1;
  }
  if (changedCompleted > 0 && !confirmClearCompletion) {
    return {
      success: false,
      requiresConfirmation: true,
      affectedCount: changedCompleted,
      error: `This will clear completion for ${changedCompleted} slot(s). Confirm to continue.`,
    };
  }
  if (working.length === 0 || working.some((w) => !w.dateId)) {
    return { success: false, error: "Every slot must have a date before overriding." };
  }

  if (override.kind === "swapTopics") {
    const a = working.find((w) => w.id === override.slotAId);
    const b = working.find((w) => w.id === override.slotBId);
    if (!a || !b || a.id === b.id) {
      return { success: false, error: "Choose two different slots to swap topics." };
    }
    const topic = a.topicId;
    a.topicId = b.topicId;
    b.topicId = topic;
  } else if (override.kind === "movePairToDate") {
    const moving = working.find((w) => w.id === override.slotId);
    const target = working.find((w) => w.dateId === override.targetDateId);
    if (!moving || !target || moving.id === target.id) {
      return { success: false, error: "Choose a slot and a different date." };
    }
    const dateId = moving.dateId;
    moving.dateId = target.dateId;
    target.dateId = dateId;
  } else {
    return { success: false, error: "Invalid override." };
  }

  const pairs = working.map((w) => ({ topicId: w.topicId, presenterId: w.presenterId }));
  const uniqueTopics = new Set(pairs.map((p) => p.topicId));
  if (
    uniqueTopics.size !== topicRows.length ||
    !validateStage1Assignments(pairs, topicRows.length, presenterRows.length)
  ) {
    return { success: false, error: "Override must keep every topic assigned once with 1–2 balanced topics per presenter." };
  }
  const dateAssignments = working.map((w) => ({
    topicId: w.topicId,
    presenterId: w.presenterId,
    dateId: w.dateId,
  }));
  const presenterNamesForValidation = Object.fromEntries(
    presenterRows.map((row) => [row.id, row.name]),
  );
  const errors = validateStage2(dateAssignments, dateRows, pairs, presenterNamesForValidation);
  const presentersPerDate = new Map<string, Set<string>>();
  for (const a of dateAssignments) {
    const set = presentersPerDate.get(a.dateId) ?? new Set<string>();
    if (set.has(a.presenterId)) errors.push("Each presenter can only present once per date.");
    set.add(a.presenterId);
    presentersPerDate.set(a.dateId, set);
  }
  if (errors.length > 0) return { success: false, error: errors.join(" ") };

  try {
    const now = nowIso();
    const dateById = new Map(dateRows.map((d) => [d.id, d.date]));
    await db.transaction(async (tx) => {
      for (const row of working) {
        const original = slotRows.find((s) => s.id === row.id)!;
        if (original.topic_id !== row.topicId || original.presenter_id !== row.presenterId ||
            original.presentation_date !== dateById.get(row.dateId)) {
          await tx
            .update(slots)
            .set({
              topic_id: row.topicId,
              presenter_id: row.presenterId,
              presentation_date: dateById.get(row.dateId) ?? null,
              completed_at: confirmClearCompletion ? null : row.completedAt,
              updated_at: now,
            })
            .where(eq(slots.id, row.id));
        }
      }
      await tx
        .insert(draw_drafts)
        .values({ sprint_id: sprintId, stage: "topic", payload: pairs as never, updated_at: now })
        .onConflictDoUpdate({
          target: [draw_drafts.sprint_id, draw_drafts.stage],
          set: { payload: pairs as never, updated_at: now },
        });
      await tx
        .insert(draw_drafts)
        .values({ sprint_id: sprintId, stage: "date", payload: dateAssignments as never, updated_at: now })
        .onConflictDoUpdate({
          target: [draw_drafts.sprint_id, draw_drafts.stage],
          set: { payload: dateAssignments as never, updated_at: now },
        });
    });
    await writeAuditLog("stage2.override", sprintId, override);
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Override failed." };
  }
}

// ---- Slots ----

export async function completeSlotDb(slotId: string, when: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const [slot] = await db.select().from(slots).where(eq(slots.id, slotId)).limit(1);
  if (!slot) return { success: false, error: "Slot not found." };
  try {
    const completedAt = when || nowIso();
    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(sprints)
        .where(eq(sprints.id, slot.sprint_id))
        .limit(1)
        .for("update");
      if (!locked) throw new Error("Sprint not found.");
      if (locked.status === "archived") throw new Error(ARCHIVED_ERROR);
      const [fresh] = await tx.select().from(slots).where(eq(slots.id, slotId)).limit(1);
      if (fresh?.completed_at) return;
      await tx
        .update(slots)
        .set({ completed_at: completedAt, updated_at: nowIso() })
        .where(eq(slots.id, slotId));
    });
    await writeAuditLog("slot.complete", slot.sprint_id, { slotId });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

export async function undoSlotCompletion(slotId: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const [slot] = await db.select().from(slots).where(eq(slots.id, slotId)).limit(1);
  if (!slot) return { success: false, error: "Slot not found." };
  try {
    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(sprints)
        .where(eq(sprints.id, slot.sprint_id))
        .limit(1)
        .for("update");
      if (!locked) throw new Error("Sprint not found.");
      if (locked.status === "archived") throw new Error(ARCHIVED_ERROR);
      await tx
        .update(slots)
        .set({ completed_at: null, updated_at: nowIso() })
        .where(eq(slots.id, slotId));
    });
    await writeAuditLog("slot.undo", slot.sprint_id, { slotId });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

// ---- Lifecycle (gated publish, unpublish, archive, reopen) ----

export async function publishSprintAction(sprintId: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.removed_at) return { success: false, error: "Restore the sprint before publishing." };
  if (sprint.status !== "draft") return { success: false, error: "Only draft sprints can be published." };

  try {
    const now = nowIso();
    const gateResult = await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!locked) throw new Error("Sprint not found.");
      if (locked.removed_at) throw new Error("Restore the sprint before publishing.");
      if (locked.status !== "draft") throw new Error("Only draft sprints can be published.");
      const [slotRows, topicRows] = await Promise.all([
        tx.select().from(slots).where(eq(slots.sprint_id, sprintId)),
        tx
          .select()
          .from(topics)
          .where(and(eq(topics.sprint_id, sprintId), isNull(topics.removed_at))),
      ]);
      const gate = checkPublishGate({
        stage1Accepted: Boolean(locked.draw_topic_accepted_at),
        slotCount: slotRows.length,
        topicCount: topicRows.length,
        topicTarget: locked.topic_target,
      });
      if (!gate.canPublish) throw new Error(gate.reasons.join("; "));
      await tx
        .update(sprints)
        .set({ status: "published", published_at: now, updated_at: now })
        .where(eq(sprints.id, sprintId));
      return locked.name;
    });
    await writeAuditLog("sprint.publish", sprintId, { name: gateResult });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Publish failed." };
  }
}

export async function unpublishSprintAction(sprintId: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status !== "published") return { success: false, error: "Only published sprints can be unpublished." };
  try {
    await db
      .update(sprints)
      .set({ status: "draft", published_at: null, updated_at: nowIso() })
      .where(eq(sprints.id, sprintId));
    await writeAuditLog("sprint.unpublish", sprintId, { name: sprint.name });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Unpublish failed." };
  }
}

export async function archiveSprintAction(sprintId: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status !== "published") return { success: false, error: "Only published sprints can be archived." };

  const slotRows = await db.select().from(slots).where(eq(slots.sprint_id, sprintId));
  if (slotRows.some((s) => !s.presentation_date)) {
    return {
      success: false,
      error: "Assign every slot to a date (accept Stage 2) before archiving.",
    };
  }
  if (!isReadyToArchive(slotRows)) {
    return { success: false, error: "All slots must be completed before archiving." };
  }
  const [topicRows, presenterRows] = await Promise.all([
    db.select().from(topics).where(eq(topics.sprint_id, sprintId)),
    db.select().from(presenters),
  ]);
  const topicById = new Map(topicRows.map((t) => [t.id, t]));
  const presenterById = new Map(presenterRows.map((p) => [p.id, p]));

  const snapshots: Array<{
    id: string;
    presenter_name_snapshot: string;
    topic_title_snapshot: string;
    topic_description_snapshot: string;
    discipline_snapshot: string;
  }> = [];
  for (const slot of slotRows) {
    const topic = topicById.get(slot.topic_id);
    const presenter = presenterById.get(slot.presenter_id);
    if (!topic || !presenter) {
      return { success: false, error: "Cannot snapshot a slot with a missing topic or presenter." };
    }
    snapshots.push({
      id: slot.id,
      presenter_name_snapshot: presenter.name,
      topic_title_snapshot: topic.title,
      topic_description_snapshot: topic.description,
      discipline_snapshot: topic.discipline,
    });
  }

  try {
    const now = nowIso();
    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(sprints)
        .where(eq(sprints.id, sprintId))
        .limit(1)
        .for("update");
      if (!locked) throw new Error("Sprint not found.");
      if (locked.status !== "published") throw new Error("Only published sprints can be archived.");
      const txSlots = await tx.select().from(slots).where(eq(slots.sprint_id, sprintId));
      if (txSlots.some((s) => !s.presentation_date)) {
        throw new Error("Assign every slot to a date (accept Stage 2) before archiving.");
      }
      if (!isReadyToArchive(txSlots)) {
        throw new Error("All slots must be completed before archiving.");
      }
      for (const snap of snapshots) {
        await tx
          .update(slots)
          .set({
            presenter_name_snapshot: snap.presenter_name_snapshot,
            topic_title_snapshot: snap.topic_title_snapshot,
            topic_description_snapshot: snap.topic_description_snapshot,
            discipline_snapshot: snap.discipline_snapshot,
            updated_at: now,
          })
          .where(eq(slots.id, snap.id));
      }
      await tx
        .update(sprints)
        .set({ status: "archived", archived_at: now, updated_at: now })
        .where(eq(sprints.id, sprintId));
    });
    await writeAuditLog("sprint.archive", sprintId, { name: sprint.name, slots: snapshots.length });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Archive failed." };
  }
}

export async function reopenSprintAction(sprintId: string): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  const sprint = await loadSprint(sprintId);
  if (!sprint) return { success: false, error: "Sprint not found." };
  if (sprint.status !== "archived") return { success: false, error: "Only archived sprints can be reopened." };
  try {
    await db
      .update(sprints)
      .set({ status: "published", archived_at: null, updated_at: nowIso() })
      .where(eq(sprints.id, sprintId));
    await writeAuditLog("sprint.reopen", sprintId, { name: sprint.name });
    await revalidatePublic();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Reopen failed." };
  }
}
