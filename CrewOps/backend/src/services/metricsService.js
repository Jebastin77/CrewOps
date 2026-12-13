import Incident from "../models/incidentModel.js";
import { ACTIVE_STATUSES, INCIDENT_STATUS, SEVERITY } from "../utils/constants.js";

const MS_PER_MINUTE = 60_000;

// Pure helpers. These carry no database dependency and are unit tested.

// Difference in milliseconds, or null when either date is missing/invalid or
// the order is reversed. Callers exclude null values.
export const durationMs = (start, end) => {
  if (!start || !end) return null;
  const startTime = new Date(start).getTime();
  const endTime = new Date(end).getTime();
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) return null;
  const diff = endTime - startTime;
  return diff >= 0 ? diff : null;
};

// Converts an average in milliseconds to minutes with two decimals.
// Returns null for empty or non-finite input, so NaN and Infinity never leave the service.
export const msToMinutes = (ms) => {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return null;
  return Math.round((ms / MS_PER_MINUTE) * 100) / 100;
};

// Sums (occurrenceCount - 1) across rows, ignoring invalid counts.
export const sumDuplicatesPrevented = (occurrenceCounts) =>
  occurrenceCounts.reduce((total, count) => {
    const value = Number(count);
    return Number.isFinite(value) && value > 1 ? total + (value - 1) : total;
  }, 0);

// Turns aggregation rows [{ _id, count }] into a complete map with zero defaults.
export const toCountMap = (rows, keys) => {
  const counts = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) {
      counts[row._id] = row.count;
    }
  }
  return counts;
};

// Aggregation pipeline for an average duration between two date fields.
// Documents missing either field, or with a negative span, are excluded in the pipeline.
export const buildDurationPipeline = ({ startField, endField, extraMatch = {} }) => [
  {
    $match: {
      ...extraMatch,
      [startField]: { $type: "date" },
      [endField]: { $type: "date" },
    },
  },
  { $project: { diffMs: { $subtract: [`$${endField}`, `$${startField}`] } } },
  { $match: { diffMs: { $gte: 0 } } },
  { $group: { _id: null, avgMs: { $avg: "$diffMs" }, sampleSize: { $sum: 1 } } },
];

const summarizeDuration = (rows) => {
  const row = rows[0];
  return {
    minutes: row ? msToMinutes(row.avgMs) : null,
    sampleSize: row ? row.sampleSize : 0,
  };
};

// MTTA: average (acknowledgedAt - firstSeenAt) across incidents that were acknowledged.
export const getMtta = async () =>
  summarizeDuration(
    await Incident.aggregate(
      buildDurationPipeline({
        startField: "firstSeenAt",
        endField: "acknowledgedAt",
        extraMatch: { acknowledgedAt: { $ne: null } },
      })
    )
  );

// MTTR: average (resolvedAt - firstSeenAt) across resolved incidents.
export const getMttr = async () =>
  summarizeDuration(
    await Incident.aggregate(
      buildDurationPipeline({
        startField: "firstSeenAt",
        endField: "resolvedAt",
        extraMatch: { status: INCIDENT_STATUS.RESOLVED },
      })
    )
  );

export const getDuplicatesPrevented = async () => {
  const rows = await Incident.aggregate([
    { $group: { _id: null, total: { $sum: { $max: [0, { $subtract: ["$occurrenceCount", 1] }] } } } },
  ]);
  return rows[0] ? rows[0].total : 0;
};

export const getStatusCounts = async () => {
  const rows = await Incident.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]);
  return toCountMap(rows, Object.values(INCIDENT_STATUS));
};

export const getSeverityCounts = async () => {
  const rows = await Incident.aggregate([
    { $match: { status: { $in: ACTIVE_STATUSES } } },
    { $group: { _id: "$severity", count: { $sum: 1 } } },
  ]);
  return toCountMap(rows, Object.values(SEVERITY));
};

export const getDashboardMetrics = async () => {
  const [
    mtta,
    mttr,
    duplicatesPrevented,
    byStatus,
    activeBySeverity,
    recentIncidents,
    recentMonitoringIncidents,
    totalIncidents,
  ] =
    await Promise.all([
      getMtta(),
      getMttr(),
      getDuplicatesPrevented(),
      getStatusCounts(),
      getSeverityCounts(),
      Incident.find({})
        .sort({ lastSeenAt: -1 })
        .limit(5)
        .select("-timeline")
        .populate({ path: "assignee", select: "name email" }),
      Incident.find({ "monitoring.provider": "uptime-kuma" })
        .sort({ "monitoring.lastDetectedAt": -1 })
        .limit(5)
        .select("-timeline")
        .populate({ path: "assignee", select: "name email" }),
      Incident.countDocuments({}),
    ]);

  return {
    activeIncidents: byStatus.OPEN + byStatus.INVESTIGATING,
    duplicateAlertsPrevented: duplicatesPrevented,
    mttaMinutes: mtta.minutes,
    mttaSampleSize: mtta.sampleSize,
    mttrMinutes: mttr.minutes,
    mttrSampleSize: mttr.sampleSize,
    totalIncidents,
    byStatus,
    activeBySeverity,
    recentIncidents,
    recentMonitoringIncidents,
    units: { duration: "minutes" },
  };
};
