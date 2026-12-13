import { describe, it, expect, jest } from "@jest/globals";
import jwt from "jsonwebtoken";
import { errorHandler } from "../middleware/error.js";
import { webhookAuth } from "../middleware/webhookAuth.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { notFound } from "../middleware/notFound.js";
import { protect } from "../middleware/auth.js";
import { ApiError } from "../utils/ApiError.js";

const mockRes = () => {
  const res = { headersSent: false, statusCode: null, body: null };
  res.status = jest.fn((code) => { res.statusCode = code; return res; });
  res.json = jest.fn((payload) => { res.body = payload; return res; });
  return res;
};

const runErrorHandler = (err) => {
  const res = mockRes();
  errorHandler(err, {}, res, jest.fn());
  return res;
};

describe("centralized error middleware", () => {
  it("maps ApiError to its status and message", () => {
    const res = runErrorHandler(new ApiError(404, "Incident not found"));
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Incident not found" });
  });

  it("maps Mongoose validation errors to 422 with field details", () => {
    const err = { name: "ValidationError", errors: { email: { path: "email", message: "Email format is invalid" } } };
    const res = runErrorHandler(err);
    expect(res.statusCode).toBe(422);
    expect(res.body.details).toEqual([{ field: "email", message: "Email format is invalid" }]);
  });

  it("maps invalid ObjectIds (CastError) to 400 without leaking the value", () => {
    const res = runErrorHandler({ name: "CastError", path: "_id", value: "secret-value" });
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain("secret-value");
  });

  it("maps duplicate key errors to 409 naming only the fields", () => {
    const res = runErrorHandler({ code: 11000, keyPattern: { email: 1 }, keyValue: { email: "a@b.io" } });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe("Duplicate value for: email");
    expect(JSON.stringify(res.body)).not.toContain("a@b.io");
  });

  it("maps JWT errors to 401", () => {
    expect(runErrorHandler({ name: "TokenExpiredError" }).statusCode).toBe(401);
    expect(runErrorHandler({ name: "JsonWebTokenError" }).body.message).toBe("Invalid token");
  });

  it("maps malformed JSON and oversized bodies", () => {
    expect(runErrorHandler({ type: "entity.parse.failed" }).statusCode).toBe(400);
    expect(runErrorHandler({ type: "entity.too.large" }).statusCode).toBe(413);
  });

  it("hides internal error messages for unexpected failures", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = runErrorHandler(new Error("connection string mongodb://user:pass@host"));
    spy.mockRestore();
    expect(res.statusCode).toBe(500);
    expect(res.body.message).toBe("Internal server error");
    expect(JSON.stringify(res.body)).not.toContain("pass@host");
  });

  it("omits stack traces in production", () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = runErrorHandler(new Error("boom"));
    spy.mockRestore();
    process.env.NODE_ENV = original;
    expect(res.body.stack).toBeUndefined();
  });
});

describe("webhookAuth middleware", () => {
  const reqWith = (key) => ({ get: (h) => (h.toLowerCase() === "x-api-key" ? key : undefined) });

  it("rejects a missing API key with 401", () => {
    const next = jest.fn();
    webhookAuth(reqWith(undefined), {}, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
    expect(next.mock.calls[0][0].statusCode).toBe(401);
  });

  it("rejects an incorrect API key with 401 and does not echo it", () => {
    const next = jest.fn();
    webhookAuth(reqWith("wrong-key"), {}, next);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(401);
    expect(err.message).not.toContain("wrong-key");
  });

  it("accepts the configured key", () => {
    const next = jest.fn();
    webhookAuth(reqWith(process.env.WEBHOOK_API_KEY), {}, next);
    expect(next).toHaveBeenCalledWith();
  });
});

describe("validateRequest middleware", () => {
  it("passes valid input to next()", () => {
    const next = jest.fn();
    validateRequest(() => [])({ body: {} }, {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it("forwards a 422 ApiError with details for invalid input", () => {
    const next = jest.fn();
    validateRequest(() => [{ field: "email", message: "bad" }])({ body: {} }, {}, next);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(422);
    expect(err.details).toEqual([{ field: "email", message: "bad" }]);
  });

  it("validates the requested source (query or params)", () => {
    const seen = [];
    validateRequest((input) => { seen.push(input); return []; }, "query")({ query: { a: "1" } }, {}, jest.fn());
    expect(seen[0]).toEqual({ a: "1" });
  });
});

describe("notFound middleware", () => {
  it("forwards a 404 ApiError including method and path", () => {
    const next = jest.fn();
    notFound({ method: "GET", originalUrl: "/api/nope" }, {}, next);
    expect(next.mock.calls[0][0].statusCode).toBe(404);
    expect(next.mock.calls[0][0].message).toContain("/api/nope");
  });
});

describe("protect middleware (rejections that never reach the database)", () => {
  it("rejects a request without an Authorization header", async () => {
    const next = jest.fn();
    await protect({ headers: {} }, {}, next);
    expect(next.mock.calls[0][0].statusCode).toBe(401);
  });

  it("rejects a non-Bearer scheme", async () => {
    const next = jest.fn();
    await protect({ headers: { authorization: "Basic abc" } }, {}, next);
    expect(next.mock.calls[0][0].statusCode).toBe(401);
  });

  it("rejects a token signed with the wrong secret", async () => {
    const next = jest.fn();
    const token = jwt.sign({ id: "64b000000000000000000001" }, "another-secret");
    await protect({ headers: { authorization: `Bearer ${token}` } }, {}, next);
    expect(next.mock.calls[0][0].name).toBe("JsonWebTokenError");
  });

  it("rejects an expired token", async () => {
    const next = jest.fn();
    const token = jwt.sign({ id: "64b000000000000000000001", exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
    await protect({ headers: { authorization: `Bearer ${token}` } }, {}, next);
    expect(next.mock.calls[0][0].name).toBe("TokenExpiredError");
  });
});
