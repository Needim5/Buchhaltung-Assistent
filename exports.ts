import { Router } from "express";
import dayjs from "dayjs";

import type { AuthRequest } from "../middleware/auth.js";
import { buildTaxZip } from "../services/export.js";
import { store } from "../services/store.js";

export const exportsRouter = Router();

exportsRouter.post("/tax-csv", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const month = typeof req.query.month === "string" ? req.query.month : dayjs().format("YYYY-MM");

  const bundle = store.exportData(userId, month);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename=transactions_${month}.csv`);
  res.send(bundle.transactionsCsv);
});

exportsRouter.post("/tax-zip", async (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const month = typeof req.query.month === "string" ? req.query.month : dayjs().format("YYYY-MM");

  const zip = await buildTaxZip(userId, month);
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename=tax_export_${month}.zip`);
  res.send(zip);
});
