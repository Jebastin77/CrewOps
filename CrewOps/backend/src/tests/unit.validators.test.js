import { describe, it, expect } from "@jest/globals";
import { validateRegister, validateLogin, isValidPassword, isValidEmail } from "../validators/userValidator.js";
import { validateWebhookPayload, validateDemoAlert } from "../validators/webhookValidator.js";
import { validateUptimeKumaPayload } from "../validators/uptimeKumaValidator.js";
import { parseUptimeKumaTimestamp } from "../helpers/uptimeKumaHelper.js";
import {
  validateObjectIdParam,
  validateStatusUpdate,
  validateAssign,
  validateComment,
  validateIncidentQuery,
} from "../validators/incidentValidator.js";

const validWebhook = {
  service: "payment-service",
  environment: "prod",
  alertKey: "database-timeout",
  severity: "SEV1",
  title: "Database connection timeout",
};

describe("user validators", () => {
  it("accepts a valid registration", () => {
    expect(validateRegister({ name: "Ana", email: "ana@example.com", password: "secret123" })).toEqual([]);
  });

  it("rejects missing or malformed registration fields", () => {
    const fields = validateRegister({ name: "", email: "bad", password: "short" }).map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["name", "email", "password"]));
  });

  it("enforces the password policy", () => {
    expect(isValidPassword("abcdefgh")).toBe(false); // no digit
    expect(isValidPassword("12345678")).toBe(false); // no letter
    expect(isValidPassword("abc12345")).toBe(true);
    expect(isValidPassword("a1")).toBe(false); // too short
    expect(isValidPassword("a1".repeat(40))).toBe(false); // over 72
  });

  it("validates email format", () => {
    expect(isValidEmail("user@domain.io")).toBe(true);
    expect(isValidEmail("user@domain")).toBe(false);
    expect(isValidEmail("two words@x.io")).toBe(false);
  });

  it("requires email and password for login", () => {
    expect(validateLogin({ email: "x@y.io", password: "pw" })).toEqual([]);
    expect(validateLogin({}).length).toBe(2);
  });
});

describe("webhook validators", () => {
  it("accepts the specification payload", () => {
    expect(validateWebhookPayload(validWebhook)).toEqual([]);
  });

  describe("Uptime Kuma webhook validator", () => {
    const validEvent = {
      heartbeat: {
        monitorID: 1,
        status: 0,
        time: "2026-12-13 06:00:00.000",
        msg: "Request failed with status code 503",
      },
      monitor: {
        id: 1,
        name: "PDF Watermark Scroll Studio - Production",
        url: "https://pdf-watermark-scroll-studio-8rrt.vercel.app",
        type: "http",
      },
      msg: "[PDF Watermark Scroll Studio - Production] [Down] Request failed with status code 503",
    };

    it("accepts the official heartbeat/monitor/msg payload shape", () => {
      expect(validateUptimeKumaPayload(validEvent)).toEqual([]);
      expect(parseUptimeKumaTimestamp(validEvent.heartbeat.time).toISOString()).toBe("2026-12-13T06:00:00.000Z");
    });

    it.each([0, 1, 2, 3])("accepts the numeric Uptime Kuma status %s", (status) => {
      expect(validateUptimeKumaPayload({
        ...validEvent,
        heartbeat: { ...validEvent.heartbeat, status },
      })).toEqual([]);
    });

    it("rejects mismatched monitor IDs, invalid timestamps, and unknown statuses", () => {
      const errors = validateUptimeKumaPayload({
        ...validEvent,
        heartbeat: {
          ...validEvent.heartbeat,
          monitorID: 2,
          status: "DOWN",
          time: "not-a-time",
        },
      });
      expect(errors.map((error) => error.field)).toEqual(
        expect.arrayContaining(["heartbeat.monitorID", "heartbeat.status", "heartbeat.time"])
      );
    });

    it("rejects impossible calendar timestamps", () => {
      expect(parseUptimeKumaTimestamp("2026-02-30 06:00:00.000")).toBeNull();
    });

    it("accepts the Uptime Kuma test-notification shape without monitor data", () => {
      expect(validateUptimeKumaPayload({
        heartbeat: null,
        monitor: null,
        msg: "Test Message",
      })).toEqual([]);
    });
  });

  it("accepts environment and severity case-insensitively", () => {
    expect(validateWebhookPayload({ ...validWebhook, environment: "PROD", severity: "sev2" })).toEqual([]);
  });

  it("rejects unknown environments and severities", () => {
    const fields = validateWebhookPayload({ ...validWebhook, environment: "qa", severity: "SEV9" }).map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["environment", "severity"]));
  });

  it("rejects alert keys with unsafe characters", () => {
    expect(validateWebhookPayload({ ...validWebhook, alertKey: "db timeout; drop" }).map((e) => e.field)).toContain("alertKey");
  });

  it("rejects missing required fields", () => {
    expect(validateWebhookPayload({}).length).toBe(5);
  });

  it("requires a presetId for demo alerts", () => {
    expect(validateDemoAlert({})).toHaveLength(1);
    expect(validateDemoAlert({ presetId: "payment-db-timeout" })).toEqual([]);
  });
});

describe("incident validators", () => {
  it("validates ObjectId route parameters", () => {
    expect(validateObjectIdParam({ id: "64b000000000000000000001" })).toEqual([]);
    expect(validateObjectIdParam({ id: "not-an-id" })).toHaveLength(1);
  });

  it("allows only INVESTIGATING or RESOLVED as manual status targets", () => {
    expect(validateStatusUpdate({ status: "INVESTIGATING" })).toEqual([]);
    expect(validateStatusUpdate({ status: "RESOLVED" })).toEqual([]);
    expect(validateStatusUpdate({ status: "OPEN" })).toHaveLength(1);
    expect(validateStatusUpdate({ status: "DELETED" })).toHaveLength(1);
  });

  it("blocks client-supplied assignees (mass-assignment protection)", () => {
    expect(validateAssign({})).toEqual([]);
    expect(validateAssign({ assignee: "64b000000000000000000001" })).toHaveLength(1);
  });

  it("validates comment content length", () => {
    expect(validateComment({ content: "Investigating" })).toEqual([]);
    expect(validateComment({ content: "   " })).toHaveLength(1);
    expect(validateComment({ content: "x".repeat(1001) })).toHaveLength(1);
  });

  it("validates list query parameters", () => {
    expect(validateIncidentQuery({ status: "OPEN", page: "2", limit: "10", sortOrder: "asc" })).toEqual([]);
    expect(validateIncidentQuery({ status: "BOGUS" })).toHaveLength(1);
    expect(validateIncidentQuery({ page: "0" })).toHaveLength(1);
    expect(validateIncidentQuery({ sortBy: "password" })).toHaveLength(1);
  });
});
