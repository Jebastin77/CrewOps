import { describe, it, expect } from "@jest/globals";
import {
  durationMs,
  msToMinutes,
  sumDuplicatesPrevented,
  toCountMap,
  buildDurationPipeline,
} from "../services/metricsService.js";

describe("metrics pure helpers (no database)", () => {
  it("durationMs returns the millisecond span for valid ordered dates", () => {
    expect(durationMs("2026-01-01T00:00:00Z", "2026-01-01T00:10:00Z")).toBe(600_000);
  });

  it("durationMs excludes missing, invalid and reversed timestamps", () => {
    expect(durationMs(null, "2026-01-01T00:00:00Z")).toBeNull();
    expect(durationMs("not-a-date", "2026-01-01T00:00:00Z")).toBeNull();
    expect(durationMs("2026-01-01T00:10:00Z", "2026-01-01T00:00:00Z")).toBeNull();
  });

  it("msToMinutes converts with two-decimal rounding", () => {
    expect(msToMinutes(90_000)).toBe(1.5);
    expect(msToMinutes(100_000)).toBe(1.67);
  });

  it("msToMinutes never returns NaN or Infinity", () => {
    expect(msToMinutes(null)).toBeNull();
    expect(msToMinutes(undefined)).toBeNull();
    expect(msToMinutes(NaN)).toBeNull();
    expect(msToMinutes(Infinity)).toBeNull();
    expect(msToMinutes(-5)).toBeNull();
  });

  it("sumDuplicatesPrevented computes SUM(occurrenceCount - 1) and ignores invalid counts", () => {
    expect(sumDuplicatesPrevented([1, 14, 5, 22])).toBe(0 + 13 + 4 + 21);
    expect(sumDuplicatesPrevented([])).toBe(0);
    expect(sumDuplicatesPrevented([NaN, undefined, "x", 3])).toBe(2);
  });

  it("toCountMap fills missing keys with zero", () => {
    expect(toCountMap([{ _id: "OPEN", count: 4 }], ["OPEN", "RESOLVED"])).toEqual({ OPEN: 4, RESOLVED: 0 });
  });

  it("buildDurationPipeline excludes invalid spans and averages in minutes-compatible milliseconds", () => {
    const pipeline = buildDurationPipeline({ startField: "firstSeenAt", endField: "resolvedAt" });
    expect(pipeline[0].$match.firstSeenAt).toEqual({ $type: "date" });
    expect(pipeline[0].$match.resolvedAt).toEqual({ $type: "date" });
    expect(pipeline[2]).toEqual({ $match: { diffMs: { $gte: 0 } } });
    expect(pipeline[3].$group.avgMs).toEqual({ $avg: "$diffMs" });
  });
});
