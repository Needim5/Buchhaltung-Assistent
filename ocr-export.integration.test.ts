import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../app.js";
import { store } from "../services/store.js";
import { registerAndLogin } from "./helpers.js";
import type { OcrExtraction } from "../types.js";

describe("ocr and export workflow", () => {
  beforeEach(() => {
    store.reset();
  });

  it("uploads documents, runs OCR, confirms and exports zip", async () => {
    const app = createApp();
    const token = await registerAndLogin(app);

    const uploadRes = await request(app)
      .post("/documents/batch-upload")
      .set("Authorization", `Bearer ${token}`)
      .field("kind", "received_invoice")
      .attach("files", Buffer.from("invoice-119"), "kunde119.pdf")
      .attach("files", Buffer.from("invoice-238"), "kunde238.pdf")
      .expect(201);

    const batchId = uploadRes.body.batchId as string;

    let ready = false;
    let extractions: OcrExtraction[] = [];

    for (let i = 0; i < 10; i += 1) {
      const pollRes = await request(app)
        .get(`/documents/ocr-batch/${batchId}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      if (pollRes.body.batch.status === "ready") {
        ready = true;
        extractions = pollRes.body.extractions;
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    expect(ready).toBe(true);
    expect(extractions.length).toBe(2);

    const confirmItems = extractions.map((entry) => ({
      documentId: entry.documentId,
      vendor: entry.vendor,
      invoiceNumber: entry.invoiceNumber,
      invoiceDate: "2026-03-01",
      grossAmount: entry.grossAmount ?? 119,
      netAmount: entry.netAmount ?? 100,
      vatAmount: entry.vatAmount ?? 19,
      category: "Eingangsrechnung",
      purpose: "Lieferantenrechnung"
    }));

    await request(app)
      .post(`/documents/ocr-batch/${batchId}/confirm`)
      .set("Authorization", `Bearer ${token}`)
      .send({ items: confirmItems })
      .expect(200);

    const zipRes = await request(app)
      .post("/exports/tax-zip?month=2026-03")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(zipRes.headers["content-type"]).toContain("application/zip");
    expect(zipRes.body).toBeDefined();
  });
});
