// booking.service.ts
import { pool } from "../config/db";
import { redis } from "../config/redis";
import { v4 as uuid } from "uuid";
import { publishBookingConfirmed } from "../events/publishbookingconfirm";

export function generateTimeSlots(startTime: Date, endTime: Date): string[] {
  const slots: string[] = [];
  const current = new Date(startTime);
  current.setUTCMinutes(0, 0, 0); // 10:30-11:30 must lock both hour 10 and 11

  while (current < endTime) {
    const year  = current.getUTCFullYear();
    const month = String(current.getUTCMonth() + 1).padStart(2, "0");
    const day   = String(current.getUTCDate()).padStart(2, "0");
    const hour  = String(current.getUTCHours()).padStart(2, "0");
    slots.push(`${year}-${month}-${day}T${hour}`);
    current.setUTCHours(current.getUTCHours() + 1);
  }

  return slots;
}

// delete only locks this booking still owns
export async function releaseLocks(vehicleId: string, slots: string[], bookingId: string) {
  for (const slot of slots) {
    await redis.eval("if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end", {
      keys: [`lock:vehicle:${vehicleId}:${slot}`],
      arguments: [bookingId],
    });
  }
}

// ponytail: in-process retry; use an outbox table if events must survive a crash
async function publishWithRetry(event: Parameters<typeof publishBookingConfirmed>[0]) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await publishBookingConfirmed(event);
    } catch (err) {
      console.error(`booking.confirmed publish failed (attempt ${attempt}) for ${event.bookingId}`, err);
      await new Promise((r) => setTimeout(r, attempt * 500));
    }
  }
}

export async function createBooking(
  userId:    string,
  vehicleId: string,
  startTime: Date,
  endTime:   Date
): Promise<{ bookingId: string; paymentUrl: string }> {

  const [vehicleRows]: any = await pool.execute(
    `SELECT user_id AS owner_id FROM vehicles WHERE id = UUID_TO_BIN(?,1) LIMIT 1`,
    [vehicleId]
  );

  if (vehicleRows.length === 0) {
    throw new Error("Vehicle not found");
  }

  const ownerId = vehicleRows[0].owner_id;

  const bookingId = uuid();
  const startDate = new Date(startTime);
  const endDate   = new Date(endTime);

  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    throw new Error("Invalid date format");
  }

  if (startDate >= endDate) {
    throw new Error("startTime must be less than endTime");
  }

  const start = startDate.toISOString().slice(0, 19).replace("T", " ");
  const end   = endDate.toISOString().slice(0, 19).replace("T", " ");
  const slots = generateTimeSlots(startDate, endDate);

  if (slots.length === 0) throw new Error("Invalid booking duration");

  console.log("CREATE slots:", slots);

  const acquiredSlots: string[] = [];

  for (const slot of slots) {
    const lockKey = `lock:vehicle:${vehicleId}:${slot}`;

    // Try to acquire the lock
    let lock = await redis.set(lockKey, bookingId, { NX: true, EX: 900 });

    // Only take over a lock whose booking is finished. A holder with no row yet
    // is a request still in flight, so it must be treated as active.
    if (!lock) {
      const holder = await redis.get(lockKey);
      if (holder) {
        const [rows]: any = await pool.execute(
          `SELECT status FROM bookings WHERE id = UUID_TO_BIN(?,1) LIMIT 1`,
          [holder]
        );
        if (["EXPIRED", "CANCELLED"].includes(rows[0]?.status)) {
          // atomic compare-and-swap, so two requests can't both take it over
          lock = (await redis.eval(
            "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('set',KEYS[1],ARGV[2],'EX',900) end",
            { keys: [lockKey], arguments: [holder, bookingId] }
          )) as string | null;
        }
      }
    }

    if (!lock) {
      await releaseLocks(vehicleId, acquiredSlots, bookingId);
      throw new Error("Vehicle already booked for selected time");
    }

    acquiredSlots.push(slot);
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // serialise writers per vehicle, so the overlap check holds even without Redis
    await connection.execute(`SELECT id FROM vehicles WHERE id = UUID_TO_BIN(?,1) FOR UPDATE`, [vehicleId]);

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const [existing]: any = await connection.execute(
      `SELECT id FROM bookings
       WHERE vehicle_id = UUID_TO_BIN(?,1)
       AND (status = 'CONFIRMED' OR (status = 'LOCKED' AND expires_at > NOW()))
       AND NOT (end_time <= ? OR start_time >= ?)
       LIMIT 1
       FOR UPDATE`,
      [vehicleId, start, end]
    );

    if (existing.length > 0) throw new Error("Vehicle already booked");

    await connection.execute(
      `INSERT INTO bookings (
        id,
        user_id,
        vehicle_id,
        owner_id,
        status,
        expires_at,
        start_time,
        end_time
      )
       VALUES (UUID_TO_BIN(?,1), ?, UUID_TO_BIN(?,1), ?, 'LOCKED', ?, ?, ?)`,
      [bookingId, userId, vehicleId, ownerId, expiresAt, start, end]
    );

    await connection.commit();

    return { bookingId, paymentUrl: `/api/bookings/payments/pay?bookingId=${bookingId}` };

  } catch (err) {
    await connection.rollback();

    await releaseLocks(vehicleId, acquiredSlots, bookingId);

    throw err;
  } finally {
    connection.release();
  }
}


