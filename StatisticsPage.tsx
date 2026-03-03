import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import type { WeeklySummary } from "../api/types";
import { DateCalendarPicker } from "../components/DateCalendarPicker";

type ViewMode = "surplus" | "income-expense" | "combined";

export function StatisticsPage() {
  const [fromDate, setFromDate] = useState(dayjs().startOf("month").format("YYYY-MM-DD"));
  const [toDate, setToDate] = useState(dayjs().endOf("month").format("YYYY-MM-DD"));
  const [view, setView] = useState<ViewMode>("combined");
  const [weekly, setWeekly] = useState<WeeklySummary[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void (async () => {
      try {
        if (dayjs(toDate).isBefore(dayjs(fromDate))) {
          setError("Das Bis-Datum darf nicht vor dem Von-Datum liegen.");
          return;
        }
        setError(undefined);
        const weekData = await api.weeklyReport(fromDate, toDate);
        setWeekly(weekData);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Statistik konnte nicht geladen werden.");
      }
    })();
  }, [fromDate, toDate]);

  const max = useMemo(() => {
    const values = weekly.flatMap((entry) => [entry.incomeGross, entry.expenseGross, Math.abs(entry.balance)]);
    return Math.max(...values, 1);
  }, [weekly]);

  return (
    <section className="card">
      <h2>Statistik</h2>
      <div className="row">
        <DateCalendarPicker label="Von" value={fromDate} onChange={setFromDate} />
        <DateCalendarPicker label="Bis" value={toDate} onChange={setToDate} />
        <label>
          Ansicht
          <select value={view} onChange={(event) => setView(event.target.value as ViewMode)}>
            <option value="surplus">Überschuss</option>
            <option value="income-expense">Einnahmen und Ausgaben</option>
            <option value="combined">Kombiniert</option>
          </select>
        </label>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="chart-list graph-only">
        {weekly.map((entry) => {
          const label = entry.weekStart;
          const incomeWidth = `${(entry.incomeGross / max) * 100}%`;
          const expenseWidth = `${(entry.expenseGross / max) * 100}%`;
          const balanceWidth = `${(Math.abs(entry.balance) / max) * 100}%`;

          return (
            <div key={label} className="chart-row">
              <strong>{label}</strong>
              {view !== "surplus" ? <div className="bar income" style={{ width: incomeWidth }} title={`Einnahmen ${entry.incomeGross.toFixed(2)} EUR`} /> : null}
              {view !== "surplus" ? <div className="bar expense" style={{ width: expenseWidth }} title={`Ausgaben ${entry.expenseGross.toFixed(2)} EUR`} /> : null}
              {view !== "income-expense" ? (
                <div className={entry.balance >= 0 ? "bar balance-positive" : "bar balance-negative"} style={{ width: balanceWidth }}>
                  {entry.balance.toFixed(2)} EUR
                </div>
              ) : null}
            </div>
          );
        })}
        {weekly.length === 0 && !error ? <p>Für den gewählten Zeitraum sind keine Buchungen vorhanden.</p> : null}
      </div>
    </section>
  );
}
