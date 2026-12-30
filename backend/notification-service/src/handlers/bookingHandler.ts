import { sendEmail } from '../mailer/mailer';
import { getUserRecipient }      from '../recipients/userRecipient';
import { getOperatorRecipient }  from '../recipients/operatorRecipient';
import * as template             from '../templates/bookingConfirmedTemplate';

export interface BookingConfirmedEvent {
  bookingId: string;
  vehicleId: string;
  userId:    string;
  starttime: number;
  endtime:   number;
}

export async function handleBookingConfirmed(event: BookingConfirmedEvent): Promise<void> {
  console.log(`[BookingHandler] Processing bookingId: ${event.bookingId}`);

  const data = {
    bookingId: event.bookingId,
    vehicleId: event.vehicleId,
    startTime: event.starttime,
    endTime:   event.endtime,
  };

  // Resolve recipients in parallel
  const [user, operator] = await Promise.all([
    getUserRecipient(event.userId),
    Promise.resolve(getOperatorRecipient()),
  ]);

  // Owner: resolved but not notified yet — placeholder for future
  // const owner = await getOwnerRecipientByVehicleId(event.vehicleId);

  const sends: Promise<void>[] = [];

  if (user) {
    const { subject, html } = template.forUser(data, user.name);
    sends.push(sendEmail({ to: user.email, subject, html }));
  }

  if (operator) {
    const userName = user?.name ?? event.userId;
    const { subject, html } = template.forOperator(data, userName);
    sends.push(sendEmail({ to: operator.email, subject, html }));
  }

  // Owner notifications disabled for now — uncomment when ready:
  // if (owner) {
  //   const { subject, html } = template.forOwner(data, user?.name ?? event.userId);
  //   sends.push(sendEmail({ to: owner.email, subject, html }));
  // }

  const results = await Promise.allSettled(sends);
  results.forEach((r) => {
    if (r.status === 'rejected') {
      console.error('[BookingHandler] Email send failed:', r.reason);
    }
  });
}
