import supertest from "supertest";
import dotenv from "dotenv";
dotenv.config({ path: ".env.test" });

export const api = supertest(process.env.GATEWAY_URL || "http://localhost:3000");

export function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export function generateTestUser() {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 9999)}`;
  return {
    name:          "E2E Tester",
    email:         `e2euser_${suffix}@e2e.dev`,
    phone:         `9${Math.floor(100000000 + Math.random() * 899999999)}`,
    password:      "Test@1234!",
    role:          "RENTER",
    date_of_birth: "1995-06-15",
  };
}

export async function retryUntil<T>(
  fn: () => Promise<T>,
  predicate: (v: T) => boolean,
  { maxAttempts = 10, intervalMs = 1500, label = "condition" } = {}
): Promise<T> {
  for (let i = 1; i <= maxAttempts; i++) {
    const result = await fn();
    if (predicate(result)) return result;
    if (i < maxAttempts) await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`retryUntil: "${label}" not met after ${maxAttempts} attempts`);
}

export function futureBookingWindow(hoursFromNow = 2, durationHours = 3) {
  const start = new Date(Date.now() + hoursFromNow * 3_600_000);
  const end   = new Date(start.getTime() + durationHours * 3_600_000);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}