// Server-side builder: turns DB rows into the public PublicSchedule view model.
import { db } from "@/db";
import { site_settings, sprint_dates, sprints, slots, topics, presenters } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import {
  REVEAL_DAYS_BEFORE_END,
  selectSchedule,
  getTodayInTimeZone,
  dateRangesFromRows,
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

  const [sprintRows, dateRows] = await Promise.all([
    db.select().from(sprints),
    db.select({ sprint_id: sprint_dates.sprint_id, date: sprint_dates.date }).from(sprint_dates),
  ]);
  const visible = sprintRows.filter((s) => !s.removed_at && (s.status === "published" || s.status === "archived"));
  const dateRanges = dateRangesFromRows(dateRows);

  // Batch-load slots, topics, and presenters for all visible sprints once.
  const visibleIds = visible.map((s) => s.id);
  const allSlotRows = visibleIds.length
    ? await db.select().from(slots).where(inArray(slots.sprint_id, visibleIds))
    : [];
  const slotRowsBySprint = new Map<string, (typeof allSlotRows)>();
  for (const sl of allSlotRows) {
    const list = slotRowsBySprint.get(sl.sprint_id) ?? [];
    list.push(sl);
    slotRowsBySprint.set(sl.sprint_id, list);
  }
  const topicIds = [...new Set(allSlotRows.map((sl) => sl.topic_id))];
  const presenterIds = [...new Set(allSlotRows.map((sl) => sl.presenter_id))];
  const [topicRows, presenterRows] = await Promise.all([
    topicIds.length ? db.select().from(topics).where(inArray(topics.id, topicIds)) : Promise.resolve([]),
    presenterIds.length ? db.select().from(presenters).where(inArray(presenters.id, presenterIds)) : Promise.resolve([]),
  ]);
  const topicById = new Map(topicRows.map((t) => [t.id, t]));
  const presenterById = new Map(presenterRows.map((p) => [p.id, p]));

  const sprintsOut: Sprint[] = [];
  for (const s of visible) {
    const slotRows = slotRowsBySprint.get(s.id) ?? [];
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
        const t = topicById.get(sl.topic_id);
        const p = presenterById.get(sl.presenter_id);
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
    // Single date source: the sprint_dates list (empty when undated).
    const range = dateRanges.get(s.id);
    sprintsOut.push({
      id: s.id,
      name: s.name,
      status: s.status as Sprint["status"],
      startDate: range?.start ?? "",
      endDate: range?.end ?? "",
      publishedAt: s.published_at ?? null,
      slotCount: slotList.length,
      slots: slotList,
    });
  }

  return selectSchedule(sprintsOut, courseTitle, timezone, today, revealLeadDays);
}