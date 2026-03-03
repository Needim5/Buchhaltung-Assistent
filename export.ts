import { readFile } from "node:fs/promises";
import path from "node:path";

import JSZip from "jszip";

import { store } from "./store.js";
import { toCsv } from "../utils/csv.js";
import type { ID } from "../types.js";

export async function buildTaxZip(userId: ID, month: string): Promise<Buffer> {
  const bundle = store.exportData(userId, month);
  const zip = new JSZip();

  zip.file(`transactions_${month}.csv`, bundle.transactionsCsv);
  zip.file(`trips_${month}.csv`, bundle.tripsCsv);
  zip.file("customers.csv", bundle.customersCsv);
  zip.file(`vat_summary_${month}.csv`, bundle.vatSummaryCsv);

  const txs = store.listTransactions(userId, month);
  const docs = txs
    .map((tx) => (tx.documentId ? store.findDocument(userId, tx.documentId) : undefined))
    .filter((doc): doc is NonNullable<typeof doc> => Boolean(doc));

  const manifestRows: Array<Array<string>> = [];

  for (const doc of docs) {
    const targetDir = doc.kind === "received_invoice" ? "receipts/incoming" : "receipts/outgoing";
    const filePath = `${targetDir}/${doc.id}_${sanitizeName(doc.fileName)}`;

    try {
      const content = await readFile(path.resolve(doc.storagePath));
      zip.file(filePath, content);
      manifestRows.push([doc.id, filePath, doc.kind, doc.uploadedAt]);
    } catch {
      manifestRows.push([doc.id, "MISSING_FILE", doc.kind, doc.uploadedAt]);
    }
  }

  zip.file(
    "manifest.csv",
    toCsv(["document_ref", "file_path", "kind", "uploaded_at"], manifestRows)
  );

  return zip.generateAsync({ type: "nodebuffer" });
}

function sanitizeName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
}
