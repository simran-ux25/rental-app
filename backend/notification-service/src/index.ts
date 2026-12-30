import { collectDefaultMetrics, register } from "prom-client";
import express from 'express';
import { config }               from './config/env';
import { connectConsumer,
         getConsumer,
         disconnectConsumer }    from './config/kafka';
import { connectMySQL }         from './config/mysql';
import { verifyMailer }         from './mailer/mailer';
import { handleBookingConfirmed,
         BookingConfirmedEvent } from './handlers/bookingHandler';
import { handleDistanceAlert,

         DistanceAlertEvent }    from './handlers/alertHandler';

collectDefaultMetrics();

function parseBooking(raw: string | null): BookingConfirmedEvent | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (typeof d.bookingId === 'string' && typeof d.vehicleId === 'string' &&
        (typeof d.userId === 'string' || typeof d.userId === 'number') &&
        (typeof d.starttime === 'number' || typeof d.starttime === 'string'))
      return {
        ...d,
        userId:    String(d.userId),              // normalise to string
        starttime: typeof d.starttime === 'string'
          ? new Date(d.starttime).getTime()       // ISO string → ms
          : d.starttime,
        endtime: typeof d.endtime === 'string'
          ? new Date(d.endtime).getTime()
          : d.endtime,
      } as BookingConfirmedEvent;
    return null;
  } catch { return null; }
}

function parseAlert(raw: string | null): DistanceAlertEvent | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (typeof d.bookingId === 'string' && typeof d.userId === 'string' &&
        typeof d.totalKm === 'number' && typeof d.alertType === 'string')
      return d as DistanceAlertEvent;
    return null;
  } catch { return null; }
}

async function bootstrap(): Promise<void> {
  await connectMySQL();
  await connectConsumer();
  await verifyMailer();

  const consumer = getConsumer();

  await consumer.subscribe({ topic: config.kafka.topicBookingConfirmed, fromBeginning: false });
  await consumer.subscribe({ topic: config.kafka.topicAlertDistance,    fromBeginning: false });

  console.log(`[Kafka] Subscribed to: ${config.kafka.topicBookingConfirmed}, ${config.kafka.topicAlertDistance}`);

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      const raw = message.value?.toString() ?? null;

      if (topic === config.kafka.topicBookingConfirmed) {
        const event = parseBooking(raw);
        if (!event) {
          console.warn('[Consumer] Could not parse booking.confirmed:', raw);
          return;
        }
        try { await handleBookingConfirmed(event); }
        catch (err) { console.error('[Consumer] booking handler error:', err); }
        return;
      }

      if (topic === config.kafka.topicAlertDistance) {
        const event = parseAlert(raw);
        if (!event) return;
        try { await handleDistanceAlert(event); }
        catch (err) { console.error('[Consumer] alert handler error:', err); }
      }
    },
  });

  const app = express();
  app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  });
  app.use(express.json());
  app.get('/health', (_req, res) =>
    res.json({ status: 'ok', service: 'notification-service' })
  );
  app.listen(config.port, () => {
    console.log(`[HTTP] Notification service listening on port ${config.port}`);
  });

  const shutdown = async () => {
    console.log('\n[App] Shutting down...');
    await disconnectConsumer();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[App] Fatal startup error:', err);
  process.exit(1);
});
