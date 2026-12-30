import { Kafka, Producer, Consumer } from 'kafkajs';
import { config } from './env';

const kafka = new Kafka({
  clientId: 'location-service',
  brokers: config.kafka.brokers,
  retry: { retries: 5 },
});

let producer: Producer | null = null;
let bookingConsumer: Consumer | null = null;

export function getProducer(): Producer {
  if (!producer) {
    producer = kafka.producer();
  }
  return producer;
}

export function getBookingConsumer(): Consumer {
  if (!bookingConsumer) {
    bookingConsumer = kafka.consumer({ groupId: config.kafka.bookingConsumerGroupId });
  }
  return bookingConsumer;
}

export async function connectProducer(): Promise<void> {
  await getProducer().connect();
  console.log('[Kafka] Producer connected');
}

export async function connectBookingConsumer(): Promise<void> {
  await getBookingConsumer().connect();
  console.log('[Kafka] Booking consumer connected');
}

export async function disconnectAll(): Promise<void> {
  if (producer) {
    await producer.disconnect();
    console.log('[Kafka] Producer disconnected');
  }
  if (bookingConsumer) {
    await bookingConsumer.disconnect();
    console.log('[Kafka] Booking consumer disconnected');
  }
}
