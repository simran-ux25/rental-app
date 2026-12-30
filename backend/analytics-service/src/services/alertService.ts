import { getProducer } from '../config/kafka';
import { config } from '../config/env';

export type AlertType = '90_percent' | '100_percent';

export interface DistanceAlert {
  bookingId: string;
  vehicleId: string;
  userId:    string;
  totalKm:   number;
  limitKm:   number;
  alertType: AlertType;
  timestamp: number;
}

export async function publishDistanceAlert(alert: DistanceAlert): Promise<void> {
  const producer = getProducer();

  await producer.send({
    topic: config.kafka.topicAlertDistance,
    messages: [
      {
        key:   alert.bookingId,
        value: JSON.stringify(alert),
      },
    ],
  });

  console.log(
    `[Alert] Published ${alert.alertType} alert for bookingId: ${alert.bookingId} ` +
    `| totalKm: ${alert.totalKm.toFixed(3)} / ${alert.limitKm}km`
  );
}
