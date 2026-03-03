export type TransactionType = "income" | "expense";

export interface UserSession {
  token: string;
  user: {
    id: string;
    email: string;
  };
}

export interface Customer {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: string;
  postalCode?: string;
  city?: string;
  taxId?: string;
}

export interface Trip {
  id: string;
  date: string;
  kilometers: number;
  customerId: string;
  purpose: string;
  notes?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  date: string;
  grossAmount: number;
  netAmount: number;
  vatRate: number;
  vatAmount: number;
  category: string;
  purpose: string;
  customerId?: string;
  documentId?: string;
  invoiceNumber?: string;
  source: "received" | "sent" | "manual";
  status: "booked" | "draft";
}

export interface DocumentEntry {
  id: string;
  kind: "received_invoice" | "sent_invoice" | "other";
  fileName: string;
  mimeType: string;
  storagePath: string;
  uploadedAt: string;
  status: "uploaded" | "ocr_running" | "needs_review" | "booked";
  batchId?: string;
}

export interface OcrExtraction {
  id: string;
  documentId: string;
  vendor?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  grossAmount?: number;
  netAmount?: number;
  vatAmount?: number;
  confidence: number;
  needsReview: boolean;
}

export interface MonthlySummary {
  month: string;
  incomeGross: number;
  expenseGross: number;
  vatCollected: number;
  inputVat: number;
  balance: number;
}

export interface WeeklySummary {
  weekStart: string;
  incomeGross: number;
  expenseGross: number;
  balance: number;
}
