import { Router, Request, Response } from "express";
import { SERVICE_REGISTRY } from "../config/services";
import { ENV } from "../config/env";

const router = Router();

/**
 * GET /health
 * Returns gateway status and registered service catalogue.
 * Does NOT ping downstream services — stays stateless.
 */
router.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    gateway: "vehicle-rental-api-gateway",
    version: "1.0.0",
    environment: ENV.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services: SERVICE_REGISTRY.map((s) => ({
      name: s.name,
      prefix: s.pathPrefix,
      target: s.target,
      websocket: s.websocket ?? false,
    })),
  });
});

/**
 * GET /health/ready
 * Kubernetes-style readiness probe — always 200 for stateless gateway.
 */
router.get("/health/ready", (_req: Request, res: Response) => {
  res.status(200).json({ ready: true });
});

export default router;