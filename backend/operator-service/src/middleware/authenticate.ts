import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: number;
    role:   "OWNER" | "RENTER" | "OPERATOR";
  };
}

const SECRET = process.env.JWT_SECRET;

if (!SECRET) throw new Error("JWT_SECRET is not defined");

export const authenticate = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token!, SECRET) as JwtPayload;

    if (!decoded?.userId || !decoded?.role) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    req.user = { userId: decoded.userId, role: decoded.role };
    next();
  } catch {
    res.status(401).json({ message: "Unauthorized" });
  }
};