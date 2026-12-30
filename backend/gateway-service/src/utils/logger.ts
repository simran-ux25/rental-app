import { ENV } from "../config/env";

type LogLevel = "info" | "warn" | "error" | "debug";

function timestamp(): string {
  return new Date().toISOString();
}

function log(level: LogLevel, message: string, meta?: object): void {
  const entry = {
    timestamp: timestamp(),
    level: level.toUpperCase(),
    message,
    ...(meta ?? {}),
  };

  if (level === "error" || level === "warn") {
    console.error(JSON.stringify(entry));
  } else if (level === "debug" && ENV.NODE_ENV !== "development") {
    return; // suppress debug in production
  } else {
    console.log(JSON.stringify(entry));
  }
}

export const logger = {
  info: (message: string, meta?: object) => log("info", message, meta),
  warn: (message: string, meta?: object) => log("warn", message, meta),
  error: (message: string, meta?: object) => log("error", message, meta),
  debug: (message: string, meta?: object) => log("debug", message, meta),
};