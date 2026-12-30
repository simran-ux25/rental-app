import { createProxyMiddleware } from "http-proxy-middleware";
import type { Request, Response } from "express";
import type { ServiceConfig } from "../config/services";
import { logger } from "../utils/logger";

type ProxyMiddleware = ReturnType<typeof createProxyMiddleware>;

export function createServiceProxy(service: ServiceConfig): ProxyMiddleware {
  return createProxyMiddleware({
    // pathFilter restricts this proxy to only its own prefix.
    // The full path is preserved — nothing is stripped.
    // POST /api/users/register → upstream receives POST /api/users/register ✓
    pathFilter: service.pathPrefix,

    target: service.target,
    changeOrigin: true,
    
    on: {
      proxyReq: (proxyReq, req) => {
        const httpReq = req as Request;

        (httpReq as Request & { proxyTarget: string }).proxyTarget =
          service.target;

        proxyReq.setHeader("X-Gateway-Service", service.name);
        proxyReq.setHeader("X-Forwarded-By", "vehicle-rental-gateway");

        const clientIp =
          (httpReq.headers["x-forwarded-for"] as string) ??
          httpReq.socket.remoteAddress ??
          "";
        proxyReq.setHeader("X-Forwarded-For", clientIp);

        console.log("\n========== GATEWAY PROXY DEBUG ==========");
        console.log(`SERVICE      : ${service.name}`);
        console.log(`TARGET       : ${service.target}`);
        console.log(`METHOD       : ${proxyReq.method}`);
        console.log(`ORIGINAL URL : ${httpReq.originalUrl}`);
        console.log(`UPSTREAM PATH: ${proxyReq.path}`);
        console.log(`FULL URL     : ${service.target}${proxyReq.path}`);
        console.log("=========================================\n");
      },

      proxyRes: (proxyRes, req) => {
  const res = proxyRes as import("http").IncomingMessage;
  const httpReq = req as Request;

        console.log("\n========== GATEWAY RESPONSE DEBUG ==========");
        console.log(`SERVICE        : ${service.name}`);
        console.log(`UPSTREAM STATUS: ${res.statusCode}`);
        console.log(`PATH           : ${httpReq.originalUrl}`);
        console.log("=============================================\n");

        logger.debug("Upstream response", {
          service: service.name,
          path: httpReq.originalUrl,
          upstreamStatus: res.statusCode,
        });
      },

      error: (err, req, res) => {
        const httpReq = req as Request;
        const httpRes = res as Response;
        const nodeErr = err as NodeJS.ErrnoException;

        console.log("\n========== GATEWAY PROXY ERROR ==========");
        console.log(`SERVICE : ${service.name}`);
        console.log(`TARGET  : ${service.target}`);
        console.log(`PATH    : ${httpReq.originalUrl}`);
        console.log(`CODE    : ${nodeErr.code}`);
        console.log(`MESSAGE : ${err.message}`);
        console.log("=========================================\n");

        logger.error("Proxy error", {
          service: service.name,
          path: httpReq.originalUrl,
          target: service.target,
          code: nodeErr.code,
          message: err.message,
        });

        if (httpRes.headersSent) return;

        if (nodeErr.code === "ECONNREFUSED") {
          httpRes.status(503).json({
            error: "Service Unavailable",
            message: `${service.name} is currently unreachable.`,
            service: service.name,
            timestamp: new Date().toISOString(),
          });
          return;
        }

        if (nodeErr.code === "ECONNRESET" || nodeErr.code === "ETIMEDOUT") {
          httpRes.status(504).json({
            error: "Gateway Timeout",
            message: `${service.name} did not respond in time.`,
            service: service.name,
            timestamp: new Date().toISOString(),
          });
          return;
        }

        httpRes.status(502).json({
          error: "Bad Gateway",
          message: `Proxy error communicating with ${service.name}.`,
          service: service.name,
          timestamp: new Date().toISOString(),
        });
      },
    },
  });
}