import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";

interface DateCalendarPickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minYear?: number;
  maxYear?: number;
}

const MONTHS = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember"
];

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function DateCalendarPicker({ label, value, onChange, minYear, maxYear }: DateCalendarPickerProps) {
  const parsed = dayjs(value);
  const safeDate = parsed.isValid() ? parsed : dayjs();
  const [visibleMonth, setVisibleMonth] = useState(safeDate.format("YYYY-MM"));

  useEffect(() => {
    if (safeDate.isValid()) {
      setVisibleMonth(safeDate.format("YYYY-MM"));
    }
  }, [value]);

  const monthDate = dayjs(`${visibleMonth}-01`);
  const selectedDate = safeDate.format("YYYY-MM-DD");

  const fromYear = minYear ?? dayjs().year() - 5;
  const toYear = maxYear ?? dayjs().year() + 5;
  const years = Array.from({ length: toYear - fromYear + 1 }, (_entry, index) => fromYear + index);

  const cells = useMemo(() => {
    const start = monthDate.startOf("month");
    const daysInMonth = monthDate.daysInMonth();
    const firstColumn = (start.day() + 6) % 7;

    const grid: Array<{ day?: number }> = [];

    for (let i = 0; i < firstColumn; i += 1) {
      grid.push({});
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      grid.push({ day });
    }

    while (grid.length % 7 !== 0) {
      grid.push({});
    }

    return grid;
  }, [monthDate]);

  function setMonth(nextYear: number, nextMonth: number) {
    setVisibleMonth(`${String(nextYear)}-${String(nextMonth + 1).padStart(2, "0")}`);
  }

  return (
    <label>
      {label}
      <div className="calendar-picker">
        <div className="calendar-toolbar">
          <select
            value={monthDate.month()}
            onChange={(event) => setMonth(monthDate.year(), Number(event.target.value))}
          >
            {MONTHS.map((monthName, index) => (
              <option key={monthName} value={index}>
                {monthName}
              </option>
            ))}
          </select>
          <select value={monthDate.year()} onChange={(event) => setMonth(Number(event.target.value), monthDate.month())}>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
        <div className="calendar-grid calendar-weekdays">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="calendar-grid">
          {cells.map((cell, index) => {
            if (!cell.day) {
              return <span key={`empty-${index}`} className="calendar-empty" />;
            }

            const dateValue = monthDate.date(cell.day).format("YYYY-MM-DD");
            const selected = dateValue === selectedDate;

            return (
              <button
                key={dateValue}
                type="button"
                className={selected ? "calendar-day selected" : "calendar-day"}
                onClick={() => onChange(dateValue)}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    </label>
  );
}
