import crypto from "crypto";

// Collapses whitespace, trims and lowercases a string field.
const normalizeText = (value) => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();

// Normalizes the three fingerprint inputs. Pure function, no database access.
export const normalizeAlertInput = ({ service, environment, alertKey }) => ({
  service: normalizeText(service),
  environment: normalizeText(environment),
  alertKey: normalizeText(alertKey),
});

// Deterministic SHA-256 fingerprint. JSON.stringify of an array gives an
// unambiguous serialization, so ["a|b","c"] and ["a","b|c"] cannot collide.
// No timestamps, randomness or database state are involved.
export const generateFingerprint = (input) => {
  const { service, environment, alertKey } = normalizeAlertInput(input);
  const canonical = JSON.stringify([service, environment, alertKey]);
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
};
