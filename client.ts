import type {
  Customer,
  DocumentEntry,
  MonthlySummary,
  OcrExtraction,
  Transaction,
  Trip,
  UserSession,
  WeeklySummary
} from "./types";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export class ApiClient {
  private token?: string;

  constructor(token?: string) {
    this.token = token;
  }

  setToken(token?: string) {
    this.token = token;
  }

  async register(email: string, password: string): Promise<UserSession> {
    return this.request<UserSession>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
  }

  async login(email: string, password: string): Promise<UserSession> {
    return this.request<UserSession>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
  }

  logout(): Promise<void> {
    return this.request<void>("/auth/logout", { method: "POST" });
  }

  listCustomers(): Promise<Customer[]> {
    return this.request<Customer[]>("/customers");
  }

  createCustomer(payload: Partial<Customer> & Pick<Customer, "name">): Promise<Customer> {
    return this.request<Customer>("/customers", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  updateCustomer(customerId: string, payload: Partial<Customer>): Promise<Customer> {
    return this.request<Customer>(`/customers/${customerId}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  }

  deleteCustomer(customerId: string): Promise<void> {
    return this.request<void>(`/customers/${customerId}`, {
      method: "DELETE"
    });
  }

  async listTrips(month: string): Promise<{ data: Trip[]; totalKilometers: number }> {
    return this.request<{ data: Trip[]; totalKilometers: number }>(`/trips?month=${month}`);
  }

  createTrip(payload: Omit<Trip, "id">): Promise<Trip> {
    return this.request<Trip>("/trips", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  listTransactions(month: string): Promise<Transaction[]> {
    return this.request<Transaction[]>(`/transactions?month=${month}`);
  }

  createTransaction(payload: {
    type: "income" | "expense";
    date: string;
    grossAmount: number;
    vatRate: number;
    category: string;
    purpose: string;
    customerId?: string;
    invoiceNumber?: string;
    source?: "received" | "sent" | "manual";
    status?: "booked" | "draft";
  }): Promise<Transaction> {
    return this.request<Transaction>("/transactions", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  listDocuments(filters: { month?: string; kind?: string; status?: string } = {}): Promise<DocumentEntry[]> {
    const params = new URLSearchParams();
    if (filters.month) params.set("month", filters.month);
    if (filters.kind) params.set("kind", filters.kind);
    if (filters.status) params.set("status", filters.status);

    const qs = params.toString();
    return this.request<DocumentEntry[]>(`/documents${qs ? `?${qs}` : ""}`);
  }

  async uploadDocuments(kind: "received_invoice" | "sent_invoice" | "other", files: File[]): Promise<{ batchId: string }> {
    const formData = new FormData();
    formData.append("kind", kind);
    files.forEach((file) => formData.append("files", file));

    return this.request<{ batchId: string }>("/documents/batch-upload", {
      method: "POST",
      body: formData
    });
  }

  triggerOcr(documentId: string): Promise<{ batchId: string; documentId: string }> {
    return this.request<{ batchId: string; documentId: string }>(`/documents/${documentId}/ocr`, {
      method: "POST"
    });
  }

  getOcrBatch(batchId: string): Promise<{ batch: { status: string }; extractions: OcrExtraction[] }> {
    return this.request<{ batch: { status: string }; extractions: OcrExtraction[] }>(`/documents/ocr-batch/${batchId}`);
  }

  confirmOcrBatch(
    batchId: string,
    items: Array<{
      documentId: string;
      type?: "income" | "expense";
      vendor?: string;
      invoiceNumber?: string;
      invoiceDate?: string;
      grossAmount: number;
      netAmount: number;
      vatAmount: number;
      category: string;
      purpose: string;
    }>
  ): Promise<{ booked: number }> {
    return this.request<{ booked: number }>(`/documents/ocr-batch/${batchId}/confirm`, {
      method: "POST",
      body: JSON.stringify({ items })
    });
  }

  monthlyReport(year: string): Promise<MonthlySummary[]> {
    return this.request<MonthlySummary[]>(`/reports/monthly?year=${year}`);
  }

  weeklyReport(from: string, to: string): Promise<WeeklySummary[]> {
    return this.request<WeeklySummary[]>(`/reports/weekly?from=${from}&to=${to}`);
  }

  dashboard(): Promise<{ month: string; summary: MonthlySummary; totalKilometers: number }> {
    return this.request<{ month: string; summary: MonthlySummary; totalKilometers: number }>("/dashboard");
  }

  async exportCsv(month: string): Promise<Blob> {
    const response = await this.requestRaw(`/exports/tax-csv?month=${month}`, { method: "POST" });
    if (!response.ok) {
      throw new Error("CSV export failed");
    }
    return response.blob();
  }

  async exportZip(month: string): Promise<Blob> {
    const response = await this.requestRaw(`/exports/tax-zip?month=${month}`, { method: "POST" });
    if (!response.ok) {
      throw new Error("ZIP export failed");
    }
    return response.blob();
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await this.requestRaw(path, options);
    if (response.status === 204) {
      return undefined as T;
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error ?? "API request failed");
    }

    return data as T;
  }

  private async requestRaw(path: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers);

    if (!(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }

    if (this.token) {
      headers.set("Authorization", `Bearer ${this.token}`);
    }

    return fetch(`${API_URL}${path}`, {
      ...options,
      headers
    });
  }
}

export const api = new ApiClient();
