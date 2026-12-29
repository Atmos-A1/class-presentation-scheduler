"use server";

import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db";
import { presenters, slots, sprints } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { canRemovePresenter } from "@/lib/m3-rules";
import { PUBLIC_SCHEDULE_TAG } from "@/lib/public-schedule";
import { requireAdmin } from "@/lib/require-admin";

interface PresenterRow {
  id: string;
  name: string;
  removed_at: string | null;
}

export async function listPresenters(): Promise<PresenterRow[]> {
  await requireAdmin();
  if (!db) return [];
  try {
    const rows = await db
      .select({ id: presenters.id, name: presenters.name, removed_at: presenters.removed_at })
      .from(presenters);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      removed_at: r.removed_at ? String(r.removed_at) : null,
    }));
  } catch {
    return [];
  }
}

export async function addPresenter(
  name: string,
): Promise<{ success: boolean; error?: string; id?: string }> {
  await requireAdmin();
  const trimmed = name?.trim();
  if (!trimmed) return { success: false, error: "Name is required." };
  if (trimmed.length > 120) return { success: false, error: "Name must be 120 characters or fewer." };
  if (!db) return { success: false, error: "Database not configured." };
  try {
    const [row] = await db
      .insert(presenters)
      .values({ name: trimmed, created_at: new Date().toISOString() })
      .returning({ id: presenters.id });
    await writeAuditLog("presenter.add", null, { name: trimmed });
    return { success: true, id: row.id };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB insert failed." };
  }
}

export async function removePresenter(
  presenterId: string,
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };
  try {
    const result = await db.transaction(async (tx) => {
      const [presenter] = await tx
        .select()
        .from(presenters)
        .where(eq(presenters.id, presenterId))
        .limit(1);
      if (!presenter) return { error: "Presenter not found." as const };

      const [assignedSlots, sprintRows] = await Promise.all([
        tx.select().from(slots).where(eq(slots.presenter_id, presenterId)),
        tx.select().from(sprints),
      ]);
      const guard = canRemovePresenter({
        presenterId,
        slots: assignedSlots.map((s) => ({ sprint_id: s.sprint_id, presenter_id: s.presenter_id })),
        sprints: sprintRows.map((s) => ({
          id: s.id,
          status: s.status,
          draw_topic_accepted_at: s.draw_topic_accepted_at,
          draw_date_accepted_at: s.draw_date_accepted_at,
        })),
      });
      if (!guard.allowed) {
        return { error: (guard.reason ?? "Cannot remove presenter.") as string };
      }

      const now = new Date().toISOString();
      await tx
        .update(presenters)
        .set({ removed_at: now })
        .where(eq(presenters.id, presenterId));
      return { presenter, now };
    });
    if ("error" in result) return { success: false, error: result.error };
    await writeAuditLog("presenter.remove", null, { presenterId, name: result.presenter.name });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}

export async function renamePresenter(
  id: string,
  name: string,
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  const trimmed = name?.trim();
  if (!trimmed) return { success: false, error: "Name is required." };
  if (trimmed.length > 120) return { success: false, error: "Name must be 120 characters or fewer." };
  if (!db) return { success: false, error: "Database not configured." };
  try {
    await db.update(presenters).set({ name: trimmed }).where(eq(presenters.id, id));
    await writeAuditLog("presenter.rename", null, { presenterId: id, name: trimmed });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}
