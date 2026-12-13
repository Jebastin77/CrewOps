import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import app from "../app.js";
import Incident from "../models/incidentModel.js";
import User from "../models/userModel.js";
import { generateToken } from "../utils/generateToken.js";
import { DB_TESTS_ENABLED, connectTestDb, clearTestDb, disconnectTestDb } from "./helpers/dbTestHarness.js";

// REQUIRES MONGODB (see user.test.js for the gating rule).
const describeDb = DB_TESTS_ENABLED ? describe : describe.skip;

const alert = {
  service: "payment-service",
  environment: "prod",
  alertKey: "database-timeout",
  severity: "SEV1",
  title: "Database connection timeout",
};
const key = () => process.env.WEBHOOK_API_KEY;

describeDb("Webhook alert ingestion (database)", () => {
  let token;

  beforeAll(async () => {
    await connectTestDb();
    await Incident.init();
    await User.init();
  });
  beforeEach(async () => {
    await clearTestDb();
    const user = await User.createWithPassword({ name: "Responder", email: "r@example.com", password: "secret123" });
    token = generateToken(user._id);
  });
  afterAll(disconnectTestDb);

  it("creates a new OPEN incident on the first alert (201)", async () => {
    const res = await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    expect(res.status).toBe(201);
    expect(res.body.data.created).toBe(true);
    expect(res.body.data.incident.status).toBe("OPEN");
    expect(res.body.data.incident.occurrenceCount).toBe(1);
    const stored = await Incident.findById(res.body.data.incident.id);
    expect(stored.activeFingerprint).toBe(stored.fingerprint);
    expect(stored.timeline[0].type).toBe("ALERT_TRIGGERED");
  });

  it("groups a repeated alert into the same incident (200) and increments the count", async () => {
    const first = await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    const second = await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    expect(second.status).toBe(200);
    expect(second.body.data.created).toBe(false);
    expect(second.body.data.incident.id).toBe(first.body.data.incident.id);
    expect(second.body.data.incident.occurrenceCount).toBe(2);
    const stored = await Incident.findById(first.body.data.incident.id);
    expect(stored.timeline.map((t) => t.type)).toEqual(["ALERT_TRIGGERED", "ALERT_DEDUPLICATED"]);
  });

  it("updates lastSeenAt on duplicates", async () => {
    const first = await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    const before = (await Incident.findById(first.body.data.incident.id)).lastSeenAt;
    await new Promise((r) => setTimeout(r, 20));
    await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    const after = (await Incident.findById(first.body.data.incident.id)).lastSeenAt;
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });

  it("deduplicates regardless of input casing and whitespace", async () => {
    const first = await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    const variant = await request(app)
      .post("/api/webhooks/alerts")
      .set("x-api-key", key())
      .send({ ...alert, service: " Payment-Service ", environment: "PROD", alertKey: "Database-Timeout" });
    expect(variant.body.data.incident.id).toBe(first.body.data.incident.id);
  });

  it("does not reopen a resolved incident; a new alert creates a new incident", async () => {
    const first = await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    const oldId = first.body.data.incident.id;
    await request(app).patch(`/api/incidents/${oldId}/status`).set("Authorization", `Bearer ${token}`).send({ status: "RESOLVED" });

    const fresh = await request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert);
    expect(fresh.status).toBe(201);
    expect(fresh.body.data.incident.id).not.toBe(oldId);

    const historical = await Incident.findById(oldId);
    expect(historical.status).toBe("RESOLVED");
    expect(historical.activeFingerprint).toBeUndefined();
    expect(historical.fingerprint).toBe(fresh.body.data.incident.fingerprint);
  });

  it("concurrent identical webhooks produce exactly one active incident with the correct count", async () => {
    const requests = Array.from({ length: 10 }, () =>
      request(app).post("/api/webhooks/alerts").set("x-api-key", key()).send(alert)
    );
    const responses = await Promise.all(requests);

    expect(responses.every((r) => [200, 201].includes(r.status))).toBe(true);
    expect(responses.filter((r) => r.status === 201)).toHaveLength(1);

    const activeCount = await Incident.countDocuments({ activeFingerprint: { $type: "string" } });
    expect(activeCount).toBe(1);

    const incident = await Incident.findOne({ activeFingerprint: { $type: "string" } });
    expect(incident.occurrenceCount).toBe(10);
    expect(incident.timeline.filter((t) => t.type === "ALERT_DEDUPLICATED")).toHaveLength(9);
  });

  it("demo simulator uses the same processing path and requires authentication", async () => {
    const unauth = await request(app).post("/api/demo/alerts").send({ presetId: "payment-db-timeout" });
    expect(unauth.status).toBe(401);

    const first = await request(app).post("/api/demo/alerts").set("Authorization", `Bearer ${token}`).send({ presetId: "payment-db-timeout" });
    const second = await request(app).post("/api/demo/alerts").set("Authorization", `Bearer ${token}`).send({ presetId: "payment-db-timeout" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.data.incident.id).toBe(first.body.data.incident.id);
    expect(second.body.data.incident.occurrenceCount).toBe(2);
  });

  it("demo simulator rejects arbitrary (non-preset) presets with 422", async () => {
    const res = await request(app).post("/api/demo/alerts").set("Authorization", `Bearer ${token}`).send({ presetId: "made-up" });
    expect(res.status).toBe(422);
  });
});
