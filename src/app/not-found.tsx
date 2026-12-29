import type { Metadata } from "next";
import type { ReactElement } from "react";
import { Suspense } from "react";
import { C2ActionLink, C2Page } from "@/components/timetable/c2-chrome";
import { ArrowRightIcon } from "@/components/icons";
import { C2_COPY } from "@/content/copy";
import { buildPublicSchedule } from "@/lib/public-schedule";

export const metadata: Metadata = {
  title: C2_COPY.notFound.metaTitle,
};

function NotFoundBody({ courseTitle }: { courseTitle: string }): ReactElement {
  return (
    <C2Page courseTitle={courseTitle} nav="archive" idPrefix="not-found">
      <section
        aria-label={C2_COPY.notFound.title}
        className="c2-empty"
        data-c2-reveal
          suppressHydrationWarning
      >
        <p className="c2-kicker">{C2_COPY.notFound.kicker}</p>
        <h1 className="c2-hero-name c2-empty-title">
          {C2_COPY.notFound.title}
        </h1>
        <p className="c2-empty-note">{C2_COPY.notFound.body}</p>
        <div className="c2-empty-actions">
          <C2ActionLink href="/" tone="solid" icon={<ArrowRightIcon />}>
            {C2_COPY.notFound.homeCta}
          </C2ActionLink>
          <C2ActionLink href="/archive" icon={<ArrowRightIcon />}>
            {C2_COPY.notFound.archiveCta}
          </C2ActionLink>
        </div>
      </section>
    </C2Page>
  );
}

async function NotFoundWithTitle(): Promise<ReactElement> {
  const schedule = await buildPublicSchedule();
  return <NotFoundBody courseTitle={schedule.courseTitle} />;
}

/** Not-found state. */
export default function NotFound(): ReactElement {
  return (
    <Suspense fallback={<NotFoundBody courseTitle="Class Presentation Scheduler" />}>
      <NotFoundWithTitle />
    </Suspense>
  );
}
