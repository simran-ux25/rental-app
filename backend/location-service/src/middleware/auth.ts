import { Request, Response, NextFunction } from 'express';
import jwt, { JwtPayload as DefaultJwtPayload } from 'jsonwebtoken';
import { config } from '../config/env';

export interface TokenPayload extends DefaultJwtPayload {
  userId: number;
  role: 'OWNER' | 'RENTER' | 'OPERATOR' | 'ADMIN';
}

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

const JWT_SECRET = config.jwtSecret;

if (!JWT_SECRET) {
  throw new Error('[Auth] JWT_SECRET is not defined in environment variables');
}

/**
 * Verifies the Bearer token and attaches the decoded payload to req.user.
 * Returns 401 if the token is missing or invalid.
 */
export function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: missing or malformed Authorization header' });
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET as string) as TokenPayload;

    if (!decoded.userId || !decoded.role) {
      res.status(401).json({ error: 'Unauthorized: invalid token payload' });
      return;
    }

    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized: token is invalid or expired' });
  }
}
