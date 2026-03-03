import dayjs from "dayjs";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import type { Customer, DocumentEntry, OcrExtraction, Transaction } from "../api/types";
import { DateCalendarPicker } from "../components/DateCalendarPicker";
import { MonthPicker } from "../components/MonthPicker";

export function AccountingPage() {
  const [month, setMonth] = useState(dayjs().format("YYYY-MM"));
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [documents, setDocuments] = useState<DocumentEntry[]>([]);
  const [type, setType] = useState<"income" | "expense">("income");
  const [date, setDate] = useState(dayjs().format("YYYY-MM-DD"));
  const [grossAmount, setGrossAmount] = useState("119");
  const [vatRate, setVatRate] = useState("0.19");
  const [category, setCategory] = useState("Dienstleistung");
  const [purpose, setPurpose] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [source, setSource] = useState<"received" | "sent" | "manual">("manual");
  const [belegDateien, setBelegDateien] = useState<File[]>([]);
  const [ocrBatchId, setOcrBatchId] = useState<string>();
  const [ocrExtractions, setOcrExtractions] = useState<OcrExtraction[]>([]);
  const [error, setError] = useState<string>();

  async function load() {
    const [txData, customerData, documentData] = await Promise.all([
      api.listTransactions(month),
      api.listCustomers(),
      api.listDocuments({ month })
    ]);

    setTransactions(txData);
    setCustomers(customerData);
    setDocuments(documentData);
    if (!customerId && customerData[0]) {
      setCustomerId(customerData[0].id);
    }
  }

  useEffect(() => {
    void load().catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Laden fehlgeschlagen."));
  }, [month]);

  useEffect(() => {
    const defaultDate = `${month}-01`;
    if (!date.startsWith(month)) {
      setDate(defaultDate);
    }
  }, [month]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    try {
      await api.createTransaction({
        type,
        date,
        grossAmount: Number(grossAmount),
        vatRate: Number(vatRate),
        category,
        purpose,
        customerId: customerId || undefined,
        source,
        status: "booked"
      });
      setPurpose("");
      await load();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Buchung fehlgeschlagen.");
    }
  }

  async function belegUploadStarten() {
    try {
      setError(undefined);
      if (belegDateien.length === 0) {
        setError("Bitte mindestens eine Datei auswählen.");
        return;
      }
      if (belegDateien.length > 30) {
        setError("Maximal 30 Belege pro Upload.");
        return;
      }

      const result = await api.uploadDocuments("received_invoice", belegDateien);
      setOcrBatchId(result.batchId);
      setBelegDateien([]);
      await load();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Beleg-Upload fehlgeschlagen.");
    }
  }

  async function ocrStatusAktualisieren() {
    if (!ocrBatchId) return;
    try {
      const result = await api.getOcrBatch(ocrBatchId);
      setOcrExtractions(result.extractions);
    } catch (pollError) {
      setError(pollError instanceof Error ? pollError.message : "OCR-Status konnte nicht geladen werden.");
    }
  }

  async function ocrBestaetigenUndVerbuchen() {
    if (!ocrBatchId || ocrExtractions.length === 0) return;

    try {
      await api.confirmOcrBatch(
        ocrBatchId,
        ocrExtractions.map((entry) => ({
          documentId: entry.documentId,
          vendor: entry.vendor,
          invoiceNumber: entry.invoiceNumber,
          invoiceDate: entry.invoiceDate ?? dayjs().format("YYYY-MM-DD"),
          grossAmount: entry.grossAmount ?? 119,
          netAmount: entry.netAmount ?? 100,
          vatAmount: entry.vatAmount ?? 19,
          category: "Eingangsrechnung",
          purpose: "Automatisch aus Beleg-OCR"
        }))
      );
      await load();
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : "OCR-Bestätigung fehlgeschlagen.");
    }
  }

  const income = useMemo(() => transactions.filter((entry) => entry.type === "income"), [transactions]);
  const expense = useMemo(() => transactions.filter((entry) => entry.type === "expense"), [transactions]);
  const sentInvoices = useMemo(() => documents.filter((entry) => entry.kind === "sent_invoice"), [documents]);
  const receivedInvoices = useMemo(() => documents.filter((entry) => entry.kind === "received_invoice"), [documents]);

  return (
    <section className="grid two-col">
      <article className="card">
        <h2>Buchung erfassen</h2>
        <MonthPicker label="Monat" value={month} onChange={setMonth} />
        <form onSubmit={onSubmit} className="stack">
          <label>
            Typ
            <select value={type} onChange={(event) => setType(event.target.value as "income" | "expense")}>
              <option value="income">Einnahme</option>
              <option value="expense">Ausgabe</option>
            </select>
          </label>
          <DateCalendarPicker label="Datum" value={date} onChange={setDate} />
          <label>
            Brutto
            <input value={grossAmount} onChange={(event) => setGrossAmount(event.target.value)} type="number" step="0.01" required />
          </label>
          <label>
            USt-Satz
            <select value={vatRate} onChange={(event) => setVatRate(event.target.value)}>
              <option value="0">0%</option>
              <option value="0.07">7%</option>
              <option value="0.19">19%</option>
            </select>
          </label>
          <label>
            Kategorie
            <input value={category} onChange={(event) => setCategory(event.target.value)} required />
          </label>
          <label>
            Zweck
            <input value={purpose} onChange={(event) => setPurpose(event.target.value)} required />
          </label>
          <label>
            Kunde
            <select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
              <option value="">Kein Kunde</option>
              {customers.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Quelle
            <select value={source} onChange={(event) => setSource(event.target.value as "received" | "sent" | "manual")}>
              <option value="manual">Manuell</option>
              <option value="sent">Ausgangsrechnung</option>
              <option value="received">Eingangsrechnung</option>
            </select>
          </label>
          <button type="submit">Buchung speichern</button>
        </form>
        {error ? <p className="error">{error}</p> : null}
      </article>

      <article className="card">
        <h3>Monatsübersicht</h3>
        <p>Einnahmen: {income.length}</p>
        <p>Ausgaben: {expense.length}</p>
        <p>Versendete Rechnungen: {sentInvoices.length}</p>
        <p>Erhaltene Rechnungen: {receivedInvoices.length}</p>
        <table>
          <thead>
            <tr>
              <th>Datum</th>
              <th>Typ</th>
              <th>Betrag</th>
              <th>Kategorie</th>
              <th>Zweck</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((entry) => (
              <tr key={entry.id}>
                <td>{entry.date}</td>
                <td>{entry.type === "income" ? "Einnahme" : "Ausgabe"}</td>
                <td>{entry.grossAmount.toFixed(2)} EUR</td>
                <td>{entry.category}</td>
                <td>{entry.purpose}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </article>

      <article className="card span-full">
        <h3>Belege direkt in die Buchhaltung übernehmen</h3>
        <p>
          Lade Rechnungen hoch oder fotografiere sie mit dem Handy. Nach OCR-Bestätigung werden sie als Ausgaben verbucht.
        </p>
        <div className="stack">
          <label>
            Dateien auswählen (PDF, Bild, Excel, max. 30)
            <input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv"
              onChange={(event) => setBelegDateien(Array.from(event.target.files ?? []))}
            />
          </label>
          <label>
            Rechnung mit Kamera aufnehmen
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setBelegDateien((prev) => [...prev, file]);
              }}
            />
          </label>
          <div className="row">
            <button type="button" onClick={() => void belegUploadStarten()}>
              Belege hochladen
            </button>
            <button type="button" className="secondary" onClick={() => void ocrStatusAktualisieren()}>
              OCR-Status aktualisieren
            </button>
            <button type="button" onClick={() => void ocrBestaetigenUndVerbuchen()}>
              OCR bestätigen und verbuchen
            </button>
          </div>
          <small>Ausgewählte Dateien: {belegDateien.length}</small>
          {ocrBatchId ? <small>Aktiver OCR-Batch: {ocrBatchId}</small> : null}
          {ocrExtractions.length > 0 ? <small>OCR-Ergebnisse zur Prüfung: {ocrExtractions.length}</small> : null}
        </div>
      </article>
    </section>
  );
}
