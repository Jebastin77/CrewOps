import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import mongoose from 'mongoose'
import app from '../src/app.js'
import Incident from '../src/models/Incident.js'

let server
let baseUrl
const incidents = new Map()
const originalMethods = {}

before(async () => {
  for (const method of ['create', 'find', 'findById', 'findByIdAndDelete', 'findOneAndUpdate', 'countDocuments', 'aggregate']) {
    originalMethods[method] = Incident[method]
  }

  Incident.create = async (input) => {
    const now = new Date()
    const document = {
      _id: new mongoose.Types.ObjectId(),
      ...input,
      severity: input.severity ?? 'Medium',
      status: input.status ?? 'Open',
      description: input.description ?? '',
      assignee: input.assignee ?? '',
      timeline: input.timeline ?? [],
      createdAt: now,
      updatedAt: now,
    }
    Object.defineProperty(document, 'save', {
      value: async () => {
        document.updatedAt = new Date()
        incidents.set(String(document._id), document)
        return document
      },
    })
    incidents.set(String(document._id), document)
    return document
  }
  Incident.find = (query = {}) => {
    let rows = [...incidents.values()].filter((incident) => (
      (!query.title || query.title.test(incident.title))
      && (!query.severity || query.severity === incident.severity)
      && (!query.status || query.status === incident.status)
      && (!query.assignee || query.assignee === incident.assignee)
    ))
    const cursor = {
      sort(options) {
        const [field, direction] = Object.entries(options)[0]
        rows.sort((left, right) => direction * (left[field] - right[field]))
        return cursor
      },
      limit(count) {
        rows = rows.slice(0, count)
        return cursor
      },
      lean() {
        return Promise.resolve(rows.map((incident) => ({ ...incident })))
      },
    }
    return cursor
  }
  Incident.findById = async (id) => incidents.get(String(id)) ?? null
  Incident.findByIdAndDelete = async (id) => {
    const incident = incidents.get(String(id)) ?? null
    incidents.delete(String(id))
    return incident
  }
  Incident.findOneAndUpdate = async (query, update) => {
    const incident = [...incidents.values()].find((item) => (
      item.deduplicationKey === query.deduplicationKey && query.status.$in.includes(item.status)
    ))
    if (!incident) return null
    incident.alert.occurrenceCount += update.$inc['alert.occurrenceCount']
    incident.alert.lastSeenAt = update.$set['alert.lastSeenAt']
    incident.timeline.push(update.$push.timeline)
    return incident
  }
  Incident.countDocuments = async (query = {}) => [...incidents.values()].filter((incident) => (
    (!query.status || (query.status.$in
      ? query.status.$in.includes(incident.status)
      : query.status === incident.status))
    && (!query.severity || query.severity === incident.severity)
    && (!query['alert.source'] || query['alert.source'] === incident.alert?.source)
  )).length
  Incident.aggregate = async (pipeline) => {
    if (pipeline[0].$group._id === '$severity') {
      const counts = new Map()
      for (const incident of incidents.values()) counts.set(incident.severity, (counts.get(incident.severity) ?? 0) + 1)
      return [...counts].map(([_id, count]) => ({ _id, count }))
    }
    const values = [...incidents.values()]
    const acknowledged = values.filter((incident) => incident.acknowledgedAt)
    const resolved = values.filter((incident) => incident.resolvedAt)
    const average = (items, field) => items.length
      ? items.reduce((sum, incident) => sum + (incident[field] - incident.createdAt), 0) / items.length
      : null
    return [{ mtta: average(acknowledged, 'acknowledgedAt'), mttr: average(resolved, 'resolvedAt') }]
  }

  server = app.listen(0)
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}/api`
})

after(async () => {
  await new Promise((resolve) => server?.close(resolve))
  for (const [method, implementation] of Object.entries(originalMethods)) {
    Incident[method] = implementation
  }
})

async function api(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  return { status: response.status, body: await response.json() }
}

test('creates incidents, enforces lifecycle order, and records timing', async () => {
  const created = await api('/incidents', {
    method: 'POST',
    body: { title: 'Checkout latency', severity: 'High', assignee: 'Sam' },
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.data.status, 'Open')
  assert.equal(created.body.data.timeline[0].status, 'Open')

  const id = created.body.data._id
  const invalidTransition = await api(`/incidents/${id}`, {
    method: 'PATCH',
    body: { status: 'Resolved' },
  })
  assert.equal(invalidTransition.status, 409)

  for (const status of ['Acknowledged', 'Investigating', 'Resolved']) {
    const updated = await api(`/incidents/${id}`, { method: 'PATCH', body: { status } })
    assert.equal(updated.status, 200)
    assert.equal(updated.body.data.status, status)
  }

  const incident = await Incident.findById(id)
  assert.ok(incident.acknowledgedAt)
  assert.ok(incident.resolvedAt)
  assert.deepEqual(incident.timeline.map((entry) => entry.status), [
    'Open',
    'Acknowledged',
    'Investigating',
    'Resolved',
  ])

  const dashboard = await api('/dashboard')
  assert.equal(dashboard.status, 200)
  assert.equal(dashboard.body.data.total, 1)
  assert.equal(dashboard.body.data.open, 0)
  assert.equal(dashboard.body.data.resolved, 1)
  assert.equal(dashboard.body.data.mttaMinutes, 0)
  assert.equal(dashboard.body.data.mttrMinutes, 0)
})

test('deduplicates matching active alerts and starts a new incident after resolution', async () => {
  const payload = {
    source: 'payments',
    fingerprint: 'gateway-timeout',
    title: 'Payment gateway timeout',
    severity: 'Critical',
  }
  const first = await api('/alerts', { method: 'POST', body: payload })
  const duplicate = await api('/alerts', { method: 'POST', body: { ...payload, title: 'Repeat alert' } })
  assert.equal(first.status, 201)
  assert.equal(duplicate.status, 200)
  assert.equal(duplicate.body.data.deduplicated, true)
  assert.equal(duplicate.body.data.incident._id, first.body.data.incident._id)
  assert.equal(duplicate.body.data.incident.alert.occurrenceCount, 2)
  assert.equal(await Incident.countDocuments({ 'alert.source': 'payments' }), 1)

  const id = first.body.data.incident._id
  for (const status of ['Acknowledged', 'Investigating', 'Resolved']) {
    await api(`/incidents/${id}`, { method: 'PATCH', body: { status } })
  }
  const afterResolution = await api('/alerts', { method: 'POST', body: payload })
  assert.equal(afterResolution.status, 201)
  assert.equal(afterResolution.body.data.deduplicated, false)
  assert.notEqual(afterResolution.body.data.incident._id, id)
})

test('filters incidents and supports update and delete with consistent errors', async () => {
  await api('/incidents', { method: 'POST', body: { title: 'Cache outage', severity: 'Low' } })
  const filtered = await api('/incidents?q=cache&severity=Low')
  assert.equal(filtered.status, 200)
  assert.equal(filtered.body.data.length, 1)

  const invalid = await api('/incidents', { method: 'POST', body: { title: 'Bad severity', severity: 'Urgent' } })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.body.success, false)
  assert.equal((await api('/incidents', { method: 'POST', body: null })).status, 400)

  const incidentId = filtered.body.data[0]._id
  const updated = await api(`/incidents/${incidentId}`, {
    method: 'PATCH',
    body: { title: 'Cache service outage', assignee: 'Rae' },
  })
  assert.equal(updated.body.data.title, 'Cache service outage')
  assert.equal(updated.body.data.assignee, 'Rae')

  const deleted = await api(`/incidents/${incidentId}`, { method: 'DELETE' })
  assert.equal(deleted.status, 200)
  assert.equal((await api(`/incidents/${incidentId}`)).status, 404)
})
