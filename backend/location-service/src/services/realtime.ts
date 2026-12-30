import Redis from 'ioredis';
import { WebSocket } from 'ws';
import { getRedisClient } from '../config/redis';

// Redis pub/sub, so an update reaches subscribers connected to any replica
const channels = new Map<string, Set<WebSocket>>();
let subscriber: Redis;

export async function startRealtime(): Promise<void> {
  subscriber = getRedisClient().duplicate({ lazyConnect: false });
  subscriber.on('message', (channel, message) => {
    for (const ws of channels.get(channel) ?? []) {
      if (ws.readyState === WebSocket.OPEN) ws.send(message);
    }
  });
}

export async function join(channel: string, ws: WebSocket): Promise<void> {
  if (!channels.has(channel)) {
    channels.set(channel, new Set());
    await subscriber.subscribe(channel);
  }
  channels.get(channel)!.add(ws);
  ws.once('close', () => channels.get(channel)?.delete(ws));
}

export async function push(channel: string, body: object): Promise<void> {
  await getRedisClient().publish(channel, JSON.stringify(body));
}
