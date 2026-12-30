//gateway-svc/src/config/env.ts
import dotenv from "dotenv";

dotenv.config();

function requireEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const ENV = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  GATEWAY_PORT: parseInt(process.env.GATEWAY_PORT ?? "8080", 10),
  WEBSOCKET_PORT: parseInt(process.env.WEBSOCKET_PORT ?? "4001", 10),

  services: {
    user: requireEnv("USER_SERVICE_URL", "http://localhost:5000"),
    vehicleInventory: requireEnv(
      "VEHICLE_INVENTORY_SERVICE_URL",
      "http://localhost:5001"
    ),
    search: requireEnv("SEARCH_SERVICE_URL", "http://localhost:5002"),
    booking: requireEnv("BOOKING_SERVICE_URL", "http://localhost:5003"),
    operator: requireEnv("OPERATOR_SERVICE_URL", "http://localhost:5004"),
    location: requireEnv("LOCATION_SERVICE_URL", "http://localhost:5007"),
    analytics: requireEnv("ANALYTICS_SERVICE_URL", "http://localhost:5005"),
    notification: requireEnv(
      "NOTIFICATION_SERVICE_URL",
      "http://localhost:5006"
    ),
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS ?? "60000", 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS ?? "100", 10),
  },
} as const;