"use server";

import { updateTag } from "next/cache";
import { db } from "@/db";
import { site_settings } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { PUBLIC_SCHEDULE_TAG } from "@/lib/public-schedule";
import { requireAdmin } from "@/lib/require-admin";
import { normalizeWeekdays, validateSettings } from "@/lib/settings";
import { eq } from "drizzle-orm";

export async function getSiteSettings(): Promise<{
  id: string;
  course_title: string;
  timezone: string;
  active_weekdays: string;
  reveal_lead_days: number;
} | null> {
  await requireAdmin();
  if (!db) return null;
  try {
    const [row] = await db.select().from(site_settings).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      course_title: row.course_title,
      timezone: row.timezone,
      active_weekdays: row.active_weekdays,
      reveal_lead_days: row.reveal_lead_days ?? 3,
    };
  } catch {
    return null;
  }
}

export async function updateSiteSettings(
  formData: FormData,
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (!db) return { success: false, error: "Database not configured." };

  const courseTitle = String(formData.get("course_title") ?? "").trim();
  const timezone = String(formData.get("timezone") ?? "").trim();
  const activeWeekdaysRaw = String(formData.get("active_weekdays") ?? "");
  const revealLeadDays = Number(formData.get("reveal_lead_days"));

  const errors = validateSettings({
    courseTitle,
    timezone,
    activeWeekdays: activeWeekdaysRaw,
    revealLeadDays,
  });
  if (errors.length > 0) return { success: false, error: errors.join(" ") };

  const activeWeekdays = normalizeWeekdays(activeWeekdaysRaw).join(",");
  const now = new Date().toISOString();
  try {
    const [existing] = await db.select().from(site_settings).limit(1);
    if (existing) {
      await db
        .update(site_settings)
        .set({
          course_title: courseTitle,
          timezone,
          active_weekdays: activeWeekdays,
          reveal_lead_days: revealLeadDays,
          updated_at: now,
        })
        .where(eq(site_settings.id, existing.id));
    } else {
      await db.insert(site_settings).values({
        course_title: courseTitle,
        timezone,
        active_weekdays: activeWeekdays,
        reveal_lead_days: revealLeadDays,
        updated_at: now,
      });
    }
    await writeAuditLog("settings.update", null, {
      courseTitle,
      timezone,
      activeWeekdays,
      revealLeadDays,
    });
    updateTag(PUBLIC_SCHEDULE_TAG);
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DB update failed." };
  }
}
