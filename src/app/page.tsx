import { Suspense } from "react";
import { C2HomeExperience } from "@/components/timetable/c2-home";
import { buildPublicSchedule } from "@/lib/public-schedule";

async function HomeContent() {
  const schedule = await buildPublicSchedule();
  return <C2HomeExperience schedule={schedule} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="c2-page"><p className="c2-muted-text">Loading…</p></div>}>
      <HomeContent />
    </Suspense>
  );
}