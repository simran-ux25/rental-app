import { Kafka, Consumer, Producer } from 'kafkajs';
import { config } from './env';

const kafka = new Kafka({
  clientId: 'analytics-service',
  brokers: config.kafka.brokers,
  retry: { retries: 5 },
});

let consumer: Consumer | null = null;
let producer: Producer | null = null;

export function getConsumer(): Consumer {
  if (!consumer) {
    consumer = kafka.consumer({ groupId: config.kafka.groupId });
  }
  return consumer;
}

export function getProducer(): Producer {
  if (!producer) {
    producer = kafka.producer();
  }
  return producer;
}

export async function connectConsumer(): Promise<void> {
  await getConsumer().connect();
  console.log('[Kafka] Consumer connected');
}

export async function connectProducer(): Promise<void> {
  await getProducer().connect();
  console.log('[Kafka] Producer connected');
}

export async function disconnectAll(): Promise<void> {
  if (consumer) await consumer.disconnect();
  if (producer) await producer.disconnect();
  console.log('[Kafka] Disconnected');
}
