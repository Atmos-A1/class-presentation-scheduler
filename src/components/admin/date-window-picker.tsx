"use client";

import { useState } from "react";
import { buildActiveWeekdayWindow, formatFullDate } from "@/lib/schedule";

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface Holiday {
  date: string;
  name: string;
}

interface DateWindowPickerProps {
  id: string;
  value: string;
  onChange: (startDate: string) => void;
  minDate: string;
  maxDate: string;
  activeWeekdays: string[];
  holidays: Holiday[];
  disabled?: boolean;
}

function toMonthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function addMonths(month: string, count: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + count, 1));
  return date.toISOString().slice(0, 10);
}

function monthLabel(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

function buildCells(month: string): Array<string | null> {
  const [year, monthNumber] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(
      `${year}-${String(monthNumber).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    );
  }
  return cells;
}

export function DateWindowPicker({
  id,
  value,
  onChange,
  minDate,
  maxDate,
  activeWeekdays,
  holidays,
  disabled = false,
}: DateWindowPickerProps) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => toMonthStart(value || minDate || "2026-01-01"));

  const holidayMap = new Map(holidays.map((holiday) => [holiday.date, holiday.name]));
  const selectedEnd = (() => {
    if (!value) return null;
    try {
      return buildActiveWeekdayWindow(value, activeWeekdays, 30, holidays.map((h) => h.date)).end;
    } catch {
      return null;
    }
  })();

  const minMonth = minDate ? toMonthStart(minDate) : "";
  const maxMonth = maxDate ? toMonthStart(maxDate) : "";
  // Next-year dates are never selectable as a start date, but the calendar may
  // navigate forward to the computed end date so the highlighted range is visible.
  const maxNavMonth = selectedEnd ? toMonthStart(selectedEnd) : maxMonth;
  const secondMonth = addMonths(cursor, 1);
  const canPrev = Boolean(minMonth) && cursor > minMonth;
  const canNext = Boolean(maxMonth) && addMonths(cursor, 1) <= maxNavMonth;

  function openPicker() {
    if (disabled) return;
    setCursor(toMonthStart(value || minDate || "2026-01-01"));
    setOpen((prev) => !prev);
  }

  function dateState(date: string): { disabled: boolean; title: string; holiday: boolean } {
    const holiday = holidayMap.get(date);
    if (holiday) {
      return { disabled: true, title: `Public holiday: ${holiday}`, holiday: true };
    }
    if (date < minDate) {
      return { disabled: true, title: "Start date must be today or later", holiday: false };
    }
    if (selectedEnd && date > selectedEnd) {
      return {
        disabled: true,
        title: "A sprint can be at most 30 weekdays",
        holiday: false,
      };
    }
    if (date > maxDate) {
      return { disabled: true, title: "Start date must be in the current year", holiday: false };
    }
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
      new Date(`${date}T12:00:00.000Z`).getUTCDay()
    ];
    if (!activeWeekdays.includes(weekday)) {
      return { disabled: true, title: "Not an active weekday", holiday: false };
    }
    return { disabled: false, title: formatFullDate(date), holiday: false };
  }

  function renderMonth(month: string, showPrev: boolean, showNext: boolean) {
    const cells = buildCells(month);
    return (
      <div className="c2-date-picker-month" key={month}>
        <div className="c2-date-picker-month-head">
          {showPrev ? (
            <button
              type="button"
              className="c2-date-picker-nav"
              onClick={() => setCursor(addMonths(cursor, -1))}
              disabled={!canPrev}
              aria-label="Previous month"
            >
              ←
            </button>
          ) : (
            <span className="c2-date-picker-nav-spacer" />
          )}
          <span className="c2-date-picker-month-label">{monthLabel(month)}</span>
          {showNext ? (
            <button
              type="button"
              className="c2-date-picker-nav"
              onClick={() => setCursor(addMonths(cursor, 1))}
              disabled={!canNext}
              aria-label="Next month"
            >
              →
            </button>
          ) : (
            <span className="c2-date-picker-nav-spacer" />
          )}
        </div>
        <div className="c2-date-picker-grid" role="grid">
          {WEEKDAY_HEADERS.map((day) => (
            <span key={day} className="c2-date-picker-weekday" role="columnheader">
              {day.slice(0, 1)}
            </span>
          ))}
          {cells.map((date, index) => {
            if (!date) {
              return <span key={`blank-${index}`} className="c2-date-picker-blank" />;
            }
            const state = dateState(date);
            const isStart = date === value;
            const isEnd = Boolean(selectedEnd && date === selectedEnd);
            const inRange = Boolean(value && selectedEnd && date >= value && date <= selectedEnd);
            const classes = [
              "c2-date-picker-day",
              state.holiday ? "c2-date-picker-day--holiday" : "",
              inRange ? "c2-date-picker-day--range" : "",
              isStart ? "c2-date-picker-day--start" : "",
              isEnd ? "c2-date-picker-day--end" : "",
              state.disabled ? "c2-date-picker-day--disabled" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button
                key={date}
                type="button"
                data-date={date}
                className={classes}
                title={state.title}
                aria-label={`${formatFullDate(date)}${state.holiday ? ` — public holiday: ${state.holiday}` : ""}`}
                aria-pressed={isStart}
                disabled={state.disabled}
                onClick={() => {
                  onChange(date);
                  setOpen(false);
                }}
              >
                {Number(date.slice(8, 10))}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="c2-date-picker">
      <button
        id={id}
        type="button"
        className="c2-input c2-date-picker-trigger"
        onClick={openPicker}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {value ? formatFullDate(value) : "Choose start date"}
      </button>
      {value && (
        <p className="c2-muted-text">
          Start: {value}
          {selectedEnd ? ` · End: ${selectedEnd} (30 active weekdays)` : ""}
        </p>
      )}
      {open && (
        <div className="c2-date-picker-popover" role="dialog" aria-label="Choose start date">
          <div className="c2-date-picker-mobile-nav">
            <button
              type="button"
              className="c2-date-picker-nav"
              onClick={() => setCursor(addMonths(cursor, -1))}
              disabled={!canPrev}
              aria-label="Previous month"
            >
              ←
            </button>
            <span className="c2-date-picker-month-label">{monthLabel(cursor)}</span>
            <button
              type="button"
              className="c2-date-picker-nav"
              onClick={() => setCursor(addMonths(cursor, 1))}
              disabled={!canNext}
              aria-label="Next month"
            >
              →
            </button>
          </div>
          <div className="c2-date-picker-months">
            {renderMonth(cursor, true, false)}
            <div className="c2-date-picker-second">
              {renderMonth(secondMonth, false, true)}
            </div>
          </div>
          {value && (
            <div className="c2-date-picker-footer">
              <button
                type="button"
                className="c2-btn c2-btn--secondary"
                onClick={() => {
                  onChange("");
                  setCursor(toMonthStart(minDate || "2026-01-01"));
                  setOpen(false);
                }}
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
