import { Router } from "express";

import type { AuthRequest } from "../middleware/auth.js";
import { customerSchema } from "../utils/schemas.js";
import { store } from "../services/store.js";
import { validateBody } from "../utils/http.js";

export const customersRouter = Router();

customersRouter.get("/", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  res.json(store.listCustomers(userId));
});

customersRouter.post("/", (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const payload = validateBody(customerSchema, req.body);
    const customer = store.createCustomer(userId, payload);
    res.status(201).json(customer);
  } catch (error) {
    res.status(400).json({ error: "Invalid customer payload", details: error });
  }
});

customersRouter.patch("/:id", (req: AuthRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const customerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const payload = customerSchema.partial().parse(req.body);
    const updated = store.updateCustomer(userId, customerId, payload);
    if (!updated) {
      res.status(404).json({ error: "Customer not found" });
      return;
    }
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: "Invalid customer payload", details: error });
  }
});

customersRouter.delete("/:id", (req: AuthRequest, res) => {
  const userId = req.auth!.userId;
  const customerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const ok = store.deleteCustomer(userId, customerId);
  if (!ok) {
    res.status(404).json({ error: "Customer not found" });
    return;
  }
  res.status(204).send();
});
