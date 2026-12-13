import { asyncHandler } from "../helpers/asyncHandler.js";
import { sendResponse } from "../helpers/responseHelper.js";
import { processAlert } from "../services/alertService.js";
import { processUptimeKumaNotification } from "../services/uptimeKumaService.js";
import { logUptimeKuma, uptimeKumaLogContext } from "../helpers/uptimeKumaLogging.js";
import { findDemoPreset, DEMO_PRESETS } from "../utils/demoPresets.js";
import { ApiError } from "../utils/ApiError.js";

const toResponse = ({ incident, created }) => ({
  incident: incident.toJSON(),
  created,
  outcome: created ? "NEW_INCIDENT" : "DEDUPLICATED",
});

// POST /api/webhooks/alerts (API key authenticated)
export const receiveAlert = asyncHandler(async (req, res) => {
  const result = await processAlert(req.body);
  const message = result.created ? "New incident created" : "Alert deduplicated into existing incident";
  return sendResponse(res, result.created ? 201 : 200, message, toResponse(result));
});

// POST /api/webhooks/uptime-kuma (API key authenticated)
export const receiveUptimeKumaNotification = asyncHandler(async (req, res) => {
  const result = await processUptimeKumaNotification(req.body);
  const incident = result.data.incident;
  const outcome = result.data.outcome
    || (result.data.ignored
      ? `IGNORED_${result.data.status || "EVENT"}`
      : result.data.recorded
        ? "RECOVERY_RECORDED"
        : "RECOVERY_DUPLICATE");
  logUptimeKuma("info", {
    ...uptimeKumaLogContext(req.body),
    fingerprint: incident?.fingerprint?.slice(0, 12),
    outcome,
    httpStatus: result.statusCode,
  });
  return sendResponse(res, result.statusCode, result.message, result.data);
});

// GET /api/demo/presets (authenticated)
export const listDemoPresets = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, "Demo presets retrieved", { presets: DEMO_PRESETS });
});

// POST /api/demo/alerts (authenticated). Builds the payload server-side from a
// preset and runs the same processAlert used by the real webhook.
export const simulateDemoAlert = asyncHandler(async (req, res) => {
  const preset = findDemoPreset(req.body.presetId);
  if (!preset) {
    throw new ApiError(422, "Unknown demo preset", [{ field: "presetId", message: "Unknown demo preset" }]);
  }
  const { id, label, ...alertPayload } = preset;
  const result = await processAlert(alertPayload);
  const message = result.created ? "New incident created from simulated alert" : "Simulated alert deduplicated";
  return sendResponse(res, result.created ? 201 : 200, message, { ...toResponse(result), preset: id });
});
