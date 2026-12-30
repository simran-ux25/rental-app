const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { randomUUID } = require("node:crypto");
const { pool } = require("../dist/config/db");
const { redis, connectRedis } = require("../dist/config/redis");
const { producer } = require("../dist/config/kafka");
const svc = require("../dist/service/booking.service");
const { expireBookings } = require("../dist/workers/expiration.worker");

const published = [];
producer.send = async (m) => published.push(m); // no broker needed

// Needs MySQL 8 (UUID_TO_BIN, BIN_TO_UUID)
const vehicle = async () => {
  const id = randomUUID();
  await pool.execute("INSERT INTO vehicles VALUES (UUID_TO_BIN(?,1), 7)", [id]);
  return id;
};
const status = async (id) =>
  (await pool.execute("SELECT status FROM bookings WHERE id = UUID_TO_BIN(?,1)", [id]))[0][0].status;
const at = (h, m = 0) => new Date(Date.UTC(2030, 0, 1, h, m));

before(async () => { await connectRedis(); });
after(async () => { await pool.end(); await redis.quit(); });

test("two users booking the same slot: exactly one wins", async () => {
  const v = await vehicle();
  const results = await Promise.allSettled([1, 2].map((u) => svc.createBooking(u, v, at(10), at(12))));
  assert.strictEqual(results.filter((r) => r.status === "fulfilled").length, 1);
});

test("repeated concurrent bookings never double-book", async () => {
  for (let i = 0; i < 100; i++) {
    const v = await vehicle();
    const late = new Promise((r) => setTimeout(r, i % 5)).then(() => svc.createBooking(2, v, at(10), at(11)));
    const results = await Promise.allSettled([svc.createBooking(1, v, at(10), at(11)), late, svc.createBooking(3, v, at(10), at(11))]);
    assert.ok(results.filter((r) => r.status === "fulfilled").length <= 1, `double booking in round ${i}`);
  }
});

test("partially overlapping hours are rejected", async () => {
  const v = await vehicle();
  await svc.createBooking(1, v, at(10, 30), at(11, 30));
  await assert.rejects(svc.createBooking(2, v, at(11), at(12)), /already booked/);
});

test("confirm moves LOCKED to CONFIRMED and publishes an event", async () => {
  const v = await vehicle();
  const { bookingId } = await svc.createBooking(1, v, at(14), at(15));
  await svc.confirmBooking(bookingId, 1);
  assert.strictEqual(await status(bookingId), "CONFIRMED");
  assert.strictEqual(published.length, 1);
});

test("expired locks are marked EXPIRED and the slot frees up", async () => {
  const v = await vehicle();
  const { bookingId } = await svc.createBooking(1, v, at(16), at(17));
  await pool.execute("UPDATE bookings SET expires_at = '2000-01-01' WHERE id = UUID_TO_BIN(?,1)", [bookingId]);
  await expireBookings();
  assert.strictEqual(await status(bookingId), "EXPIRED");
  await svc.createBooking(2, v, at(16), at(17));
});
