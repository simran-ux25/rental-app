import { Request, Response } from 'express';
import { getBookingTracking } from '../services/bookingTrackingRepository';

export async function getAnalytics(req: Request, res: Response): Promise<void> {
  const { bookingId } = req.params;

  if (!bookingId || bookingId.trim() === '') {
    res.status(400).json({ error: 'bookingId is required' });
    return;
  }

  try {
    const row = await getBookingTracking(bookingId);

    if (!row) {
      res.status(404).json({ error: `No analytics found for bookingId: ${bookingId}` });
      return;
    }

    res.json({
      bookingId:   row.booking_id,
      vehicleId:   row.vehicle_id,
      userId:      row.user_id,
      currentLocation: row.current_lat !== null
        ? { lat: row.current_lat, lng: row.current_lng }
        : null,
      totalKm:       row.total_km,
      alerts: {
        alert90Sent:  row.alert_90_sent,
        alert100Sent: row.alert_100_sent,
      },
      updatedAt: row.updated_at,
    });
  } catch (err) {
    console.error('[AnalyticsController] Error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}
