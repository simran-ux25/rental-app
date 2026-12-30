export const config = {
  port: parseInt(process.env.PORT || '5007', 10),

  jwtSecret: process.env.JWT_SECRET ,
  kafka: {
    brokers: (process.env.KAFKA_BROKER || 'localhost:9092').split(','),
    topicLocationRaw: process.env.KAFKA_TOPIC_LOCATION_RAW || 'location.raw',
    topicBookingConfirmed: process.env.KAFKA_TOPIC_BOOKING_CONFIRMED || 'booking.confirmed',
    bookingConsumerGroupId: process.env.KAFKA_BOOKING_GROUP_ID || 'location-service-booking-group',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
};
