import { collectDefaultMetrics, register } from "prom-client";
import express from 'express';

import { WebSocketServer } from 'ws';
import { config } from './config/env';
import { connectRedis } from './config/redis';
import { connectProducer, connectBookingConsumer, disconnectAll } from './config/kafka';
import { authenticate } from './middleware/auth';
import { getLocation } from './controllers/locationController';
import { handleWebSocketConnection } from './services/wsHandler';
import { authenticateSocket } from './services/wsAuth';
import { startRealtime } from './services/realtime';
import { startBookingConsumer } from './services/bookingConsumer';

collectDefaultMetrics();

async function bootstrap(): Promise<void> {
  await connectRedis();
  await startRealtime();
  await connectProducer();
  await connectBookingConsumer();
  await startBookingConsumer();

  const app = express();
  app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  });
  app.use(express.json());

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'location-service' }));

  // Live location — requires JWT; ownership enforced inside the controller
  app.get('/api/location/:bookingId', authenticate, getLocation);

  const server = app.listen(config.port, () => {
    console.log(`[HTTP] Location service listening on port ${config.port}`);
  });

 
  const wss = new WebSocketServer({
    server,
    verifyClient: ({ req }: { req: import('http').IncomingMessage }) => authenticateSocket(req) !== null,
    handleProtocols: (protocols) => (protocols.has('bearer') ? 'bearer' : false),
  });
  wss.on('connection', (ws, req) => {
    const remoteAddress = req.socket.remoteAddress ?? 'unknown';
    handleWebSocketConnection(ws, remoteAddress, authenticateSocket(req)!);
  });
  console.log(`[WS] WebSocket server listening on port ${config.port}`);

  const shutdown = async () => {
    console.log('\n[App] Shutting down...');
    wss.close();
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


