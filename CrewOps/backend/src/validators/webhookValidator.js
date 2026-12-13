import { ENVIRONMENT, SEVERITY } from "../utils/constants.js";
import { addError, isNonEmptyString } from "./commonValidator.js";

const KEY_PATTERN = /^[A-Za-z0-9._:-]+$/;

// Case-insensitive membership test: both sides are lowercased before comparison.
const includesCI = (allowed, value) =>
  typeof value === "string" &&
  allowed.map((item) => item.toLowerCase()).includes(value.trim().toLowerCase());

// Validates the monitoring alert payload. Environment and severity are accepted
// case-insensitively; the service normalizes them before use.
export const validateWebhookPayload = (body) => {
  const errors = [];
  if (!isNonEmptyString(body.service, { max: 100 })) {
    addError(errors, "service", "Service is required (max 100 characters)");
  }
  if (!includesCI(Object.values(ENVIRONMENT), body.environment)) {
    addError(errors, "environment", "Environment must be one of: prod, staging, dev");
  }
  if (!isNonEmptyString(body.alertKey, { max: 150 }) || !KEY_PATTERN.test(body.alertKey.trim())) {
    addError(errors, "alertKey", "alertKey is required (letters, digits, '.', '_', ':', '-')");
  }
  if (!includesCI(Object.values(SEVERITY), body.severity)) {
    addError(errors, "severity", "Severity must be one of: SEV1, SEV2, SEV3");
  }
  if (!isNonEmptyString(body.title, { max: 200 })) {
    addError(errors, "title", "Title is required (max 200 characters)");
  }
  return errors;
};

export const validateDemoAlert = (body) => {
  const errors = [];
  if (!isNonEmptyString(body.presetId, { max: 100 })) {
    addError(errors, "presetId", "presetId is required");
  }
  return errors;
};
