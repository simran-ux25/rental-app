import mysql from 'mysql2/promise';
import { config } from './env';

// Single pool — no specific database selected here because we query across
// rental_auth and rental_inventory using fully-qualified table names.
let pool: mysql.Pool | null = null;

export function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      host:               config.mysql.host,
      port:               config.mysql.port,
      user:               config.mysql.user,
      password:           config.mysql.password,
      waitForConnections: true,
      connectionLimit:    10,
    });
  }
  return pool;
}

export async function connectMySQL(): Promise<void> {
  await getPool().execute('SELECT 1');
  console.log('[MySQL] Connected');
}
