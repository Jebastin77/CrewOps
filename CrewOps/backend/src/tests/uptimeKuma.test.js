import { afterAll, beforeAll, beforeEach, describe, expect, it } from "@jest/globals";
import request from "supertest";
import app from "../app.js";
import Incident from "../models/incidentModel.js";
import { getDashboardMetrics } from "../services/metricsService.js";
import { transitionIncidentStatus } from "../services/incidentService.js";
import {
  DB_TESTS_ENABLED,
  connectTestDb,
  clearTestDb,
  disconnectTestDb,
} from "./helpers/dbTestHarness.js";

const describeDb = DB_TESTS_ENABLED ? describe : describe.skip;
const apiKey = () => process.env.WEBHOOK_API_KEY;
const monitoredUrl = "https://pdf-watermark-scroll-studio-8rrt.vercel.app";

const kumaEvent = ({
  monitorId = 1,
  name = "PDF Watermark Scroll Studio - Production",
  url = monitoredUrl,
  status = 0,
  time = "2026-12-13 06:00:00.000",
  heartbeatMessage = status === 0 ? "Request failed with status code 503" : "200 - OK",
  message = status === 0 ? "[PDF Watermark Scroll Studio - Production] [Down] Request failed with status code 503" : "[PDF Watermark Scroll Studio - Production] [Up] 200 - OK",
} = {}) => ({
  heartbeat: {
    monitorID: monitorId,
    status,
    time,
    msg: heartbeatMessage,
    ping: null,
    important: true,
    duration: 60,
    retries: 0,
    response: null,
  },
  monitor: { id: monitorId, name, url, type: "http" },
  msg: message,
});

const sendKumaEvent = (payload, key = apiKey()) =>
  request(app).post("/api/webhooks/uptime-kuma").set("x-api-key", key).send(payload);

