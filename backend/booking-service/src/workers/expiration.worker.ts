import { generateTimeSlots, releaseLocks } from "../service/booking.service";
//workers/expiration.worker.ts
import { pool } from "../config/db";

// ✅ same helper used in service (keep logic identical)
export async function expireBookings() {
  try {

    // ✅ fetch time range also (important)
    const [rows]: any = await pool.execute(
      `SELECT 
         BIN_TO_UUID(id,1) as booking_id,
         BIN_TO_UUID(vehicle_id,1) as vehicle_id,
         start_time,
         end_time
       FROM bookings
       WHERE status = 'LOCKED'
       AND expires_at < NOW()`
    );

    for (const booking of rows) {

      // ✅ generate slots for this booking
      const slots = generateTimeSlots(
        new Date(booking.start_time),
        new Date(booking.end_time)
      );

      // only expire if it is still LOCKED (it may have just been confirmed)
      const [result]: any = await pool.execute(
        `UPDATE bookings SET status = 'EXPIRED' WHERE id = UUID_TO_BIN(?,1) AND status = 'LOCKED'`,
        [booking.booking_id]
      );
      if (result.affectedRows !== 1) continue;
      await releaseLocks(booking.vehicle_id, slots, booking.booking_id);

      console.log(`Expired booking ${booking.booking_id}`);
    }

  } catch (err) {
    console.error("Expiration worker error:", err);
  }
}

export function startExpirationWorker() {
  setInterval(expireBookings, 60000); // every 1 minute
}