export async function cancelBooking(bookingId: string, userId: string) {
  const [rows]: any = await pool.execute(
    `SELECT BIN_TO_UUID(vehicle_id,1) AS vehicle_id, user_id, status, start_time, end_time
     FROM bookings
     WHERE id = UUID_TO_BIN(?,1)`,
    [bookingId]
  );

  if (rows.length === 0) throw new Error("Booking not found");

  const booking = rows[0];

  if (String(booking.user_id) !== String(userId)) {
    throw new Error("Unauthorized — this booking does not belong to you");
  }

  if (!["CONFIRMED", "LOCKED"].includes(booking.status)) {
    throw new Error("Only confirmed or locked bookings can be cancelled");
  }

  await pool.execute(
    `UPDATE bookings SET status = 'CANCELLED' WHERE id = UUID_TO_BIN(?,1)`,
    [bookingId]
  );

  return true;
}


export async function confirmBooking(bookingId: string, userId: string) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows]: any = await connection.execute(
      `SELECT
         BIN_TO_UUID(b.vehicle_id,1) as vehicle_id,
         b.user_id,
         v.user_id AS owner_id,
         b.status,
         b.expires_at,
         b.start_time,
         b.end_time
       FROM bookings b
       JOIN vehicles v ON b.vehicle_id = v.id
       WHERE b.id = UUID_TO_BIN(?,1)
       LIMIT 1`,
      [bookingId]
    );

    if (rows.length === 0) throw new Error("Booking not found");

    const booking = rows[0];

    if (String(booking.user_id) !== String(userId)) {
      throw new Error("Unauthorized — this booking does not belong to you");
    }

    if (booking.status !== "LOCKED") {
      throw new Error("Booking cannot be confirmed");
    }

    if (new Date(booking.expires_at) < new Date()) {
      throw new Error("Booking expired");
    }

    const startUTC = new Date(booking.start_time);
    const endUTC   = new Date(booking.end_time);
    const slots    = generateTimeSlots(startUTC, endUTC);

    if (slots.length === 0) throw new Error("Invalid booking slots");

    for (const slot of slots) {
      const lockKey = `lock:vehicle:${booking.vehicle_id}:${slot}`;
      const lockOwner = await redis.get(lockKey);
      if (lockOwner !== bookingId) throw new Error("Vehicle lock lost");
    }

    const [updated]: any = await connection.execute(
      `UPDATE bookings SET status = 'CONFIRMED' WHERE id = UUID_TO_BIN(?,1) AND status = 'LOCKED'`,
      [bookingId]
    );
    if (updated.affectedRows !== 1) throw new Error("Booking cannot be confirmed");

    await connection.commit();

    await publishWithRetry({
      bookingId,
      vehicleId: booking.vehicle_id,
      userId: booking.user_id,
      ownerId: booking.owner_id,
      starttime: booking.start_time,
      endtime: booking.end_time,
    });

    await releaseLocks(booking.vehicle_id, slots, bookingId);

    return true;

  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}