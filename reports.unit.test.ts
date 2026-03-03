import { beforeEach, describe, expect, it } from "vitest";

import { store } from "../services/store.js";

describe("report aggregation", () => {
  beforeEach(() => {
    store.reset();
  });

  it("aggregates weekly balance", () => {
    const user = store.createUser("w@example.com", "hash");

    store.createTransaction({
      userId: user.id,
      type: "income",
      date: "2026-03-02",
      grossAmount: 100,
      vatRate: 0.19,
      category: "Projekt",
      purpose: "Dreh",
      source: "manual",
      status: "booked"
    });

    store.createTransaction({
      userId: user.id,
      type: "expense",
      date: "2026-03-03",
      grossAmount: 40,
      vatRate: 0.19,
      category: "Material",
      purpose: "Einkauf",
      source: "manual",
      status: "booked"
    });

    const weekly = store.getWeeklySummary(user.id, "2026-03-01", "2026-03-31");
    expect(weekly).toHaveLength(1);
    expect(weekly[0].balance).toBe(60);
  });
});
