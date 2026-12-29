import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";

vi.mock("@/lib/require-admin", () => ({
  requireAdmin: vi.fn(async () => undefined),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

import { db } from "@/db";
import { audit_log, draw_drafts, presenters, slots, sprints, topics } from "@/db/schema";
import { clearStage1Draw, removeSprint } from "@/actions/sprints";

const devUrl = process.env.DATABASE_URL ?? "";
const hasDevDb = devUrl.includes("fcaoghnlmgtvykxdttav");
const describeDev = hasDevDb ? describe : describe.skip;

describeDev("step 6 deletion on the development database", () => {
  const startedAt = new Date().toISOString();
  const createdSprints: string[] = [];
  const createdPresenters: string[] = [];

  afterAll(async () => {
    if (!db) return;
    await db.delete(audit_log).where(sql`${audit_log.created_at} >= ${startedAt}`);
    if (createdSprints.length > 0) {
      await db.delete(sprints).where(inArray(sprints.id, createdSprints));
    }
    if (createdPresenters.length > 0) {
      await db.delete(presenters).where(inArray(presenters.id, createdPresenters));
    }
  }, 120000);

  async function seed(status: "draft" | "published", withCompletedSlot = false) {
    if (!db) throw new Error("dev database is required");
    const sprintId = randomUUID();
    const presenterId = randomUUID();
    const topicId = randomUUID();
    const now = new Date().toISOString();
    createdSprints.push(sprintId);
    createdPresenters.push(presenterId);
    await db.insert(sprints).values({
      id: sprintId,
      name: `Dev Step 6 ${sprintId.slice(0, 8)}`,
      status,
      topic_target: 1,
      draw_topic_accepted_at: now,
      draw_date_accepted_at: now,
      created_at: now,
      updated_at: now,
    });
    await db.insert(presenters).values({
      id: presenterId,
      name: `Dev Presenter ${sprintId.slice(0, 6)}`,
      created_at: now,
    });
    await db.insert(topics).values({
      id: topicId,
      sprint_id: sprintId,
      title: `Dev Topic ${sprintId.slice(0, 6)}`,
      description: "Made-up dev topic",
      discipline: "Software Development",
      position: 1,
      created_at: now,
      updated_at: now,
    });
    await db.insert(draw_drafts).values({
      sprint_id: sprintId,
      stage: "topic",
      payload: [{ topicId, presenterId }] as never,
      updated_at: now,
    });
    await db.insert(slots).values({
      sprint_id: sprintId,
      topic_id: topicId,
      presenter_id: presenterId,
      presentation_date: null,
      position: 1,
      completed_at: withCompletedSlot ? now : null,
      created_at: now,
      updated_at: now,
    });
    return { sprintId, topicId };
  }

  it("clears Stage 1 draw in one transaction and keeps topics in the bank", async () => {
    if (!db) return;
    const { sprintId, topicId } = await seed("draft");
    const result = await clearStage1Draw(sprintId);
    expect(result.success).toBe(true);
    expect(result.deletedSlots).toBe(1);

    const remainingSlots = await db.select().from(slots).where(eq(slots.sprint_id, sprintId));
    expect(remainingSlots).toEqual([]);
    const remainingDrafts = await db
      .select()
      .from(draw_drafts)
      .where(eq(draw_drafts.sprint_id, sprintId));
    expect(remainingDrafts).toEqual([]);
    const [topic] = await db.select().from(topics).where(eq(topics.id, topicId));
    expect(topic?.id).toBe(topicId);
    const [sprint] = await db.select().from(sprints).where(eq(sprints.id, sprintId));
    expect(sprint?.draw_topic_accepted_at).toBeNull();
    expect(sprint?.draw_date_accepted_at).toBeNull();
  }, 120000);

  it("blocks clearing published sprints and sprints with completed slots", async () => {
    if (!db) return;
    const published = await seed("published");
    const publishedResult = await clearStage1Draw(published.sprintId);
    expect(publishedResult.success).toBe(false);
    expect(publishedResult.error).toContain("published sprint");
    const publishedSlots = await db
      .select()
      .from(slots)
      .where(eq(slots.sprint_id, published.sprintId));
    expect(publishedSlots).toHaveLength(1);

    const completed = await seed("draft", true);
    const completedResult = await clearStage1Draw(completed.sprintId);
    expect(completedResult.success).toBe(false);
    expect(completedResult.error).toContain("completed slots");
    const completedSlots = await db
      .select()
      .from(slots)
      .where(eq(slots.sprint_id, completed.sprintId));
    expect(completedSlots).toHaveLength(1);
  }, 120000);

  it("deletes a draft sprint in one transaction", async () => {
    if (!db) return;
    const { sprintId } = await seed("draft");
    const result = await removeSprint(sprintId);
    expect(result.success).toBe(true);
    expect(result.soft).toBe(false);
    const rows = await db.select().from(sprints).where(eq(sprints.id, sprintId));
    expect(rows).toEqual([]);
  }, 120000);
});
