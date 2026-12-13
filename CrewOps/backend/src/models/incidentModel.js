import mongoose from "mongoose";
import {
  ENVIRONMENT,
  SEVERITY,
  INCIDENT_STATUS,
  TIMELINE_EVENT,
} from "../utils/constants.js";

// Append-only audit entries. Application code never edits or removes them.
const timelineEventSchema = new mongoose.Schema(
  {
    type: { type: String, enum: Object.values(TIMELINE_EVENT), required: true },
    message: { type: String, required: true, maxlength: 2000 },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    providerEventId: { type: String, maxlength: 64, default: undefined },
    createdAt: { type: Date, default: Date.now, required: true },
  },
  { _id: true }
);

const monitoringSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ["uptime-kuma"], required: true },
    monitorId: { type: String, required: true, maxlength: 30 },
    applicationName: { type: String, required: true, maxlength: 100 },
    url: { type: String, required: true, maxlength: 2048 },
    state: { type: String, enum: ["DOWN", "UP"], required: true },
    lastDetectedAt: { type: Date, required: true },
    recoveryDetectedAt: { type: Date, default: null },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    // Deterministic SHA-256 of service + environment + alertKey. Kept forever.
    fingerprint: { type: String, required: true, index: true },

    // Equal to fingerprint only while the incident is active. Removed on
    // resolution, so the partial unique index below only covers active incidents.
    activeFingerprint: { type: String, default: undefined },

    alertKey: { type: String, required: true, trim: true, maxlength: 150 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    service: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    environment: { type: String, required: true, enum: Object.values(ENVIRONMENT) },
    severity: { type: String, required: true, enum: Object.values(SEVERITY) },
    status: {
      type: String,
      enum: Object.values(INCIDENT_STATUS),
      default: INCIDENT_STATUS.OPEN,
    },
    occurrenceCount: { type: Number, default: 1, min: 1 },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    firstSeenAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    monitoring: { type: monitoringSchema, default: undefined },
    timeline: { type: [timelineEventSchema], default: [] },
  },
  { timestamps: true }
);

// Database-level guarantee: at most one ACTIVE incident per fingerprint.
// Documents without a string activeFingerprint (resolved or historical) are
// excluded from the index, so history can keep the same fingerprint.
incidentSchema.index(
  { activeFingerprint: 1 },
  {
    unique: true,
    partialFilterExpression: { activeFingerprint: { $type: "string" } },
    name: "uniq_active_fingerprint",
  }
);
incidentSchema.index({ status: 1, lastSeenAt: -1 });
incidentSchema.index({ service: 1, environment: 1 });
incidentSchema.index({ severity: 1 });

// Internal fields are hidden from API output.
incidentSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.activeFingerprint;
    return ret;
  },
});

const Incident = mongoose.model("Incident", incidentSchema);
export default Incident;
