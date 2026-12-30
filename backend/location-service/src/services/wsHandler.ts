import { WebSocket } from 'ws';
import { validateLocationPayload, LocationPayload } from '../utils/validate';
import { storeLocationInRedis, publishLocationToKafka } from './locationService';
import { checkBookingWindow, getBookingWindow } from './bookingWindowService';
import { join, push } from './realtime';
import { TokenPayload } from '../middleware/auth';

export function handleWebSocketConnection(ws: WebSocket, remoteAddress: string, user: TokenPayload): void {
  console.log(`[WS] Client connected: ${remoteAddress}`);

  join(`user:${user.userId}`, ws).catch((err) => console.error('[WS] subscribe failed:', err));

  ws.on('message', async (raw) => {
    let data: unknown;

    try {
      data = JSON.parse(raw.toString());
    } catch {
      ws.send(JSON.stringify({ error: 'Invalid JSON' }));
      return;
    }

    const msg = data as { type?: string; bookingId?: string } | null;
    if (msg?.type === 'subscribe') {
      const booking = msg.bookingId ? await getBookingWindow(msg.bookingId) : null;
      const allowed = booking && (user.role === 'OPERATOR' || (user.role === 'OWNER' && String(booking.ownerId) === String(user.userId)));
      if (!allowed) { ws.send(JSON.stringify({ error: 'Forbidden' })); return; }
      await join(`booking:${msg.bookingId}`, ws);
      ws.send(JSON.stringify({ status: 'subscribed', bookingId: msg.bookingId }));
      return;
    }

    // Step 1 — validate payload shape
    const validation = validateLocationPayload(data);
    if (!validation.valid) {
      ws.send(JSON.stringify({ error: validation.error }));
      return;
    }

    const payload = data as LocationPayload;

    // Step 2 — check booking window before doing anything else
    const windowCheck = await checkBookingWindow(payload.bookingId);
    if (!windowCheck.allowed) {
      console.log(`[WS] Rejected update for bookingId: ${payload.bookingId} — ${windowCheck.error}`);
      ws.send(JSON.stringify({ error: windowCheck.error, bookingId: payload.bookingId }));
      return;
    }

    const booking = await getBookingWindow(payload.bookingId);
    if (user.role !== 'OPERATOR' && String(booking?.userId) !== String(user.userId)) {
      ws.send(JSON.stringify({ error: 'Forbidden' }));
      return;
    }

    // Step 3 — store in Redis
    try {
      await storeLocationInRedis(payload);
    } catch (err) {
      console.error('[WS] Redis store failed:', err);
      ws.send(JSON.stringify({ error: 'Failed to store location' }));
      return;
    }

    // Step 4 — publish to Kafka
    try {
      await publishLocationToKafka(payload);
    } catch (err) {
      console.error('[WS] Kafka publish failed:', err);
      ws.send(JSON.stringify({ error: 'Failed to publish location update' }));
      return;
    }

    await push(`booking:${payload.bookingId}`, { type: 'location', ...payload });

    console.log(`[WS] Processed location for bookingId: ${payload.bookingId}`);
    ws.send(JSON.stringify({ status: 'ok', bookingId: payload.bookingId }));
  });

  ws.on('close', () => {
    console.log(`[WS] Client disconnected: ${remoteAddress}`);
  });

  ws.on('error', (err) => {
    console.error(`[WS] Error from ${remoteAddress}:`, err.message);
  });
}
