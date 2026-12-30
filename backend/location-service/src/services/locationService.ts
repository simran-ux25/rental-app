import { getRedisClient } from '../config/redis';
import { getProducer } from '../config/kafka';
import { config } from '../config/env';
import { LocationPayload } from '../utils/validate';

const REDIS_TTL_SECONDS = 3600; // 1 hour

export async function storeLocationInRedis(payload: LocationPayload): Promise<void> {
  const client = getRedisClient();
  const key = `booking:${payload.bookingId}:live`;
  const value = JSON.stringify({
    lat: payload.lat,
    lng: payload.lng,
    timestamp: payload.timestamp,
  });

  await client.set(key, value, 'EX', REDIS_TTL_SECONDS);
}

export async function publishLocationToKafka(payload: LocationPayload): Promise<void> {
  const producer = getProducer();
  await producer.send({
    topic: config.kafka.topicLocationRaw,
    messages: [
      {
        key: payload.bookingId,
        value: JSON.stringify(payload),
      },
    ],
  });
}

export async function getLatestLocation(
  bookingId: string
): Promise<{ lat: number; lng: number; timestamp: number } | null> {
  const client = getRedisClient();
  const key = `booking:${bookingId}:live`;
  const raw = await client.get(key);

  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    console.error(`[LocationService] Failed to parse Redis value for key: ${key}`);
    return null;
  }
}
