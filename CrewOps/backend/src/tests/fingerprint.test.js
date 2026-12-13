import { describe, it, expect } from "@jest/globals";
import { generateFingerprint, normalizeAlertInput } from "../helpers/fingerprintHelper.js";

const base = { service: "payment-service", environment: "prod", alertKey: "database-timeout" };

describe("fingerprintHelper (no database)", () => {
  it("produces identical hashes for identical inputs", () => {
    expect(generateFingerprint(base)).toBe(generateFingerprint({ ...base }));
  });

  it("is deterministic across repeated calls", () => {
    const first = generateFingerprint(base);
    for (let i = 0; i < 50; i += 1) {
      expect(generateFingerprint(base)).toBe(first);
    }
  });

  it("returns a 64-character lowercase hex SHA-256 digest", () => {
    expect(generateFingerprint(base)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("matches the specification example: casing and environment normalization", () => {
    const a = { service: "Payment-Service", environment: "PROD", alertKey: "DATABASE_TIMEOUT" };
    const b = { service: "payment-service", environment: "prod", alertKey: "database_timeout" };
    expect(generateFingerprint(a)).toBe(generateFingerprint(b));
  });

  it("ignores leading, trailing and repeated internal whitespace", () => {
    const spaced = { service: "  payment-service ", environment: " prod", alertKey: "database   timeout  " };
    expect(generateFingerprint(spaced)).toBe(generateFingerprint({ ...base, alertKey: "database timeout" }));
  });

  it("produces different fingerprints for different alert keys", () => {
    expect(generateFingerprint(base)).not.toBe(generateFingerprint({ ...base, alertKey: "disk-full" }));
  });

  it("produces different fingerprints for different services and environments", () => {
    expect(generateFingerprint(base)).not.toBe(generateFingerprint({ ...base, service: "auth-service" }));
    expect(generateFingerprint(base)).not.toBe(generateFingerprint({ ...base, environment: "staging" }));
  });

  it("avoids delimiter collisions between fields", () => {
    const one = { service: "a|b", environment: "prod", alertKey: "c" };
    const two = { service: "a", environment: "b|prod", alertKey: "c" };
    expect(generateFingerprint(one)).not.toBe(generateFingerprint(two));
  });

  it("normalizeAlertInput exposes the canonical form", () => {
    expect(normalizeAlertInput({ service: " API ", environment: "DEV", alertKey: "X  Y" })).toEqual({
      service: "api",
      environment: "dev",
      alertKey: "x y",
    });
  });
});
