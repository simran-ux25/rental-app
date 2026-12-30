import { collectDefaultMetrics, register } from "prom-client";
import express from "express";
import dotenv from "dotenv";
import searchRoutes from "./routes/search.routes.js";

collectDefaultMetrics();

dotenv.config();

const app = express();
app.get("/metrics", async (_req, res) => {
  res.set("Content-Type", register.contentType);
  res.end(await register.metrics());
});

app.use(express.json());

app.use("/api/search", searchRoutes);

app.get("/health", (req, res) => {
  res.status(200).json({ ok: true });
});

const PORT = process.env.PORT || 5002;

app.listen(PORT, () => {
  console.log(`Search Service running on port ${PORT}`);
});
