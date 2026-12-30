import { collectDefaultMetrics, register } from "prom-client";
import express, { Application } from "express";
import { requestLogger } from "./middleware/requestLogger";
import { globalRateLimiter } from "./middleware/rateLimiter";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import healthRouter from "./routes/health";
import { registerRoutes } from "./routes/index";

collectDefaultMetrics();

export function createApp(): Application {
  const app = express();
  app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  });

  app.set("trust proxy", 1);

  // Logging
  app.use(requestLogger);

  // Health checks (never proxied)
  app.use(healthRouter);

  // Global rate limiting
  app.use(globalRateLimiter);

  // Proxy routes — mounted directly on app to preserve full path
  registerRoutes(app);

  // 404 for anything not matched by a proxy
  app.use(notFoundHandler);

  // Global error handler
  app.use(errorHandler);

  return app;
}
