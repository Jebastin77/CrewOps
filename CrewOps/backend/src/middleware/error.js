import { ApiError } from "../utils/ApiError.js";
import {
  isUptimeKumaRequest,
  logUptimeKuma,
  uptimeKumaErrorCode,
  uptimeKumaLogContext,
} from "../helpers/uptimeKumaLogging.js";

// Centralized error handler. Every error in the application ends here.
// Stack traces and internal details are only included outside production.
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  let statusCode = 500;
  let message = "Internal server error";
  let details = null;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
  } else if (err.name === "ValidationError" && err.errors) {
    statusCode = 422;
    message = "Validation failed";
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for field: ${err.path}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    message = fields.length ? `Duplicate value for: ${fields.join(", ")}` : "Duplicate record";
  } else if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Token has expired";
  } else if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid token";
  } else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Malformed JSON body";
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body too large";
  } else if (err.statusCode && err.statusCode < 500 && err.expose) {
    statusCode = err.statusCode;
    message = err.message;
  }

  if (isUptimeKumaRequest(req) && err.type === "entity.parse.failed") {
    logUptimeKuma("warn", {
      provider: "uptime-kuma",
      outcome: "INVALID_JSON",
      httpStatus: statusCode,
    });
  }

  if (statusCode >= 500) {
    if (isUptimeKumaRequest(req)) {
      logUptimeKuma("error", {
        ...uptimeKumaLogContext(req.body),
        outcome: "PROCESSING_ERROR",
        errorType: err.name,
        errorCode: uptimeKumaErrorCode(err),
        httpStatus: statusCode,
      });
    } else {
      console.error("[error]", err);
    }
  }

  const body = { success: false, message };
  if (details) body.details = details;
  // Stack traces are only exposed in local development.
  if (process.env.NODE_ENV === "development" && statusCode >= 500 && !isUptimeKumaRequest(req)) {
    body.stack = err.stack;
  }

  res.status(statusCode).json(body);
};
