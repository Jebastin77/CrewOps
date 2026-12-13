export const isUptimeKumaRequest = (req) =>
  req.originalUrl?.split("?")[0] === "/api/webhooks/uptime-kuma";

export const uptimeKumaLogContext = (body = {}) => ({
  provider: "uptime-kuma",
  monitorName: typeof body.monitor?.name === "string" ? body.monitor.name.slice(0, 100) : undefined,
  monitorId: Number.isSafeInteger(body.monitor?.id) ? body.monitor.id : undefined,
  heartbeatStatus: Number.isInteger(body.heartbeat?.status) ? body.heartbeat.status : undefined,
});

export const uptimeKumaErrorCode = (error) =>
  typeof error?.code === "string" || typeof error?.code === "number" ? error.code : undefined;

export const logUptimeKuma = (level, details) => {
  const logger = console[level];
  if (typeof logger === "function") {
    logger(`[uptime-kuma] ${JSON.stringify(details)}`);
  }
};
