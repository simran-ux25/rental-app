import rateLimit from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import Redis from "ioredis";
import { Request, Response, NextFunction } from "express";

// detect test env once
const isTestEnv = process.env.NODE_ENV === "test";

/**
 * Bypass middleware for test env
 */
const bypass = (_req: Request, _res: Response, next: NextFunction) => next();

const redis = isTestEnv
  ? null
  : new Redis({ host: process.env.REDIS_HOST || "localhost", port: Number(process.env.REDIS_PORT) || 6379 });
redis?.on("error", (err) => console.error("[RateLimit] Redis error:", err.message));

// shared counters, so limits hold across gateway replicas
const store = (prefix: string) =>
  new RedisStore({
    prefix,
    sendCommand: (command: string, ...args: string[]) => redis!.call(command, ...args) as Promise<any>,
  });

/**
 * GLOBAL RATE LIMITER
 */
export const globalRateLimiter = isTestEnv
  ? bypass
  : rateLimit({
      store: store("rl:global:"),
      passOnStoreError: true,
      windowMs: 15 * 60 * 1000, // adjust if you already have ENV
      max: 100,
      standardHeaders: true,
      legacyHeaders: false,

      handler: (req: Request, res: Response) => {
        res.status(429).json({
          error: "Too Many Requests",
          message: "Rate limit exceeded. Please try again later.",
        });
      },

    });

/**
 * AUTH RATE LIMITER (login / OTP / register)
 */
export const authRateLimiter = isTestEnv
  ? bypass
  : rateLimit({
      store: store("rl:auth:"),
      passOnStoreError: true,
      windowMs: 15 * 60 * 1000,
      max: 20,
      standardHeaders: true,
      legacyHeaders: false,

      handler: (_req: Request, res: Response) => {
        res.status(429).json({
          error: "Too Many Requests",
          message: "Too many authentication attempts. Try again later.",
        });
      },
    });