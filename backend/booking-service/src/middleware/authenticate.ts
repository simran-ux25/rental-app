import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload as DefaultJwtPayload } from "jsonwebtoken";

interface AccessTokenPayload extends DefaultJwtPayload {
  userId: number;
  role: "OWNER" | "RENTER" | "ADMIN";
}

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: number;
    role: "OWNER" | "RENTER" | "ADMIN";
  };
}

/**
 * ✅ Ensure JWT secret is always defined
 */
const ACCESS_TOKEN_SECRET: string = (() => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not defined in environment variables");
  }
  return secret;
})();

/**
 * ✅ Authenticate Middleware
 */
export const authenticate = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parts = authHeader.split(" ");

  if (parts.length !== 2) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const token = parts[1];

  // ✅ Fix: explicitly handle undefined
  if (!token) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const decoded = jwt.verify(token, ACCESS_TOKEN_SECRET) as unknown;

    if (typeof decoded !== "object" || decoded === null) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const payload = decoded as AccessTokenPayload;

    if (!payload.userId || !payload.role) {
      res.status(401).json({ error: "Invalid token payload" });
      return;
    }

    req.user = {
      userId: payload.userId,
      role: payload.role
    };

    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
};

/**
 * ✅ Require OWNER role
 */
export const requireOwner = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (req.user.role !== "OWNER") {
    res.status(403).json({ error: "Access denied: not an owner" });
    return;
  }

  next();
};

/**
 * ✅ Require ADMIN role
 */
export const requireAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (req.user.role !== "ADMIN") {
    res.status(403).json({ error: "Access denied" });
    return;
  }

  next();
};