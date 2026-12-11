import mongoose from 'mongoose'

export const SEVERITIES = ['Low', 'Medium', 'High', 'Critical']
export const STATUSES = ['Open', 'Acknowledged', 'Investigating', 'Resolved']

const timelineEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES },
    message: { type: String, required: true, trim: true },
    at: { type: Date, default: Date.now },
    actor: { type: String, trim: true, default: 'system' },
  },
  { _id: false },
)

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 5000, default: '' },
    severity: { type: String, enum: SEVERITIES, default: 'Medium' },
    status: { type: String, enum: STATUSES, default: 'Open' },
    assignee: { type: String, trim: true, maxlength: 120, default: '' },
    acknowledgedAt: { type: Date },
    resolvedAt: { type: Date },
    deduplicationKey: { type: String, unique: true, sparse: true },
    alert: {
      source: { type: String, trim: true },
      fingerprint: { type: String, trim: true },
      occurrenceCount: { type: Number, min: 1, default: 1 },
      lastSeenAt: { type: Date },
    },
    timeline: { type: [timelineEntrySchema], default: [] },
  },
  { timestamps: true },
)

incidentSchema.index({ status: 1, createdAt: -1 })

export default mongoose.model('Incident', incidentSchema)
