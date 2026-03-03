import { describe, expect, it } from "vitest";

import { toCsv } from "../utils/csv.js";

describe("csv serializer", () => {
  it("keeps column order and escapes values", () => {
    const csv = toCsv(["booking_date", "purpose"], [["2026-03-01", "Film, Kunde \"A\""]]);
    expect(csv).toContain("booking_date,purpose");
    expect(csv).toContain("\"Film, Kunde \"\"A\"\"\"");
  });
});
