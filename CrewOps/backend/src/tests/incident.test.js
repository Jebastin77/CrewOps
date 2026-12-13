import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import app from "../app.js";
import Incident from "../models/incidentModel.js";
import User from "../models/userModel.js";
import { generateToken } from "../utils/generateToken.js";
import { processAlert } from "../services/alertService.js";
import { DB_TESTS_ENABLED, connectTestDb, clearTestDb, disconnectTestDb } from "./helpers/dbTestHarness.js";
import { makeIncident } from "./factories.js";

// REQUIRES MONGODB (see user.test.js for the gating rule).
const describeDb = DB_TESTS_ENABLED ? describe : describe.skip;

const alertFor = (overrides = {}) => ({
  service: "auth-service",
  environment: "prod",
  alertKey: "login-latency-high",
  severity: "SEV2",
  title: "Login p95 latency above 2s",
  ...overrides,
});

describeDb("Incident lifecycle and management (database)", () => {
  let token;
  let userId;
  let otherUserId;

  beforeAll(async () => {
    await connectTestDb();
    await Incident.init();
    await User.init();
  });
  beforeEach(async () => {
    await clearTestDb();
    const user = await User.createWithPassword({ name: "Responder", email: "r@example.com", password: "secret123" });
    const other = await User.createWithPassword({ name: "Other", email: "o@example.com", password: "secret123" });
    userId = user._id.toString();
    otherUserId = other._id.toString();
    token = generateToken(userId);
  });
  afterAll(disconnectTestDb);

  const auth = () => ({ Authorization: `Bearer ${token}` });
  const createActive = async (overrides) => (await processAlert(alertFor(overrides))).incident;

  describe("state machine", () => {
    it("OPEN -> INVESTIGATING records acknowledgedAt, the actor and an ACKNOWLEDGED event", async () => {
      const incident = await createActive();
      const res = await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "INVESTIGATING" });
      expect(res.status).toBe(200);
      expect(res.body.data.incident.status).toBe("INVESTIGATING");
      const stored = await Incident.findById(incident.id);
      expect(stored.acknowledgedAt).toBeInstanceOf(Date);
      const ack = stored.timeline.find((t) => t.type === "ACKNOWLEDGED");
      expect(ack.actor.toString()).toBe(userId);
    });

    it("repeated acknowledgement returns 400 and does not change the timeline", async () => {
      const incident = await createActive();
      await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "INVESTIGATING" });
      const before = (await Incident.findById(incident.id)).timeline.length;
      const res = await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "INVESTIGATING" });
      expect(res.status).toBe(400);
      expect((await Incident.findById(incident.id)).timeline.length).toBe(before);
    });

    it("INVESTIGATING -> RESOLVED removes activeFingerprint and records resolvedAt and the actor", async () => {
      const incident = await createActive();
      await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "INVESTIGATING" });
      const res = await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "RESOLVED" });
      expect(res.status).toBe(200);
      const stored = await Incident.findById(incident.id);
      expect(stored.status).toBe("RESOLVED");
      expect(stored.resolvedAt).toBeInstanceOf(Date);
      expect(stored.activeFingerprint).toBeUndefined();
      expect(stored.timeline.at(-1).type).toBe("RESOLVED");
    });

    it("OPEN -> RESOLVED is allowed directly", async () => {
      const incident = await createActive();
      const res = await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "RESOLVED" });
      expect(res.status).toBe(200);
    });

    it("RESOLVED incidents cannot be reopened (400) and stay RESOLVED", async () => {
      const incident = await createActive();
      await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "RESOLVED" });
      const res = await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "INVESTIGATING" });
      expect(res.status).toBe(400);
      expect((await Incident.findById(incident.id)).status).toBe("RESOLVED");
    });

    it("concurrent RESOLVED requests: exactly one succeeds", async () => {
      const incident = await createActive();
      const results = await Promise.all([
        request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "RESOLVED" }),
        request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "RESOLVED" }),
      ]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 200)).toHaveLength(1);
      const resolvedEvents = (await Incident.findById(incident.id)).timeline.filter((t) => t.type === "RESOLVED");
      expect(resolvedEvents).toHaveLength(1);
    });
  });

  describe("database uniqueness guarantees", () => {
    it("rejects a second ACTIVE incident with the same activeFingerprint (E11000)", async () => {
      const first = makeIncident({ status: "OPEN", activeFingerprint: "dup-test-fp" });
      await Incident.create(first);
      await expect(Incident.create(makeIncident({ status: "OPEN", activeFingerprint: "dup-test-fp" }))).rejects.toMatchObject({ code: 11000 });
    });

    it("allows many RESOLVED historical incidents with the same fingerprint", async () => {
      const fingerprint = makeIncident({}).fingerprint;
      await Incident.create(makeIncident({ status: "RESOLVED", fingerprint, resolvedAt: new Date() }));
      await Incident.create(makeIncident({ status: "RESOLVED", fingerprint, resolvedAt: new Date() }));
      expect(await Incident.countDocuments({ fingerprint })).toBe(2);
    });
  });

  describe("assignment and comments", () => {
    it("assigns the incident to the authenticated user and records ASSIGNED", async () => {
      const incident = await createActive();
      const res = await request(app).patch(`/api/incidents/${incident.id}/assign`).set(auth()).send({});
      expect(res.status).toBe(200);
      expect(res.body.data.incident.assignee.id).toBe(userId);
      expect(res.body.data.incident.assignee.passwordHash).toBeUndefined();
      const stored = await Incident.findById(incident.id);
      expect(stored.timeline.at(-1).type).toBe("ASSIGNED");
    });

    it("refuses client-supplied assignee values (422)", async () => {
      const incident = await createActive();
      const res = await request(app).patch(`/api/incidents/${incident.id}/assign`).set(auth()).send({ assignee: otherUserId });
      expect(res.status).toBe(422);
    });

    it("refuses assignment of resolved incidents (400)", async () => {
      const incident = await createActive();
      await request(app).patch(`/api/incidents/${incident.id}/status`).set(auth()).send({ status: "RESOLVED" });
      const res = await request(app).patch(`/api/incidents/${incident.id}/assign`).set(auth()).send({});
      expect(res.status).toBe(400);
    });

    it("adds a trimmed comment as a COMMENT_ADDED timeline event", async () => {
      const incident = await createActive();
      const res = await request(app)
        .post(`/api/incidents/${incident.id}/comments`)
        .set(auth())
        .send({ content: "  Investigating database connectivity issues.  " });
      expect(res.status).toBe(201);
      const comment = res.body.data.incident.timeline.at(-1);
      expect(comment.type).toBe("COMMENT_ADDED");
      expect(comment.message).toBe("Investigating database connectivity issues.");
      expect(comment.actor.id).toBe(userId);
    });

    it("keeps timeline entries chronological", async () => {
      const incident = await createActive();
      await request(app).post(`/api/incidents/${incident.id}/comments`).set(auth()).send({ content: "first" });
      await request(app).patch(`/api/incidents/${incident.id}/assign`).set(auth()).send({});
      const stored = await Incident.findById(incident.id);
      const times = stored.timeline.map((t) => t.createdAt.getTime());
      expect([...times].sort((a, b) => a - b)).toEqual(times);
    });
  });

  describe("listing and detail", () => {
    it("returns 404 for a well-formed but unknown incident id", async () => {
      const res = await request(app).get("/api/incidents/64b000000000000000000001").set(auth());
      expect(res.status).toBe(404);
    });

    it("returns 422 for a malformed incident id", async () => {
      const res = await request(app).get("/api/incidents/not-an-id").set(auth());
      expect(res.status).toBe(422);
    });

    it("filters, searches, paginates and never exposes sensitive user fields", async () => {
      await createActive({ severity: "SEV1" });
      await createActive({ service: "checkout-api", alertKey: "http-5xx", severity: "SEV1", title: "HTTP 5xx spike" });
      await createActive({ service: "search-service", environment: "staging", alertKey: "index-lag", severity: "SEV3", title: "Index lag" });

      const byService = await request(app).get("/api/incidents?service=Checkout-API").set(auth());
      expect(byService.body.data.incidents).toHaveLength(1);

      const bySeverity = await request(app).get("/api/incidents?severity=SEV1").set(auth());
      expect(bySeverity.body.data.incidents).toHaveLength(2);

      const search = await request(app).get("/api/incidents?search=spike").set(auth());
      expect(search.body.data.incidents).toHaveLength(1);

      const paged = await request(app).get("/api/incidents?limit=2&page=2").set(auth());
      expect(paged.body.data.incidents).toHaveLength(1);
      expect(paged.body.data.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });

      const withAssignee = await request(app).get("/api/incidents").set(auth());
      expect(JSON.stringify(withAssignee.body)).not.toContain("passwordHash");
    });

    it("treats a search term containing regex characters as literal text", async () => {
      await createActive({ title: "Queue (depth) > 500" });
      const res = await request(app).get("/api/incidents?search=" + encodeURIComponent("(depth)")).set(auth());
      expect(res.status).toBe(200);
      expect(res.body.data.incidents).toHaveLength(1);
    });
  });
});
