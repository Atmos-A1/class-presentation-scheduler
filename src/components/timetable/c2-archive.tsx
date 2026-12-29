import Link from "next/link";
import type { ReactElement } from "react";
import { C2ActionLink, C2Page } from "@/components/timetable/c2-chrome";
import { C2Timetable } from "@/components/timetable/c2-timetable";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "@/components/icons";
import { C2_COPY } from "@/content/copy";
import {
  formatSprintRange,
  getCompletedCount,
  getProgressPercent,
} from "@/lib/schedule";
import type { Sprint } from "@/types/schedule";

interface C2ArchiveExperienceProps {
  sprints: Sprint[];
  courseTitle: string;
  idPrefix?: string;
}

/** Archive index: list of finished sprints, newest first. */
export function C2ArchiveExperience({
  sprints,
  courseTitle,
  idPrefix = "archive",
}: C2ArchiveExperienceProps): ReactElement {
  return (
    <C2Page courseTitle={courseTitle} nav="archive" idPrefix={idPrefix}>
        <section aria-label={C2_COPY.archive.title} className="c2-archive-hero">
          <div className="c2-archive-hero-top">
            <p className="c2-kicker">{C2_COPY.archive.kicker}</p>
            <p className="c2-mono-label">
              {C2_COPY.archive.countLabel(sprints.length)}
            </p>
          </div>
          <div className="c2-grid c2-archive-hero-grid">
            <div className="c2-archive-hero-main">
              <h1 className="c2-hero-name">
                {C2_COPY.archive.title}
              </h1>
            </div>
            <div className="c2-archive-hero-aside">
              <p className="c2-section-note">{C2_COPY.archive.note}</p>
            </div>
          </div>
        </section>

        {sprints.length > 0 ? (
          <div className="c2-archive-table">
            <div className="c2-archive-head" aria-hidden="true">
              <span>{C2_COPY.archive.columnNo}</span>
              <span>{C2_COPY.archive.columnSprint}</span>
              <span>{C2_COPY.archive.columnDates}</span>
              <span>{C2_COPY.archive.columnPresented}</span>
              <span />
            </div>
            <ol aria-label={C2_COPY.archive.tableLabel} className="c2-archive-list">
              {sprints.map((sprint, index) => {
                const done = getCompletedCount(sprint);
                const range =
                  sprint.startDate && sprint.endDate
                    ? formatSprintRange(sprint.startDate, sprint.endDate)
                    : C2_COPY.home.tbaDateLabel;
                const presented = C2_COPY.archive.presentedValue(
                  done,
                  sprint.slotCount,
                );
                return (
                  <li
                    key={sprint.id}
                    className="c2-archive-item"
                    data-c2-reveal
          suppressHydrationWarning
                  >
                    <Link
                      href={`/archive/${sprint.id}`}
                      className="c2-archive-row"
                    >
                      <span aria-hidden="true" className="c2-archive-no">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="c2-archive-main">
                        <span className="c2-archive-name">{sprint.name}</span>
                        <span className="c2-archive-mobile-meta">
                          <span>{range}</span>
                          <span className="c2-archive-mobile-done">
                            <CheckIcon className="c2-icon" />
                            {presented}
                          </span>
                        </span>
                      </span>
                      <span className="c2-archive-dates">{range}</span>
                      <span className="c2-archive-presented">
                        <CheckIcon className="c2-icon" />
                        {presented}
                      </span>
                      <span aria-hidden="true" className="c2-archive-arrow">
                        <ArrowRightIcon />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <section
            aria-label={C2_COPY.archive.emptyTitle}
            className="c2-archive-empty"
            data-c2-reveal
          suppressHydrationWarning
          >
            <p className="c2-kicker">{C2_COPY.archive.emptyKicker}</p>
            <h2 className="c2-section-title">
              {C2_COPY.archive.emptyTitle}
            </h2>
            <p className="c2-section-note">{C2_COPY.archive.emptyNote}</p>
            <div className="c2-empty-actions">
              <C2ActionLink
                href="/"
                tone="solid"
                icon={<ArrowRightIcon />}
              >
                {C2_COPY.archive.emptyCta}
              </C2ActionLink>
            </div>
          </section>
        )}
    </C2Page>
  );
}

/** Archived sprint detail: read-only timetable with an archived stamp. */
export function C2ArchiveDetail({
  sprint,
  courseTitle,
  idPrefix = "sprint",
}: {
  sprint: Sprint;
  courseTitle: string;
  idPrefix?: string;
}): ReactElement {
  const done = getCompletedCount(sprint);
  const percent = getProgressPercent(sprint);

  return (
    <C2Page courseTitle={courseTitle} nav="archive" idPrefix={idPrefix}>
        <Link href="/archive" className="c2-back-link">
          <ArrowLeftIcon className="c2-icon" />
          {C2_COPY.archive.backLink}
        </Link>

        <section aria-label={sprint.name} className="c2-detail-hero">
          <div className="c2-hero-top">
            <p className="c2-kicker">
              <span aria-hidden="true" className="c2-kicker-index">
                {C2_COPY.kickers.archive}
              </span>
              {C2_COPY.archive.kicker}
            </p>
          </div>
          <div className="c2-grid c2-detail-grid">
            <div className="c2-detail-main">
              <h1 className="c2-hero-name">
                {sprint.name}
              </h1>
              <p className="c2-hero-range">
                {sprint.startDate && sprint.endDate
                  ? formatSprintRange(sprint.startDate, sprint.endDate)
                  : C2_COPY.home.tbaDateLabel}
              </p>
            </div>
            <div className="c2-detail-aside">
              <div className="c2-stamp">
                <p className="c2-stamp-status">
                  <CheckIcon className="c2-icon" />
                  {C2_COPY.archive.archivedStamp}
                </p>
                <p className="c2-stamp-count">
                  {C2_COPY.archive.presentedValue(done, sprint.slotCount)}
                </p>
                <p className="c2-stamp-percent">
                  {C2_COPY.home.progressPercent(percent)}
                </p>
              </div>
              <p className="c2-section-note">{C2_COPY.archive.detailNote}</p>
            </div>
          </div>
        </section>

        <div className="c2-detail-timetable">
          <C2Timetable
            slots={sprint.slots}
            headingLevel={2}
            showHead
          />
        </div>
    </C2Page>
  );
}
