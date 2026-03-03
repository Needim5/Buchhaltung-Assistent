import { describe, expect, it } from "vitest";

import { aggregateMonthly, calculateVatFromGross } from "./finance";

describe("finance utils", () => {
  it("calculates vat and net from gross", () => {
    const result = calculateVatFromGross(119, 0.19);
    expect(result.netAmount).toBe(100);
    expect(result.vatAmount).toBe(19);
  });

  it("aggregates monthly totals", () => {
    const summary = aggregateMonthly([
      { type: "income", grossAmount: 1000 },
      { type: "expense", grossAmount: 200 },
      { type: "income", grossAmount: 50 }
    ]);

    expect(summary.incomeGross).toBe(1050);
    expect(summary.expenseGross).toBe(200);
    expect(summary.balance).toBe(850);
  });
});
