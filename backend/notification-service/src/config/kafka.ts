import { Kafka, Consumer } from 'kafkajs';
import { config } from './env';

const kafka = new Kafka({
  clientId: 'notification-service',
  brokers:  config.kafka.brokers,
  retry:    { retries: 5 },
});

let consumer: Consumer | null = null;

export function getConsumer(): Consumer {
  if (!consumer) {
    consumer = kafka.consumer({ groupId: config.kafka.groupId });
  }
  return consumer;
}

export async function connectConsumer(): Promise<void> {
  await getConsumer().connect();
  console.log('[Kafka] Consumer connected');
}

export async function disconnectConsumer(): Promise<void> {
  if (consumer) {
    await consumer.disconnect();
    console.log('[Kafka] Consumer disconnected');
  }
}
