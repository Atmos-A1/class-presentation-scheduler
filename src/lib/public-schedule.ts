// Server-side builder: turns DB rows into the public PublicSchedule view model.
import { db } from "@/db";
import { site_settings, sprints, slots, topics, presenters } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  REVEAL_DAYS_BEFORE_END,
  selectSchedule,
  getTodayInTimeZone,
} from "@/lib/schedule";
import type { PublicSchedule, Sprint, Slot, Topic, Presenter } from "@/types/schedule";

import { cacheLife, cacheTag } from "next/cache";

export const PUBLIC_SCHEDULE_TAG = "public-schedule";

export async function buildPublicSchedule(): Promise<PublicSchedule> {
  "use cache";
  cacheLife("minutes");
  cacheTag(PUBLIC_SCHEDULE_TAG);
  if (!db) {
    return selectSchedule([], "Class Presentation Scheduler", "Africa/Lagos", getTodayInTimeZone(new Date(), "Africa/Lagos"), REVEAL_DAYS_BEFORE_END);
  }

  const [settings] = await db.select().from(site_settings);
  const courseTitle = settings?.course_title ?? "Class Presentation Scheduler";
  const timezone = settings?.timezone ?? "Africa/Lagos";
  const revealLeadDays = settings?.reveal_lead_days ?? REVEAL_DAYS_BEFORE_END;
  const today = getTodayInTimeZone(new Date(), timezone);

  const sprintRows = await db.select().from(sprints);
  const visible = sprintRows.filter((s) => !s.removed_at && (s.status === "published" || s.status === "archived"));

  const sprintsOut: Sprint[] = [];
  for (const s of visible) {
    const slotRows = await db.select().from(slots).where(eq(slots.sprint_id, s.id));
    const slotList: Slot[] = [];
    for (const sl of slotRows) {
      let topic: Topic;
      let presenter: Presenter;
      if (s.status === "archived" && sl.presenter_name_snapshot && sl.topic_title_snapshot) {
        topic = {
          id: sl.topic_id,
          title: sl.topic_title_snapshot,
          description: sl.topic_description_snapshot ?? "",
          discipline: (sl.discipline_snapshot ?? "Software Engineering") as Topic["discipline"],
        };
        presenter = { id: sl.presenter_id, name: sl.presenter_name_snapshot };
      } else {
        const [t] = await db.select().from(topics).where(eq(topics.id, sl.topic_id));
        const [p] = await db.select().from(presenters).where(eq(presenters.id, sl.presenter_id));
        topic = {
          id: t?.id ?? sl.topic_id,
          title: t?.title ?? "Untitled",
          description: t?.description ?? "",
          discipline: (t?.discipline ?? "Software Engineering") as Topic["discipline"],
        };
        presenter = { id: p?.id ?? sl.presenter_id, name: p?.name ?? "Unknown" };
      }
      slotList.push({
        id: sl.id,
        sprintName: s.name,
        date: sl.presentation_date ?? "",
        completed: !!sl.completed_at,
        topic,
        presenter,
      });
    }
    sprintsOut.push({
      id: s.id,
      name: s.name,
      status: s.status as Sprint["status"],
      startDate: s.start_date ?? "",
      endDate: s.end_date ?? "",
      slotCount: slotList.length,
      slots: slotList,
    });
  }

  return selectSchedule(sprintsOut, courseTitle, timezone, today, revealLeadDays);
}