import { ENV } from "./env";

export interface ServiceConfig {
  name: string;
  target: string;
  pathPrefix: string;
  websocket?: boolean;
  description: string;
}

/**
 * Central registry of all downstream microservices.
 * Order matters — more specific paths should come before broader ones.
 */
export const SERVICE_REGISTRY: ServiceConfig[] = [
  {
    name: "user-service",
    target: ENV.services.user,
    pathPrefix: "/api/users",
    description: "Authentication, registration, user profile management",
  },
  {
    name: "vehicle-inventory-service",
    target: ENV.services.vehicleInventory,
    pathPrefix: "/api/vehicles",
    description: "Vehicle CRUD, fleet management",
  },
  {
    name: "search-service",
    target: ENV.services.search,
    pathPrefix: "/api/search",
    description: "Vehicle search and filtering",
  },
  {
    name: "booking-service",
    target: ENV.services.booking,
    pathPrefix: "/api/bookings",
    description: "Booking creation, management, Redis-backed sessions",
  },

   {
    name: "owner-service",
    target: ENV.services.booking,        // ← same target as booking-service
    pathPrefix: "/api/owner",
    description: "Owner-facing booking views",
  },
  {
    name: "operator-service",
    target: ENV.services.operator,
    pathPrefix: "/api/operators",
    description: "Operator management, image/file uploads",
  },
  {
    name: "location-service",
    target: ENV.services.location,
    pathPrefix: "/api/location",
    websocket: true,
    description: "Real-time vehicle location tracking (HTTP + WebSocket)",
  },
  {
    name: "analytics-service",
    target: ENV.services.analytics,
    pathPrefix: "/api/analytics",
    description: "Total travelled km, usage analytics",
  },
  // notification-service is a Kafka consumer — not exposed via gateway
];