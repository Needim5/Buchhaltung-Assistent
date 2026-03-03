import { randomUUID } from "node:crypto";
import path from "node:path";
import { readFile } from "node:fs/promises";

import JSZip from "jszip";

import { store } from "./store.js";
import type { ID } from "../types.js";

const VAT_RATE = 0.19;

export async function triggerOcrForBatch(userId: ID, batchId: ID): Promise<void> {
  const batch = store.findOcrBatch(userId, batchId);
  if (!batch) {
    return;
  }

  store.updateBatchStatus(userId, batchId, "processing");

  await Promise.all(
    batch.documentIds.map(async (documentId) => {
      store.updateDocumentStatus(userId, documentId, "ocr_running");
      await simulateLatency(120);

      const doc = store.findDocument(userId, documentId);
      if (!doc) {
        return;
      }

      const parsed = await parseDocument(doc.fileName, doc.storagePath);
      const gross = parsed.grossAmount;
      const vatAmount = roundCurrency(gross - gross / (1 + VAT_RATE));
      const netAmount = roundCurrency(gross - vatAmount);

      store.upsertOcrExtraction(userId, documentId, {
        vendor: parsed.vendor,
        invoiceNumber: parsed.invoiceNumber,
        invoiceDate: parsed.invoiceDate,
        grossAmount: gross,
        netAmount,
        vatAmount,
        confidence: parsed.confidence,
        needsReview: true
      });

      store.updateDocumentStatus(userId, documentId, "needs_review");
    })
  );

  store.updateBatchStatus(userId, batchId, "ready");
}

export function createSingleDocumentBatch(userId: ID, documentId: ID): ID {
  const batch = store.createOcrBatch(userId, [documentId]);
  void triggerOcrForBatch(userId, batch.id);
  return batch.id;
}

export function createBatchAndTrigger(userId: ID, documentIds: ID[]): ID {
  const batch = store.createOcrBatch(userId, documentIds);
  void triggerOcrForBatch(userId, batch.id);
  return batch.id;
}

interface ParsedFile {
  vendor: string;
  invoiceNumber: string;
  invoiceDate: string;
  grossAmount: number;
  confidence: number;
}

async function parseDocument(fileName: string, storagePath: string): Promise<ParsedFile> {
  const fallback = parseFromFileName(fileName);
  const ext = path.extname(fileName).toLowerCase();

  try {
    if (ext === ".csv") {
      const content = await readFile(storagePath, "utf8");
      const rows = parseCsv(content);
      const amount = extractAmountFromRows(rows);
      if (amount > 0) {
        return { ...fallback, grossAmount: amount, confidence: 0.82 };
      }
    }

    if (ext === ".xlsx") {
      const content = await readFile(storagePath);
      const rows = await parseXlsxRows(content);
      const amount = extractAmountFromRows(rows);
      if (amount > 0) {
        return { ...fallback, grossAmount: amount, confidence: 0.86 };
      }
    }
  } catch {
    return fallback;
  }

  return fallback;
}

function parseFromFileName(fileName: string): ParsedFile {
  const normalized = fileName.replace(/\.[a-zA-Z0-9]+$/, "").toLowerCase();
  const parts = normalized.split(/[-_ ]+/).filter(Boolean);
  const vendor = parts[0] ? capitalize(parts[0]) : "Unbekannt";
  const invoiceNumber = `OCR-${randomUUID().slice(0, 8).toUpperCase()}`;
  const amountHint = parts.find((part) => /^\d{2,7}$/.test(part));
  const grossAmount = amountHint ? Number.parseInt(amountHint, 10) / 10 : 119;

  return {
    vendor,
    invoiceNumber,
    invoiceDate: new Date().toISOString().slice(0, 10),
    grossAmount,
    confidence: 0.55
  };
}

function parseCsv(content: string): string[][] {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const separators = [";", ",", "\t"];
  const score = separators.map((sep) => ({
    sep,
    count: lines.slice(0, 10).reduce((acc, line) => acc + (line.split(sep).length - 1), 0)
  }));
  const delimiter = score.sort((a, b) => b.count - a.count)[0]?.sep ?? ";";

  return lines.map((line) => splitCsvLine(line, delimiter));
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (!inQuotes && char === delimiter) {
      result.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  result.push(current.trim());
  return result;
}

async function parseXlsxRows(buffer: Buffer): Promise<string[][]> {
  const zip = await JSZip.loadAsync(buffer);
  const sharedStringsXml = await zip.file("xl/sharedStrings.xml")?.async("string");
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];

  const worksheetPath = zip.file("xl/worksheets/sheet1.xml")
    ? "xl/worksheets/sheet1.xml"
    : zip.file("xl/worksheets/sheet2.xml")
      ? "xl/worksheets/sheet2.xml"
      : null;

  if (!worksheetPath) {
    return [];
  }

  const sheetXml = await zip.file(worksheetPath)!.async("string");
  return parseSheetRows(sheetXml, sharedStrings);
}

