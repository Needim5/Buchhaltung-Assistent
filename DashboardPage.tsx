import dayjs from "dayjs";
import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { MonthlySummary } from "../api/types";

interface DashboardData {
  month: string;
  summary: MonthlySummary;
  totalKilometers: number;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardData>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const response = await api.dashboard();
        setData(response);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Übersicht konnte nicht geladen werden.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function download(type: "csv" | "zip") {
    if (!data) return;

    const blob = type === "csv" ? await api.exportCsv(data.month) : await api.exportZip(data.month);
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = type === "csv" ? `transactions_${data.month}.csv` : `tax_export_${data.month}.zip`;
    anchor.click();
    URL.revokeObjectURL(href);
  }

  if (loading) {
    return <p>Lade Übersicht...</p>;
  }

  if (error || !data) {
    return <p className="error">{error ?? "Keine Daten"}</p>;
  }

  return (
    <section className="grid">
      <article className="card stat-card">
        <h3>Monat</h3>
        <p>{dayjs(`${data.month}-01`).format("MMMM YYYY")}</p>
      </article>
      <article className="card stat-card">
        <h3>Einnahmen</h3>
        <p>{data.summary.incomeGross.toFixed(2)} EUR</p>
      </article>
      <article className="card stat-card">
        <h3>Ausgaben</h3>
        <p>{data.summary.expenseGross.toFixed(2)} EUR</p>
      </article>
      <article className="card stat-card">
        <h3>Überschuss</h3>
        <p>{data.summary.balance.toFixed(2)} EUR</p>
      </article>
      <article className="card stat-card">
        <h3>Vorsteuer</h3>
        <p>{data.summary.inputVat.toFixed(2)} EUR</p>
      </article>
      <article className="card stat-card">
        <h3>Kilometer</h3>
        <p>{data.totalKilometers.toFixed(2)} km</p>
      </article>
      <article className="card span-full">
        <h3>Steuerberater-Export</h3>
        <div className="row">
          <button type="button" onClick={() => void download("csv")}>
            CSV für Steuerberater
          </button>
          <button type="button" className="secondary" onClick={() => void download("zip")}>
            ZIP inkl. Belege
          </button>
        </div>
      </article>
    </section>
  );
}
