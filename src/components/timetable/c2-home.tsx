import type { CSSProperties, ReactElement } from "react";
import { C2ActionLink, C2Page } from "@/components/timetable/c2-chrome";
import { C2SprintComplete, C2Legend, C2Spotlight } from "@/components/timetable/c2-spotlight";
import { C2SlotButton } from "@/components/timetable/c2-slot-button";
import { C2Timetable } from "@/components/timetable/c2-timetable";
import { ArrowRightIcon } from "@/components/icons";
import { C2_COPY } from "@/content/copy";
import {
  formatSprintRange,
  getCompletedCount,
  getProgressPercent,
  groupSlotsByWeek,
} from "@/lib/schedule";
import type { Sprint, PublicSchedule } from "@/types/schedule";

interface C2HomeExperienceProps {
  schedule: PublicSchedule;
  idPrefix?: string;
}

function SprintHero({
  sprint,
  weeks,
}: {
  sprint: Sprint;
  weeks: number;
}): ReactElement {
  const done = getCompletedCount(sprint);
  const percent = getProgressPercent(sprint);

  return (
    <section aria-label={sprint.name} className="c2-hero" id="current-sprint">
      <div className="c2-hero-top">
        <p className="c2-kicker">
          <span aria-hidden="true" className="c2-kicker-index">
            {C2_COPY.kickers.current}
          </span>
          {C2_COPY.home.currentSprint}
        </p>
        <p className="c2-mono-label">
          {C2_COPY.home.gridMeta(weeks, sprint.slotCount)}
        </p>
      </div>

      <div className="c2-grid c2-hero-grid">
        <div className="c2-hero-name-block">
          <h1 className="c2-hero-name">
            {sprint.name}
          </h1>
          <p className="c2-hero-range">
            {sprint.startDate && sprint.endDate
              ? formatSprintRange(sprint.startDate, sprint.endDate)
              : C2_COPY.home.tbaDateLabel}
          </p>
        </div>

        <div className="c2-progress">
          <div className="c2-progress-top">
            <p className="c2-mono-label">{C2_COPY.home.presentedLabel}</p>
            <p className="c2-mono-label c2-progress-percent">
              {C2_COPY.home.progressPercent(percent)}
            </p>
          </div>
          <p aria-hidden="true" className="c2-progress-count">
            <span>{done}</span>
            <span className="c2-progress-slash">/</span>
            <span>{sprint.slotCount}</span>
          </p>
          <div
            role="progressbar"
            aria-label={C2_COPY.home.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={C2_COPY.home.progressValueText(
              done,
              sprint.slotCount,
              percent,
            )}
            className="c2-ticks"
          >
            {sprint.slots.map((slot, index) => (
              <span
                key={slot.id}
                aria-hidden="true"
                style={{ "--c2-tick-i": index } as CSSProperties}
                className={`c2-tick${slot.completed ? " c2-tick--done" : ""}`}
              />
            ))}
          </div>
          <p className="c2-progress-note">
            {C2_COPY.home.progressNote(done, sprint.slotCount)}
          </p>
        </div>
      </div>
    </section>
  );
}

function EmptySchedule({
  hasArchive,
}: {
  hasArchive: boolean;
}): ReactElement {
  return (
    <section
      aria-label={C2_COPY.home.emptyTitle}
      className="c2-empty"
      data-c2-reveal
      suppressHydrationWarning
      id="current-sprint"
    >
      <p className="c2-kicker">{C2_COPY.home.emptyKicker}</p>
      <h1 className="c2-hero-name c2-empty-title">
        {C2_COPY.home.emptyTitle}
      </h1>
      <p className="c2-empty-note">{C2_COPY.home.emptyNote}</p>
      {hasArchive ? (
        <div className="c2-empty-actions">
          <C2ActionLink
            href="/archive"
            tone="solid"
            icon={<ArrowRightIcon />}
          >
            {C2_COPY.home.emptyCta}
          </C2ActionLink>
        </div>
      ) : null}
    </section>
  );
}

/** Published sprint with Stage 1 pairs but no dates yet: topics are visible, dates TBA. */
function C2TopicsAssigned({ sprint }: { sprint: Sprint }): ReactElement {
  const slots = [...sprint.slots].sort(
    (a, b) =>
      a.presenter.name.localeCompare(b.presenter.name) ||
      a.topic.title.localeCompare(b.topic.title),
  );
  const range =
    sprint.startDate && sprint.endDate
      ? formatSprintRange(sprint.startDate, sprint.endDate)
      : C2_COPY.home.tbaDateLabel;

  return (
    <>
      <section aria-label={sprint.name} className="c2-hero" id="current-sprint">
        <div className="c2-hero-top">
          <p className="c2-kicker">
            <span aria-hidden="true" className="c2-kicker-index">
              {C2_COPY.kickers.current}
            </span>
            {C2_COPY.home.currentSprint}
          </p>
          <p className="c2-mono-label">
            {C2_COPY.home.tbaMeta(sprint.slotCount)}
          </p>
        </div>
        <div className="c2-hero-name-block">
          <h1 className="c2-hero-name">{sprint.name}</h1>
          <p className="c2-hero-range">{range}</p>
        </div>
      </section>

      <section aria-label={C2_COPY.home.tbaTitle} className="c2-section">
        <div className="c2-grid c2-section-head" data-c2-reveal suppressHydrationWarning>
          <div className="c2-section-head-main">
            <p className="c2-kicker">
              <span aria-hidden="true" className="c2-kicker-index">
                {C2_COPY.kickers.timetable}
              </span>
              {C2_COPY.home.tbaKicker}
            </p>
            <h2 className="c2-section-title">{C2_COPY.home.tbaTitle}</h2>
          </div>
          <div className="c2-section-head-aside">
            <p className="c2-section-note">{C2_COPY.home.tbaNote}</p>
          </div>
        </div>
        <ul className="c2-tba-list">
          {slots.map((slot) => (
            <li key={slot.id} className="c2-tba-item">
              <C2SlotButton slot={slot} className="c2-tba-card">
                <span className="c2-tba-presenter">{slot.presenter.name}</span>
                <span className="c2-tba-title">{slot.topic.title}</span>
                <span className="c2-tba-meta">
                  <span>{slot.topic.discipline}</span>
                  <span>{C2_COPY.home.openBrief}</span>
                </span>
              </C2SlotButton>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** Home: current sprint module, spotlight, legend, timetable, Up next. */
export function C2HomeExperience({
  schedule,
  idPrefix = "home",
}: C2HomeExperienceProps): ReactElement {
  const { current, nextSlot, upNext, archive, courseTitle, today } = schedule;
  const tba = Boolean(current && current.slots.some((slot) => !slot.date));
  const weeks = current && !tba ? groupSlotsByWeek(current.slots).length : 0;

  return (
    <C2Page courseTitle={courseTitle} idPrefix={idPrefix}>
        {current && tba ? (
          <C2TopicsAssigned sprint={current} />
        ) : current ? (
          <>
            <SprintHero sprint={current} weeks={weeks} />
            {nextSlot ? (
              <C2Spotlight slot={nextSlot} today={today} />
            ) : (
              <C2SprintComplete sprint={current} />
            )}
            <C2Legend />

            <section aria-label={C2_COPY.home.thisSprint} className="c2-section">
              <div className="c2-grid c2-section-head" data-c2-reveal suppressHydrationWarning>
                <div className="c2-section-head-main">
                  <p className="c2-kicker">
                    <span aria-hidden="true" className="c2-kicker-index">
                      {C2_COPY.kickers.timetable}
                    </span>
                    {C2_COPY.home.thisSprintKicker}
                  </p>
                  <h2 className="c2-section-title">
                    {C2_COPY.home.thisSprint}
                  </h2>
                </div>
                <div className="c2-section-head-aside">
                  <p className="c2-section-note">
                    {C2_COPY.home.thisSprintNote(weeks, current.slotCount)}
                  </p>
                  <p className="c2-mono-label c2-section-meta">
                    {C2_COPY.home.gridMeta(weeks, current.slotCount)}
                  </p>
                </div>
              </div>
              <C2Timetable
                slots={current.slots}
                highlightSlotId={nextSlot?.id}
                today={today}
              />
            </section>

            {upNext ? (
              <>
                <section
                  aria-label={C2_COPY.home.upNext}
                  className="c2-section c2-section--upnext"
                >
                  <div className="c2-grid c2-section-head" data-c2-reveal suppressHydrationWarning>
                    <div className="c2-section-head-main">
                      <p className="c2-kicker">
                        <span aria-hidden="true" className="c2-kicker-index">
                          {C2_COPY.kickers.revealed}
                        </span>
                        {C2_COPY.home.upNextKicker}
                      </p>
                      <h2 className="c2-section-title">
                        {C2_COPY.home.upNext}
                      </h2>
                    </div>
                    <div className="c2-section-head-aside">
                      <p className="c2-section-note">
                        {C2_COPY.home.upNextNote(current.name, upNext.name)}
                      </p>
                      <p className="c2-mono-label c2-section-meta">
                        {upNext.name} ·{" "}
                        {upNext.startDate && upNext.endDate
                          ? formatSprintRange(upNext.startDate, upNext.endDate)
                          : C2_COPY.home.tbaDateLabel}
                      </p>
                    </div>
                  </div>
                  <C2Timetable
                    slots={upNext.slots}
                    headingLevel={3}
                    showHead
                  />
                </section>
              </>
            ) : null}
          </>
        ) : (
          <EmptySchedule hasArchive={archive.length > 0} />
        )}
    </C2Page>
  );
}
