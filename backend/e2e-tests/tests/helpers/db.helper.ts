/**
 * db.helper.ts
 * Two MySQL connections + Redis flush for test isolation.
 *
 *   authDb      → rental_auth      (users, login_otps, tokens)
 *   inventoryDb → rental_inventory (vehicles, cities, bookings)
 */

import mysql, { RowDataPacket, Pool } from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config({ path: ".env.test" });

// ─────────────────────────────────────────────────────────────
// MySQL pools
// ─────────────────────────────────────────────────────────────

let _authPool: Pool | null = null;
let _inventoryPool: Pool | null = null;

export function getAuthDb(): Pool {
  if (!_authPool) {
    _authPool = mysql.createPool({
      host:               process.env.AUTH_DB_HOST     || "127.0.0.1",
      port:               Number(process.env.AUTH_DB_PORT) || 3306,
      database:           process.env.AUTH_DB_NAME     || "rental_auth",
      user:               process.env.AUTH_DB_USER     || "root",
      password:           process.env.AUTH_DB_PASSWORD || "",
      waitForConnections: true,
      connectionLimit:    5,
    });
  }
  return _authPool;
}

export function getInventoryDb(): Pool {
  if (!_inventoryPool) {
    _inventoryPool = mysql.createPool({
      host:               process.env.INVENTORY_DB_HOST     || "127.0.0.1",
      port:               Number(process.env.INVENTORY_DB_PORT) || 3306,
      database:           process.env.INVENTORY_DB_NAME     || "rental_inventory",
      user:               process.env.INVENTORY_DB_USER     || "root",
      password:           process.env.INVENTORY_DB_PASSWORD || "",
      waitForConnections: true,
      connectionLimit:    5,
    });
  }
  return _inventoryPool;
}

export async function closeAllPools(): Promise<void> {
  if (_authPool)      { await _authPool.end();      _authPool = null; }
  if (_inventoryPool) { await _inventoryPool.end(); _inventoryPool = null; }
}

async function query<T extends RowDataPacket>(
  pool: Pool, sql: string, params: any[] = []
): Promise<T[]> {
  const [rows] = await pool.execute<T[]>(sql, params);
  return rows;
}

// ─────────────────────────────────────────────────────────────
// Redis — flush vehicle lock keys between test runs
// ─────────────────────────────────────────────────────────────

/**
 * Deletes all Redis keys matching lock:vehicle:*
 * Called in globalSetup to ensure clean state before tests.
 *
 * Uses raw TCP so we don't need the redis npm package in e2e-tests.
 */
export async function flushVehicleLocks(): Promise<number> {
  const { createClient } = await import("redis");

  const client = createClient({
    socket: {
      host: process.env.REDIS_HOST || "127.0.0.1",
      port: Number(process.env.REDIS_PORT) || 6379,
    },
    password: process.env.REDIS_PASSWORD || undefined,
  });

  await client.connect();

  try {
    const keys = await client.keys("lock:vehicle:*");
    if (keys.length === 0) return 0;

    await client.del(keys);
    return keys.length;
  } finally {
    await client.disconnect();
  }
}

// ─────────────────────────────────────────────────────────────
// rental_auth — user-service tables
// ─────────────────────────────────────────────────────────────

export interface DbUser extends RowDataPacket {
  id:             number;
  name:           string;
  email:          string;
  phone:          string;
  role:           string;
  account_status: string;
  email_verified: number;
  date_of_birth:  string;
  created_at:     Date;
}

export async function getUserByEmail(email: string): Promise<DbUser | null> {
  const rows = await query<DbUser>(
    getAuthDb(),
    `SELECT id, name, email, phone, role, account_status,
            email_verified, date_of_birth, created_at
     FROM users WHERE email = ?`,
    [email]
  );
  return rows[0] ?? null;
}

export interface DbEmailToken extends RowDataPacket {
  id:         number;
  user_id:    number;
  token_hash: string;
  used:       number;
  expires_at: Date;
}

