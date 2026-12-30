import http from "http";
import { createApp } from "./app";
import { ENV } from "./config/env";
import { SERVICE_REGISTRY } from "./config/services";
import { createServiceProxy } from "./proxy/proxyFactory";
import { logger } from "./utils/logger";

async function bootstrap(): Promise<void> {
  const app = createApp();
  const server = http.createServer(app);

  // ─── WebSocket upgrade support ────────────────────────────────────────────
  // For services that declare websocket: true, attach upgrade listener
  // so that WS connections are forwarded through the same proxy.
  const wsServices = SERVICE_REGISTRY.filter((s) => s.websocket === true);

  for (const service of wsServices) {
    const proxy = createServiceProxy(service);

    server.on("upgrade", (req, socket, head) => {
      if (req.url?.startsWith(service.pathPrefix)) {
        logger.info("WebSocket upgrade", {
          service: service.name,
          url: req.url,
          target: service.target,
        });

        // http-proxy-middleware exposes upgrade handler
        if (typeof (proxy as unknown as { upgrade: Function }).upgrade === "function") {
          (proxy as unknown as { upgrade: Function }).upgrade(req, socket, head);
        }
      }
    });

    logger.info("WebSocket proxy registered", {
      service: service.name,
      prefix: service.pathPrefix,
    });
  }

  // ─── Start HTTP server ────────────────────────────────────────────────────
  server.listen(ENV.GATEWAY_PORT, () => {
    logger.info("API Gateway started", {
      port: ENV.GATEWAY_PORT,
      environment: ENV.NODE_ENV,
      services: SERVICE_REGISTRY.length,
      wsEnabled: wsServices.map((s) => s.name),
    });

    logger.info("Registered routes", {
      routes: SERVICE_REGISTRY.map(
        (s) => `${s.pathPrefix} → ${s.target} [${s.name}]`
      ),
    });
  });

  // ─── Graceful shutdown ────────────────────────────────────────────────────
  const shutdown = (signal: string): void => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
      logger.info("HTTP server closed.");
      process.exit(0);
    });

    // Force exit after 10s
    setTimeout(() => {
      logger.error("Forced shutdown after timeout.");
      process.exit(1);
    }, 10_000);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  process.on("uncaughtException", (err) => {
    logger.error("Uncaught exception", { error: err.message, stack: err.stack });
    process.exit(1);
  });

  process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled rejection", { reason: String(reason) });
    process.exit(1);
  });
}

bootstrap();