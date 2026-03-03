import dayjs from "dayjs";

interface MonthPickerProps {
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

export function MonthPicker({ label, value, onChange, minYear, maxYear }: MonthPickerProps) {
  const parsed = dayjs(`${value}-01`);
  const safe = parsed.isValid() ? parsed : dayjs();
  const year = safe.year();
  const month = safe.month();

  const fromYear = minYear ?? dayjs().year() - 5;
  const toYear = maxYear ?? dayjs().year() + 5;
  const years = Array.from({ length: toYear - fromYear + 1 }, (_entry, index) => fromYear + index);

  function update(nextYear: number, nextMonth: number) {
    onChange(`${String(nextYear)}-${String(nextMonth + 1).padStart(2, "0")}`);
  }

  return (
    <label>
      {label}
      <div className="row month-picker-controls">
        <select value={month} onChange={(event) => update(year, Number(event.target.value))}>
          {MONTHS.map((name, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </select>
        <select value={year} onChange={(event) => update(Number(event.target.value), month)}>
          {years.map((optionYear) => (
            <option key={optionYear} value={optionYear}>
              {optionYear}
            </option>
          ))}
        </select>
      </div>
    </label>
  );
}
