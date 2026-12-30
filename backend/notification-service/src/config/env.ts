export const config = {
  port: parseInt(process.env.PORT || '5006', 10),

  kafka: {
    brokers:               (process.env.KAFKA_BROKER || 'localhost:9092').split(','),
    topicBookingConfirmed: process.env.KAFKA_TOPIC_BOOKING_CONFIRMED || 'booking.confirmed',
    topicAlertDistance:    process.env.KAFKA_TOPIC_ALERT_DISTANCE    || 'alert.distance',
    groupId:               process.env.KAFKA_GROUP_ID                || 'notification-group',
  },

  mysql: {
    host:     process.env.MYSQL_HOST     || 'localhost',
    port:     parseInt(process.env.MYSQL_PORT || '3306', 10),
    user:     process.env.MYSQL_USER     || 'root',
    password: process.env.MYSQL_PASSWORD || '',
  },
   authDb: {                          // ← ADD THIS
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE || 'booking_tracking_db',
  },
  inventoryDb: {                     // ← ADD THIS
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE || 'booking_tracking_db',
  },

  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },

  email: {
    fromName:      process.env.EMAIL_FROM_NAME || 'RideRental Platform',
    operatorEmail: process.env.OPERATOR_EMAIL  || 'simrangavade8@gmail.com',
  },
};
