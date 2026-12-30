import { getBookingConsumer } from '../config/kafka';
import { config } from '../config/env';
import { push } from './realtime';
import { storeBookingWindow, BookingWindow } from './bookingWindowService';

/**
 * Shape of the booking.confirmed Kafka event.
 *
 * The booking service publishes:
 *   bookingId, vehicleId, userId (renter), ownerId (vehicle owner),
 *   starttime, endtime
 *
 * ownerId was added so the location service can enforce ownership-based
 * access control on GET /api/location/:bookingId without needing a DB call.
 */
interface BookingConfirmedEvent {
  bookingId: string;
  vehicleId: string;
  ownerId:   string | number;   // vehicle owner id
  userId:    string | number;   // renter id
  starttime: number | string;
  endtime:   number | string;
}

function toTimestamp(val: number | string): number {
  if (typeof val === 'number') return val;
  return new Date(val).getTime();
}

function parseEvent(raw: string | null): BookingConfirmedEvent | null {
  if (!raw) return null;

  try {
    const data = JSON.parse(raw);

    const hasRequired =
      typeof data.bookingId === 'string' &&
      typeof data.vehicleId === 'string' &&
      (typeof data.ownerId  === 'string' || typeof data.ownerId  === 'number') &&
      (typeof data.userId   === 'string' || typeof data.userId   === 'number') &&
      (typeof data.starttime === 'number' || typeof data.starttime === 'string') &&
      (typeof data.endtime   === 'number' || typeof data.endtime   === 'string');

    if (!hasRequired) {
      console.warn('[BookingConsumer] Event missing required fields:', data);
      return null;
    }

    return data as BookingConfirmedEvent;
  } catch {
    console.error('[BookingConsumer] Failed to parse event:', raw);
    return null;
  }
}

export async function startBookingConsumer(): Promise<void> {
  const consumer = getBookingConsumer();

  await consumer.subscribe({
    topic: config.kafka.topicBookingConfirmed,
    fromBeginning: false,
  });

  console.log(`[Kafka] Subscribed to topic: ${config.kafka.topicBookingConfirmed}`);

  await consumer.run({
    eachMessage: async ({ message }) => {
      const raw   = message.value?.toString() ?? null;
      const event = parseEvent(raw);
      if (!event) return;

      const window: BookingWindow = {
        bookingId: event.bookingId,
        vehicleId: event.vehicleId,
        ownerId:   String(event.ownerId),
        userId:    String(event.userId),
        startTime: toTimestamp(event.starttime),
        endTime:   toTimestamp(event.endtime),
      };

      try {
        await storeBookingWindow(window);
        for (const id of [window.userId, window.ownerId]) {
          await push(`user:${id}`, { type: 'booking.confirmed', bookingId: window.bookingId });
        }
        console.log(`[BookingConsumer] Window stored for bookingId: ${event.bookingId}`);
      } catch (err) {
        console.error(
          `[BookingConsumer] Failed to store window for bookingId: ${event.bookingId}`,
          err
        );
      }
    },
  });
}
