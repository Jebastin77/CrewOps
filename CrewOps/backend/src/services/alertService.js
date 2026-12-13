import Incident from "../models/incidentModel.js";
import { generateFingerprint, normalizeAlertInput } from "../helpers/fingerprintHelper.js";
import { ApiError } from "../utils/ApiError.js";
import {
  ACTIVE_STATUSES,
  INCIDENT_STATUS,
  TIMELINE_EVENT,
} from "../utils/constants.js";

// Webhooks and the demo simulator both call processAlert, so there is one
// alert-processing code path.

const MAX_ATTEMPTS = 3;

export const isDuplicateKeyError = (err) => err?.code === 11000;

// Normalized, storable alert data. Environment and service are lowercased by
// normalizeAlertInput; severity is uppercased and the title trimmed here.
export const buildAlertPayload = (raw) => ({
  ...normalizeAlertInput(raw),
  severity: String(raw.severity).trim().toUpperCase(),
  title: String(raw.title).trim(),
});

// Concurrency strategy (no find-then-create race):
//  1. Atomically increment an existing ACTIVE incident matching the fingerprint.
//  2. If none matched, try to create a new active incident.
//  3. If another request created it first, the unique partial index raises
//     E11000. Retry step 1, which increments exactly once for this webhook.
export const processAlert = async (rawPayload, now = new Date(), options = {}) => {
  const payload = buildAlertPayload(rawPayload);
  const fingerprint = generateFingerprint(payload);
  const { monitoring, details } = options;
  const monitoringFields = monitoring
    ? {
        "monitoring.provider": monitoring.provider,
        "monitoring.monitorId": monitoring.monitorId,
        "monitoring.applicationName": monitoring.applicationName,
        "monitoring.url": monitoring.url,
        "monitoring.state": "DOWN",
        "monitoring.lastDetectedAt": now,
      }
    : {};
  const detailText = typeof details === "string" ? details.trim().slice(0, 1700) : "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const grouped = await Incident.findOneAndUpdate(
      { activeFingerprint: fingerprint, status: { $in: ACTIVE_STATUSES } },
      {
        $inc: { occurrenceCount: 1 },
        $set: { lastSeenAt: now, ...monitoringFields },
        $push: {
          timeline: {
            type: TIMELINE_EVENT.ALERT_DEDUPLICATED,
            message: detailText
              ? `Duplicate alert grouped into this active incident. ${detailText}`
              : "Duplicate alert grouped into this active incident",
            actor: null,
            createdAt: now,
          },
        },
      },
      { returnDocument: "after" }
    );

    if (grouped) {
      return { incident: grouped, created: false };
    }

    try {
      const created = await Incident.create({
        ...payload,
        fingerprint,
        activeFingerprint: fingerprint,
        status: INCIDENT_STATUS.OPEN,
        occurrenceCount: 1,
        firstSeenAt: now,
        lastSeenAt: now,
        ...(monitoring
          ? {
              monitoring: {
                ...monitoring,
                state: "DOWN",
                lastDetectedAt: now,
                recoveryDetectedAt: null,
              },
            }
          : {}),
        timeline: [
          {
            type: TIMELINE_EVENT.ALERT_TRIGGERED,
            message: detailText
              ? `Alert triggered: ${payload.title}. ${detailText}`
              : `Alert triggered: ${payload.title}`,
            actor: null,
            createdAt: now,
          },
        ],
      });
      return { incident: created, created: true };
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        continue; // another request won the race; retry the atomic increment
      }
      throw err;
    }
  }

  throw new ApiError(409, "Alert processing conflicted with concurrent updates. Please retry.");
};

export const recordAlertRecovery = async ({
  alert,
  monitoring,
  message,
  eventId,
  recoveredAt,
}) => {
  const fingerprint = generateFingerprint(alert);
  const activeFilter = {
    activeFingerprint: fingerprint,
    status: { $in: ACTIVE_STATUSES },
    "monitoring.provider": monitoring.provider,
    "monitoring.monitorId": monitoring.monitorId,
  };
  const updated = await Incident.findOneAndUpdate(
    {
      ...activeFilter,
      "monitoring.state": { $ne: "UP" },
      "timeline.providerEventId": { $ne: eventId },
    },
    {
      $set: {
        "monitoring.state": "UP",
        "monitoring.url": monitoring.url,
        "monitoring.applicationName": monitoring.applicationName,
        "monitoring.recoveryDetectedAt": recoveredAt,
      },
      $push: {
        timeline: {
          type: TIMELINE_EVENT.RECOVERY_DETECTED,
          message,
          actor: null,
          providerEventId: eventId,
          createdAt: recoveredAt,
        },
      },
    },
    { returnDocument: "after" }
  );

  if (updated) {
    return { incident: updated, recorded: true, ignored: false };
  }

  const activeIncident = await Incident.findOne(activeFilter);
  if (!activeIncident) {
    return { incident: null, recorded: false, ignored: true };
  }
  return { incident: activeIncident, recorded: false, ignored: false };
};
