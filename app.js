import cors from "cors";
import express from "express";
import multer from "multer";
import { authRouter } from "./routes/auth.js";
import { customersRouter } from "./routes/customers.js";
import { documentsRouter } from "./routes/documents.js";
import { exportsRouter } from "./routes/exports.js";
import { reportsRouter } from "./routes/reports.js";
import { transactionsRouter } from "./routes/transactions.js";
import { tripsRouter } from "./routes/trips.js";
import { requireAuth } from "./middleware/auth.js";
import { store } from "./services/store.js";
export function createApp() {
    const app = express();
    app.use(cors({
        origin: true,
        credentials: false
    }));
    app.use(express.json({ limit: "10mb" }));
    app.get("/health", (_req, res) => {
        res.json({ status: "ok" });
    });
    app.use("/auth", authRouter);
    app.use(requireAuth);
    app.use("/customers", customersRouter);
    app.use("/trips", tripsRouter);
    app.use("/transactions", transactionsRouter);
    app.use("/documents", documentsRouter);
    app.use("/reports", reportsRouter);
    app.use("/exports", exportsRouter);
    app.get("/dashboard", (req, res) => {
        const userId = req.auth.userId;
        const month = new Date().toISOString().slice(0, 7);
        const summary = store.getMonthlySummary(userId, month);
        const trips = store.listTrips(userId, month);
        res.json({
            month,
            summary,
            totalKilometers: trips.reduce((acc, trip) => acc + trip.kilometers, 0)
        });
    });
    app.get("/privacy/export", (req, res) => {
        const userId = req.auth.userId;
        res.json({
            user: store.findUserById(userId),
            customers: store.listCustomers(userId),
            trips: store.listTrips(userId),
            transactions: store.listTransactions(userId),
            documents: store.listDocuments(userId),
            auditLogs: store.listAuditLogs(userId)
        });
    });
    app.delete("/privacy/delete-account", (req, res) => {
        // V1: Marked as TODO for real deletion workflow and retention policy.
        res.status(501).json({ error: "Not implemented in V1" });
    });
    app.use((error, _req, res, _next) => {
        if (error instanceof multer.MulterError) {
            res.status(400).json({ error: error.message });
            return;
        }
        res.status(500).json({ error: "Unexpected server error", details: error });
    });
    return app;
}
