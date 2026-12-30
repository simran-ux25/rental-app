export type AlertType = '90_percent' | '100_percent';

export interface DistanceAlertData {
  bookingId: string;
  vehicleId: string;
  totalKm:   number;
  limitKm:   number;
  alertType: AlertType;
}

function fmt(km: number): string { return km.toFixed(2); }

function base(title: string, color: string, textColor: string, body: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
      <div style="background:${color};padding:16px 24px;border-radius:8px 8px 0 0;">
        <h2 style="margin:0;color:${textColor};">${title}</h2>
      </div>
      <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e0e0e0;">
        ${body}
        <p style="margin:16px 0 0;font-size:12px;color:#aaa;">RideRental — automated alert</p>
      </div>
    </div>`;
}

function table(rows: [string, string][]): string {
  return `<table style="width:100%;border-collapse:collapse;">${
    rows.map(([k, v]) =>
      `<tr>
        <td style="padding:6px 0;color:#666;width:160px;">${k}</td>
        <td style="padding:6px 0;font-weight:bold;">${v}</td>
      </tr>`
    ).join('')
  }</table>`;
}

export function forUser(data: DistanceAlertData, userName: string): { subject: string; html: string } {
  const is90      = data.alertType === '90_percent';
  const remaining = Math.max(0, data.limitKm - data.totalKm);
  const pct       = ((data.totalKm / data.limitKm) * 100).toFixed(1);

  return {
    subject: is90
      ? `⚠️ Your trip is at 90% of the distance limit`
      : `🚨 Your trip has reached the distance limit`,
    html: base(
      is90 ? '⚠️ Distance Warning' : '🚨 Limit Reached',
      is90 ? '#FAEEDA' : '#FCEBEB',
      is90 ? '#854F0B' : '#A32D2D',
      `<p style="margin:0 0 16px;">Hi ${userName},</p>
      ${table([
        ['Booking ID',  data.bookingId],
        ['Distance used', `${fmt(data.totalKm)} km of ${data.limitKm} km (${pct}%)`],
        ['Remaining',   `${fmt(remaining)} km`],
      ])}
      <p style="margin:12px 0 0;font-size:13px;color:#555;">
        ${is90
          ? 'You are approaching the allowed distance. Please plan your return.'
          : 'You have reached the allowed distance for this booking.'}
      </p>`
    ),
  };
}

export function forOperator(data: DistanceAlertData): { subject: string; html: string } {
  const is90      = data.alertType === '90_percent';
  const remaining = Math.max(0, data.limitKm - data.totalKm);
  const pct       = ((data.totalKm / data.limitKm) * 100).toFixed(1);

  return {
    subject: is90
      ? `⚠️ Vehicle ${data.vehicleId} at 90% distance limit`
      : `🚨 Vehicle ${data.vehicleId} reached distance limit`,
    html: base(
      is90 ? '⚠️ Distance Warning' : '🚨 Limit Reached',
      is90 ? '#FAEEDA' : '#FCEBEB',
      is90 ? '#854F0B' : '#A32D2D',
      table([
        ['Booking ID',    data.bookingId],
        ['Vehicle ID',    data.vehicleId],
        ['Distance used', `${fmt(data.totalKm)} km of ${data.limitKm} km (${pct}%)`],
        ['Remaining',     `${fmt(remaining)} km`],
      ])
    ),
  };
}

// Owner template — ready but not dispatched yet
export function forOwner(data: DistanceAlertData): { subject: string; html: string } {
  const is90 = data.alertType === '90_percent';
  return {
    subject: is90
      ? `⚠️ Your vehicle is at 90% of the trip distance limit`
      : `🚨 Your vehicle has reached the trip distance limit`,
    html: base(
      is90 ? '⚠️ Distance Warning' : '🚨 Limit Reached',
      is90 ? '#FAEEDA' : '#FCEBEB',
      is90 ? '#854F0B' : '#A32D2D',
      table([
        ['Booking ID',    data.bookingId],
        ['Vehicle ID',    data.vehicleId],
        ['Distance used', `${fmt(data.totalKm)} km of ${data.limitKm} km`],
      ])
    ),
  };
}
