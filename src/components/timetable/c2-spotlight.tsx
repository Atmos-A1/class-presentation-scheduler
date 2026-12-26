import type { CSSProperties, ReactElement, ReactNode } from "react";
import { C2SlotButton } from "@/components/timetable/c2-slot-button";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";
import { C2_COPY } from "@/content/copy";
import {
  formatDayNumber,
  formatMonthShort,
  formatWeekdayShort,
  getCompletedCount,
} from "@/lib/schedule";
import type { Sprint, Slot } from "@/types/schedule";

/** Blue "today's slot" block; the whole card opens the topic brief. */
export function C2Spotlight({
  slot,
  today,
}: {
  slot: Slot;
  today: string;
}): ReactElement {
  const isToday = slot.date === today;

  return (
    <section aria-label={C2_COPY.home.spotlightLabel} className="c2-spotlight-section">
      <C2SlotButton slot={slot} className="c2-spotlight">
        <span className="c2-spotlight-date">
          <span className="c2-spotlight-kicker">
            {C2_COPY.home.nextUp}
            {isToday ? (
              <span className="c2-today-tag">{C2_COPY.home.today}</span>
            ) : null}
          </span>
          <span className="c2-spotlight-day">{formatDayNumber(slot.date)}</span>
          <span className="c2-spotlight-month">
            {formatWeekdayShort(slot.date)} · {formatMonthShort(slot.date)}
          </span>
        </span>

        <span className="c2-spotlight-body">
          <span className="c2-spotlight-title">{slot.topic.title}</span>
          <span className="c2-spotlight-by">
            <span className="c2-spotlight-by-label">
              {C2_COPY.home.presentedBy}
            </span>
            <span className="c2-spotlight-presenter">
              {slot.presenter.name}
            </span>
          </span>
        </span>

        <span className="c2-spotlight-action">
          <span className="c2-spotlight-action-label">
            {C2_COPY.home.openBrief}
          </span>
          <span aria-hidden="true" className="c2-spotlight-arrow">
            <ArrowRightIcon />
          </span>
        </span>

        <span className="c2-spotlight-note">
          {isToday
            ? C2_COPY.home.spotlightNoteToday
            : C2_COPY.home.spotlightNoteNext}
        </span>
      </C2SlotButton>
    </section>
  );
}

/** Ink panel shown when every slot in the current sprint is complete. */
export function C2SprintComplete({ sprint }: { sprint: Sprint }): ReactElement {
  const done = getCompletedCount(sprint);

  return (
    <section
      aria-label={C2_COPY.home.completeKicker}
      className="c2-complete-section"
    >
      <div className="c2-complete">
        <p className="c2-complete-kicker">
          <CheckIcon />
          {C2_COPY.home.completeKicker}
        </p>
        <h2 className="c2-complete-title">{C2_COPY.home.completeTitle}</h2>
        <p className="c2-complete-note">
          {C2_COPY.home.completeNote(done, sprint.name)}
        </p>
      </div>
    </section>
  );
}

function LegendMark({ kind }: { kind: string }): ReactElement {
  let mark: ReactNode = null;
  if (kind === "done") {
    mark = <CheckIcon className="c2-icon" />;
  } else if (kind === "today") {
    mark = (
      <span aria-hidden="true" className="c2-legend-pair">
        <span className="c2-dot" />
        <span className="c2-dot c2-dot--blue" />
      </span>
    );
  } else if (kind === "upcoming") {
    mark = (
      <span aria-hidden="true" className="c2-legend-code">
        {C2_COPY.slotCode(27)}
      </span>
    );
  } else {
    mark = <ArrowRightIcon className="c2-icon" />;
  }

  return (
    <span
      aria-hidden="true"
      className={`c2-legend-mark c2-legend-mark--${kind}`}
    >
      {mark}
    </span>
  );
}

/** Four-cell key explaining done, today, upcoming, and topic brief signals. */
export function C2Legend(): ReactElement {
  return (
    <section aria-label={C2_COPY.home.legendLabel} className="c2-legend-section">
      <div className="c2-legend-head">
        <h2 className="c2-legend-heading">
          {C2_COPY.home.legendLabel}
        </h2>
      </div>
      <ul className="c2-legend-grid">
        {C2_COPY.home.legend.map((item, index) => (
          <li
            key={item.key}
            className="c2-legend-cell"
            style={{ "--c2-legend-i": index } as CSSProperties}
          >
            <LegendMark kind={item.key} />
            <div className="c2-legend-copy">
              <p className="c2-legend-title">{item.title}</p>
              <p className="c2-legend-text">{item.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
