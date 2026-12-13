import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import app from "../app.js";

const apiKey = () => process.env.WEBHOOK_API_KEY;
const event = (status) => ({
  heartbeat: {
    monitorID: 1,
    status,
    time: "2026-12-13 06:00:00.000",
    msg: "Monitor check completed",
  },
  monitor: {
    id: 1,
    name: "PDF Watermark Scroll Studio - Production",
    url: "https://pdf-watermark-scroll-studio-8rrt.vercel.app",
    type: "http",
  },
  msg: "Uptime Kuma state notification",
});

const send = (payload, key = apiKey()) =>
  request(app).post("/api/webhooks/uptime-kuma").set("x-api-key", key).send(payload);

describe("Uptime Kuma webhook API (no database required)", () => {
  it.each([
    [2, "PENDING"],
    [3, "MAINTENANCE"],
  ])("acknowledges and ignores status %s (%s)", async (status, label) => {
    const response = await send(event(status));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ ignored: true, status: label });
  });

  it("acknowledges the provider's test notification without monitor data", async () => {
    const response = await send({ heartbeat: null, monitor: null, msg: "Test Message" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ ignored: true, status: "TEST" });
  });

  it("rejects malformed notification fields after authenticating the request", async () => {
    const response = await send({
      ...event(0),
      heartbeat: { ...event(0).heartbeat, monitorID: 2, status: "DOWN" },
    });

    expect(response.status).toBe(422);
    expect(response.body.details.map((detail) => detail.field)).toEqual(
      expect.arrayContaining(["heartbeat.monitorID", "heartbeat.status"])
    );
  });

  it("rejects an invalid API key before processing a notification", async () => {
    const response = await send(event(0), "invalid-key");

    expect(response.status).toBe(401);
  });

  it("accepts Kuma's full envelope up to the adapter-specific body limit", async () => {
    const payload = event(2);
    payload.heartbeat.response = "x".repeat(12 * 1024);
    const response = await send(payload);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ ignored: true, status: "PENDING" });
  });
});
