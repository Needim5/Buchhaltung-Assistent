import { Router } from "express";

import type { AuthRequest } from "../middleware/auth.js";
import { store } from "../services/store.js";
import { monthFromDate } from "../utils/dates.js";
import { transactionPatchSchema, transactionSchema } from "../utils/schemas.js";

export const transactionsRouter = Router();

transactionsRouter.get("/", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const month = typeof req.query.month === "string" ? req.query.month : monthFromDate(new Date().toISOString());
  const type = req.query.type === "income" || req.query.type === "expense" ? req.query.type : undefined;
  res.json(store.listTransactions(userId, month, type));
});

transactionsRouter.post("/", (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const payload = transactionSchema.parse({
      ...req.body,
      grossAmount: Number(req.body.grossAmount),
      vatRate: Number(req.body.vatRate)
    });

    if (payload.grossAmount <= 0) {
      res.status(400).json({ error: "grossAmount must be positive" });
      return;
    }

    const duplicateInvoice =
      payload.invoiceNumber &&
      store
        .listTransactions(userId)
        .some((entry) => entry.invoiceNumber === payload.invoiceNumber && entry.date.slice(0, 4) === payload.date.slice(0, 4));

    const tx = store.createTransaction({ userId, ...payload });
    res.status(201).json({ ...tx, warning: duplicateInvoice ? "Duplicate invoice number in same year" : undefined });
  } catch (error) {
    res.status(400).json({ error: "Invalid transaction payload", details: error });
  }
});

transactionsRouter.patch("/:id", (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const transactionId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const payload = transactionPatchSchema.parse({
      ...req.body,
      grossAmount: req.body.grossAmount !== undefined ? Number(req.body.grossAmount) : undefined,
      vatRate: req.body.vatRate !== undefined ? Number(req.body.vatRate) : undefined
    });

    const updated = store.updateTransaction(userId, transactionId, payload);
    if (!updated) {
      res.status(404).json({ error: "Transaction not found" });
      return;
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: "Invalid transaction payload", details: error });
  }
});

transactionsRouter.delete("/:id", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const transactionId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const ok = store.deleteTransaction(userId, transactionId);
  if (!ok) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }
  res.status(204).send();
});
