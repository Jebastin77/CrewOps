import { describe, it, expect } from "@jest/globals";
import request from "supertest";
import app from "../app.js";

// These integration tests exercise real routing, middleware and validation.
// Every request below is rejected BEFORE any database access, so they run
// without MongoDB. Database-backed flows live in the *.db.test.js suites.

describe("API integration (no database required)", () => {
  it("GET /api/health returns 200 with the standard envelope", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: "CrewOps API is running", data: null });
  });

  it("sends Helmet security headers", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it("rejects malformed JSON with 400", async () => {
    const res = await request(app)
      .post("/api/users/login")
      .set("Content-Type", "application/json")
      .send("{ bad json");
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Malformed JSON body");
  });

  it("rejects invalid registration input with 422 before any database work", async () => {
    const res = await request(app).post("/api/users/register").send({ name: "", email: "x", password: "short" });
    expect(res.status).toBe(422);
    expect(res.body.details.map((d) => d.field)).toEqual(expect.arrayContaining(["name", "email", "password"]));
  });

  it("rejects invalid login input with 422", async () => {
    const res = await request(app).post("/api/users/login").send({});
    expect(res.status).toBe(422);
  });

  it("requires authentication for the current-user endpoint", async () => {
    expect((await request(app).get("/api/users/me")).status).toBe(401);
  });

  it("requires authentication for incident endpoints", async () => {
    expect((await request(app).get("/api/incidents")).status).toBe(401);
    expect((await request(app).get("/api/incidents/64b000000000000000000001")).status).toBe(401);
    expect((await request(app).patch("/api/incidents/64b000000000000000000001/status").send({})).status).toBe(401);
    expect((await request(app).post("/api/incidents/64b000000000000000000001/comments").send({})).status).toBe(401);
  });

  it("requires authentication for dashboard and demo endpoints", async () => {
    expect((await request(app).get("/api/dashboard/metrics")).status).toBe(401);
    expect((await request(app).get("/api/demo/presets")).status).toBe(401);
    expect((await request(app).post("/api/demo/alerts").send({ presetId: "payment-db-timeout" })).status).toBe(401);
  });

  it("rejects webhook calls without the API key", async () => {
    const res = await request(app).post("/api/webhooks/alerts").send({});
    expect(res.status).toBe(401);
  });

  it("rejects webhook calls with a wrong API key", async () => {
    const res = await request(app).post("/api/webhooks/alerts").set("x-api-key", "nope").send({});
    expect(res.status).toBe(401);
  });

  it("validates webhook payloads after the API key passes (422, no database)", async () => {
    const res = await request(app)
      .post("/api/webhooks/alerts")
      .set("x-api-key", process.env.WEBHOOK_API_KEY)
      .send({ service: "", environment: "moon", alertKey: "bad key!", severity: "SEV9", title: "" });
    expect(res.status).toBe(422);
    expect(res.body.details.length).toBe(5);
  });

  it("requires authentication before validating incident ids", async () => {
    // Auth runs first on this router, so an unauthenticated call is still 401.
    const res = await request(app).get("/api/incidents/not-an-id");
    expect(res.status).toBe(401);
  });
});
