import { collectDefaultMetrics, register } from "prom-client";
import express from 'express';
import { config } from './config/env';
import { connectRedis } from './config/redis';
import { connectConsumer, connectProducer, disconnectAll } from './config/kafka';
import { connectMySQL, initDatabase } from './db/mysql';
import { startConsumer } from './services/kafkaConsumer';
import { getAnalytics } from './controllers/analyticsController';

collectDefaultMetrics();

async function bootstrap(): Promise<void> {
  await connectRedis();
  await connectMySQL();
  await initDatabase();
  await connectConsumer();
  await connectProducer();
  await startConsumer();

  const app = express();
  app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  });
  app.use(express.json());

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'analytics-service' }));
  app.get('/api/analytics/:bookingId', getAnalytics);

  app.listen(config.port, () => {
    console.log(`[HTTP] Analytics service listening on port ${config.port}`);
  });

  const shutdown = async () => {
    console.log('\n[App] Shutting down...');
    await disconnectAll();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[App] Fatal startup error:', err);
  process.exit(1);
});
