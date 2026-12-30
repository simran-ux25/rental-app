//bookingcontroller.ts 
import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/authenticate";
import { createBooking, cancelBooking } from "../service/booking.service";
import { pool } from "../config/db";

export async function createBookingController(
  req: AuthenticatedRequest,
  res: Response
) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { vehicleId, startTime, endTime } = req.body;

    if (!vehicleId || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: "vehicleId, startTime and endTime are required"
      });
    }

    const result = await createBooking(String(userId), vehicleId, startTime, endTime);

    res.json({
      success: true,
      bookingId: result.bookingId,
      paymentUrl: result.paymentUrl
    });

  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export async function cancelBookingController(
  req: AuthenticatedRequest,
  res: Response
) {
  try {
    const userId = req.user?.userId;
    const id = req.params.id;

    if (!id || Array.isArray(id)) {
      return res.status(400).json({ success: false, message: "Invalid booking id" });
    }

    await cancelBooking(id, String(userId));

    res.json({ success: true, message: "Booking cancelled" });

  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export const getOwnerUpcomingBookings = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const ownerId = req.user.userId;

    const [rows]: any = await pool.execute(
      `
      SELECT
        BIN_TO_UUID(b.id, 1) AS booking_id,
        BIN_TO_UUID(b.vehicle_id, 1) AS vehicle_id,
        v.name AS vehicle_name,
        v.registration_number,
        b.user_id AS renter_id,
        b.status,
        b.start_time,
        b.end_time,
        b.created_at,
        CASE
          WHEN b.start_time > NOW() THEN 'UPCOMING'
          WHEN b.start_time <= NOW() AND b.end_time > NOW() THEN 'ONGOING'
        END AS booking_phase
      FROM bookings b
      JOIN vehicles v ON b.vehicle_id = v.id
      WHERE v.user_id = ?
        AND v.owner_status != 'DELETED'
        AND b.status = 'CONFIRMED'
        AND b.end_time > NOW()
      ORDER BY b.start_time ASC
      `,
      [ownerId]
    );

    return res.status(200).json({
      count: rows.length,
      bookings: rows
    });

  } catch (error) {
    console.error("Owner bookings error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};
