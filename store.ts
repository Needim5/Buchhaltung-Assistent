import { randomUUID } from "node:crypto";

import { createWeeklySummary, isInMonth, nowIso } from "../utils/dates.js";
import type {
  AuditLog,
  Customer,
  DataExportBundle,
  Document,
  DocumentKind,
  DocumentStatus,
  ID,
  MonthlySummary,
  OcrBatch,
  OcrExtraction,
  Transaction,
  TransactionStatus,
  TransactionType,
  Trip,
  User,
  WeeklySummary
} from "../types.js";
import { toCsv } from "../utils/csv.js";

export interface CreateTransactionInput {
  userId: ID;
  type: TransactionType;
  date: string;
  grossAmount: number;
  vatRate: number;
  category: string;
  purpose: string;
  customerId?: ID;
  documentId?: ID;
  invoiceNumber?: string;
  source: "received" | "sent" | "manual";
  status: TransactionStatus;
}

export class MemoryStore {
  users: User[] = [];
  customers: Customer[] = [];
  trips: Trip[] = [];
  transactions: Transaction[] = [];
  documents: Document[] = [];
  ocrExtractions: OcrExtraction[] = [];
  ocrBatches: OcrBatch[] = [];
  auditLogs: AuditLog[] = [];

  reset(): void {
    this.users = [];
    this.customers = [];
    this.trips = [];
    this.transactions = [];
    this.documents = [];
    this.ocrExtractions = [];
    this.ocrBatches = [];
    this.auditLogs = [];
  }

  createUser(email: string, passwordHash: string): User {
    const user: User = {
      id: randomUUID(),
      email,
      passwordHash,
      createdAt: nowIso()
    };
    this.users.push(user);
    return user;
  }

  findUserByEmail(email: string): User | undefined {
    return this.users.find((user) => user.email.toLowerCase() === email.toLowerCase());
  }

  findUserById(id: ID): User | undefined {
    return this.users.find((user) => user.id === id);
  }

