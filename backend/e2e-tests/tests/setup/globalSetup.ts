/**
 * globalSetup.ts
 * Runs ONCE before all tests.
 * Checks both DBs, flushes Redis vehicle locks, verifies vehicle seed.
 */
import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config({ path: ".env.test" });

export default async function globalSetup(): Promise<void> {
  console.log("\n🔧 [Global Setup] Running pre-flight checks...\n");

  // ── 1. rental_auth ─────────────────────────────────────────
  const authPool = mysql.createPool({
    host: process.env.AUTH_DB_HOST || "127.0.0.1",
    port: Number(process.env.AUTH_DB_PORT) || 3306,
    database: process.env.AUTH_DB_NAME || "rental_auth",
    user: process.env.AUTH_DB_USER || "root",
    password: process.env.AUTH_DB_PASSWORD || "",
    connectionLimit: 2,
  });

  try {
    await authPool.execute("SELECT 1");
    console.log(`  ✅ rental_auth      OK`);
  } catch (err: any) {
    throw new Error(`❌ Cannot connect to rental_auth: ${err.message}`);
  } finally {
    await authPool.end();
  }

  // ── 2. rental_inventory ────────────────────────────────────
  const inventoryPool = mysql.createPool({
    host: process.env.INVENTORY_DB_HOST || "127.0.0.1",
    port: Number(process.env.INVENTORY_DB_PORT) || 3306,
    database: process.env.INVENTORY_DB_NAME || "rental_inventory",
    user: process.env.INVENTORY_DB_USER || "root",
    password: process.env.INVENTORY_DB_PASSWORD || "",
    connectionLimit: 2,
  });

  try {
    await inventoryPool.execute("SELECT 1");
    console.log(`  ✅ rental_inventory OK`);

    // ── 3a. Cancel ALL LOCKED bookings from previous test runs ─
    // LOCKED bookings expire after 15min but during that window they block
    // new bookings via the DB overlap check. Cancel all of them unconditionally
    // since no legitimate booking should be in LOCKED state before tests run.
    const [cancelLocked] = await inventoryPool.execute<mysql.ResultSetHeader>(
      `UPDATE bookings SET status = 'CANCELLED'
       WHERE status = 'LOCKED'`
    );
    if (cancelLocked.affectedRows > 0) {
      console.log(`  🔄 Cancelled ${cancelLocked.affectedRows} stale LOCKED booking(s)`);
    }

    // ── 3b. Cancel CONFIRMED bookings that haven't ended yet from previous runs ─
    // Use UTC_TIMESTAMP() not NOW() — booking times are stored in UTC but MySQL
    // server timezone may differ (e.g. IST +5:30), causing NOW() to mismatch.
    const [cancelConfirmed] = await inventoryPool.execute<mysql.ResultSetHeader>(
      `UPDATE bookings SET status = 'CANCELLED'
       WHERE status = 'CONFIRMED' AND end_time > UTC_TIMESTAMP()`
    );
    if (cancelConfirmed.affectedRows > 0) {
      console.log(`  🔄 Cancelled ${cancelConfirmed.affectedRows} future CONFIRMED booking(s) from previous runs`);
    }

    // ── 3c. Reset any stuck BOOKED vehicles from previous runs ─
    const [resetResult] = await inventoryPool.execute<mysql.ResultSetHeader>(
      `UPDATE vehicles SET booking_status = 'AVAILABLE'
       WHERE owner_status = 'ACTIVE' AND booking_status = 'BOOKED'`
    );
    if (resetResult.affectedRows > 0) {
      console.log(`  🔄 Reset ${resetResult.affectedRows} stuck BOOKED vehicle(s) → AVAILABLE`);
    }

    // ── 4. Vehicle seed check ──────────────────────────────────
    const city   = process.env.TEST_CITY_NAME            || "Pune";
    const prefix = process.env.TEST_VEHICLE_NAME_PREFIX  || "Activa";

    const [rows] = await inventoryPool.execute<mysql.RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt
       FROM vehicles v
       JOIN cities c ON c.id = v.city_id
       WHERE c.name = ?
         AND v.name LIKE ?
         AND v.owner_status = 'ACTIVE'
         AND v.booking_status = 'AVAILABLE'`,
      [city, `${prefix}%`]
    );

    const count = Number(rows[0].cnt);
    if (count === 0) {
      throw new Error(
        `❌ No AVAILABLE vehicles in "${city}" matching "${prefix}%"\n` +
        `   Seed at least one vehicle before running tests.`
      );
    }
    console.log(`  ✅ Vehicle seed     OK (${count} vehicle(s) in ${city})`);

  } finally {
    await inventoryPool.end();
  }

  // ── 5. Flush Redis vehicle lock keys ───────────────────────
  try {
    const { createClient } = await import("redis");
    const client = createClient({
      socket: {
        host: process.env.REDIS_HOST || "127.0.0.1",
        port: Number(process.env.REDIS_PORT) || 6379,
      },
      password: process.env.REDIS_PASSWORD || undefined,
    });

    await client.connect();
    const keys = await client.keys("lock:vehicle:*");
    if (keys.length > 0) {
      await client.del(keys);
      console.log(`  🔄 Flushed ${keys.length} stale Redis vehicle lock(s)`);
    } else {
      console.log(`  ✅ Redis locks      OK (no stale locks)`);
    }
    await client.disconnect();
  } catch (err: any) {
    // Redis flush failure is a warning, not a fatal error
    console.warn(`  ⚠️  Redis flush skipped: ${err.message}`);
    console.warn(`     Set REDIS_HOST/REDIS_PORT in .env.test if Redis is on a different host`);
  }

  console.log("\n🚀 All checks passed — starting tests...\n");
}