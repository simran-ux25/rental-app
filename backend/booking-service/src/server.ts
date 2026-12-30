import { collectDefaultMetrics, register } from "prom-client";
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import routes from "./router/routes";
import ownerroutes from "./router/ownerroutes"
import { connectRedis } from "./config/redis";
import { startExpirationWorker } from "./workers/expiration.worker";
import { producer } from "./config/kafka";

collectDefaultMetrics();

const app = express();
app.get("/metrics", async (_req, res) => {
  res.set("Content-Type", register.contentType);
  res.end(await register.metrics());
});

// Middleware
app.use(express.json());
app.get("/health", (_req, res) => { res.json({ status: "ok" }); });

// ✅ Prefix all routes with /api
app.use("/api/bookings", routes);
app.use("/api/owner", ownerroutes); 
async function start() {
  try {
    await connectRedis();
    console.log("✅ Redis connected");

    startExpirationWorker();
    console.log("⏳ Expiration worker started");

    await producer.connect();
    console.log("✅ Kafka producer connected");

    const PORT = process.env.PORT || 5003;

    app.listen(PORT, () => {
      console.log(`🚀 Booking service running on port ${PORT}`);
    });

  } catch (error) {
    console.error("❌ Failed to start booking service:", error);
    process.exit(1);
  }
}

start();
