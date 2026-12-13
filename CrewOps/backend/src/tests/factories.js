// Test data factory. Produces valid incident documents with explicit timestamps.
import { generateFingerprint } from "../helpers/fingerprintHelper.js";

export const makeIncident = (overrides = {}) => {
  const base = {
    alertKey: "database-timeout",
    service: "payment-service",
    environment: "prod",
    severity: "SEV1",
    title: "Database connection timeout",
    status: "OPEN",
    occurrenceCount: 1,
    firstSeenAt: new Date("2026-12-01T10:00:00Z"),
    lastSeenAt: new Date("2026-12-01T10:00:00Z"),
    acknowledgedAt: null,
    resolvedAt: null,
    timeline: [],
    ...overrides,
  };
  const fingerprint = overrides.fingerprint || generateFingerprint(base);
  const isActive = ["OPEN", "INVESTIGATING"].includes(base.status);
  return {
    ...base,
    fingerprint,
    ...(isActive ? { activeFingerprint: overrides.activeFingerprint || `${fingerprint}-${Math.random().toString(16).slice(2)}` } : {}),
  };
};
