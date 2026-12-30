import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";

vi.mock("@/lib/require-admin", () => ({
  requireAdmin: vi.fn(async () => undefined),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

import { db } from "@/db";
import {
  audit_log,
  draw_drafts,
  presenters,
  sprint_dates,
  sprints,
  topics,
} from "@/db/schema";
import { acceptStage2Undated, attachDatesToSlots, publishSprintAction } from "@/actions/sprints";
import { slots as slotsTable } from "@/db/schema";
import { buildActiveWeekdayWindow } from "@/lib/schedule";

const devUrl = process.env.DATABASE_URL ?? "";
const hasDevDb = devUrl.includes("fcaoghnlmgtvykxdttav");
const describeDev = hasDevDb ? describe : describe.skip;

describeDev("step 3 on the development database", () => {
  const createdSprints: string[] = [];
  const createdPresenters: string[] = [];

  afterAll(async () => {
    if (!db) return;
    if (createdSprints.length > 0) {
      await db.delete(audit_log).where(inArray(audit_log.sprint_id, createdSprints));
      await db.delete(sprints).where(inArray(sprints.id, createdSprints));
    }
    if (createdPresenters.length > 0) {
      await db.delete(presenters).where(inArray(presenters.id, createdPresenters));
    }
  }, 120000);

  async function seedSprint(topicCount: number, status: "draft" | "published" = "draft") {
    if (!db) throw new Error("dev database is required");
    const sprintId = randomUUID();
    const now = new Date().toISOString();
    createdSprints.push(sprintId);
    await db.insert(sprints).values({
      id: sprintId,
      name: `Dev Step 3 ${sprintId.slice(0, 8)}`,
      status,
      topic_target: topicCount,
      draw_topic_accepted_at: now,
      created_at: now,
      updated_at: now,
    });

    // Segmented Stage 2 needs 1–2 topics per presenter: 30 topics over 20
    // presenters (10 with two topics, 10 with one); smaller sprints keep 5.
    const presenterCount = topicCount === 30 ? 20 : 5;
    const presenterIds = Array.from({ length: presenterCount }, () => randomUUID());
    createdPresenters.push(...presenterIds);
    await db.insert(presenters).values(
      presenterIds.map((id, index) => ({
        id,
        name: `Dev Presenter ${index + 1} ${sprintId.slice(0, 6)}`,
        created_at: now,
      })),
    );

    const topicIds = Array.from({ length: topicCount }, () => randomUUID());
    await db.insert(topics).values(
      topicIds.map((id, index) => ({
        id,
        sprint_id: sprintId,
        title: `Dev Topic ${index + 1} ${sprintId.slice(0, 6)}`,
        description: "Made-up dev topic",
        discipline: "Software Development",
        position: index + 1,
        created_at: now,
        updated_at: now,
      })),
    );

    const pairs = topicIds.map((topicId, index) => ({
      topicId,
      presenterId: presenterIds[index % presenterIds.length],
    }));
    await db.insert(draw_drafts).values({
      sprint_id: sprintId,
      stage: "topic",
      payload: pairs as never,
      updated_at: now,
    });
    return { sprintId, pairs, now };
  }

  it("accepts, publishes, then attaches 30 dates in one order-preserving transaction", async () => {
    if (!db) return;
    const { sprintId, now } = await seedSprint(30);

    const undated = await acceptStage2Undated(sprintId);
    expect(undated.success).toBe(true);

    const accepted = await db.select().from(slotsTable).where(eq(slotsTable.sprint_id, sprintId));
    expect(accepted).toHaveLength(30);
    const orderedBefore = [...accepted].sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0),
    );
    for (let i = 1; i < orderedBefore.length; i += 1) {
      expect(orderedBefore[i].presenter_id).not.toBe(orderedBefore[i - 1].presenter_id);
    }
    expect(orderedBefore.every((slot) => slot.presentation_date === null)).toBe(true);

    const published = await publishSprintAction(sprintId);
    expect(published.success).toBe(true);
    const completedSlot = orderedBefore[0];
    await db
      .update(slotsTable)
      .set({ completed_at: now })
      .where(eq(slotsTable.id, completedSlot.id));

    const window = buildActiveWeekdayWindow(
      "2026-12-29",
      ["Mon", "Tue", "Wed", "Thu", "Fri"],
      30,
    );
    await db.insert(sprint_dates).values(
      window.dates.map((date, index) => ({
        sprint_id: sprintId,
        date,
        position: index + 1,
      })),
    );

    const unconfirmed = await attachDatesToSlots(sprintId, false);
    expect(unconfirmed.success).toBe(false);
    expect(unconfirmed.requiresConfirmation).toBe(true);
    const stillUndated = await db
      .select()
      .from(slotsTable)
      .where(eq(slotsTable.sprint_id, sprintId));
    expect(stillUndated.every((slot) => slot.presentation_date === null)).toBe(true);

    const attached = await attachDatesToSlots(sprintId, true);
    expect(attached.success).toBe(true);

    const [sprintAfter] = await db.select().from(sprints).where(eq(sprints.id, sprintId));
    expect(sprintAfter.status).toBe("published");
    const slotsAfter = await db
      .select()
      .from(slotsTable)
      .where(eq(slotsTable.sprint_id, sprintId));
    const orderedAfter = [...slotsAfter].sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0),
    );
    expect(orderedAfter.map((slot) => slot.id)).toEqual(orderedBefore.map((slot) => slot.id));
    expect(orderedAfter.map((slot) => slot.topic_id)).toEqual(
      orderedBefore.map((slot) => slot.topic_id),
    );
    expect(orderedAfter.map((slot) => slot.presenter_id)).toEqual(
      orderedBefore.map((slot) => slot.presenter_id),
    );
    expect(orderedAfter.map((slot) => slot.presentation_date)).toEqual(window.dates);
    const completedAfter = orderedAfter.find((slot) => slot.id === completedSlot.id)?.completed_at;
    expect(completedAfter).toBeTruthy();
    expect(new Date(`${String(completedAfter).replace(" ", "T")}Z`).toISOString()).toBe(now);
  }, 120000);

  it("changes nothing when there are too few dates", async () => {
    if (!db) return;
    const { sprintId } = await seedSprint(2);
    expect((await acceptStage2Undated(sprintId)).success).toBe(true);
    expect((await publishSprintAction(sprintId)).success).toBe(true);
    await db.insert(sprint_dates).values({
      sprint_id: sprintId,
      date: "2026-12-29",
      position: 1,
    });

    const result = await attachDatesToSlots(sprintId, true);
    expect(result.success).toBe(false);
    expect(result.error).toContain("Not enough dates");
    expect(result.error).toContain("Nothing changed");
    const rows = await db.select().from(slotsTable).where(eq(slotsTable.sprint_id, sprintId));
    expect(rows).toHaveLength(2);
    expect(rows.every((slot) => slot.presentation_date === null)).toBe(true);
  }, 120000);
});
