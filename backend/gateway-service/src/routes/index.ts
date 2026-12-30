import { Application } from "express";
import { SERVICE_REGISTRY } from "../config/services";
import { createServiceProxy } from "../proxy/proxyFactory";
import { authRateLimiter } from "../middleware/rateLimiter";
import { logger } from "../utils/logger";

/**
 * Mount proxy routes directly on the Express app (not a sub-router).
 *
 * WHY: router.use("/api/users", proxy) causes Express to strip "/api/users"
 * from the path before the proxy sees it — so upstream gets "/register"
 * instead of "/api/users/register".
 *
 * app.use("/api/users", proxy) has the SAME stripping behaviour.
 *
 * Solution: mount the proxy on "/" and let it match the full path itself.
 * The proxy's pathFilter option restricts which paths it handles.
 */
export function registerRoutes(app: Application): void {
  for (const service of SERVICE_REGISTRY) {
    // Stricter rate limit on auth endpoints
    if (service.name === "user-service") {
      app.use(
        ["/login", "/register", "/verify-login-otp", "/verify-email-change", "/request-email-change"].map((p) => service.pathPrefix + p),
        authRateLimiter
      );
    }

    const proxy = createServiceProxy(service);

    // Mount on root — proxy internally filters by pathPrefix via pathFilter
    app.use(proxy);

    logger.info("Registered proxy route", {
      service: service.name,
      prefix: service.pathPrefix,
      target: service.target,
      websocket: service.websocket ?? false,
    });
  }
}