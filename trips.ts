import { Router } from "express";

import type { AuthRequest } from "../middleware/auth.js";
import { tripSchema } from "../utils/schemas.js";
import { store } from "../services/store.js";
import { monthFromDate } from "../utils/dates.js";

export const tripsRouter = Router();

tripsRouter.get("/", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const month = typeof req.query.month === "string" ? req.query.month : monthFromDate(new Date().toISOString());
  const entries = store.listTrips(userId, month);
  const totalKilometers = entries.reduce((acc, entry) => acc + entry.kilometers, 0);
  res.json({ data: entries, totalKilometers });
});

tripsRouter.post("/", (req: AuthRequest, res) => {
  try {
    const payload = tripSchema.parse({
      ...req.body,
      kilometers: Number(req.body.kilometers)
    });
    const userId = req.auth!.userId;

    const customerExists = store.listCustomers(userId).some((entry) => entry.id === payload.customerId);
    if (!customerExists) {
      res.status(400).json({ error: "customerId does not exist" });
      return;
    }

    const trip = store.createTrip(userId, payload);
    res.status(201).json(trip);
  } catch (error) {
    res.status(400).json({ error: "Invalid trip payload", details: error });
  }
});

tripsRouter.patch("/:id", (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const tripId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const payload = tripSchema.partial().parse({
      ...req.body,
      kilometers: req.body.kilometers !== undefined ? Number(req.body.kilometers) : undefined
    });

    const updated = store.updateTrip(userId, tripId, payload);
    if (!updated) {
      res.status(404).json({ error: "Trip not found" });
      return;
    }

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: "Invalid trip payload", details: error });
  }
});

tripsRouter.delete("/:id", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const tripId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const ok = store.deleteTrip(userId, tripId);
  if (!ok) {
    res.status(404).json({ error: "Trip not found" });
    return;
  }
  res.status(204).send();
});
