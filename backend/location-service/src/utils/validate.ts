export interface LocationPayload {
  bookingId: string;
  lat: number;
  lng: number;
  timestamp: number;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateLocationPayload(data: unknown): ValidationResult {
  if (typeof data !== 'object' || data === null) {
    return { valid: false, error: 'Payload must be a JSON object' };
  }

  const payload = data as Record<string, unknown>;

  if (!payload.bookingId || typeof payload.bookingId !== 'string' || payload.bookingId.trim() === '') {
    return { valid: false, error: 'bookingId is required and must be a non-empty string' };
  }

  if (typeof payload.lat !== 'number' || payload.lat < -90 || payload.lat > 90) {
    return { valid: false, error: 'lat must be a number between -90 and 90' };
  }

  if (typeof payload.lng !== 'number' || payload.lng < -180 || payload.lng > 180) {
    return { valid: false, error: 'lng must be a number between -180 and 180' };
  }

  if (
    typeof payload.timestamp !== 'number' ||
    !Number.isFinite(payload.timestamp) ||
    payload.timestamp <= 0
  ) {
    return { valid: false, error: 'timestamp must be a valid positive number' };
  }

  return { valid: true };
}