describeDb("Uptime Kuma webhook integration (MongoDB)", () => {
  beforeAll(async () => {
    await connectTestDb();
    await Incident.init();
  });
  beforeEach(clearTestDb);
  afterAll(disconnectTestDb);

  it("creates a SEV2 production incident from a valid DOWN notification", async () => {
    const response = await sendKumaEvent(kumaEvent());

    expect(response.status).toBe(201);
    expect(response.body.data.created).toBe(true);
    expect(response.body.data.incident).toMatchObject({
      service: "uptime-kuma-monitor-1",
      environment: "prod",
      alertKey: "application-unavailable",
      severity: "SEV2",
      status: "OPEN",
      occurrenceCount: 1,
      monitoring: {
        provider: "uptime-kuma",
        monitorId: "1",
        applicationName: "PDF Watermark Scroll Studio - Production",
        url: monitoredUrl,
        state: "DOWN",
      },
    });

    const stored = await Incident.findById(response.body.data.incident.id);
    expect(stored.timeline[0].message).toContain("Request failed with status code 503");
    expect(stored.monitoring.lastDetectedAt.toISOString()).toBe("2026-12-13T06:00:00.000Z");
  });

  it("accepts the complete Kuma envelope while keeping other API body limits unchanged", async () => {
    const payload = kumaEvent();
    payload.heartbeat.response = "x".repeat(12 * 1024);
    const response = await sendKumaEvent(payload);

    expect(response.status).toBe(201);
    expect(response.body.data.incident.monitoring.monitorId).toBe("1");
  });

  it("deduplicates repeated DOWN events through alertService.processAlert", async () => {
    const payload = kumaEvent();
    const first = await sendKumaEvent(payload);
    const second = await sendKumaEvent({
      ...payload,
      heartbeat: { ...payload.heartbeat, time: "2026-12-13 06:01:00.000" },
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.data.incident.id).toBe(first.body.data.incident.id);
    expect(second.body.data.incident.occurrenceCount).toBe(2);
    expect(second.body.data.incident.timeline.map((event) => event.type)).toEqual([
      "ALERT_TRIGGERED",
      "ALERT_DEDUPLICATED",
    ]);
  });

  it("uses the active fingerprint index for concurrent DOWN notifications", async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => sendKumaEvent(kumaEvent()))
    );

    expect(responses.every((response) => [200, 201].includes(response.status))).toBe(true);
    expect(responses.filter((response) => response.status === 201)).toHaveLength(1);
    expect(new Set(responses.map((response) => response.body.data.incident.id)).size).toBe(1);
    expect(await Incident.countDocuments()).toBe(1);
    expect((await Incident.findOne()).occurrenceCount).toBe(10);
  });

  it("records a valid UP event on the active incident without resolving or incrementing it", async () => {
    const down = await sendKumaEvent(kumaEvent());
    const up = await sendKumaEvent(kumaEvent({
      status: 1,
      time: "2026-12-13 06:02:00.000",
    }));

    expect(up.status).toBe(200);
    expect(up.body.data.recorded).toBe(true);
    expect(up.body.data.incident.id).toBe(down.body.data.incident.id);
    expect(up.body.data.incident.status).toBe("OPEN");
    expect(up.body.data.incident.occurrenceCount).toBe(1);
    expect(up.body.data.incident.monitoring.state).toBe("UP");
    expect(up.body.data.incident.monitoring.recoveryDetectedAt).toBe("2026-12-13T06:02:00.000Z");
    expect(up.body.data.incident.timeline.map((event) => event.type)).toEqual([
      "ALERT_TRIGGERED",
      "RECOVERY_DETECTED",
    ]);
  });

  it("keeps the existing alert and recovery audit timeline entries", async () => {
    await sendKumaEvent(kumaEvent());
    await sendKumaEvent(kumaEvent({ time: "2026-12-13 06:01:00.000" }));
    const up = await sendKumaEvent(kumaEvent({ status: 1, time: "2026-12-13 06:02:00.000" }));

    expect(up.body.data.incident.timeline.map((event) => event.type)).toEqual([
      "ALERT_TRIGGERED",
      "ALERT_DEDUPLICATED",
      "RECOVERY_DETECTED",
    ]);
    expect(up.body.data.incident.occurrenceCount).toBe(2);
  });

  it("reports DOWN again after a recovery without changing incident identity", async () => {
    const firstDown = await sendKumaEvent(kumaEvent());
    await sendKumaEvent(kumaEvent({ status: 1, time: "2026-12-13 06:01:00.000" }));
    const secondDown = await sendKumaEvent(kumaEvent({
      time: "2026-12-13 06:02:00.000",
    }));
    const secondRecovery = await sendKumaEvent(kumaEvent({
      status: 1,
      time: "2026-12-13 06:03:00.000",
    }));

    expect(secondDown.body.data.incident.id).toBe(firstDown.body.data.incident.id);
    expect(secondDown.body.data.incident.occurrenceCount).toBe(2);
    expect(secondDown.body.data.incident.monitoring.state).toBe("DOWN");
    expect(secondRecovery.body.data.recorded).toBe(true);
    expect(secondRecovery.body.data.incident.timeline.filter((event) => event.type === "RECOVERY_DETECTED")).toHaveLength(2);
  });

  it("ignores recovery when there is no active matching incident", async () => {
    const response = await sendKumaEvent(kumaEvent({ status: 1 }));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ incident: null, recorded: false, ignored: true });
    expect(await Incident.countDocuments()).toBe(0);
  });

  it("does not reopen an incident that responders have resolved", async () => {
    const down = await sendKumaEvent(kumaEvent());
    await transitionIncidentStatus(down.body.data.incident.id, "RESOLVED", null);

    const recovery = await sendKumaEvent(kumaEvent({ status: 1 }));
    const stored = await Incident.findById(down.body.data.incident.id);

    expect(recovery.body.data).toMatchObject({ incident: null, recorded: false, ignored: true });
    expect(stored.status).toBe("RESOLVED");
    expect(stored.timeline.map((event) => event.type)).toEqual(["ALERT_TRIGGERED", "RESOLVED"]);
  });

  it("records repeated UP notifications idempotently until a new DOWN is observed", async () => {
    await sendKumaEvent(kumaEvent());
    const firstRecovery = await sendKumaEvent(kumaEvent({ status: 1 }));
    const repeatedSameEvent = await sendKumaEvent(kumaEvent({ status: 1 }));
    const repeatedLaterEvent = await sendKumaEvent(kumaEvent({
      status: 1,
      time: "2026-12-13 06:03:00.000",
    }));

    expect(firstRecovery.body.data.recorded).toBe(true);
    expect(repeatedSameEvent.body.data.recorded).toBe(false);
    expect(repeatedLaterEvent.body.data.recorded).toBe(false);
    expect(repeatedLaterEvent.body.data.incident.occurrenceCount).toBe(1);
    expect(repeatedLaterEvent.body.data.incident.timeline.filter((event) => event.type === "RECOVERY_DETECTED")).toHaveLength(1);
  });

  it.each([
    [2, "PENDING"],
    [3, "MAINTENANCE"],
  ])("ignores Uptime Kuma status %s (%s) without creating an incident", async (status, label) => {
    const response = await sendKumaEvent(kumaEvent({ status }));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ ignored: true, status: label });
    expect(await Incident.countDocuments()).toBe(0);
  });

  it("ignores Uptime Kuma test notifications with null heartbeat and monitor", async () => {
    const response = await sendKumaEvent({ heartbeat: null, monitor: null, msg: "Test Message" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ ignored: true, status: "TEST" });
    expect(await Incident.countDocuments()).toBe(0);
  });

  it("rejects malformed official payload fields", async () => {
    const response = await sendKumaEvent({
      ...kumaEvent(),
      heartbeat: { ...kumaEvent().heartbeat, status: "DOWN", monitorID: "1" },
    });

    expect(response.status).toBe(422);
    expect(response.body.details.map((error) => error.field)).toEqual(
      expect.arrayContaining(["heartbeat.status", "heartbeat.monitorID"])
    );
    expect(await Incident.countDocuments()).toBe(0);
  });

  it("requires the configured webhook API key", async () => {
    const response = await sendKumaEvent(kumaEvent(), "not-the-configured-key");

    expect(response.status).toBe(401);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it("uses distinct stable identities for multiple Uptime Kuma monitors", async () => {
    const first = await sendKumaEvent(kumaEvent({ monitorId: 11, name: "PDF Studio A" }));
    const renamed = await sendKumaEvent(kumaEvent({ monitorId: 11, name: "PDF Studio A renamed" }));
    const second = await sendKumaEvent(kumaEvent({ monitorId: 12, name: "PDF Studio B" }));

    expect(first.status).toBe(201);
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.incident.id).toBe(first.body.data.incident.id);
    expect(renamed.body.data.incident.monitoring.applicationName).toBe("PDF Studio A renamed");
    expect(second.status).toBe(201);
    expect(second.body.data.incident.id).not.toBe(first.body.data.incident.id);
    expect(await Incident.countDocuments()).toBe(2);
  });

  it("returns monitoring incidents for the dashboard without affecting metric calculations", async () => {
    const down = await sendKumaEvent(kumaEvent());
    const metrics = await getDashboardMetrics();

    expect(metrics.recentMonitoringIncidents.map((incident) => incident.id)).toContain(down.body.data.incident.id);
    expect(metrics.activeIncidents).toBe(1);
    expect(metrics.recentMonitoringIncidents).toHaveLength(1);
  });

  it("preserves the generic webhook contract and deduplication behavior", async () => {
    const payload = {
      service: "payment-service",
      environment: "prod",
      alertKey: "database-timeout",
      severity: "SEV1",
      title: "Database connection timeout",
    };
    const first = await request(app)
      .post("/api/webhooks/alerts")
      .set("x-api-key", apiKey())
      .send(payload);
    const duplicate = await request(app)
      .post("/api/webhooks/alerts")
      .set("x-api-key", apiKey())
      .send(payload);

    expect(first.status).toBe(201);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.incident.id).toBe(first.body.data.incident.id);
    expect(duplicate.body.data.incident.occurrenceCount).toBe(2);
    expect(duplicate.body.data.incident.monitoring).toBeUndefined();
  });
});
