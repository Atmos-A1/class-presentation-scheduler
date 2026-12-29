import type { ReactElement } from "react";
import { C2SlotButton } from "@/components/timetable/c2-slot-button";
import { CheckIcon } from "@/components/icons";
import { C2_COPY } from "@/content/copy";
import {
  formatDateRange,
  formatDayNumber,
  formatWeekdayShort,
  groupSlotsByWeek,
} from "@/lib/schedule";
import type { Slot } from "@/types/schedule";

function RowStatus({
  slot,
  isNext,
  today,
}: {
  slot: Slot;
  isNext: boolean;
  today?: string;
}): ReactElement | null {
  if (slot.completed) {
    return (
      <span className="c2-status c2-status--done">
        <CheckIcon className="c2-icon" />
        {C2_COPY.home.done}
      </span>
    );
  }
  if (isNext) {
    const isToday = slot.date === today;
    return (
      <span
        className={`c2-status ${isToday ? "c2-status--today" : "c2-status--next"}`}
      >
        <span aria-hidden="true" className="c2-dot" />
        {isToday ? C2_COPY.home.today : C2_COPY.home.nextUp}
      </span>
    );
  }
  return null;
}

interface C2TimetableProps {
  slots: Slot[];
  highlightSlotId?: string;
  today?: string;
  headingLevel?: 2 | 3;
  showHead?: boolean;
}

/** Week-grouped timetable on the grid; every row opens the topic brief. */
export function C2Timetable({
  slots,
  highlightSlotId,
  today,
  headingLevel = 3,
  showHead = true,
}: C2TimetableProps): ReactElement {
  const WeekHeading = headingLevel === 2 ? "h2" : "h3";
  const sortedSlots = [...slots].sort((a, b) => a.date.localeCompare(b.date));
  const slotNumbers = new Map(
    sortedSlots.map((slot, index) => [slot.id, index + 1]),
  );
  const weeks = groupSlotsByWeek(sortedSlots);

  return (
    <div className="c2-timetable">
      {showHead ? (
        <div className="c2-table-head" aria-hidden="true">
          <span>{C2_COPY.home.tableDate}</span>
          <span>{C2_COPY.home.tableTalk}</span>
          <span className="c2-table-head-side">{C2_COPY.home.tableStatus}</span>
        </div>
      ) : null}
      {weeks.map((week) => (
        <div key={`${week.slots[0].id}-week`} className="c2-week">
          <div className="c2-week-head" data-c2-reveal suppressHydrationWarning>
            <div className="c2-week-id">
              <span aria-hidden="true" className="c2-week-chip">
                {C2_COPY.weekChip(week.weekNumber)}
              </span>
              <WeekHeading className="c2-week-title">
                {C2_COPY.home.weekPrefix} {week.weekNumber}
              </WeekHeading>
            </div>
            <p className="c2-week-range">
              {formatDateRange(week.startDate, week.endDate)}
            </p>
          </div>
          <ul className="c2-rows">
            {week.slots.map((slot) => {
              const isNext = slot.id === highlightSlotId;
              const isDone = slot.completed;
              const isToday = isNext && slot.date === today;
              const rowClass = isDone
                ? "c2-row--done"
                : isToday
                  ? "c2-row--today"
                  : isNext
                    ? "c2-row--next"
                    : "";
              const code = C2_COPY.slotCode(slotNumbers.get(slot.id) ?? 0);
              const status = (
                <RowStatus slot={slot} isNext={isNext} today={today} />
              );

              return (
                <li
                  key={slot.id}
                  className="c2-row-item"
                  data-c2-reveal
          suppressHydrationWarning
                >
                  <C2SlotButton
                    slot={slot}
                    className={`c2-row ${rowClass}`.trim()}
                  >
                    <span className="c2-row-date">
                      <span className="c2-row-weekday">
                        {formatWeekdayShort(slot.date)}
                      </span>
                      <span className="c2-row-day">
                        {formatDayNumber(slot.date)}
                      </span>
                    </span>
                    <span className="c2-row-main">
                      <span className="c2-row-title">{slot.topic.title}</span>
                      <span className="c2-row-meta">
                        <span className="c2-row-presenter">
                          {slot.presenter.name}
                        </span>
                        <span className="c2-row-code">{code}</span>
                      </span>
                      {status ? (
                        <span className="c2-row-status-inline">{status}</span>
                      ) : null}
                    </span>
                    {status ? (
                      <span className="c2-row-side">{status}</span>
                    ) : null}
                  </C2SlotButton>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