function parseSharedStrings(xml: string): string[] {
  const values: string[] = [];
  const siRegex = /<si[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch = siRegex.exec(xml);

  while (siMatch) {
    const chunk = siMatch[1];
    const textParts: string[] = [];
    const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch = tRegex.exec(chunk);
    while (tMatch) {
      textParts.push(decodeXmlEntities(tMatch[1]));
      tMatch = tRegex.exec(chunk);
    }
    values.push(textParts.join("").trim());
    siMatch = siRegex.exec(xml);
  }

  return values;
}

function parseSheetRows(xml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowRegex = /<row[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch = rowRegex.exec(xml);

  while (rowMatch) {
    const rowXml = rowMatch[1];
    const rowValues: string[] = [];

    const cellRegex = /<c([^>]*)>([\s\S]*?)<\/c>/g;
    let cellMatch = cellRegex.exec(rowXml);

    while (cellMatch) {
      const attrs = cellMatch[1];
      const cellContent = cellMatch[2];
      const typeMatch = attrs.match(/t="([^"]+)"/);
      const cellType = typeMatch?.[1];

      const vMatch = cellContent.match(/<v>([\s\S]*?)<\/v>/);
      const inlineMatch = cellContent.match(/<t[^>]*>([\s\S]*?)<\/t>/);

      let value = "";
      if (cellType === "s" && vMatch) {
        const index = Number.parseInt(vMatch[1], 10);
        value = sharedStrings[index] ?? "";
      } else if (inlineMatch) {
        value = decodeXmlEntities(inlineMatch[1]);
      } else if (vMatch) {
        value = vMatch[1];
      }

      rowValues.push(String(value).trim());
      cellMatch = cellRegex.exec(rowXml);
    }

    if (rowValues.length > 0) {
      rows.push(rowValues);
    }

    rowMatch = rowRegex.exec(xml);
  }

  return rows;
}

function extractAmountFromRows(rows: string[][]): number {
  const totalKeywords = /(summe|gesamt|total|endbetrag|rechnungsbetrag|zu zahlen|grand total|amount due)/i;
  const ignoreRow = /(mwst|ust|steuer|rabatt|discount|zwischen|subtotal)/i;

  const totalCandidates: number[] = [];
  const lineCandidates: number[] = [];

  for (const row of rows) {
    const rowText = row.join(" ").toLowerCase();
    const numbers = row.flatMap((cell) => extractNumbers(cell)).filter((value) => value > 0);

    if (numbers.length === 0) {
      continue;
    }

    if (totalKeywords.test(rowText)) {
      totalCandidates.push(numbers[numbers.length - 1]);
      continue;
    }

    if (ignoreRow.test(rowText)) {
      continue;
    }

    lineCandidates.push(numbers[numbers.length - 1]);
  }

  if (totalCandidates.length > 0) {
    return roundCurrency(Math.max(...totalCandidates));
  }

  if (lineCandidates.length > 0) {
    const sum = lineCandidates.reduce((acc, value) => acc + value, 0);
    if (sum > 0) {
      return roundCurrency(sum);
    }
  }

  return 0;
}

function extractNumbers(value: string): number[] {
  const cleaned = value.replace(/\u00A0/g, " ");
  const matches = cleaned.match(/[-+]?\d[\d.,\s]*\d|[-+]?\d/g);
  if (!matches) {
    return [];
  }

  return matches
    .map((token) => parseLocaleNumber(token))
    .filter((entry): entry is number => typeof entry === "number" && Number.isFinite(entry));
}

function parseLocaleNumber(raw: string): number | undefined {
  const normalized = raw.replace(/[^\d.,-]/g, "").trim();
  if (!normalized) {
    return undefined;
  }

  const comma = normalized.lastIndexOf(",");
  const dot = normalized.lastIndexOf(".");

  let value = normalized;
  if (comma !== -1 && dot !== -1) {
    if (comma > dot) {
      value = normalized.replaceAll(".", "").replace(",", ".");
    } else {
      value = normalized.replaceAll(",", "");
    }
  } else if (comma !== -1) {
    value = normalized.replaceAll(".", "").replace(",", ".");
  }

  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) {
    return undefined;
  }

  return parsed;
}

function decodeXmlEntities(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

function simulateLatency(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function capitalize(value: string): string {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}
