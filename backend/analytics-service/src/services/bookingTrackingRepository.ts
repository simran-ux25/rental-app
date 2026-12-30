import { getPool } from '../db/mysql';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

export interface BookingTrackingRow {
  booking_id:     string;
  vehicle_id:     string;
  user_id:        string;
  current_lat:    number | null;
  current_lng:    number | null;
  total_km:       number;
  alert_90_sent:  boolean;
  alert_100_sent: boolean;
  created_at:     Date;
  updated_at:     Date;
}

// Called when booking.confirmed is consumed — creates the row
export async function insertBookingTracking(
  bookingId: string,
  vehicleId: string,
  userId:    string
): Promise<void> {
  const pool = getPool();
  await pool.execute<ResultSetHeader>(
    `INSERT IGNORE INTO booking_tracking (booking_id, vehicle_id, user_id)
     VALUES (?, ?, ?)`,
    [bookingId, vehicleId, userId]
  );
}

// Fetch current row from MySQL (used for alert flag checking)
export async function getBookingTracking(
  bookingId: string
): Promise<BookingTrackingRow | null> {
  const pool = getPool();
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM booking_tracking WHERE booking_id = ?',
    [bookingId]
  );
  if (rows.length === 0) return null;
  return rows[0] as BookingTrackingRow;
}

// Called on every GPS point — updates location + distance + alert flags atomically
export async function updateBookingLocation(
  bookingId:    string,
  lat:          number,
  lng:          number,
  totalKm:      number,
  alert90Sent:  boolean,
  alert100Sent: boolean
): Promise<void> {
  const pool = getPool();
  await pool.execute<ResultSetHeader>(
    `UPDATE booking_tracking
     SET current_lat    = ?,
         current_lng    = ?,
         total_km       = ?,
         alert_90_sent  = ?,
         alert_100_sent = ?
     WHERE booking_id = ?`,
    [lat, lng, totalKm, alert90Sent, alert100Sent, bookingId]
  );
}
