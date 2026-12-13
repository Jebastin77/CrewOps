import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import Incident from "../models/incidentModel.js";
import User from "../models/userModel.js";
import { getMtta, getMttr, getDuplicatesPrevented, getDashboardMetrics } from "../services/metricsService.js";
import { DB_TESTS_ENABLED, connectTestDb, clearTestDb, disconnectTestDb } from "./helpers/dbTestHarness.js";
import { makeIncident } from "./factories.js";

// REQUIRES MONGODB (see user.test.js for the gating rule).
// Expected values below are calculated by hand from the fixtures, not by the code under test.
const describeDb = DB_TESTS_ENABLED ? describe : describe.skip;

const T0 = new Date("2026-12-01T10:00:00Z");
const minutesAfter = (m) => new Date(T0.getTime() + m * 60_000);

describeDb("Metrics aggregation pipelines (database)", () => {
  beforeAll(async () => {
    await connectTestDb();
    await Incident.init();
    await User.init();
  });
  beforeEach(clearTestDb);
  afterAll(disconnectTestDb);

  it("returns null averages (never NaN) for an empty dataset", async () => {
    const metrics = await getDashboardMetrics();
    expect(metrics.mttaMinutes).toBeNull();
    expect(metrics.mttrMinutes).toBeNull();
    expect(metrics.activeIncidents).toBe(0);
    expect(metrics.duplicateAlertsPrevented).toBe(0);
    expect(JSON.stringify(metrics)).not.toMatch(/NaN|Infinity/);
  });

  it("computes MTTA, MTTR, duplicates prevented and counts from known fixtures", async () => {
    // A: acknowledged after 10 min, active, 3 occurrences -> MTTA sample 10, duplicates 2
    await Incident.create(makeIncident({
      title: "A", status: "INVESTIGATING", firstSeenAt: T0, lastSeenAt: minutesAfter(5),
      acknowledgedAt: minutesAfter(10), occurrenceCount: 3, activeFingerprint: "fp-a",
      alertKey: "a",
    }));
    // B: acknowledged after 30 min, resolved after 60 min -> MTTA 30, MTTR 60, duplicates 0
    await Incident.create(makeIncident({
      title: "B", status: "RESOLVED", firstSeenAt: T0, lastSeenAt: minutesAfter(1),
      acknowledgedAt: minutesAfter(30), resolvedAt: minutesAfter(60), occurrenceCount: 1,
      alertKey: "b",
    }));
    // C: never acknowledged, active, 5 occurrences -> duplicates 4, excluded from MTTA
    await Incident.create(makeIncident({
      title: "C", status: "OPEN", firstSeenAt: T0, lastSeenAt: minutesAfter(20),
      occurrenceCount: 5, activeFingerprint: "fp-c", alertKey: "c",
    }));
    // D: resolved after 20 min without acknowledgement -> MTTR 20, excluded from MTTA, duplicates 1
    await Incident.create(makeIncident({
      title: "D", status: "RESOLVED", firstSeenAt: T0, lastSeenAt: minutesAfter(2),
      resolvedAt: minutesAfter(20), occurrenceCount: 2, alertKey: "d",
    }));
    // E: acknowledgedAt BEFORE firstSeenAt (invalid) -> excluded from MTTA, duplicates 0
    await Incident.create(makeIncident({
      title: "E", status: "OPEN", firstSeenAt: T0, lastSeenAt: T0,
      acknowledgedAt: minutesAfter(-5), occurrenceCount: 1, activeFingerprint: "fp-e", alertKey: "e",
    }));

    const mtta = await getMtta();
    expect(mtta).toEqual({ minutes: 20, sampleSize: 2 }); // (10 + 30) / 2

    const mttr = await getMttr();
    expect(mttr).toEqual({ minutes: 40, sampleSize: 2 }); // (60 + 20) / 2

    expect(await getDuplicatesPrevented()).toBe(7); // 2 + 0 + 4 + 1 + 0

    const metrics = await getDashboardMetrics();
    expect(metrics.activeIncidents).toBe(3); // A, C, E
    expect(metrics.byStatus).toEqual({ OPEN: 2, INVESTIGATING: 1, RESOLVED: 2 });
    expect(metrics.activeBySeverity.SEV1).toBe(3);
    expect(metrics.recentIncidents.length).toBeLessThanOrEqual(5);
    expect(metrics.units.duration).toBe("minutes");
  });
});
