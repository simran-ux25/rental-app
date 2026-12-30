import { getConsumer } from '../config/kafka';
import { config } from '../config/env';
import { processLocationMessage, handleBookingConfirmed, LocationMessage } from './analyticsService';

interface BookingConfirmedEvent {
  bookingId: string;
  vehicleId: string;
  userId:    string | number;   // booking service sends number
  starttime: number | string;   // booking service sends ISO string
  endtime:   number | string;
}

function parseLocationMessage(raw: string | null): LocationMessage | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (
      typeof data.bookingId === 'string' &&
      typeof data.lat       === 'number' &&
      typeof data.lng       === 'number' &&
      typeof data.timestamp === 'number'
    ) return data as LocationMessage;
    return null;
  } catch {
    return null;
  }
}

function parseBookingConfirmed(raw: string | null): BookingConfirmedEvent | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (
      typeof data.bookingId === 'string' &&
      typeof data.vehicleId === 'string' &&
      (typeof data.userId === 'string' || typeof data.userId === 'number')
    ) return data as BookingConfirmedEvent;
    console.warn('[Consumer] booking.confirmed missing required fields:', data);
    return null;
  } catch {
    return null;
  }
}

export async function startConsumer(): Promise<void> {
  const consumer = getConsumer();

  await consumer.subscribe({ topic: config.kafka.topicLocationRaw,      fromBeginning: false });
  await consumer.subscribe({ topic: config.kafka.topicBookingConfirmed, fromBeginning: false });

  console.log(`[Kafka] Subscribed to: ${config.kafka.topicLocationRaw}, ${config.kafka.topicBookingConfirmed}`);

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      const raw = message.value?.toString() ?? null;

      if (topic === config.kafka.topicBookingConfirmed) {
        const event = parseBookingConfirmed(raw);
        if (!event) return;
        try {
          await handleBookingConfirmed(
            event.bookingId,
            event.vehicleId,
            String(event.userId)   // normalise userId to string
          );
        } catch (err) {
          console.error(`[Consumer] Failed to handle booking.confirmed for: ${event.bookingId}`, err);
        }
        return;
      }

      if (topic === config.kafka.topicLocationRaw) {
        const payload = parseLocationMessage(raw);
        if (!payload) return;
        try {
          await processLocationMessage(payload);
        } catch (err) {
          console.error(`[Consumer] Failed to process location for: ${message.key?.toString()}`, err);
        }
      }
    },
  });
}