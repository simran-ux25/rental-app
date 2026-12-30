import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";

export interface GatewayError extends Error {
  status?: number;
  code?: string;
}

/**
 * Global Express error handler.
 * Catches anything passed to next(err).
 */
export function errorHandler(
  err: GatewayError,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const status = err.status ?? 500;

  logger.error("Unhandled gateway error", {
    method: req.method,
    path: req.path,
    status,
    error: err.message,
    code: err.code,
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
  });

  res.status(status).json({
    error: status === 500 ? "Internal Gateway Error" : err.message,
    path: req.path,
    timestamp: new Date().toISOString(),
  });
}

/**
 * 404 handler — catches requests that didn't match any route.
 */
export function notFoundHandler(req: Request, res: Response): void {
  logger.warn("Route not found", {
    method: req.method,
    path: req.path,
    ip: req.ip,
  });

  res.status(404).json({
    error: "Not Found",
    message: `No service registered for path: ${req.path}`,
    timestamp: new Date().toISOString(),
  });
}