import { Kafka } from "kafkajs";

const kafka = new Kafka({
  clientId: "inventory-service",
  brokers: [process.env.KAFKA_BROKER || "localhost:9092"]
});

export const consumer = kafka.consumer({
  groupId: "inventory-service-group"
});