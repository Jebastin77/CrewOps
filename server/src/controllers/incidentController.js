import * as incidentService from '../services/incidentService.js'

export async function list(req, res) {
  res.json({ success: true, data: await incidentService.listIncidents(req.query) })
}

export async function get(req, res) {
  res.json({ success: true, data: await incidentService.getIncident(req.params.id) })
}

export async function create(req, res) {
  const incident = await incidentService.createIncident(req.body)
  res.status(201).json({ success: true, data: incident })
}

export async function update(req, res) {
  res.json({ success: true, data: await incidentService.updateIncident(req.params.id, req.body) })
}

export async function remove(req, res) {
  await incidentService.deleteIncident(req.params.id)
  res.json({ success: true, data: { message: 'Incident deleted' } })
}

export async function ingest(req, res) {
  const result = await incidentService.ingestAlert(req.body)
  res.status(result.deduplicated ? 200 : 201).json({ success: true, data: result })
}

export async function dashboard(_req, res) {
  res.json({ success: true, data: await incidentService.getDashboard() })
}
