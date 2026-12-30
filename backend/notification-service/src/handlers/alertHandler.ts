import { sendEmail } from '../mailer/mailer';
import { getUserRecipient }      from '../recipients/userRecipient';
import { getOperatorRecipient }  from '../recipients/operatorRecipient';
import * as template             from '../templates/distanceAlertTemplate';

export interface DistanceAlertEvent {
  bookingId: string;
  vehicleId: string;
  userId:    string;
  totalKm:   number;
  limitKm:   number;
  alertType: '90_percent' | '100_percent';
  timestamp: number;
}

export async function handleDistanceAlert(event: DistanceAlertEvent): Promise<void> {
  console.log(
    `[AlertHandler] Processing ${event.alertType} alert | ` +
    `bookingId: ${event.bookingId} | ${event.totalKm.toFixed(3)}km / ${event.limitKm}km`
  );

  const data = {
    bookingId: event.bookingId,
    vehicleId: event.vehicleId,
    totalKm:   event.totalKm,
    limitKm:   event.limitKm,
    alertType: event.alertType,
  };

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
    const { subject, html } = template.forOperator(data);
    sends.push(sendEmail({ to: operator.email, subject, html }));
  }

  // Owner notifications disabled for now — uncomment when ready:
  // if (owner) {
  //   const { subject, html } = template.forOwner(data);
  //   sends.push(sendEmail({ to: owner.email, subject, html }));
  // }

  const results = await Promise.allSettled(sends);
  results.forEach((r) => {
    if (r.status === 'rejected') {
      console.error('[AlertHandler] Email send failed:', r.reason);
    }
  });
}
