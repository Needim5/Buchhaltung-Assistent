import { Router } from "express";
import multer from "multer";
import { mkdirSync } from "node:fs";
import path from "node:path";

import type { AuthRequest } from "../middleware/auth.js";
import { createBatchAndTrigger, createSingleDocumentBatch } from "../services/ocr.js";
import { store } from "../services/store.js";
import { documentMetaSchema, ocrConfirmSchema } from "../utils/schemas.js";

const uploadDir = path.resolve(process.cwd(), "apps/api/uploads");
mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
      cb(null, `${Date.now()}-${safe}`);
    }
  })
});

export const documentsRouter = Router();

documentsRouter.get("/", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const month = typeof req.query.month === "string" ? req.query.month : undefined;
  const kind =
    req.query.kind === "received_invoice" || req.query.kind === "sent_invoice" || req.query.kind === "other"
      ? req.query.kind
      : undefined;
  const status =
    req.query.status === "uploaded" ||
    req.query.status === "ocr_running" ||
    req.query.status === "needs_review" ||
    req.query.status === "booked"
      ? req.query.status
      : undefined;

  res.json(store.listDocuments(userId, month, kind, status));
});

documentsRouter.post("/", upload.single("file"), (req: AuthRequest, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "file is required" });
      return;
    }

    const userId = req.auth!.userId;
    const meta = documentMetaSchema.parse({ kind: req.body.kind });

    const doc = store.createDocument(userId, {
      kind: meta.kind,
      fileName: req.file.originalname,
      mimeType: req.file.mimetype,
      storagePath: req.file.path
    });

    res.status(201).json(doc);
  } catch (error) {
    res.status(400).json({ error: "Invalid document payload", details: error });
  }
});

documentsRouter.post("/batch-upload", upload.array("files", 30), (req: AuthRequest, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    if (!files || files.length === 0) {
      res.status(400).json({ error: "At least one file is required" });
      return;
    }
    if (files.length > 30) {
      res.status(400).json({ error: "Maximum 30 files per batch" });
      return;
    }

    const userId = req.auth!.userId;
    const kind = req.body.kind === "sent_invoice" || req.body.kind === "other" ? req.body.kind : "received_invoice";

    const docs = files.map((file) =>
      store.createDocument(userId, {
        kind,
        fileName: file.originalname,
        mimeType: file.mimetype,
        storagePath: file.path
      })
    );

    const batchId = createBatchAndTrigger(
      userId,
      docs.map((entry) => entry.id)
    );

    for (const doc of docs) {
      doc.batchId = batchId;
    }

    res.status(201).json({ batchId, count: docs.length, documents: docs });
  } catch (error) {
    res.status(400).json({ error: "Invalid batch upload", details: error });
  }
});

documentsRouter.post("/:id/ocr", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const documentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const doc = store.findDocument(userId, documentId);
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const batchId = createSingleDocumentBatch(userId, doc.id);
  doc.batchId = batchId;
  res.json({ batchId, documentId: doc.id });
});

documentsRouter.get("/ocr-batch/:batchId", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const batchId = Array.isArray(req.params.batchId) ? req.params.batchId[0] : req.params.batchId;
  const batch = store.findOcrBatch(userId, batchId);
  if (!batch) {
    res.status(404).json({ error: "Batch not found" });
    return;
  }

  res.json({
    batch,
    extractions: store.listOcrExtractionsByBatch(userId, batch.id)
  });
});

documentsRouter.post("/ocr-batch/:batchId/confirm", (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const batchId = Array.isArray(req.params.batchId) ? req.params.batchId[0] : req.params.batchId;
    const batch = store.findOcrBatch(userId, batchId);
    if (!batch) {
      res.status(404).json({ error: "Batch not found" });
      return;
    }

    const payload = ocrConfirmSchema.parse({
      items: (req.body.items ?? []).map((entry: Record<string, unknown>) => ({
        ...entry,
        grossAmount: Number(entry.grossAmount),
        netAmount: Number(entry.netAmount),
        vatAmount: Number(entry.vatAmount)
      }))
    });

    const createdTransactions = payload.items.map((item) => {
      const doc = store.findDocument(userId, item.documentId);
      store.upsertOcrExtraction(userId, item.documentId, {
        vendor: item.vendor,
        invoiceNumber: item.invoiceNumber,
        invoiceDate: item.invoiceDate,
        grossAmount: item.grossAmount,
        netAmount: item.netAmount,
        vatAmount: item.vatAmount,
        confidence: 1,
        needsReview: false
      });

      return store.createTransaction({
        userId,
        type: item.type,
        date: item.invoiceDate ?? new Date().toISOString().slice(0, 10),
        grossAmount: item.grossAmount,
        vatRate: item.netAmount > 0 ? Number((item.vatAmount / item.netAmount).toFixed(4)) : 0,
        category: item.category,
        purpose: item.purpose,
        documentId: item.documentId,
        invoiceNumber: item.invoiceNumber,
        source:
          doc?.kind === "sent_invoice" || item.type === "income"
            ? "sent"
            : doc?.kind === "received_invoice"
              ? "received"
              : "manual",
        status: "booked"
      });
    });

    store.updateBatchStatus(userId, batch.id, "ready");

    res.json({
      batchId: batch.id,
      booked: createdTransactions.length,
      transactions: createdTransactions
    });
  } catch (error) {
    res.status(400).json({ error: "Invalid OCR confirmation payload", details: error });
  }
});

documentsRouter.patch("/:id", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const documentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const doc = store.findDocument(userId, documentId);
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const kind =
    req.body.kind === "received_invoice" || req.body.kind === "sent_invoice" || req.body.kind === "other"
      ? req.body.kind
      : undefined;
  const status =
    req.body.status === "uploaded" ||
    req.body.status === "ocr_running" ||
    req.body.status === "needs_review" ||
    req.body.status === "booked"
      ? req.body.status
      : undefined;

  if (!kind && !status) {
    res.status(400).json({ error: "No valid patch fields provided" });
    return;
  }

  if (kind) {
    doc.kind = kind;
  }
  if (status) {
    doc.status = status;
  }

  res.json(doc);
});

documentsRouter.delete("/:id", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const documentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const ok = store.deleteDocument(userId, documentId);
  if (!ok) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  res.status(204).send();
});
