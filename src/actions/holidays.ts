"use server";

import { asc, eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db";
import { public_holidays, sprint_dates, sprints } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { PUBLIC_SCHEDULE_TAG } from "@/lib/public-schedule";
import { requireAdmin } from "@/lib/require-admin";
import { addDays } from "@/lib/schedule";

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  try {
    addDays(value, 0);
    return true;
  } catch {
    return false;
  }
}

export async function listPublicHolidays(): Promise<
  Array<{ id: string; date: string; name: string }>
> {
  await requireAdmin();
  if (!db) return [];
  try {
    return await db
      .select({
        id: public_holidays.id,
        date: public_holidays.date,
        name: public_holidays.name,
      })
      .from(public_holidays)
      .orderBy(asc(public_holidays.date));
  } catch {
    return [];
  }
}

export async function addPublicHoliday(
  formData: FormData,
): Promise<{ success: boolean; error?: string; id?: string }> {
  await requireAdmin();
  const date = String(formData.get("date") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  if (!isValidDate(date)) return { success: false, error: "Enter a valid holiday date." };
  if (!name) return { success: false, error: "Holiday name is required." };
  if (name.length > 120) {
    return { success: false, error: "Holiday name must be 120 characters or fewer." };
  }
  if (!db) return { success: false, error: "Database not configured." };
  try {
    const existing = await db
      .select({ id: public_holidays.id })
      .from(public_holidays)
      .where(eq(public_holidays.date, date))
      .limit(1);
    if (existing.length > 0) {
      return { success: false, error: "A public holiday already exists on that date." };
    }
    const [inserted] = await db
      .insert(public_holidays)
      .values({ date, name, created_at: new Date().toISOString() })
      .returning({ id: public_holidays.id });
    await writeAuditLog("holiday.add", null, { date, name });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true, id: inserted.id };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Could not add the holiday.",
    };
  }
}

export async function removePublicHoliday(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  try {
    const [row] = await db
      .select()
      .from(public_holidays)
      .where(eq(public_holidays.id, id))
      .limit(1);
    if (!row) return { success: false, error: "Holiday not found." };
    await db.delete(public_holidays).where(eq(public_holidays.id, id));
    await writeAuditLog("holiday.remove", null, { date: row.date, name: row.name });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Could not remove the holiday.",
    };
  }
}

export interface HolidayConflict {
  holidayId: string;
  holidayDate: string;
  holidayName: string;
  sprintId: string;
  sprintName: string;
  date: string;
}

/** Existing scheduled dates that fall on a global holiday. Read-only warning. */
export async function listHolidayConflicts(): Promise<HolidayConflict[]> {
  await requireAdmin();
  if (!db) return [];
  try {
    const [holidays, scheduled] = await Promise.all([
      db.select().from(public_holidays),
      db
        .select({
          sprintId: sprints.id,
          sprintName: sprints.name,
          date: sprint_dates.date,
        })
        .from(sprint_dates)
        .innerJoin(sprints, eq(sprints.id, sprint_dates.sprint_id)),
    ]);
    const byDate = new Map(holidays.map((holiday) => [holiday.date, holiday]));
    const conflicts: HolidayConflict[] = [];
    for (const row of scheduled) {
      const holiday = byDate.get(row.date);
      if (!holiday) continue;
      conflicts.push({
        holidayId: holiday.id,
        holidayDate: holiday.date,
        holidayName: holiday.name,
        sprintId: row.sprintId,
        sprintName: row.sprintName,
        date: row.date,
      });
    }
    return conflicts.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.sprintName.localeCompare(b.sprintName),
    );
  } catch {
    return [];
  }
}
