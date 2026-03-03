import { Router } from "express";
import dayjs from "dayjs";

import type { AuthRequest } from "../middleware/auth.js";
import { store } from "../services/store.js";

export const reportsRouter = Router();

reportsRouter.get("/monthly", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const year = typeof req.query.year === "string" ? req.query.year : dayjs().format("YYYY");

  const months = Array.from({ length: 12 }, (_entry, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
  const summary = months.map((month) => store.getMonthlySummary(userId, month));

  res.json(summary);
});

reportsRouter.get("/weekly", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const from = typeof req.query.from === "string" ? req.query.from : dayjs().startOf("month").format("YYYY-MM-DD");
  const to = typeof req.query.to === "string" ? req.query.to : dayjs().endOf("month").format("YYYY-MM-DD");

  res.json(store.getWeeklySummary(userId, from, to));
});
