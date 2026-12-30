import { getRedisClient } from '../config/redis';
import { haversineDistanceKm } from '../utils/haversine';
import { config } from '../config/env';
import {
  insertBookingTracking,
  getBookingTracking,
  updateBookingLocation,
} from './bookingTrackingRepository';
import { publishDistanceAlert } from './alertService';

const MIN_DISTANCE_KM = 0.005;  // 5 meters  — GPS noise floor
const MAX_DISTANCE_KM = 0.500;  // jumps beyond this are checked against speed
const MAX_SPEED_KMH   = 150;
const REANCHOR_AFTER  = 3;      // consecutive rejects before trusting the new position
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

// Redis is still used to track GPS state between consecutive points
// (last lat/lng/timestamp) for noise/jump filtering — MySQL is for persistence
interface RedisGPSState {
  lastLat:       number;
  lastLng:       number;
  lastTimestamp: number;
  totalKm:       number;
  rejected?:     number;
}

const REDIS_STATE_KEY = (id: string) => `booking:${id}:stats`;

async function getRedisState(bookingId: string): Promise<RedisGPSState | null> {
  const raw = await getRedisClient().get(REDIS_STATE_KEY(bookingId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RedisGPSState;
  } catch {
    return null;
  }
}

async function saveRedisState(bookingId: string, state: RedisGPSState): Promise<void> {
  await getRedisClient().set(REDIS_STATE_KEY(bookingId), JSON.stringify(state));
}

// ── Called when booking.confirmed is consumed ─────────────────────────────────

export async function handleBookingConfirmed(
  bookingId: string,
  vehicleId: string,
  userId:    string
): Promise<void> {
  await insertBookingTracking(bookingId, vehicleId, userId);
  console.log(`[Analytics] MySQL row created for bookingId: ${bookingId}`);
}

// ── Called on every GPS point from location.raw ───────────────────────────────

export interface LocationMessage {
  bookingId: string;
  lat:       number;
  lng:       number;
  timestamp: number;
}

export async function processLocationMessage(message: LocationMessage): Promise<void> {
  const { bookingId, lat, lng, timestamp } = message;

  // a future timestamp would make every later real point look stale
  if (timestamp > Date.now() + MAX_CLOCK_SKEW_MS) return;

  const previous = await getRedisState(bookingId);

  // First point — seed Redis state, update MySQL with initial location
  if (!previous) {
    await saveRedisState(bookingId, { lastLat: lat, lastLng: lng, lastTimestamp: timestamp, totalKm: 0 });

    const row = await getBookingTracking(bookingId);
    if (row) {
      await updateBookingLocation(bookingId, lat, lng, 0, false, false);
    } else {
      console.warn(`[Analytics] No MySQL row for bookingId: ${bookingId} — booking.confirmed may not have arrived yet`);
    }
    return;
  }

  // Stale or duplicate timestamp — skip
  if (timestamp <= previous.lastTimestamp) {
    console.log(`[Analytics] Stale timestamp for bookingId: ${bookingId}, skipping`);
    return;
  }

  const distanceKm = haversineDistanceKm(previous.lastLat, previous.lastLng, lat, lng);

  // GPS noise
  if (distanceKm < MIN_DISTANCE_KM) {
    // keep the old anchor, so slow movement still adds up past the noise floor
    return;
  }

  // Abnormal jump: far AND faster than a vehicle can travel. A long gap is not a jump.
  const hours = (timestamp - previous.lastTimestamp) / 3_600_000;
  if (distanceKm > MAX_DISTANCE_KM && distanceKm / hours > MAX_SPEED_KMH) {
    const rejected = (previous.rejected ?? 0) + 1;
    const moved = rejected >= REANCHOR_AFTER ? { lastLat: lat, lastLng: lng, lastTimestamp: timestamp, rejected: 0 } : { rejected };
    await saveRedisState(bookingId, { ...previous, ...moved });
    console.warn(`[Analytics] Abnormal jump for bookingId: ${bookingId} (${distanceKm.toFixed(2)}km)`);
    return;
  }

  const newTotalKm = previous.totalKm + distanceKm;
  const limitKm    = config.limits.maxBookingKm;
  const threshold  = config.limits.alertThresholdPercent;

  // Fetch MySQL row to check alert flags
  const row = await getBookingTracking(bookingId);
  if (!row) {
    console.warn(`[Analytics] No MySQL row for bookingId: ${bookingId}`);
    return;
  }

  let alert90Sent  = row.alert_90_sent;
  let alert100Sent = row.alert_100_sent;

  // Check 90% threshold
  const thresholdKm = (threshold / 100) * limitKm;  // 18km
  if (!alert90Sent && newTotalKm >= thresholdKm) {
    await publishDistanceAlert({
      bookingId,
      vehicleId:  row.vehicle_id,
      userId:     row.user_id,
      totalKm:    newTotalKm,
      limitKm,
      alertType: '90_percent',
      timestamp:  Date.now(),
    });
    alert90Sent = true;
  }

  // Check 100% threshold
  if (!alert100Sent && newTotalKm >= limitKm) {
    await publishDistanceAlert({
      bookingId,
      vehicleId:  row.vehicle_id,
      userId:     row.user_id,
      totalKm:    newTotalKm,
      limitKm,
      alertType: '100_percent',
      timestamp:  Date.now(),
    });
    alert100Sent = true;
  }

  // Update Redis state
  await saveRedisState(bookingId, {
    lastLat:       lat,
    lastLng:       lng,
    lastTimestamp: timestamp,
    totalKm:       newTotalKm,
  });

  // Update MySQL row
  await updateBookingLocation(bookingId, lat, lng, newTotalKm, alert90Sent, alert100Sent);

  console.log(
    `[Analytics] bookingId: ${bookingId} | +${(distanceKm * 1000).toFixed(1)}m | ` +
    `total: ${newTotalKm.toFixed(4)}km / ${limitKm}km`
  );
}

export async function getTotalKm(bookingId: string): Promise<number | null> {
  const row = await getBookingTracking(bookingId);
  return row ? row.total_km : null;
}
