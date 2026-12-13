import { describe, it, expect } from "@jest/globals";
import jwt from "jsonwebtoken";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { generateToken } from "../utils/generateToken.js";
import { sendResponse } from "../helpers/responseHelper.js";
import { escapeRegex, parsePagination, buildFilter, buildSort, buildPaginationMeta } from "../helpers/apiHelper.js";
import { canTransition } from "../services/incidentService.js";
import { INCIDENT_STATUS } from "../utils/constants.js";

describe("ApiError and ApiResponse", () => {
  it("ApiError carries status, details and operational flag", () => {
    const err = new ApiError(422, "Validation failed", [{ field: "x", message: "bad" }]);
    expect(err).toBeInstanceOf(Error);
    expect(err.statusCode).toBe(422);
    expect(err.details).toHaveLength(1);
    expect(err.isOperational).toBe(true);
  });

  it("ApiResponse serializes to the standard envelope", () => {
    expect(new ApiResponse(201, "Created", { id: 1 }).toJSON()).toEqual({
      success: true,
      message: "Created",
      data: { id: 1 },
    });
    expect(new ApiResponse(404, "Missing").toJSON().success).toBe(false);
  });
});

describe("generateToken", () => {
  it("signs a verifiable HS256 token containing only the user id", () => {
    const token = generateToken("64b000000000000000000001");
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    expect(payload.id).toBe("64b000000000000000000001");
    expect(Object.keys(payload).sort()).toEqual(["exp", "iat", "id"]);
  });
});

describe("sendResponse", () => {
  it("writes status and envelope through a mock response", () => {
    const res = {
      statusCode: null,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    };
    sendResponse(res, 200, "OK", { value: 1 });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ success: true, message: "OK", data: { value: 1 } });
  });
});

describe("apiHelper", () => {
  it("escapes regex metacharacters for safe search", () => {
    expect(escapeRegex("a.*b(c)")).toBe("a\\.\\*b\\(c\\)");
  });

  it("applies pagination defaults, parsing and the maximum limit", () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 10, skip: 0 });
    expect(parsePagination({ page: "3", limit: "5" })).toEqual({ page: 3, limit: 5, skip: 10 });
    expect(parsePagination({ page: "-2", limit: "abc" })).toEqual({ page: 1, limit: 10, skip: 0 });
    expect(parsePagination({ limit: "999" }).limit).toBe(50);
  });

  it("builds exact, lowercase and escaped search filters only from known fields", () => {
    const filter = buildFilter(
      { status: "OPEN", service: " Payment-Service ", search: "db (timeout)", unknown: "x" },
      { exact: ["status"], lowercase: ["service"], search: "title" }
    );
    expect(filter.status).toBe("OPEN");
    expect(filter.service).toBe("payment-service");
    expect(filter.title.$regex).toBe("db \\(timeout\\)");
    expect(filter.unknown).toBeUndefined();
  });

  it("only sorts by whitelisted fields", () => {
    expect(buildSort({ sortBy: "lastSeenAt", sortOrder: "asc" }, { lastSeenAt: true })).toEqual({ lastSeenAt: 1 });
    expect(buildSort({ sortBy: "password" }, { lastSeenAt: true })).toEqual({ lastSeenAt: -1 });
  });

  it("computes pagination metadata with at least one page", () => {
    expect(buildPaginationMeta({ page: 1, limit: 10, total: 0 }).totalPages).toBe(1);
    expect(buildPaginationMeta({ page: 1, limit: 10, total: 21 }).totalPages).toBe(3);
  });
});

describe("incident state machine (pure transition rules)", () => {
  it.each([
    [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.INVESTIGATING, true],
    [INCIDENT_STATUS.OPEN, INCIDENT_STATUS.RESOLVED, true],
    [INCIDENT_STATUS.INVESTIGATING, INCIDENT_STATUS.RESOLVED, true],
    [INCIDENT_STATUS.INVESTIGATING, INCIDENT_STATUS.INVESTIGATING, false],
    [INCIDENT_STATUS.INVESTIGATING, INCIDENT_STATUS.OPEN, false],
    [INCIDENT_STATUS.RESOLVED, INCIDENT_STATUS.INVESTIGATING, false],
    [INCIDENT_STATUS.RESOLVED, INCIDENT_STATUS.RESOLVED, false],
    [INCIDENT_STATUS.RESOLVED, INCIDENT_STATUS.OPEN, false],
  ])("%s -> %s allowed=%s", (from, to, allowed) => {
    expect(canTransition(from, to)).toBe(allowed);
  });
});
