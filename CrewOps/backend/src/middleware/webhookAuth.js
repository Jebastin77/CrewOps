import crypto from "crypto";
import { ApiError } from "../utils/ApiError.js";
import { isUptimeKumaRequest, logUptimeKuma } from "../helpers/uptimeKumaLogging.js";

// Compares the x-api-key header with WEBHOOK_API_KEY in constant time.
// Both values are hashed first so timingSafeEqual always receives equal lengths.
const digest = (value) => crypto.createHash("sha256").update(value, "utf8").digest();

export const webhookAuth = (req, res, next) => {
  const expected = process.env.WEBHOOK_API_KEY;
  if (!expected) {
    if (isUptimeKumaRequest(req)) {
      logUptimeKuma("error", { provider: "uptime-kuma", outcome: "API_KEY_NOT_CONFIGURED", httpStatus: 500 });
    }
    return next(new ApiError(500, "Webhook authentication is not configured"));
  }
  const provided = req.get("x-api-key");
  if (!provided || !crypto.timingSafeEqual(digest(provided), digest(expected))) {
    if (isUptimeKumaRequest(req)) {
      logUptimeKuma("warn", { provider: "uptime-kuma", outcome: "AUTH_REJECTED", httpStatus: 401 });
    }
    return next(new ApiError(401, "Invalid or missing webhook API key"));
  }
  next();
};
