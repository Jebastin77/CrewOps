import { createHash } from 'node:crypto'
import Incident, { SEVERITIES, STATUSES } from '../models/Incident.js'

const ACTIVE_STATUSES = STATUSES.filter((status) => status !== 'Resolved')
const NEXT_STATUS = {
  Open: 'Acknowledged',
  Acknowledged: 'Investigating',
  Investigating: 'Resolved',
}
const SEVERITY_ORDER = { Critical: 0, High: 1, Medium: 2, Low: 3 }

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

function requireText(value, field, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${field} is required and must be at most ${maxLength} characters`)
  }
  return value.trim()
}

function validateSeverity(severity) {
  if (!SEVERITIES.includes(severity)) {
    throw new HttpError(400, `Severity must be one of: ${SEVERITIES.join(', ')}`)
  }
  return severity
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function validateIncidentInput(input, { allowStatus = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'Request body must be a JSON object')
  }
  const allowedFields = new Set([
    'title',
    'description',
    'severity',
    'assignee',
    ...(allowStatus ? ['status'] : []),
  ])
  const unknownFields = Object.keys(input).filter((key) => !allowedFields.has(key))
  if (unknownFields.length) {
    throw new HttpError(400, `Unsupported fields: ${unknownFields.join(', ')}`)
  }
  if (input.title !== undefined) requireText(input.title, 'Title', 160)
  if (input.description !== undefined && (typeof input.description !== 'string' || input.description.length > 5000)) {
    throw new HttpError(400, 'Description must be a string of at most 5000 characters')
  }
  if (input.severity !== undefined) validateSeverity(input.severity)
  if (input.assignee !== undefined && (typeof input.assignee !== 'string' || input.assignee.length > 120)) {
    throw new HttpError(400, 'Assignee must be a string of at most 120 characters')
  }
  if (input.status !== undefined && !STATUSES.includes(input.status)) {
    throw new HttpError(400, `Status must be one of: ${STATUSES.join(', ')}`)
  }
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
  )
}

export async function listIncidents(query) {
  const filter = {}
  if (query.q) filter.title = new RegExp(escapeRegex(query.q.slice(0, 100)), 'i')
  if (query.severity) {
    if (!SEVERITIES.includes(query.severity)) throw new HttpError(400, 'Invalid severity filter')
    filter.severity = query.severity
  }
  if (query.status) {
    if (!STATUSES.includes(query.status)) throw new HttpError(400, 'Invalid status filter')
    filter.status = query.status
  }
  if (query.assignee) filter.assignee = query.assignee

  const incidents = await Incident.find(filter).lean()
  if (query.sort === 'severity') {
    incidents.sort((left, right) => SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity])
  } else {
    incidents.sort((left, right) => right.createdAt - left.createdAt)
  }
  return incidents
}

export async function getIncident(id) {
  const incident = await Incident.findById(id)
  if (!incident) throw new HttpError(404, 'Incident not found')
  return incident
}

export async function createIncident(input) {
  const values = validateIncidentInput(input)
  if (!values.title) throw new HttpError(400, 'Title is required')
  const now = new Date()
  return Incident.create({
    ...values,
    status: 'Open',
    timeline: [{ status: 'Open', message: 'Incident created', at: now, actor: 'user' }],
  })
}

export async function updateIncident(id, input) {
  const values = validateIncidentInput(input, { allowStatus: true })
  if (!Object.keys(values).length) throw new HttpError(400, 'Provide at least one field to update')
  const incident = await getIncident(id)

  if (values.status && values.status !== incident.status) {
    if (NEXT_STATUS[incident.status] !== values.status) {
      throw new HttpError(409, `Cannot move an incident from ${incident.status} to ${values.status}`)
    }
    const now = new Date()
    incident.status = values.status
    incident.timeline.push({
      status: values.status,
      message: `Status changed to ${values.status}`,
      at: now,
      actor: 'user',
    })
    if (values.status === 'Acknowledged') incident.acknowledgedAt = now
    if (values.status === 'Resolved') {
      incident.resolvedAt = now
      incident.deduplicationKey = undefined
    }
    delete values.status
  }

  Object.assign(incident, values)
  return incident.save()
}

export async function deleteIncident(id) {
  const incident = await Incident.findByIdAndDelete(id)
  if (!incident) throw new HttpError(404, 'Incident not found')
  return incident
}

function deduplicationKey(source, fingerprint) {
  return createHash('sha256')
    .update(`${source.trim().toLowerCase()}\0${fingerprint.trim()}`)
    .digest('hex')
}

async function updateDuplicateAlert(key) {
  const now = new Date()
  return Incident.findOneAndUpdate(
    { deduplicationKey: key, status: { $in: ACTIVE_STATUSES } },
    {
      $inc: { 'alert.occurrenceCount': 1 },
      $set: { 'alert.lastSeenAt': now },
      $push: { timeline: { message: 'Duplicate alert received', at: now, actor: 'webhook' } },
    },
    { new: true, runValidators: true },
  )
}

export async function ingestAlert(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new HttpError(400, 'Request body must be a JSON object')
  }
  const source = requireText(input.source, 'Source', 120)
  const fingerprint = requireText(input.fingerprint, 'Fingerprint', 256)
  const title = requireText(input.title, 'Title', 160)
  const severity = input.severity === undefined ? 'Medium' : validateSeverity(input.severity)
  if (input.description !== undefined && typeof input.description !== 'string') {
    throw new HttpError(400, 'Description must be a string')
  }
  const key = deduplicationKey(source, fingerprint)
  const duplicate = await updateDuplicateAlert(key)
  if (duplicate) return { incident: duplicate, deduplicated: true }

  const now = new Date()
  try {
    const incident = await Incident.create({
      title,
      description: input.description ?? '',
      severity,
      status: 'Open',
      deduplicationKey: key,
      alert: { source, fingerprint, occurrenceCount: 1, lastSeenAt: now },
      timeline: [{ status: 'Open', message: 'Incident created from alert', at: now, actor: 'webhook' }],
    })
    return { incident, deduplicated: false }
  } catch (error) {
    if (error?.code !== 11000) throw error
    const racedDuplicate = await updateDuplicateAlert(key)
    if (!racedDuplicate) throw error
    return { incident: racedDuplicate, deduplicated: true }
  }
}

export async function getDashboard() {
  const [total, open, critical, resolved, timing, severityCounts, recentIncidents] = await Promise.all([
    Incident.countDocuments(),
    Incident.countDocuments({ status: { $in: ACTIVE_STATUSES } }),
    Incident.countDocuments({ severity: 'Critical' }),
    Incident.countDocuments({ status: 'Resolved' }),
    Incident.aggregate([
      {
        $group: {
          _id: null,
          mtta: {
            $avg: {
              $cond: [
                { $ne: ['$acknowledgedAt', null] },
                { $subtract: ['$acknowledgedAt', '$createdAt'] },
                null,
              ],
            },
          },
          mttr: {
            $avg: {
              $cond: [
                { $ne: ['$resolvedAt', null] },
                { $subtract: ['$resolvedAt', '$createdAt'] },
                null,
              ],
            },
          },
        },
      },
    ]),
    Incident.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
    Incident.find().sort({ createdAt: -1 }).limit(8).lean(),
  ])
  const durations = timing[0] ?? {}
  const distribution = Object.fromEntries(SEVERITIES.map((severity) => [severity, 0]))
  for (const item of severityCounts) distribution[item._id] = item.count

  return {
    total,
    open,
    critical,
    resolved,
    mttaMinutes: durations.mtta == null ? null : Math.round(durations.mtta / 60000),
    mttrMinutes: durations.mttr == null ? null : Math.round(durations.mttr / 60000),
    severityDistribution: distribution,
    recentIncidents,
  }
}
