import { describe, expect, it, beforeEach } from "vitest";

import { store } from "../services/store.js";

describe("store calculations", () => {
  beforeEach(() => {
    store.reset();
  });

  it("calculates net and vat from gross amount", () => {
    const user = store.createUser("u@example.com", "hash");
    const tx = store.createTransaction({
      userId: user.id,
      type: "expense",
      date: "2026-03-01",
      grossAmount: 119,
      vatRate: 0.19,
      category: "Software",
      purpose: "Abo",
      source: "manual",
      status: "booked"
    });

    expect(tx.netAmount).toBe(100);
    expect(tx.vatAmount).toBe(19);
  });

  it("creates monthly summary with balance and vat fields", () => {
    const user = store.createUser("u2@example.com", "hash");

    store.createTransaction({
      userId: user.id,
      type: "income",
      date: "2026-03-01",
      grossAmount: 1190,
      vatRate: 0.19,
      category: "Projekt",
      purpose: "Filmproduktion",
      source: "sent",
      status: "booked"
    });

    store.createTransaction({
      userId: user.id,
      type: "expense",
      date: "2026-03-03",
      grossAmount: 119,
      vatRate: 0.19,
      category: "Material",
      purpose: "Equipment",
      source: "received",
      status: "booked"
    });

    const summary = store.getMonthlySummary(user.id, "2026-03");

    expect(summary.incomeGross).toBe(1190);
    expect(summary.expenseGross).toBe(119);
    expect(summary.balance).toBe(1071);
    expect(summary.vatCollected).toBe(190);
    expect(summary.inputVat).toBe(19);
  });
});
