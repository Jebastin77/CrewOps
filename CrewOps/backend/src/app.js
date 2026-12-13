import express from "express";
import helmet from "helmet";
import cors from "cors";
import userRoutes from "./routes/userRoutes.js";
import webhookRoutes from "./routes/webhookRoutes.js";
import incidentRoutes from "./routes/incidentRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import demoRoutes from "./routes/demoRoutes.js";
import { notFound } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/error.js";

const app = express();

app.use(helmet());

// Only the configured frontend origin may call the API from a browser.
const allowedOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
app.use(cors({ origin: allowedOrigin, credentials: true }));

// Body size limits prevent oversized-payload abuse.
// Kuma sends full monitor and heartbeat objects; keep the larger limit scoped to this adapter.
app.use("/api/webhooks/uptime-kuma", express.json({ limit: "64kb" }));
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

app.get("/api/health", (req, res) => {
  res.status(200).json({ success: true, message: "CrewOps API is running", data: null });
});

app.use("/api/users", userRoutes);
app.use("/api/webhooks", webhookRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/demo", demoRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
