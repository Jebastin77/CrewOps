import { addError, isNonEmptyString } from "./commonValidator.js";
import { parseUptimeKumaTimestamp } from "../helpers/uptimeKumaHelper.js";

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const validMonitorId = (value) => Number.isSafeInteger(value) && value > 0;
const UPTIME_KUMA_STATUSES = new Set([0, 1, 2, 3]);

const isHttpUrl = (value) => {
  if (!isNonEmptyString(value, { max: 2048 })) return false;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
};

export const validateUptimeKumaPayload = (body) => {
  const errors = [];
  if (!isRecord(body)) {
    addError(errors, "body", "Uptime Kuma payload must be a JSON object");
    return errors;
  }

  if (!isNonEmptyString(body.msg, { max: 2000 })) {
    addError(errors, "msg", "msg must be a non-empty string (max 2000 characters)");
  }

  if (body.heartbeat === null && body.monitor === null) {
    if (/^test message$/i.test(body.msg?.trim() || "")) return errors;
    addError(errors, "heartbeat", "heartbeat is required unless this is a Uptime Kuma test notification");
    addError(errors, "monitor", "monitor is required unless this is a Uptime Kuma test notification");
    return errors;
  }

  if (!isRecord(body.heartbeat)) {
    addError(errors, "heartbeat", "heartbeat must be an object");
  }
  if (!isRecord(body.monitor)) {
    addError(errors, "monitor", "monitor must be an object");
  }
  if (!isRecord(body.heartbeat) || !isRecord(body.monitor)) return errors;

  const { heartbeat, monitor } = body;
  if (!validMonitorId(heartbeat.monitorID)) {
    addError(errors, "heartbeat.monitorID", "monitorID must be a positive safe integer");
  }
  if (!validMonitorId(monitor.id)) {
    addError(errors, "monitor.id", "id must be a positive safe integer");
  }
  if (validMonitorId(heartbeat.monitorID) && validMonitorId(monitor.id) && heartbeat.monitorID !== monitor.id) {
    addError(errors, "heartbeat.monitorID", "monitorID must match monitor.id");
  }
  if (!UPTIME_KUMA_STATUSES.has(heartbeat.status)) {
    addError(errors, "heartbeat.status", "status must be one of 0 (DOWN), 1 (UP), 2 (PENDING), or 3 (MAINTENANCE)");
  }
  if (!isNonEmptyString(heartbeat.time, { max: 64 }) || !parseUptimeKumaTimestamp(heartbeat.time)) {
    addError(errors, "heartbeat.time", "time must be a valid timestamp string");
  }
  if (typeof heartbeat.msg !== "string" || heartbeat.msg.length > 2000) {
    addError(errors, "heartbeat.msg", "heartbeat msg must be a string (max 2000 characters)");
  }
  if (!isNonEmptyString(monitor.name, { max: 100 })) {
    addError(errors, "monitor.name", "name must be a non-empty string (max 100 characters)");
  }
  if (!isNonEmptyString(monitor.type, { max: 50 })) {
    addError(errors, "monitor.type", "type must be a non-empty string (max 50 characters)");
  }
  if (!isHttpUrl(monitor.url)) {
    addError(errors, "monitor.url", "url must be a valid HTTP or HTTPS URL without embedded credentials");
  }
  return errors;
};
