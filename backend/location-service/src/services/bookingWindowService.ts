import { getRedisClient } from '../config/redis';

export interface BookingWindow {
  bookingId: string;
  vehicleId: string;
  ownerId:   string;   // vehicle owner — used for access control on GET /location
  userId:    string;   // renter (the person who made the booking)
  startTime: number;
  endTime:   number;
}

export type WindowCheckResult =
  | { allowed: true }
  | { allowed: false; error: string };

const WINDOW_KEY = (id: string) => `booking:${id}:window`;

export async function storeBookingWindow(window: BookingWindow): Promise<void> {
  const client = getRedisClient();
  const key = WINDOW_KEY(window.bookingId);

  // TTL: keep the key alive until 1 hour after the booking ends
  const now = Date.now();
  const ttlMs = window.endTime - now + 3_600_000;
  const ttlSeconds = Math.max(Math.ceil(ttlMs / 1000), 60);

  await client.set(key, JSON.stringify(window), 'EX', ttlSeconds);

  console.log(
    `[BookingWindow] Stored window for bookingId: ${window.bookingId}` +
    ` | ownerId: ${window.ownerId}` +
    ` | start: ${new Date(window.startTime).toISOString()}` +
    ` | end: ${new Date(window.endTime).toISOString()}`
  );
}

/**
 * Retrieves the full BookingWindow for a booking, or null if not found / corrupted.
 */
export async function getBookingWindow(bookingId: string): Promise<BookingWindow | null> {
  const client = getRedisClient();
  const raw = await client.get(WINDOW_KEY(bookingId));

  if (!raw) return null;

  try {
    return JSON.parse(raw) as BookingWindow;
  } catch {
    console.error(`[BookingWindow] Failed to parse window for bookingId: ${bookingId}`);
    return null;
  }
}

export async function checkBookingWindow(bookingId: string): Promise<WindowCheckResult> {
  const window = await getBookingWindow(bookingId);

  if (!window) {
    return { allowed: false, error: `No active booking found for bookingId: ${bookingId}` };
  }

  const now = Date.now();

  if (now < window.startTime) {
    const secsUntilStart = Math.ceil((window.startTime - now) / 1000);
    return {
      allowed: false,
      error: `Tracking not started yet. Booking starts in ${secsUntilStart}s`,
    };
  }

  if (now > window.endTime) {
    return {
      allowed: false,
      error: `Tracking window has ended. Booking ended at ${new Date(window.endTime).toISOString()}`,
    };
  }

  return { allowed: true };
}
