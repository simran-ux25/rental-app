import { IncomingMessage } from 'http';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { TokenPayload } from '../middleware/auth';

// Token from "Authorization: Bearer x", or for browsers, subprotocols ["bearer", x]
export function authenticateSocket(req: IncomingMessage): TokenPayload | null {
  const [scheme, value] = req.headers['sec-websocket-protocol']?.split(',').map((p) => p.trim()) ?? [];
  const token = req.headers.authorization?.replace(/^Bearer /, '') ?? (scheme === 'bearer' ? value : undefined);
  if (!token) return null;
  try {
    const user = jwt.verify(token, config.jwtSecret as string) as TokenPayload;
    return user.userId && user.role ? user : null;
  } catch {
    return null;
  }
}