export async function getUnusedEmailToken(userId: number): Promise<DbEmailToken | null> {
  const rows = await query<DbEmailToken>(
    getAuthDb(),
    `SELECT id, user_id, token_hash, used, expires_at
     FROM email_verification_tokens
     WHERE user_id = ? AND used = FALSE AND expires_at > NOW()
     ORDER BY id DESC LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

export async function getLatestEmailToken(userId: number): Promise<DbEmailToken | null> {
  const rows = await query<DbEmailToken>(
    getAuthDb(),
    `SELECT id, user_id, token_hash, used, expires_at
     FROM email_verification_tokens
     WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

export interface DbLoginOtp extends RowDataPacket {
  id:         number;
  user_id:    number;
  otp_hash:   string;
  expires_at: Date;
  used_at:    Date | null;
}

export async function getActiveOtpRow(userId: number): Promise<DbLoginOtp | null> {
  const rows = await query<DbLoginOtp>(
    getAuthDb(),
    `SELECT id, user_id, otp_hash, expires_at, used_at
     FROM login_otps
     WHERE user_id = ? AND used_at IS NULL AND expires_at > NOW()
     ORDER BY id DESC LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

export async function hasNoUnusedOtp(userId: number): Promise<boolean> {
  const rows = await query<RowDataPacket>(
    getAuthDb(),
    `SELECT COUNT(*) AS cnt FROM login_otps
     WHERE user_id = ? AND used_at IS NULL`,
    [userId]
  );
  return Number(rows[0].cnt) === 0;
}

export interface DbRefreshToken extends RowDataPacket {
  id:         number;
  user_id:    number;
  token_hash: string;
  expires_at: Date;
}

export async function getLatestRefreshToken(userId: number): Promise<DbRefreshToken | null> {
  const rows = await query<DbRefreshToken>(
    getAuthDb(),
    `SELECT id, user_id, token_hash, expires_at
     FROM refresh_tokens
     WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

// ─────────────────────────────────────────────────────────────
// rental_inventory — vehicles + bookings
// ─────────────────────────────────────────────────────────────

export interface DbVehicle extends RowDataPacket {
  vehicle_uuid:    string;
  name:            string;
  owner_status:    string;
  booking_status:  string;
  price_per_hour:  number;
  pickup_location: string;
}

export async function getAvailableVehicle(
  cityName: string,
  namePrefix: string,
  pickupLocation?: string
): Promise<DbVehicle | null> {
  const hasLocation = Boolean(pickupLocation);
  const sql = `
    SELECT BIN_TO_UUID(v.id,1) AS vehicle_uuid,
           v.name, v.owner_status, v.booking_status,
           v.price_per_hour, v.pickup_location
    FROM vehicles v
    JOIN cities c ON c.id = v.city_id
    WHERE c.name = ?
      AND v.name LIKE ?
      AND v.owner_status = 'ACTIVE'
      AND v.booking_status = 'AVAILABLE'
      ${hasLocation ? "AND v.pickup_location = ?" : ""}
    LIMIT 1
  `;
  const params: any[] = [cityName, `${namePrefix}%`];
  if (hasLocation) params.push(pickupLocation);

  const rows = await query<DbVehicle>(getInventoryDb(), sql, params);
  return rows[0] ?? null;
}

export async function getAnyAvailableVehicle(cityName: string): Promise<DbVehicle | null> {
  const rows = await query<DbVehicle>(
    getInventoryDb(),
    `SELECT BIN_TO_UUID(v.id,1) AS vehicle_uuid,
            v.name, v.owner_status, v.booking_status,
            v.price_per_hour, v.pickup_location
     FROM vehicles v
     JOIN cities c ON c.id = v.city_id
     WHERE c.name = ?
       AND v.owner_status = 'ACTIVE'
       AND v.booking_status = 'AVAILABLE'
     LIMIT 1`,
    [cityName]
  );
  return rows[0] ?? null;
}

export async function getVehicleBookingStatus(vehicleUuid: string): Promise<string | null> {
  const rows = await query<RowDataPacket>(
    getInventoryDb(),
    `SELECT booking_status FROM vehicles WHERE id = UUID_TO_BIN(?,1)`,
    [vehicleUuid]
  );
  return rows[0]?.booking_status ?? null;
}

export interface DbBooking extends RowDataPacket {
  status:     string;
  user_id:    number;
  start_time: Date;
  end_time:   Date;
  expires_at: Date;
}


export async function getBooking(bookingId: string): Promise<DbBooking | null> {
  if (!bookingId) return null;
  const rows = await query<DbBooking>(
    getInventoryDb(),
    `SELECT status, user_id, start_time, end_time, expires_at
     FROM bookings WHERE id = UUID_TO_BIN(?,1)`,
    [bookingId]
  );
  return rows[0] ?? null;
}
export async function getBookingStatus(bookingId: string): Promise<string | null> {
  if (!bookingId) return null;
  const booking = await getBooking(bookingId);
  return booking?.status ?? null;
}

/** Force-expire a booking — only used in expiry edge-case test */
export async function forceExpireBooking(bookingId: string): Promise<void> {
  await getInventoryDb().execute(
    `UPDATE bookings
     SET expires_at = NOW() - INTERVAL 1 MINUTE
     WHERE id = UUID_TO_BIN(?,1)`,
    [bookingId]
  );
}

/** Reset vehicle to AVAILABLE — called after booking tests to allow re-use */
export async function resetVehicleToAvailable(vehicleUuid: string): Promise<void> {
  await getInventoryDb().execute(
    `UPDATE vehicles SET booking_status = 'AVAILABLE'
     WHERE id = UUID_TO_BIN(?,1)`,
    [vehicleUuid]
  );
}

export async function countBookingsForUsers(
  userId1: number,
  userId2: number,
  vehicleUuid?: string,
  createdAfter?: Date
): Promise<number> {
  const params: any[] = [userId1, userId2];
  let extraClauses = "";

  if (vehicleUuid) {
    extraClauses += " AND vehicle_id = UUID_TO_BIN(?,1)";
    params.push(vehicleUuid);
  }
  if (createdAfter) {
    extraClauses += " AND created_at >= ?";
    params.push(createdAfter);
  }

  const rows = await query<RowDataPacket>(
    getInventoryDb(),
    `SELECT COUNT(*) AS cnt FROM bookings
     WHERE user_id IN (?, ?) AND status IN ('LOCKED', 'CONFIRMED')
     ${extraClauses}`,
    params
  );
  return Number(rows[0].cnt);
}