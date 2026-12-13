// Central enum definitions. Import these instead of hardcoding strings.
export const INCIDENT_STATUS = Object.freeze({
  OPEN: "OPEN",
  INVESTIGATING: "INVESTIGATING",
  RESOLVED: "RESOLVED",
});

export const SEVERITY = Object.freeze({
  SEV1: "SEV1",
  SEV2: "SEV2",
  SEV3: "SEV3",
});

export const ENVIRONMENT = Object.freeze({
  PROD: "prod",
  STAGING: "staging",
  DEV: "dev",
});

export const TIMELINE_EVENT = Object.freeze({
  ALERT_TRIGGERED: "ALERT_TRIGGERED",
  ALERT_DEDUPLICATED: "ALERT_DEDUPLICATED",
  RECOVERY_DETECTED: "RECOVERY_DETECTED",
  ACKNOWLEDGED: "ACKNOWLEDGED",
  RESOLVED: "RESOLVED",
  ASSIGNED: "ASSIGNED",
  COMMENT_ADDED: "COMMENT_ADDED",
});

// Statuses that count as "active" (eligible for deduplication).
export const ACTIVE_STATUSES = Object.freeze([
  INCIDENT_STATUS.OPEN,
  INCIDENT_STATUS.INVESTIGATING,
]);

export const HTTP = Object.freeze({
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
});
