import mysql from 'mysql2/promise';
import { config } from '../config/env';

let pool: mysql.Pool | null = null;

export function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      host:               config.mysql.host,
      port:               config.mysql.port,
      user:               config.mysql.user,
      password:           config.mysql.password,
      database:           config.mysql.database,
      waitForConnections: true,
      connectionLimit:    10,
    });
  }
  return pool;
}

export async function initDatabase(): Promise<void> {
  const pool = getPool();

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS booking_tracking (
      booking_id     VARCHAR(255)   NOT NULL PRIMARY KEY,
      vehicle_id     VARCHAR(255)   NOT NULL,
      user_id        VARCHAR(255)   NOT NULL,
      current_lat    DECIMAL(10,7)  DEFAULT NULL,
      current_lng    DECIMAL(10,7)  DEFAULT NULL,
      total_km       DECIMAL(10,4)  NOT NULL DEFAULT 0,
      alert_90_sent  BOOLEAN        NOT NULL DEFAULT FALSE,
      alert_100_sent BOOLEAN        NOT NULL DEFAULT FALSE,
      created_at     TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at     TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  console.log('[MySQL] Table booking_tracking ready');
}

export async function connectMySQL(): Promise<void> {
  // Test the connection by running a simple query
  const pool = getPool();
  await pool.execute('SELECT 1');
  console.log('[MySQL] Connected');
}
