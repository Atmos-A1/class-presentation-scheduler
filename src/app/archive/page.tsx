import type { Metadata } from "next";
import type { ReactElement } from "react";
import { Suspense } from "react";
import { C2ArchiveExperience } from "@/components/timetable/c2-archive";
import { C2_COPY } from "@/content/copy";
import { buildPublicSchedule } from "@/lib/public-schedule";

export const metadata: Metadata = {
  title: C2_COPY.archive.title,
  description: C2_COPY.archive.note,
};

async function ArchiveContent(): Promise<ReactElement> {
  const schedule = await buildPublicSchedule();
  return <C2ArchiveExperience sprints={schedule.archive} courseTitle={schedule.courseTitle} />;
}

export default function ArchivePage(): ReactElement {
  return (
    <Suspense fallback={<div className="c2-page"><p className="c2-muted-text">Loading…</p></div>}>
      <ArchiveContent />
    </Suspense>
  );
}