  createCustomer(userId: ID, payload: Omit<Customer, "id" | "userId" | "createdAt" | "updatedAt">): Customer {
    const customer: Customer = {
      id: randomUUID(),
      userId,
      ...payload,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    this.customers.push(customer);
    this.createAuditLog(userId, "customer.created", "customer", customer.id, payload);
    return customer;
  }

  listCustomers(userId: ID): Customer[] {
    return this.customers.filter((entry) => entry.userId === userId);
  }

  updateCustomer(userId: ID, id: ID, patch: Partial<Customer>): Customer | undefined {
    const customer = this.customers.find((entry) => entry.userId === userId && entry.id === id);
    if (!customer) {
      return undefined;
    }

    Object.assign(customer, patch, { updatedAt: nowIso() });
    this.createAuditLog(userId, "customer.updated", "customer", id, patch as Record<string, unknown>);
    return customer;
  }

  deleteCustomer(userId: ID, id: ID): boolean {
    const index = this.customers.findIndex((entry) => entry.userId === userId && entry.id === id);
    if (index === -1) {
      return false;
    }

    this.customers.splice(index, 1);
    this.createAuditLog(userId, "customer.deleted", "customer", id);
    return true;
  }

  createTrip(userId: ID, payload: Omit<Trip, "id" | "userId" | "createdAt" | "updatedAt">): Trip {
    const trip: Trip = {
      id: randomUUID(),
      userId,
      ...payload,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    this.trips.push(trip);
    this.createAuditLog(userId, "trip.created", "trip", trip.id, payload);
    return trip;
  }

  listTrips(userId: ID, month?: string): Trip[] {
    return this.trips.filter((trip) => trip.userId === userId && (!month || isInMonth(trip.date, month)));
  }

  updateTrip(userId: ID, id: ID, patch: Partial<Trip>): Trip | undefined {
    const trip = this.trips.find((entry) => entry.userId === userId && entry.id === id);
    if (!trip) {
      return undefined;
    }

    Object.assign(trip, patch, { updatedAt: nowIso() });
    this.createAuditLog(userId, "trip.updated", "trip", id, patch as Record<string, unknown>);
    return trip;
  }

  deleteTrip(userId: ID, id: ID): boolean {
    const index = this.trips.findIndex((entry) => entry.userId === userId && entry.id === id);
    if (index === -1) {
      return false;
    }
    this.trips.splice(index, 1);
    this.createAuditLog(userId, "trip.deleted", "trip", id);
    return true;
  }

  createTransaction(input: CreateTransactionInput): Transaction {
    const vatAmount = roundCurrency(input.grossAmount - input.grossAmount / (1 + input.vatRate));
    const netAmount = roundCurrency(input.grossAmount - vatAmount);

    const tx: Transaction = {
      id: randomUUID(),
      userId: input.userId,
      type: input.type,
      date: input.date,
      grossAmount: roundCurrency(input.grossAmount),
      netAmount,
      vatRate: input.vatRate,
      vatAmount,
      category: input.category,
      purpose: input.purpose,
      customerId: input.customerId,
      documentId: input.documentId,
      invoiceNumber: input.invoiceNumber,
      source: input.source,
      status: input.status,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };

    this.transactions.push(tx);
    this.createAuditLog(input.userId, "transaction.created", "transaction", tx.id, tx as unknown as Record<string, unknown>);

    if (input.documentId) {
      this.updateDocumentStatus(input.userId, input.documentId, "booked");
    }

    return tx;
  }

  listTransactions(userId: ID, month?: string, type?: TransactionType): Transaction[] {
    return this.transactions.filter(
      (tx) =>
        tx.userId === userId &&
        (!month || isInMonth(tx.date, month)) &&
        (!type || tx.type === type)
    );
  }

  updateTransaction(userId: ID, id: ID, patch: Partial<CreateTransactionInput>): Transaction | undefined {
    const tx = this.transactions.find((entry) => entry.userId === userId && entry.id === id);
    if (!tx) {
      return undefined;
    }

    if (patch.grossAmount !== undefined || patch.vatRate !== undefined) {
      const grossAmount = patch.grossAmount ?? tx.grossAmount;
      const vatRate = patch.vatRate ?? tx.vatRate;
      const vatAmount = roundCurrency(grossAmount - grossAmount / (1 + vatRate));
      const netAmount = roundCurrency(grossAmount - vatAmount);

      tx.grossAmount = roundCurrency(grossAmount);
      tx.vatRate = vatRate;
      tx.vatAmount = vatAmount;
      tx.netAmount = netAmount;
    }

    Object.assign(tx, patch, { updatedAt: nowIso() });
    this.createAuditLog(userId, "transaction.updated", "transaction", id, patch as Record<string, unknown>);
    return tx;
  }

  deleteTransaction(userId: ID, id: ID): boolean {
    const index = this.transactions.findIndex((entry) => entry.userId === userId && entry.id === id);
    if (index === -1) {
      return false;
    }
    this.transactions.splice(index, 1);
    this.createAuditLog(userId, "transaction.deleted", "transaction", id);
    return true;
  }

  createDocument(userId: ID, payload: Omit<Document, "id" | "userId" | "uploadedAt" | "status">): Document {
    const doc: Document = {
      id: randomUUID(),
      userId,
      ...payload,
      uploadedAt: nowIso(),
      status: "uploaded"
    };
    this.documents.push(doc);
    this.createAuditLog(userId, "document.created", "document", doc.id, payload as unknown as Record<string, unknown>);
    return doc;
  }

  listDocuments(userId: ID, month?: string, kind?: DocumentKind, status?: DocumentStatus): Document[] {
    return this.documents.filter(
      (doc) =>
        doc.userId === userId &&
        (!month || isInMonth(doc.uploadedAt, month)) &&
        (!kind || doc.kind === kind) &&
        (!status || doc.status === status)
    );
  }

  findDocument(userId: ID, id: ID): Document | undefined {
    return this.documents.find((entry) => entry.userId === userId && entry.id === id);
  }

  updateDocumentStatus(userId: ID, id: ID, status: DocumentStatus): Document | undefined {
    const doc = this.findDocument(userId, id);
    if (!doc) {
      return undefined;
    }
    doc.status = status;
    return doc;
  }

  deleteDocument(userId: ID, id: ID): boolean {
    const index = this.documents.findIndex((entry) => entry.userId === userId && entry.id === id);
    if (index === -1) {
      return false;
    }
    this.documents.splice(index, 1);
    this.ocrExtractions = this.ocrExtractions.filter((entry) => entry.documentId !== id);
    this.createAuditLog(userId, "document.deleted", "document", id);
    return true;
  }

  createOcrBatch(userId: ID, documentIds: ID[]): OcrBatch {
    const batch: OcrBatch = {
      id: randomUUID(),
      userId,
      documentIds,
      status: "queued",
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    this.ocrBatches.push(batch);
    return batch;
  }

  findOcrBatch(userId: ID, id: ID): OcrBatch | undefined {
    return this.ocrBatches.find((entry) => entry.userId === userId && entry.id === id);
  }

  updateBatchStatus(userId: ID, batchId: ID, status: OcrBatch["status"]): OcrBatch | undefined {
    const batch = this.findOcrBatch(userId, batchId);
    if (!batch) {
      return undefined;
    }
    batch.status = status;
    batch.updatedAt = nowIso();
    return batch;
  }

  upsertOcrExtraction(
    userId: ID,
    documentId: ID,
    patch: Omit<OcrExtraction, "id" | "userId" | "documentId" | "createdAt" | "updatedAt"> &
      Partial<Pick<OcrExtraction, "vendor" | "invoiceNumber" | "invoiceDate" | "grossAmount" | "netAmount" | "vatAmount">>
  ): OcrExtraction {
    const existing = this.ocrExtractions.find((entry) => entry.userId === userId && entry.documentId === documentId);

    if (existing) {
      Object.assign(existing, patch, { updatedAt: nowIso() });
      return existing;
    }

    const entry: OcrExtraction = {
      id: randomUUID(),
      userId,
      documentId,
      ...patch,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };

    this.ocrExtractions.push(entry);
    return entry;
  }

  listOcrExtractionsByBatch(userId: ID, batchId: ID): OcrExtraction[] {
    const batch = this.findOcrBatch(userId, batchId);
    if (!batch) {
      return [];
    }
    const set = new Set(batch.documentIds);
    return this.ocrExtractions.filter((entry) => entry.userId === userId && set.has(entry.documentId));
  }

  getMonthlySummary(userId: ID, month: string): MonthlySummary {
    const txs = this.listTransactions(userId, month, undefined);
    const incomeGross = sum(txs.filter((entry) => entry.type === "income").map((entry) => entry.grossAmount));
    const expenseGross = sum(txs.filter((entry) => entry.type === "expense").map((entry) => entry.grossAmount));
    const vatCollected = sum(
      txs.filter((entry) => entry.type === "income" && entry.status === "booked").map((entry) => entry.vatAmount)
    );
    const inputVat = sum(
      txs.filter((entry) => entry.type === "expense" && entry.status === "booked").map((entry) => entry.vatAmount)
    );

    return {
      month,
      incomeGross: roundCurrency(incomeGross),
      expenseGross: roundCurrency(expenseGross),
      vatCollected: roundCurrency(vatCollected),
      inputVat: roundCurrency(inputVat),
      balance: roundCurrency(incomeGross - expenseGross)
    };
  }

  getWeeklySummary(userId: ID, from: string, to: string): WeeklySummary[] {
    const txs = this.listTransactions(userId);
    return createWeeklySummary(txs, from, to);
  }

  exportData(userId: ID, month: string): DataExportBundle {
    const txs = this.listTransactions(userId, month);
    const trips = this.listTrips(userId, month);
    const customers = this.listCustomers(userId);
    const monthly = this.getMonthlySummary(userId, month);

    const customerMap = new Map(customers.map((entry) => [entry.id, entry]));

    const transactionsCsv = toCsv(
      [
        "booking_date",
        "type",
        "customer_name",
        "category",
        "purpose",
        "gross_amount",
        "net_amount",
        "vat_rate",
        "vat_amount",
        "document_ref",
        "invoice_number",
        "source"
      ],
      txs.map((entry) => [
        entry.date,
        entry.type,
        customerMap.get(entry.customerId ?? "")?.name ?? "",
        entry.category,
        entry.purpose,
        entry.grossAmount.toFixed(2),
        entry.netAmount.toFixed(2),
        entry.vatRate.toFixed(2),
        entry.vatAmount.toFixed(2),
        entry.documentId ?? "",
        entry.invoiceNumber ?? "",
        entry.source
      ])
    );

    const tripsCsv = toCsv(
      ["date", "kilometers", "customer_name", "purpose", "notes"],
      trips.map((entry) => [
        entry.date,
        entry.kilometers.toFixed(2),
        customerMap.get(entry.customerId)?.name ?? "",
        entry.purpose,
        entry.notes ?? ""
      ])
    );

    const customersCsv = toCsv(
      ["name", "first_name", "last_name", "email", "phone", "address", "postal_code", "city", "tax_id"],
      customers.map((entry) => [
        entry.name,
        entry.firstName ?? "",
        entry.lastName ?? "",
        entry.email ?? "",
        entry.phone ?? "",
        entry.address ?? "",
        entry.postalCode ?? "",
        entry.city ?? "",
        entry.taxId ?? ""
      ])
    );

    const vatSummaryCsv = toCsv(
      ["month", "vat_collected", "input_vat", "difference"],
      [[monthly.month, monthly.vatCollected.toFixed(2), monthly.inputVat.toFixed(2), (monthly.vatCollected - monthly.inputVat).toFixed(2)]]
    );

    return {
      transactionsCsv,
      tripsCsv,
      customersCsv,
      vatSummaryCsv
    };
  }

  createAuditLog(
    userId: ID,
    action: string,
    entityType: string,
    entityId: ID,
    payload?: Record<string, unknown>
  ): AuditLog {
    const log: AuditLog = {
      id: randomUUID(),
      userId,
      action,
      entityType,
      entityId,
      payload,
      createdAt: nowIso()
    };
    this.auditLogs.push(log);
    return log;
  }

  listAuditLogs(userId: ID): AuditLog[] {
    return this.auditLogs.filter((entry) => entry.userId === userId);
  }
}

export const store = new MemoryStore();

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function sum(values: number[]): number {
  return values.reduce((acc, value) => acc + value, 0);
}
