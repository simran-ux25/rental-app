import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { getLatestLocation } from '../services/locationService';
import { getBookingWindow } from '../services/bookingWindowService';

/**
 * GET /api/location/:bookingId
 *
 * Returns the live location of a rented vehicle.
 *
 * Access rules:
 *   - OPERATOR role  → can view any booking's location (fleet operations)
 *   - OWNER role     → can only view bookings for their own vehicles
 *   - All others     → 403 Forbidden
 *
 * The vehicle ownership is enforced by comparing req.user.userId against
 * the ownerId stored in the BookingWindow (written by the booking consumer
 * when a booking.confirmed Kafka event arrives).
 */
export async function getLocation(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { bookingId } = req.params;

  // ── 1. Validate bookingId param ──────────────────────────────────────────
  if (!bookingId || bookingId.trim() === '') {
    res.status(400).json({ error: 'bookingId is required' });
    return;
  }

  // ── 2. Caller must be authenticated (middleware guarantees req.user exists,
  //       but we guard here for TypeScript and defensive safety) ─────────────
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { userId, role } = req.user;

  // ── 3. Only OPERATOR and OWNER roles are permitted ───────────────────────
  if (role !== 'OPERATOR' && role !== 'OWNER') {
    res.status(403).json({
      error: 'Forbidden: only vehicle owners and operators can view live location',
    });
    return;
  }

  try {
    // ── 4. Load the booking window — contains vehicleId, ownerId, time range ─
    const window = await getBookingWindow(bookingId);

    if (!window) {
      res.status(404).json({
        error: `No active booking window found for bookingId: ${bookingId}`,
      });
      return;
    }

    // ── 5. OWNER: enforce that this vehicle belongs to the caller ────────────
    //      OPERATOR: skip ownership check — can see all vehicles
    if (role === 'OWNER' && String(window.ownerId) !== String(userId)) {
      res.status(403).json({
        error: 'Forbidden: this vehicle does not belong to your account',
      });
      return;
    }

    // ── 6. Fetch the live location from Redis ────────────────────────────────
    const location = await getLatestLocation(bookingId);

    if (!location) {
      res.status(404).json({
        error: `No location data found for bookingId: ${bookingId}`,
      });
      return;
    }

    res.json({
      bookingId,
      vehicleId: window.vehicleId,
      ...location,
    });

  } catch (err) {
    console.error('[LocationController] Error fetching location:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}
