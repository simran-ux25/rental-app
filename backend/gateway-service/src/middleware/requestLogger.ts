import morgan from "morgan";
import { Request, Response } from "express";
import { ENV } from "../config/env";

/**
 * Custom morgan token: the resolved proxy target for the request.
 * Set by the proxy layer on req object.
 */
morgan.token("proxy-target", (req: Request) => {
  return (req as Request & { proxyTarget?: string }).proxyTarget ?? "unknown";
});

morgan.token("request-id", (req: Request) => {
  return req.headers["x-request-id"] as string ?? "-";
});

const FORMAT_DEV =
  ":method :url :status :response-time ms — proxy→ :proxy-target";

const FORMAT_PROD = JSON.stringify({
  method: ":method",
  url: ":url",
  status: ":status",
  responseTime: ":response-time ms",
  proxyTarget: ":proxy-target",
  requestId: ":request-id",
  remoteAddr: ":remote-addr",
  userAgent: ":user-agent",
});

export const requestLogger = morgan(
  ENV.NODE_ENV === "production" ? FORMAT_PROD : FORMAT_DEV,
  {
    skip: (_req: Request, res: Response) =>
      ENV.NODE_ENV === "test" && res.statusCode < 400,
  }
);