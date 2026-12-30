import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./authenticate";

export const requireOperator = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (req.user?.role !== "OPERATOR") {
    res.status(403).json({ message: "Forbidden — operator access only" });
    return;
  }
  next();
};