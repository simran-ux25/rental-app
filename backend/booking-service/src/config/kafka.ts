import { Kafka } from "kafkajs";

const kafka = new Kafka({
  clientId: "booking-service",
  brokers: (process.env.KAFKA_BROKER || "localhost:9092").split(",")
});

export const producer = kafka.producer();