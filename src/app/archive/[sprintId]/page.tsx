import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { Suspense } from "react";
import { C2ArchiveDetail } from "@/components/timetable/c2-archive";
import { C2_COPY } from "@/content/copy";
import { buildPublicSchedule } from "@/lib/public-schedule";

interface C2ArchiveSprintPageProps {
  params: Promise<{ sprintId: string }>;
}

export async function generateMetadata({
  params,
}: C2ArchiveSprintPageProps): Promise<Metadata> {
  const { sprintId } = await params;
  const schedule = await buildPublicSchedule();
  const sprint = schedule.archive.find((s) => s.id === sprintId);
  if (!sprint) notFound();
  return { title: sprint ? `${C2_COPY.archive.title} · ${sprint.name}` : C2_COPY.archive.notFoundTitle };
}

export default function ArchiveSprintPage({
  params,
}: C2ArchiveSprintPageProps): ReactElement {
  return (
    <Suspense fallback={<div className="c2-page"><p className="c2-muted-text">Loading…</p></div>}>
      <DetailContent params={params} />
    </Suspense>
  );
}

async function DetailContent({ params }: { params: Promise<{ sprintId: string }> }): Promise<ReactElement> {
  const { sprintId } = await params;
  const schedule = await buildPublicSchedule();
  const sprint = schedule.archive.find((s) => s.id === sprintId);
  if (!sprint) notFound();
  return (
    <C2ArchiveDetail
      sprint={sprint}
      courseTitle={schedule.courseTitle}
      idPrefix={sprint.id}
    />
  );
}