import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";

vi.mock("@/lib/require-admin", () => ({
  requireAdmin: vi.fn(async () => undefined),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

import { db } from "@/db";
import {
  audit_log,
  public_holidays,
  sprint_dates,
  sprints,
} from "@/db/schema";
import {
  addPublicHoliday,
  listHolidayConflicts,
  listPublicHolidays,
  removePublicHoliday,
} from "@/actions/holidays";
import {
  addSprintDate,
  createSprint,
  generateSprintDates,
} from "@/actions/sprints";
import { buildActiveWeekdayWindow } from "@/lib/schedule";

const devUrl = process.env.DATABASE_URL ?? "";
const hasDevDb = devUrl.includes("fcaoghnlmgtvykxdttav");
const describeDev = hasDevDb ? describe : describe.skip;

describeDev("step 4 public holidays on the development database", () => {
  const startedAt = new Date().toISOString();
  const runId = Date.now().toString(36);
  const createdSprintIds: string[] = [];
  const createdHolidayIds: string[] = [];
  const activeWeekdays = ["Mon", "Tue", "Wed", "Thu", "Fri"];

  afterAll(async () => {
    if (!db) return;
    await db.delete(audit_log).where(sql`${audit_log.created_at} >= ${startedAt}`);
    if (createdSprintIds.length > 0) {
      await db.delete(sprints).where(inArray(sprints.id, createdSprintIds));
    }
    if (createdHolidayIds.length > 0) {
      await db.delete(public_holidays).where(inArray(public_holidays.id, createdHolidayIds));
    }
  }, 120000);

  it("excludes holidays from the 30-weekday window and rejects holiday dates", async () => {
    if (!db) return;
    const startDate = "2026-12-29";
    const holidayDate = "2026-12-30";

    const addHoliday = new FormData();
    addHoliday.set("date", holidayDate);
    addHoliday.set("name", `Dev Holiday ${runId}`);
    const holidayResult = await addPublicHoliday(addHoliday);
    expect(holidayResult.success).toBe(true);
    if (holidayResult.id) createdHolidayIds.push(holidayResult.id);

    const create = new FormData();
    create.set("name", `Dev Holiday Sprint ${runId}`);
    create.set("topicTarget", "30");
    create.set("startDate", startDate);
    const created = await createSprint(create);
    expect("error" in created && created.error).toBeFalsy();
    const sprintId = "sprintId" in created ? (created.sprintId as string) : "";
    expect(sprintId).toBeTruthy();
    createdSprintIds.push(sprintId);

    const expectedEnd = buildActiveWeekdayWindow(startDate, activeWeekdays, 30, [holidayDate]).end;
    const [sprintRow] = await db.select().from(sprints).where(eq(sprints.id, sprintId));
    expect(sprintRow.date_window_end).toBe(expectedEnd);

    const generate = new FormData();
    generate.set("sprintId", sprintId);
    generate.set("startDate", startDate);
    const generated = await generateSprintDates(generate);
    expect(generated.success).toBe(true);
    expect(generated.count).toBe(30);
    const dates = await db
      .select({ date: sprint_dates.date })
      .from(sprint_dates)
      .where(eq(sprint_dates.sprint_id, sprintId));
    expect(dates).toHaveLength(30);
    expect(dates.some((row) => row.date === holidayDate)).toBe(false);

    const addDate = new FormData();
    addDate.set("sprintId", sprintId);
    addDate.set("date", holidayDate);
    const rejected = await addSprintDate(addDate);
    expect(rejected.success).toBe(false);
    expect(rejected.error).toContain("public holiday");

    const holidays = await listPublicHolidays();
    expect(holidays.some((h) => h.date === holidayDate)).toBe(true);

    const remove = await removePublicHoliday(holidayResult.id ?? "");
    expect(remove.success).toBe(true);
  }, 120000);

  it("only warns when a holiday is added over an existing date, without moving or removing it", async () => {
    if (!db) return;
    const startDate = "2026-12-29";
    const create = new FormData();
    create.set("name", `Dev Late Holiday Sprint ${runId}`);
    create.set("topicTarget", "30");
    create.set("startDate", startDate);
    const created = await createSprint(create);
    const sprintId = "sprintId" in created ? (created.sprintId as string) : "";
    expect(sprintId).toBeTruthy();
    createdSprintIds.push(sprintId);

    const generate = new FormData();
    generate.set("sprintId", sprintId);
    generate.set("startDate", startDate);
    expect((await generateSprintDates(generate)).success).toBe(true);

    const datesBefore = await db
      .select({ date: sprint_dates.date })
      .from(sprint_dates)
      .where(eq(sprint_dates.sprint_id, sprintId))
      .orderBy(sprint_dates.position);
    const targetDate = datesBefore[10].date;

    const addHoliday = new FormData();
    addHoliday.set("date", targetDate);
    addHoliday.set("name", `Dev Late Holiday ${runId}`);
    const holidayResult = await addPublicHoliday(addHoliday);
    expect(holidayResult.success).toBe(true);
    if (holidayResult.id) createdHolidayIds.push(holidayResult.id);

    const conflicts = await listHolidayConflicts();
    expect(
      conflicts.some(
        (conflict) => conflict.sprintId === sprintId && conflict.date === targetDate,
      ),
    ).toBe(true);

    const datesAfter = await db
      .select({ date: sprint_dates.date })
      .from(sprint_dates)
      .where(eq(sprint_dates.sprint_id, sprintId))
      .orderBy(sprint_dates.position);
    expect(datesAfter.map((row) => row.date)).toEqual(datesBefore.map((row) => row.date));

    const rls = await db.execute(
      sql`select relrowsecurity as enabled from pg_class where relname = 'public_holidays'`,
    );
    expect(Array.isArray(rls) && rls[0] ? (rls[0] as { enabled: boolean }).enabled : false).toBe(
      true,
    );
  }, 120000);
});
