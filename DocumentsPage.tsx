import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import type { DocumentEntry, OcrExtraction } from "../api/types";
import { MonthPicker } from "../components/MonthPicker";

export function DocumentsPage() {
  const [month, setMonth] = useState(dayjs().format("YYYY-MM"));
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [documents, setDocuments] = useState<DocumentEntry[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadKind, setUploadKind] = useState<"received_invoice" | "sent_invoice" | "other">("received_invoice");
  const [bookingType, setBookingType] = useState<"income" | "expense">("expense");
  const [activeBatchId, setActiveBatchId] = useState<string>();
  const [batchStatus, setBatchStatus] = useState<string>();
  const [extractions, setExtractions] = useState<OcrExtraction[]>([]);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function load() {
    const data = await api.listDocuments({ month, kind: kind || undefined, status: status || undefined });
    setDocuments(data);
  }

  useEffect(() => {
    void load().catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Dokumente konnten nicht geladen werden."));
  }, [month, kind, status]);

  useEffect(() => {
    setBookingType(uploadKind === "sent_invoice" ? "income" : "expense");
  }, [uploadKind]);

  async function upload() {
    try {
      setNotice(undefined);
      if (selectedFiles.length === 0) {
        setError("Bitte Dateien auswählen.");
        return;
      }
      if (selectedFiles.length > 30) {
        setError("Maximal 30 Dateien pro Batch.");
        return;
      }
      const result = await api.uploadDocuments(uploadKind, selectedFiles);
      setBookingType(uploadKind === "sent_invoice" ? "income" : "expense");
      setActiveBatchId(result.batchId);
      setBatchStatus("queued");
      setSelectedFiles([]);
      await load();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload fehlgeschlagen.");
    }
  }

  async function refreshBatch() {
    if (!activeBatchId) {
      setError("Kein aktiver OCR-Batch vorhanden.");
      return;
    }
    setError(undefined);
    const batch = await api.getOcrBatch(activeBatchId);
    setBatchStatus(batch.batch.status);
    setExtractions(batch.extractions);
    setNotice(`OCR-Status: ${batchStatusLabel(batch.batch.status)}, Ergebnisse: ${batch.extractions.length}`);
  }

  async function triggerSingleOcr(documentId: string) {
    const result = await api.triggerOcr(documentId);
    setActiveBatchId(result.batchId);
    setBatchStatus("queued");
    setNotice("OCR gestartet. Bitte danach 'OCR-Status aktualisieren' klicken.");
  }

  async function confirmBatch() {
    if (!activeBatchId) {
      setError("Kein aktiver OCR-Batch vorhanden.");
      return;
    }
    let currentExtractions = extractions;
    if (currentExtractions.length === 0) {
      const batch = await api.getOcrBatch(activeBatchId);
      setBatchStatus(batch.batch.status);
      currentExtractions = batch.extractions;
      setExtractions(batch.extractions);
    }
    if (currentExtractions.length === 0) {
      setError("Noch keine OCR-Daten vorhanden. Bitte zuerst OCR-Status aktualisieren.");
      return;
    }

    await api.confirmOcrBatch(
      activeBatchId,
      currentExtractions.map((entry) => ({
        documentId: entry.documentId,
        type: bookingType,
        vendor: entry.vendor,
        invoiceNumber: entry.invoiceNumber,
        invoiceDate: entry.invoiceDate ?? dayjs().format("YYYY-MM-DD"),
        grossAmount: entry.grossAmount ?? 119,
        netAmount: entry.netAmount ?? 100,
        vatAmount: entry.vatAmount ?? 19,
        category: bookingType === "income" ? "Ausgangsrechnung" : "Eingangsrechnung",
        purpose: "Automatisch aus OCR"
      }))
    );
    setBatchStatus("ready");
    setNotice("OCR verbucht. Die Werte erscheinen in Übersicht und Statistik.");
    await load();
  }

  const statusCount = useMemo(() => {
    return documents.reduce<Record<string, number>>((acc, entry) => {
      acc[entry.status] = (acc[entry.status] ?? 0) + 1;
      return acc;
    }, {});
  }, [documents]);

  function kindLabel(kindValue: DocumentEntry["kind"]): string {
    if (kindValue === "received_invoice") return "Eingangsrechnung";
    if (kindValue === "sent_invoice") return "Ausgangsrechnung";
    return "Sonstiges";
  }

  function statusLabel(statusValue: DocumentEntry["status"]): string {
    if (statusValue === "uploaded") return "hochgeladen";
    if (statusValue === "ocr_running") return "OCR läuft";
    if (statusValue === "needs_review") return "Prüfung nötig";
    return "verbucht";
  }

  function batchStatusLabel(value?: string): string {
    if (value === "queued") return "in Warteschlange";
    if (value === "processing") return "wird verarbeitet";
    if (value === "ready") return "bereit";
    if (value === "failed") return "fehlgeschlagen";
    return "-";
  }

  return (
    <section className="grid two-col">
      <article className="card">
        <h2>Dokumente</h2>
        <p>Dokumente werden nach OCR-Bestätigung automatisch als Ausgaben verbucht.</p>
        <MonthPicker label="Monat" value={month} onChange={setMonth} />
        <label>
          Dokumenttyp
          <select value={uploadKind} onChange={(event) => setUploadKind(event.target.value as typeof uploadKind)}>
            <option value="received_invoice">Eingangsrechnung</option>
            <option value="sent_invoice">Ausgangsrechnung</option>
            <option value="other">Sonstiges</option>
          </select>
        </label>
        <label>
          Verbuchen als
          <select value={bookingType} onChange={(event) => setBookingType(event.target.value as "income" | "expense")}>
            <option value="expense">Ausgabe</option>
            <option value="income">Einnahme</option>
          </select>
        </label>
        <label>
          Dateien auswählen (PDF/Bild/Excel, max. 30)
          <input
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv"
            onChange={(event) => setSelectedFiles(Array.from(event.target.files ?? []))}
          />
        </label>
        <label>
          Direkt mit Kamera fotografieren
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setSelectedFiles((prev) => [...prev, file]);
            }}
          />
        </label>
        <button type="button" onClick={() => void upload()}>
          Batch-Upload starten
        </button>

        {activeBatchId ? (
          <div className="inline-card">
            <p>Aktiver OCR-Batch: {activeBatchId}</p>
            <p>Status: {batchStatusLabel(batchStatus)}</p>
            <button type="button" className="secondary" onClick={() => void refreshBatch()}>
              OCR-Status aktualisieren
            </button>
            <button type="button" onClick={() => void confirmBatch()}>
              OCR bestätigen und verbuchen
            </button>
          </div>
        ) : null}

        {error ? <p className="error">{error}</p> : null}
        {notice ? <p className="notice">{notice}</p> : null}
      </article>

      <article className="card">
        <h3>Dokumentenarchiv</h3>
        <div className="row">
          <label>
            Filter Typ
            <select value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="">Alle</option>
              <option value="received_invoice">Eingang</option>
              <option value="sent_invoice">Ausgang</option>
              <option value="other">Sonstige</option>
            </select>
          </label>
          <label>
            Filter Status
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Alle</option>
              <option value="uploaded">hochgeladen</option>
              <option value="ocr_running">OCR läuft</option>
              <option value="needs_review">Prüfung nötig</option>
              <option value="booked">verbucht</option>
            </select>
          </label>
        </div>
        <p>
          hochgeladen: {statusCount.uploaded ?? 0} | OCR läuft: {statusCount.ocr_running ?? 0} | Prüfung: {statusCount.needs_review ?? 0} | verbucht: {statusCount.booked ?? 0}
        </p>
        <table className="data-table">
          <thead>
            <tr>
              <th>Datei</th>
              <th>Typ</th>
              <th>Status</th>
              <th>Aktion</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((entry) => (
              <tr key={entry.id}>
                <td className="truncate-cell" title={entry.fileName}>{entry.fileName}</td>
                <td>{kindLabel(entry.kind)}</td>
                <td>{statusLabel(entry.status)}</td>
                <td>
                  <button type="button" className="secondary" onClick={() => void triggerSingleOcr(entry.id)}>
                    OCR starten
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </article>
    </section>
  );
}
