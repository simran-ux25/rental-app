export interface BookingConfirmedData {
  bookingId: string;
  vehicleId: string;
  startTime: number;
  endTime:   number;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
  });
}

function base(title: string, color: string, body: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
      <div style="background:${color};padding:16px 24px;border-radius:8px 8px 0 0;">
        <h2 style="margin:0;color:#fff;">${title}</h2>
      </div>
      <div style="background:#f9f9f9;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e0e0e0;">
        ${body}
        <p style="margin:16px 0 0;font-size:12px;color:#aaa;">RideRental — automated notification</p>
      </div>
    </div>`;
}

function table(rows: [string, string][]): string {
  return `<table style="width:100%;border-collapse:collapse;">${
    rows.map(([k, v]) =>
      `<tr>
        <td style="padding:6px 0;color:#666;width:140px;">${k}</td>
        <td style="padding:6px 0;font-weight:bold;">${v}</td>
      </tr>`
    ).join('')
  }</table>`;
}

export function forUser(data: BookingConfirmedData, userName: string): { subject: string; html: string } {
  return {
    subject: `Booking Confirmed — ${data.bookingId}`,
    html: base('Booking Confirmed', '#1D9E75', `
      <p style="margin:0 0 16px;">Hi ${userName}, your booking is confirmed.</p>
      ${table([
        ['Booking ID',  data.bookingId],
        ['Vehicle ID',  data.vehicleId],
        ['Start time',  formatDate(data.startTime)],
        ['End time',    formatDate(data.endTime)],
      ])}
      <p style="margin:12px 0 0;font-size:13px;color:#555;">
        Please be at the pickup location on time. Have a great ride!
      </p>
    `),
  };
}

export function forOperator(data: BookingConfirmedData, userName: string): { subject: string; html: string } {
  return {
    subject: `New Booking — ${data.bookingId}`,
    html: base('New Booking Confirmed', '#185FA5', `
      <p style="margin:0 0 16px;">A new booking has been confirmed.</p>
      ${table([
        ['Booking ID',  data.bookingId],
        ['Vehicle ID',  data.vehicleId],
        ['Renter',      userName],
        ['Start time',  formatDate(data.startTime)],
        ['End time',    formatDate(data.endTime)],
      ])}
    `),
  };
}

// Owner template — ready but not dispatched yet
export function forOwner(data: BookingConfirmedData, userName: string): { subject: string; html: string } {
  return {
    subject: `Your vehicle has been booked — ${data.vehicleId}`,
    html: base('Vehicle Booked', '#534AB7', `
      <p style="margin:0 0 16px;">Your vehicle has a new confirmed booking.</p>
      ${table([
        ['Booking ID',  data.bookingId],
        ['Vehicle ID',  data.vehicleId],
        ['Renter',      userName],
        ['Start time',  formatDate(data.startTime)],
        ['End time',    formatDate(data.endTime)],
      ])}
    `),
  };
}
