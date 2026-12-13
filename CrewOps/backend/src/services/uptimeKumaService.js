import crypto from "crypto";
import { parseUptimeKumaTimestamp } from "../helpers/uptimeKumaHelper.js";
import { processAlert, recordAlertRecovery } from "./alertService.js";

const STATUS = Object.freeze({
  DOWN: 0,
  UP: 1,
  PENDING: 2,
  MAINTENANCE: 3,
});

const createMonitorContext = ({ heartbeat, monitor }) => {
  const monitorId = String(monitor.id);
  return {
    alert: {
      service: `uptime-kuma-monitor-${monitorId}`,
      environment: "prod",
      alertKey: "application-unavailable",
      severity: "SEV2",
      title: `${monitor.name.trim()} unavailable`,
    },
    monitoring: {
      provider: "uptime-kuma",
      monitorId,
      applicationName: monitor.name.trim(),
      url: monitor.url,
    },
    occurredAt: parseUptimeKumaTimestamp(heartbeat.time),
  };
};

const eventDetails = (heartbeatMessage, notificationMessage) =>
  [heartbeatMessage, notificationMessage]
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value, index, values) => values.indexOf(value) === index)
    .join(" | ")
    .slice(0, 1700);

const makeEventId = ({ monitorId, status, time }) =>
  crypto.createHash("sha256").update(JSON.stringify([monitorId, status, time]), "utf8").digest("hex");

const ignoreEvent = (status, message) => ({
  statusCode: 200,
  message,
  data: { ignored: true, status },
});

export const processUptimeKumaNotification = async (payload) => {
  if (payload.heartbeat === null && payload.monitor === null) {
    return ignoreEvent("TEST", "Uptime Kuma test notification ignored");
  }

  const { heartbeat, monitor } = payload;
  const context = createMonitorContext({ heartbeat, monitor });
  const details = eventDetails(heartbeat.msg, payload.msg);

  if (heartbeat.status === STATUS.DOWN) {
    const result = await processAlert(
      context.alert,
      context.occurredAt,
      { monitoring: context.monitoring, details }
    );
    return {
      statusCode: result.created ? 201 : 200,
      message: result.created ? "Uptime Kuma incident created" : "Uptime Kuma alert deduplicated",
      data: {
        incident: result.incident.toJSON(),
        created: result.created,
        outcome: result.created ? "NEW_INCIDENT" : "DEDUPLICATED",
      },
    };
  }

  if (heartbeat.status === STATUS.UP) {
    const result = await recordAlertRecovery({
      alert: context.alert,
      monitoring: context.monitoring,
      message: `Recovery detected by Uptime Kuma for ${monitor.name.trim()}. ${details}`.slice(0, 2000),
      eventId: makeEventId({
        monitorId: heartbeat.monitorID,
        status: heartbeat.status,
        time: heartbeat.time,
      }),
      recoveredAt: context.occurredAt,
    });
    return {
      statusCode: 200,
      message: result.recorded
        ? "Recovery event recorded; incident remains active"
        : result.ignored
          ? "Recovery event ignored because there is no active incident"
          : "Recovery event already recorded",
      data: {
        incident: result.incident?.toJSON() || null,
        recorded: result.recorded,
        ignored: result.ignored,
      },
    };
  }

  if (heartbeat.status === STATUS.PENDING) {
    return ignoreEvent("PENDING", "Uptime Kuma pending event ignored");
  }
  return ignoreEvent("MAINTENANCE", "Uptime Kuma maintenance event ignored");
};
