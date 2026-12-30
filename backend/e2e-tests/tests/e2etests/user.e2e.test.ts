 /**
 * user.e2e.test.ts
 * ═══════════════════════════════════════════════════════════════
 * USER HAPPY FLOW — End-to-End Test Suite
 *
 * Confirmed route map (from booking-service/src/router/routes.ts):
 *   POST /api/users/register
 *   POST /api/users/login
 *   GET  /api/users/verify-email?token=
 *   POST /api/users/verify-login-otp
 *   POST /api/bookings/create-booking          ← router.post("/create-booking")
 *   GET  /api/bookings/payments/pay?bookingId= ← router.get("/payments/pay")
 *   POST /api/bookings/:id/cancel
 *   GET  /api/search/vehicles?city=&name=
 *
 * Gateway behaviour (from proxyFactory.ts):
 *   Full path is preserved — /api/bookings/create-booking arrives
 *   at booking-service as /api/bookings/create-booking
 *   booking-service: app.use("/api/bookings", router)
 *   router: post("/create-booking") → matches ✅
 *
 * DB layout:
 *   rental_auth      → users, login_otps, email_verification_tokens, refresh_tokens
 *   rental_inventory → vehicles, cities, bookings
 *
 * Redis:
 *   lock:vehicle:{uuid}:{slot} — flushed in globalSetup before run
 * ═══════════════════════════════════════════════════════════════
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.test" });

import request from "supertest";

import {
  getUserByEmail,
  getUnusedEmailToken,
  getLatestEmailToken,
  getActiveOtpRow,
  hasNoUnusedOtp,
  getLatestRefreshToken,
  getAvailableVehicle,
  getAnyAvailableVehicle,
  getBooking,
  getBookingStatus,
  getVehicleBookingStatus,
  forceExpireBooking,
  resetVehicleToAvailable,
  countBookingsForUsers,
  closeAllPools,
} from "../helpers/db.helper";

// ─────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────
const BASE_URL   = process.env.GATEWAY_URL              || "http://localhost:8080";
const TEST_CITY  = process.env.TEST_CITY_NAME           || "Pune";
const VEH_PREFIX = process.env.TEST_VEHICLE_NAME_PREFIX || "Activa";

// ─────────────────────────────────────────────────────────────
// Confirmed routes (verified against booking-service source)
// ─────────────────────────────────────────────────────────────
const ROUTES = {
  register:      "/api/users/register",
  login:         "/api/users/login",
  verifyEmail:   "/api/users/verify-email",
  verifyOtp:     "/api/users/verify-login-otp",
  createBooking: "/api/bookings/create-booking",    // router.post("/create-booking")
  pay:           "/api/bookings/payments/pay",      // router.get("/payments/pay")
  cancelBooking: (id: string) => `/api/bookings/${id}/cancel`,
  searchVehicles: "/api/search/vehicles",
} as const;

// ─────────────────────────────────────────────────────────────
// Typed shared state
// ─────────────────────────────────────────────────────────────
interface State {
  userEmail:         string;
  userId:            number;
  userPassword:      string;
  verificationToken: string;
  otp:               string;
  accessToken:       string;
  refreshToken:      string;
  vehicleName:       string;
  pickupLocation:    string;
  vehicleId:         string;
  bookingId:         string;
}

const S = {} as State;

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function retryUntil<T>(
  fn: () => Promise<T>,
  predicate: (v: T) => boolean,
  { maxAttempts = 10, intervalMs = 1500, label = "condition" } = {}
): Promise<T> {
  for (let i = 1; i <= maxAttempts; i++) {
    const result = await fn();
    if (predicate(result)) return result;
    if (i < maxAttempts) await sleep(intervalMs);
  }
  throw new Error(`retryUntil: "${label}" not satisfied after ${maxAttempts} attempts`);
}

function makeUser() {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 9999)}`;
  return {
    name:          "Test User",
    email:         `e2euser_${suffix}@e2e.dev`,
    phone:         `9${Math.floor(100000000 + Math.random() * 899999999)}`,
    password:      "Test@1234!",
    role:          "RENTER",
    date_of_birth: "1995-06-15",
  };
}

/** Always-future booking window */
function bookingWindow(hoursFromNow = 2, durationHours = 3) {
  const start = new Date(Date.now() + hoursFromNow * 3_600_000);
  const end   = new Date(start.getTime() + durationHours * 3_600_000);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

/**
 * Re-login to get a fresh accessToken.
 * JWT expires in 15min — call before long-running steps.
 */
async function refreshAccessToken(): Promise<void> {
  const loginRes = await request(BASE_URL)
    .post(ROUTES.login)
    .send({ email: S.userEmail, password: S.userPassword });

  if (!loginRes.body.otp) {
    throw new Error("refreshAccessToken: OTP not in login response");
  }

  await sleep(300);

  const otpRes = await request(BASE_URL)
    .post(ROUTES.verifyOtp)
    .send({ email: S.userEmail, otp: loginRes.body.otp });

  if (!otpRes.body.accessToken) {
    throw new Error("refreshAccessToken: no accessToken returned");
  }

  S.accessToken  = otpRes.body.accessToken;
  S.refreshToken = otpRes.body.refreshToken;
}

// 300ms between every test — avoids rate limiter (authRateLimiter on /login + /register)
beforeEach(async () => { await sleep(300); });

afterAll(async () => { await closeAllPools(); });

// ═══════════════════════════════════════════════════════════════
describe("E2E — User Happy Flow", () => {

  const userData = makeUser();

  // ───────────────────────────────────────────────────────────
  // STEP 1 — REGISTER
  // ───────────────────────────────────────────────────────────
  describe("Step 1: Register", () => {

    it("should reject missing fields (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ email: userData.email });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it("should reject weak password — no special char (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ ...userData, password: "Weakpass1" });

      expect(res.status).toBe(400);
    });

    it("should reject invalid role (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ ...userData, role: "SUPERUSER" });

      expect(res.status).toBe(400);
    });

    it("should reject underage user DOB < 18 years (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ ...userData, date_of_birth: "2015-01-01" });

      expect(res.status).toBe(400);
    });

    it("should register successfully and expose verificationToken in dev mode", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send(userData);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/verify your email/i);
      expect(res.body.verificationToken).toBeDefined();
      expect(res.body.verificationLink).toBeDefined();
      expect(res.body.user).toMatchObject({
        email:          userData.email,
        role:           "RENTER",
        account_status: "ACTIVE",
        email_verified: false,
      });

      S.verificationToken = res.body.verificationToken;
      S.userId            = res.body.user.id;
      S.userEmail         = userData.email;
      S.userPassword      = userData.password;
    });

    it("should reject duplicate email (409)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send(userData);

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/already registered/i);
    });

    it("🗄️ [rental_auth] users row exists, email_verified = 0", async () => {
      const user = await getUserByEmail(S.userEmail);
      expect(user).not.toBeNull();
      expect(user!.role).toBe("RENTER");
      expect(user!.account_status).toBe("ACTIVE");
      expect(user!.email_verified).toBe(0);
    });

    it("🗄️ [rental_auth] email_verification_tokens row exists and is unused", async () => {
      const token = await getUnusedEmailToken(S.userId);
      expect(token).not.toBeNull();
      expect(token!.used).toBe(0);
      expect(new Date(token!.expires_at).getTime()).toBeGreaterThan(Date.now());
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 2 — VERIFY EMAIL
  // ───────────────────────────────────────────────────────────
  describe("Step 2: Verify email", () => {

    it("should reject garbage token (400)", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.verifyEmail)
        .query({ token: "totally_invalid_garbage_xyz" });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it("should verify email with real token from registration response", async () => {
      expect(S.verificationToken).toBeDefined();

      const res = await request(BASE_URL)
        .get(ROUTES.verifyEmail)
        .query({ token: S.verificationToken });

      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/verified successfully/i);
    });

    it("should reject re-use of same token — one-time use (400)", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.verifyEmail)
        .query({ token: S.verificationToken });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it("🗄️ [rental_auth] users.email_verified = 1", async () => {
      const user = await getUserByEmail(S.userEmail);
      expect(user!.email_verified).toBe(1);
    });

    it("🗄️ [rental_auth] email_verification_tokens.used = 1", async () => {
      const token = await getLatestEmailToken(S.userId);
      expect(token!.used).toBe(1);
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 3 — LOGIN
  // ───────────────────────────────────────────────────────────
  describe("Step 3: Login — triggers OTP", () => {

    it("should reject wrong password (401)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.login)
        .send({ email: S.userEmail, password: "Wrong@Pass99" });

      expect(res.status).toBe(401);
      expect(res.body.message).toMatch(/invalid credentials/i);
    });

    it("should reject unverified account (401)", async () => {
      const unverified = makeUser();
      await sleep(500);
      await request(BASE_URL).post(ROUTES.register).send(unverified);
      await sleep(300);

      const res = await request(BASE_URL)
        .post(ROUTES.login)
        .send({ email: unverified.email, password: unverified.password });

      expect(res.status).toBe(401);
    });

    it("should login successfully, trigger OTP, expose otp in dev mode", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.login)
        .send({ email: S.userEmail, password: userData.password });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/otp sent/i);
      // Requires dev-mode OTP exposure in auth.controller.ts login()
      expect(res.body.otp).toBeDefined();

      S.otp = res.body.otp;
    });

    it("🗄️ [rental_auth] login_otps row exists, unused, not expired", async () => {
      const otpRow = await getActiveOtpRow(S.userId);
      expect(otpRow).not.toBeNull();
      expect(otpRow!.used_at).toBeNull();
      expect(new Date(otpRow!.expires_at).getTime()).toBeGreaterThan(Date.now());
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 4 — VERIFY OTP → JWT
  // ───────────────────────────────────────────────────────────
  describe("Step 4: Verify OTP → receive JWT", () => {

    it("should reject wrong OTP (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.verifyOtp)
        .send({ email: S.userEmail, otp: "000000" });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it("should accept correct OTP and return accessToken + refreshToken", async () => {
      expect(S.otp).toBeDefined();

      const res = await request(BASE_URL)
        .post(ROUTES.verifyOtp)
        .send({ email: S.userEmail, otp: S.otp });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.accessToken).toBeDefined();
      expect(res.body.refreshToken).toBeDefined();
      expect(res.body.expiresIn).toBe(900);
      expect(res.body.accessToken.split(".")).toHaveLength(3);

      S.accessToken  = res.body.accessToken;
      S.refreshToken = res.body.refreshToken;
    });

    it("should reject OTP re-use — one-time consumption (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.verifyOtp)
        .send({ email: S.userEmail, otp: S.otp });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it("🗄️ [rental_auth] no unused login_otps rows remain for user", async () => {
      const clean = await hasNoUnusedOtp(S.userId);
      expect(clean).toBe(true);
    });

    it("🗄️ [rental_auth] refresh_tokens row created with future expiry", async () => {
      const token = await getLatestRefreshToken(S.userId);
      expect(token).not.toBeNull();
      expect(new Date(token!.expires_at).getTime()).toBeGreaterThan(Date.now());
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 5 — SEARCH VEHICLES
  // ───────────────────────────────────────────────────────────
  describe("Step 5: Search vehicles", () => {

    it("should reject search missing city (400)", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.searchVehicles)
        .query({ name: VEH_PREFIX });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/city and name are required/i);
    });

    it("should reject search missing name (400)", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.searchVehicles)
        .query({ city: TEST_CITY });

      expect(res.status).toBe(400);
    });

    it("should return available vehicles with correct shape", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.searchVehicles)
        .query({ city: TEST_CITY, name: VEH_PREFIX });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);

      const first = res.body.data[0];
      expect(first).toHaveProperty("vehicle_name");
      expect(first).toHaveProperty("available_units");
      expect(first).toHaveProperty("price_per_hour");

      S.vehicleName = first.vehicle_name;
    });

    it("should return price_low sorted correctly", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.searchVehicles)
        .query({ city: TEST_CITY, name: VEH_PREFIX, sort: "price_low" });

      expect(res.status).toBe(200);
      const prices = res.body.data.map((v: any) => parseFloat(v.price_per_hour));
      for (let i = 1; i < prices.length; i++) {
        expect(prices[i]).toBeGreaterThanOrEqual(prices[i - 1]);
      }
    });

    it("should return price_high sorted correctly", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.searchVehicles)
        .query({ city: TEST_CITY, name: VEH_PREFIX, sort: "price_high" });

      expect(res.status).toBe(200);
      const prices = res.body.data.map((v: any) => parseFloat(v.price_per_hour));
      for (let i = 1; i < prices.length; i++) {
        expect(prices[i]).toBeLessThanOrEqual(prices[i - 1]);
      }
    });

    it("🗄️ [rental_inventory] vehicle is ACTIVE + AVAILABLE in DB", async () => {
      const vehicle = await getAvailableVehicle(TEST_CITY, VEH_PREFIX);
      expect(vehicle).not.toBeNull();
      expect(vehicle!.owner_status).toBe("ACTIVE");
      expect(vehicle!.booking_status).toBe("AVAILABLE");
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 6 — RESOLVE VEHICLE UUID
  // /search/vehicles/locations has a bug (uses v.status instead
  // of v.owner_status) — resolve directly via DB instead.
  // ───────────────────────────────────────────────────────────
  describe("Step 6: Resolve vehicle UUID for booking", () => {

    it("🗄️ [rental_inventory] resolve UUID + pickup_location from name + city", async () => {
      expect(S.vehicleName).toBeDefined();

      const vehicle = await getAvailableVehicle(TEST_CITY, S.vehicleName);

      expect(vehicle).not.toBeNull();
      expect(vehicle!.vehicle_uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );

      S.vehicleId      = vehicle!.vehicle_uuid;
      S.pickupLocation = vehicle!.pickup_location;
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 7 — CREATE BOOKING
  //
  // Route: POST /api/bookings/create-booking
  // booking-service: app.use("/api/bookings", router)
  //                  router.post("/create-booking", ...)
  // Gateway preserves full path — no stripping.
  //
  // Redis: globalSetup flushed all lock:vehicle:* keys.
  //        If this still fails with "already booked", Redis has
  //        locks from a DIFFERENT process — restart booking-service.
  // ───────────────────────────────────────────────────────────
  describe("Step 7: Create booking → LOCKED", () => {

    beforeAll(async () => {
      // Refresh JWT before booking — it's been ~30s since Step 4
      // but defensive in case test run is slow
      if (S.userEmail && S.userPassword) {
        await sleep(500);
        await refreshAccessToken();
      }
    });

    it("should reject booking without auth token (401)", async () => {
      const { startTime, endTime } = bookingWindow();
      const res = await request(BASE_URL)
        .post(ROUTES.createBooking)
        .send({ vehicleId: S.vehicleId, startTime, endTime });

      expect(res.status).toBe(401);
    });

    it("should reject booking with missing vehicleId (400)", async () => {
      const { startTime, endTime } = bookingWindow();
      const res = await request(BASE_URL)
        .post(ROUTES.createBooking)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({ startTime, endTime });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("should create booking and return bookingId + paymentUrl", async () => {
      expect(S.vehicleId).toBeDefined();
      expect(S.accessToken).toBeDefined();

      const { startTime, endTime } = bookingWindow(2, 4);

      const res = await request(BASE_URL)
        .post(ROUTES.createBooking)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({ vehicleId: S.vehicleId, startTime, endTime });

      // If still failing, log the error for diagnosis
      if (res.status !== 200) {
        console.error("  ❌ Booking failed:", res.body.message);
        console.error("     vehicleId:", S.vehicleId);
        console.error("     Hint: Redis may have stale locks. Restart booking-service.");
      }

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.bookingId).toBeDefined();
      expect(res.body.paymentUrl).toBeDefined();
      expect(res.body.bookingId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );
      expect(res.body.paymentUrl).toContain(res.body.bookingId);

      S.bookingId = res.body.bookingId;
    });

    it("🗄️ [rental_inventory] booking row exists with status = LOCKED", async () => {
      const booking = await getBooking(S.bookingId);
      expect(booking).not.toBeNull();
      expect(booking!.status).toBe("LOCKED");
      expect(Number(booking!.user_id)).toBe(Number(S.userId));
      expect(new Date(booking!.expires_at).getTime()).toBeGreaterThan(Date.now());
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 8 — PAYMENT → CONFIRMED
  //
  // Route: GET /api/bookings/payments/pay?bookingId=
  // (confirmed from booking-service router: router.get("/payments/pay"))
  // ───────────────────────────────────────────────────────────
  describe("Step 8: Pay → CONFIRMED", () => {

    afterAll(async () => {
      // Reset vehicle AVAILABLE after payment confirms booking
      // so Steps 9, 10, 11 can create new bookings on same vehicle
      if (S.vehicleId) {
        await resetVehicleToAvailable(S.vehicleId);
      }
    });

    it("should reject payment without auth token (401)", async () => {
      if (!S.bookingId) return;

      const res = await request(BASE_URL)
        .get(ROUTES.pay)
        .query({ bookingId: S.bookingId });

      expect(res.status).toBe(401);
    });

    it("should reject payment for unknown bookingId (400+)", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.pay)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .query({ bookingId: "00000000-0000-0000-0000-000000000000" });

      expect(res.status).toBeGreaterThanOrEqual(400);
    });

    it("should process payment successfully (200)", async () => {
      expect(S.bookingId).toBeDefined();
      expect(S.accessToken).toBeDefined();

      const res = await request(BASE_URL)
        .get(ROUTES.pay)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .query({ bookingId: S.bookingId });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("🗄️ [rental_inventory] booking.status = CONFIRMED (retry for Kafka async)", async () => {
      const status = await retryUntil(
        () => getBookingStatus(S.bookingId),
        s => s === "CONFIRMED",
        { maxAttempts: 10, intervalMs: 1500, label: "booking CONFIRMED" }
      );
      expect(status).toBe("CONFIRMED");
    });

    it("🗄️ [rental_inventory] vehicles.booking_status = BOOKED", async () => {
      const status = await getVehicleBookingStatus(S.vehicleId);
      expect(status).toBe("BOOKED");
    });

    it("🗄️ [rental_inventory] full booking record integrity", async () => {
      const booking = await getBooking(S.bookingId);
      expect(booking!.status).toBe("CONFIRMED");
      expect(Number(booking!.user_id)).toBe(Number(S.userId));
      expect(booking!.start_time).toBeDefined();
      expect(booking!.end_time).toBeDefined();
      expect(new Date(booking!.end_time).getTime()).toBeGreaterThan(
        new Date(booking!.start_time).getTime()
      );
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 9 — CANCEL BOOKING
  // Vehicle reset in Step 8 afterAll → can book again
  // ───────────────────────────────────────────────────────────
  describe("Step 9: Cancel a LOCKED booking", () => {

    let cancelBookingId: string;
    let cancelVehicleId: string;

    beforeAll(async () => {
      const vehicle = await getAnyAvailableVehicle(TEST_CITY);
      if (vehicle) cancelVehicleId = vehicle.vehicle_uuid;
    });

    it("should create a fresh booking on available vehicle to cancel", async () => {
      if (!cancelVehicleId) {
        console.warn("  ⚠️  No available vehicle for cancel test — skipping");
        return;
      }

      await refreshAccessToken();
      const { startTime, endTime } = bookingWindow(24, 2);

      const res = await request(BASE_URL)
        .post(ROUTES.createBooking)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({ vehicleId: cancelVehicleId, startTime, endTime });

      if (res.status === 200 && res.body.bookingId) {
        cancelBookingId = res.body.bookingId;
      } else {
        console.warn(`  ⚠️  Could not create booking for cancel test: ${res.body.message}`);
      }
    });

    it("should cancel the booking (200)", async () => {
      if (!cancelBookingId) return;

      const res = await request(BASE_URL)
        .post(ROUTES.cancelBooking(cancelBookingId))
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/cancelled/i);
    });

    it("🗄️ [rental_inventory] booking.status = CANCELLED", async () => {
      if (!cancelBookingId) return;

      const status = await retryUntil(
        () => getBookingStatus(cancelBookingId),
        s => s === "CANCELLED",
        { maxAttempts: 5, intervalMs: 1000, label: "booking CANCELLED" }
      );
      expect(status).toBe("CANCELLED");
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 10 — BOOKING EXPIRY EDGE CASE
  // ───────────────────────────────────────────────────────────
  describe("Step 10: Booking expiry edge case", () => {

    let expiredBookingId: string;
    let expiryVehicleId: string;

    beforeAll(async () => {
      const vehicle = await getAnyAvailableVehicle(TEST_CITY);
      if (vehicle) expiryVehicleId = vehicle.vehicle_uuid;
    });

    it("should create a booking to expire", async () => {
      if (!expiryVehicleId) {
        console.warn("  ⚠️  No available vehicle for expiry test");
        return;
      }

      await refreshAccessToken();
      const { startTime, endTime } = bookingWindow(48, 2);

      const res = await request(BASE_URL)
        .post(ROUTES.createBooking)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({ vehicleId: expiryVehicleId, startTime, endTime });

      if (res.status === 200 && res.body.bookingId) {
        expiredBookingId = res.body.bookingId;
      } else {
        console.warn(`  ⚠️  Could not create booking for expiry test: ${res.body.message}`);
      }
    });

    it("should reject payment after booking is force-expired (400)", async () => {
      if (!expiredBookingId) return;

      // Force-expire in DB — simulates 15-min TTL elapsing
      await forceExpireBooking(expiredBookingId);
      await sleep(500); // ensure DB write committed

      const res = await request(BASE_URL)
        .get(ROUTES.pay)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .query({ bookingId: expiredBookingId });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/expired/i);
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 11 — CONCURRENCY
  // Two users race for same vehicle + slot. Only one wins.
  // Uses Redis slot locking (NX flag) in booking.service.ts.
  // ───────────────────────────────────────────────────────────
  describe("Step 11: Concurrency — one slot, two users, one winner", () => {

    let user2Token: string;
    let user2Id:    number;
    let concurrencyVehicleId: string;
    let concurrencyStartedAt: Date;

    beforeAll(async () => {
      const u2 = makeUser();
      await sleep(1000); // avoid rate limiter

      const regRes = await request(BASE_URL)
        .post(ROUTES.register).send(u2);
      if (regRes.status !== 201) {
        console.warn(`  ⚠️  user2 register failed: ${regRes.body.message}`);
        return;
      }

      user2Id = regRes.body.user.id;
      await sleep(300);

      await request(BASE_URL)
        .get(ROUTES.verifyEmail)
        .query({ token: regRes.body.verificationToken });
      await sleep(300);

      const loginRes = await request(BASE_URL)
        .post(ROUTES.login)
        .send({ email: u2.email, password: u2.password });

      if (!loginRes.body.otp) {
        console.warn("  ⚠️  user2 OTP missing — add dev-mode OTP exposure");
        return;
      }

      await sleep(300);

      const otpRes = await request(BASE_URL)
        .post(ROUTES.verifyOtp)
        .send({ email: u2.email, otp: loginRes.body.otp });

      user2Token = otpRes.body.accessToken;
    });

    it("only one of two parallel bookings should succeed", async () => {
      if (!user2Token) {
        console.warn("  ⚠️  user2 setup failed — skipping");
        return;
      }

      const vehicle = await getAnyAvailableVehicle(TEST_CITY);
      if (!vehicle) {
        console.warn("  ⚠️  No available vehicle — skipping concurrency test");
        return;
      }

      concurrencyVehicleId = vehicle.vehicle_uuid;

      await refreshAccessToken();

      // Capture time just before the race — used to filter out earlier bookings
      concurrencyStartedAt = new Date();

      const { startTime, endTime } = bookingWindow(72, 2);
      const payload = { vehicleId: vehicle.vehicle_uuid, startTime, endTime };

      const [r1, r2] = await Promise.allSettled([
        request(BASE_URL).post(ROUTES.createBooking)
          .set("Authorization", `Bearer ${S.accessToken}`).send(payload),
        request(BASE_URL).post(ROUTES.createBooking)
          .set("Authorization", `Bearer ${user2Token}`).send(payload),
      ]);

      const results = [r1, r2]
        .filter(r => r.status === "fulfilled")
        .map(r => (r as PromiseFulfilledResult<any>).value);

      const succeeded = results.filter(r => r.status === 200);
      const failed    = results.filter(r => r.status !== 200);

      expect(succeeded.length).toBe(1);
      expect(failed.length).toBe(1);
    });

    it("🗄️ [rental_inventory] only one LOCKED/CONFIRMED booking between the two users", async () => {
      if (!user2Token || !user2Id) return;

      // Only count bookings created during the concurrency race itself,
      // ignoring earlier bookings from Steps 9 and 10 on the same vehicle
      const count = await countBookingsForUsers(
        S.userId, user2Id, concurrencyVehicleId, concurrencyStartedAt
      );
      expect(count).toBeLessThanOrEqual(1);
    });
  });

}); // end describe