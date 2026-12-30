export const config = {
  port: parseInt(process.env.PORT || '5005', 10),
  kafka: {
    brokers: (process.env.KAFKA_BROKER || 'localhost:9092').split(','),
    topicLocationRaw:      process.env.KAFKA_TOPIC_LOCATION_RAW      || 'location.raw',
    topicBookingConfirmed: process.env.KAFKA_TOPIC_BOOKING_CONFIRMED  || 'booking.confirmed',
    topicAlertDistance:    process.env.KAFKA_TOPIC_ALERT_DISTANCE     || 'alert.distance',
    groupId:               process.env.KAFKA_GROUP_ID                 || 'analytics-group',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
  mysql: {
    host:     process.env.MYSQL_HOST     || 'localhost',
    port:     parseInt(process.env.MYSQL_PORT || '3306', 10),
    user:     process.env.MYSQL_USER     || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'vehicle_tracking',
  },
  limits: {
    maxBookingKm:           parseFloat(process.env.MAX_BOOKING_KM          || '20'),
    alertThresholdPercent:  parseFloat(process.env.ALERT_THRESHOLD_PERCENT || '90'),
  },
};
