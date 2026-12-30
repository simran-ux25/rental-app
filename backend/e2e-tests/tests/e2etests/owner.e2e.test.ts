/**
 * owner.e2e.test.ts
 * ═══════════════════════════════════════════════════════════════
 * OWNER HAPPY FLOW — End-to-End Test Suite
 *
 * Confirmed route map (from gateway):
 *   POST   /api/vehicles
 *   GET    /api/vehicles/my
 *   GET    /api/vehicles/:id
 *   PATCH  /api/vehicles/:id
 *   DELETE /api/vehicles/:id
 *   GET    /api/owner/bookings/upcoming
 *
 * Auth routes (shared with user flow):
 *   POST /api/users/register
 *   GET  /api/users/verify-email?token=
 *   POST /api/users/login
 *   POST /api/users/verify-login-otp
 *
 * DB layout:
 *   rental_auth      → users, login_otps, email_verification_tokens
 *   rental_inventory → vehicles, cities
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
  closeAllPools,
} from "../helpers/db.helper";

// ─────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────
const BASE_URL = process.env.GATEWAY_URL || "http://localhost:3000";

// ─────────────────────────────────────────────────────────────
// API routes
// ─────────────────────────────────────────────────────────────
const ROUTES = {
  register:      "/api/users/register",
  verifyEmail:   "/api/users/verify-email",
  login:         "/api/users/login",
  verifyOtp:     "/api/users/verify-login-otp",
  vehicles:      "/api/vehicles",
  myVehicles:    "/api/vehicles/my",
  vehicle:       (id: string | number) => `/api/vehicles/${id}`,
  ownerBookings: "/api/owner/bookings/upcoming",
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
  vehicleId:         number;
}

const S = {} as State;

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function makeOwner() {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 9999)}`;
  return {
    name:          "Owner User",
    email:         `owner_${suffix}@e2e.dev`,
    phone:         `9${Math.floor(100000000 + Math.random() * 899999999)}`,
    password:      "Test@1234!",
    role:          "OWNER",
    date_of_birth: "1995-06-15",
  };
}

function makeVehicle(overrides: Record<string, unknown> = {}) {
  return {
    registration_number: `MH12AB${Math.floor(1000 + Math.random() * 9000)}`,
    name:                "Activa 6G",
    manufacture_year:    2022,
    fuel_type:           "FUEL",
    price_per_hour:      50,
    city_id:             1,
    deposit_required:    true,
    deposit_amount:      500,
    ...overrides,
  };
}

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
    throw new Error("refreshAccessToken: accessToken not returned");
  }
  S.accessToken = otpRes.body.accessToken;
}

// ─────────────────────────────────────────────────────────────
// Global: 300ms between every test to avoid rate limiting (429)
// ─────────────────────────────────────────────────────────────
beforeEach(async () => {
  await sleep(300);
});

afterAll(async () => {
  await closeAllPools();
});

// ═══════════════════════════════════════════════════════════════
describe("E2E — OWNER Happy Flow", () => {

  const ownerData = makeOwner();

  // ───────────────────────────────────────────────────────────
  // STEP 1 — REGISTER
  // ───────────────────────────────────────────────────────────
  describe("Step 1: Register", () => {

    it("should reject missing fields (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ email: ownerData.email });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it("should reject weak password — no special char (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ ...ownerData, password: "Weakpass1" });

      expect(res.status).toBe(400);
    });

    it("should reject invalid role (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ ...ownerData, role: "SUPERUSER" });

      expect(res.status).toBe(400);
    });

    it("should reject underage user DOB < 18 years (400)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send({ ...ownerData, date_of_birth: "2015-01-01" });

      expect(res.status).toBe(400);
    });

    it("should register OWNER successfully and expose verificationToken in dev mode", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send(ownerData);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/verify your email/i);
      expect(res.body.verificationToken).toBeDefined();
      expect(res.body.verificationLink).toBeDefined();

      expect(res.body.user).toMatchObject({
        email:          ownerData.email,
        role:           "OWNER",
        account_status: "ACTIVE",
        email_verified: false,
      });

      S.verificationToken = res.body.verificationToken;
      S.userId            = res.body.user.id;
      S.userEmail         = ownerData.email;
      S.userPassword      = ownerData.password;
    });

    it("should reject duplicate email (409)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.register)
        .send(ownerData);

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/already registered/i);
    });

    // ── DB assertions ─────────────────────────────────────────
    it("🗄️ [rental_auth] users row exists with role OWNER, email_verified = 0", async () => {
      const user = await getUserByEmail(S.userEmail);

      expect(user).not.toBeNull();
      expect(user!.email).toBe(S.userEmail);
      expect(user!.role).toBe("OWNER");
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

    // ── DB assertions ─────────────────────────────────────────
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
  // STEP 3 — LOGIN + OTP
  // ───────────────────────────────────────────────────────────
  describe("Step 3: Login + OTP verification", () => {

    it("should reject login with wrong password (401)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.login)
        .send({ email: S.userEmail, password: "WrongPass@99!" });

      expect(res.status).toBe(401);
    });

    it("should reject login for unregistered email (401 or 404)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.login)
        .send({ email: "ghost_nobody@e2e.dev", password: "Test@1234!" });

      expect([401, 404]).toContain(res.status);
    });

    it("should login successfully and expose OTP in dev mode", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.login)
        .send({ email: S.userEmail, password: S.userPassword });

      expect(res.status).toBe(200);
      expect(res.body.otp).toBeDefined();

      S.otp = res.body.otp;
    });

    it("should reject wrong OTP (400 or 401)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.verifyOtp)
        .send({ email: S.userEmail, otp: "000000" });

      // Different APIs use 400 or 401 for wrong OTP — both are acceptable
      expect([400, 401]).toContain(res.status);
    });

    it("should verify OTP and return accessToken", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.verifyOtp)
        .send({ email: S.userEmail, otp: S.otp });

      expect(res.status).toBe(200);
      expect(res.body.accessToken).toBeDefined();

      S.accessToken = res.body.accessToken;
    });

    // ── DB assertions ─────────────────────────────────────────
    it("🗄️ [rental_auth] no active OTP row remains after successful verification", async () => {
      const otp = await getActiveOtpRow(S.userId);
      expect(otp).toBeNull();
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 4 — ADD VEHICLE
  // ───────────────────────────────────────────────────────────
  describe("Step 4: Add vehicle", () => {

    it("should reject unauthenticated vehicle creation (4xx)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.vehicles)
        .send(makeVehicle());

      // Gateway may return 401 (auth guard) or 404 (route guard before auth)
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it("should reject vehicle with missing required fields (4xx)", async () => {
      const res = await request(BASE_URL)
        .post(ROUTES.vehicles)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({ name: "Incomplete" });

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it("should add vehicle successfully", async () => {
      // Refresh token before this step in case the JWT expired
      await refreshAccessToken();

      const res = await request(BASE_URL)
        .post(ROUTES.vehicles)
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send(makeVehicle());

      expect(res.status).toBe(201);
      expect(res.body.vehicle_id).toBeDefined();

      S.vehicleId = res.body.vehicle_id;
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 5 — GET MY VEHICLES
  // ───────────────────────────────────────────────────────────
  describe("Step 5: Get my vehicles", () => {

    it("should reject unauthenticated request (4xx)", async () => {
      const res = await request(BASE_URL).get(ROUTES.myVehicles);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it("should return a list including the newly added vehicle", async () => {
      expect(S.vehicleId).toBeDefined();

      const res = await request(BASE_URL)
        .get(ROUTES.myVehicles)
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.vehicles)).toBe(true);
      expect(res.body.vehicles.length).toBeGreaterThan(0);

      const found = res.body.vehicles.find(
        (v: { id: number }) => v.id === S.vehicleId
      );
      expect(found).toBeDefined();
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 6 — GET VEHICLE BY ID
  // ───────────────────────────────────────────────────────────
  describe("Step 6: Get vehicle by ID", () => {

    it("should return 404 for a non-existent vehicle", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.vehicle(999999999))
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(404);
    });

    it("should return the vehicle details by ID", async () => {
      expect(S.vehicleId).toBeDefined();

      const res = await request(BASE_URL)
        .get(ROUTES.vehicle(S.vehicleId))
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(S.vehicleId);
      expect(res.body.name).toBeDefined();
      expect(res.body.price_per_hour).toBeDefined();
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 7 — UPDATE VEHICLE
  // ───────────────────────────────────────────────────────────
  describe("Step 7: Update vehicle", () => {

    it("should return 4xx for updating a non-existent vehicle", async () => {
      const res = await request(BASE_URL)
        .patch(ROUTES.vehicle("00000000-0000-0000-0000-000000000000"))
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({ price_per_hour: 80 });

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it("should reject negative price update (4xx)", async () => {
      expect(S.vehicleId).toBeDefined();

      const res = await request(BASE_URL)
        .patch(ROUTES.vehicle(S.vehicleId))
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({ price_per_hour: -5 });

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it("should update vehicle price and deposit successfully", async () => {
      expect(S.vehicleId).toBeDefined();

      const res = await request(BASE_URL)
        .patch(ROUTES.vehicle(S.vehicleId))
        .set("Authorization", `Bearer ${S.accessToken}`)
        .send({
          price_per_hour:   70,
          deposit_required: true,
          deposit_amount:   700,
        });

      expect(res.status).toBe(200);
    });

    it("should reflect the updated price when fetched again", async () => {
      expect(S.vehicleId).toBeDefined();

      const res = await request(BASE_URL)
        .get(ROUTES.vehicle(S.vehicleId))
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(200);
      expect(Number(res.body.price_per_hour)).toBe(70);
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 8 — OWNER BOOKINGS
  // ───────────────────────────────────────────────────────────
  describe("Step 8: Owner upcoming bookings", () => {

    it("should reject unauthenticated request (4xx)", async () => {
      const res = await request(BASE_URL).get(ROUTES.ownerBookings);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it("should fetch upcoming bookings (may be empty for a fresh owner)", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.ownerBookings)
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.bookings)).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────
  // STEP 9 — DELETE VEHICLE
  // ───────────────────────────────────────────────────────────
  describe("Step 9: Delete vehicle", () => {

    it("should return 4xx for deleting a non-existent vehicle", async () => {
      const res = await request(BASE_URL)
        .delete(ROUTES.vehicle(999999999))
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it("should delete the vehicle successfully", async () => {
      expect(S.vehicleId).toBeDefined();

      const res = await request(BASE_URL)
        .delete(ROUTES.vehicle(S.vehicleId))
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(200);
    });

    it("should return 404 when fetching the deleted vehicle", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.vehicle(S.vehicleId))
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(404);
    });

    it("should not appear in my-vehicles list after deletion", async () => {
      const res = await request(BASE_URL)
        .get(ROUTES.myVehicles)
        .set("Authorization", `Bearer ${S.accessToken}`);

      expect(res.status).toBe(200);

      const found = (res.body.vehicles ?? []).find(
        (v: { id: number }) => v.id === S.vehicleId
      );
      expect(found).toBeUndefined();
    });
  });
});