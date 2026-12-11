import { useCallback, useEffect, useState } from 'react'
import IncidentForm from './components/IncidentForm.jsx'
import IncidentDetails from './components/IncidentDetails.jsx'
import { request } from './services/api.js'
import './App.css'

const STATUSES = ['Open', 'Acknowledged', 'Investigating', 'Resolved']
const SEVERITIES = ['Low', 'Medium', 'High', 'Critical']
const NEXT_ACTION = {
  Open: 'Acknowledge',
  Acknowledged: 'Investigate',
  Investigating: 'Resolve',
}

function Metric({ label, value, note }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  )
}

function formatDate(value) {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function App() {
  const [incidents, setIncidents] = useState([])
  const [dashboard, setDashboard] = useState(null)
  const [filters, setFilters] = useState({ q: '', severity: '', status: '', assignee: '', sort: 'createdAt' })
  const [error, setError] = useState('')
  const [formIncident, setFormIncident] = useState(undefined)
  const [selectedIncident, setSelectedIncident] = useState(null)
  const [busyId, setBusyId] = useState('')

  const loadData = useCallback(async () => {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(([, value]) => value),
      )
      const [incidentResponse, dashboardResponse] = await Promise.all([
        request(`/incidents?${params}`),
        request('/dashboard'),
      ])
      setIncidents(incidentResponse.data)
      setDashboard(dashboardResponse.data)
      setError('')
    } catch (loadError) {
      setError(loadError.message)
    }
  }, [filters])

  const loading = dashboard === null && error === ''

  useEffect(() => {
    const timeoutId = window.setTimeout(() => loadData(), 0)
    return () => window.clearTimeout(timeoutId)
  }, [loadData])

  async function saveIncident(values) {
    if (formIncident) {
      await request(`/incidents/${formIncident._id}`, { method: 'PATCH', body: values })
    } else {
      await request('/incidents', { method: 'POST', body: values })
    }
    setFormIncident(undefined)
    await loadData()
  }

  async function changeStatus(incident) {
    const status = STATUSES[STATUSES.indexOf(incident.status) + 1]
    if (!status) return
    setBusyId(incident._id)
    try {
      await request(`/incidents/${incident._id}`, { method: 'PATCH', body: { status } })
      await loadData()
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusyId('')
    }
  }

  async function deleteIncident(incident) {
    if (!window.confirm(`Delete “${incident.title}”? This cannot be undone.`)) return
    setBusyId(incident._id)
    try {
      await request(`/incidents/${incident._id}`, { method: 'DELETE' })
      await loadData()
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusyId('')
    }
  }

  function updateFilter(event) {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="CrewOps home">
          <span className="brand-mark">C</span>
          <span>CrewOps</span>
        </a>
        <div className="topbar-meta"><span className="online-dot" /> Incident workspace</div>
      </header>

      <section className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Incident dashboard</h1>
          <p className="heading-copy">Stay on top of service health and get your team moving.</p>
        </div>
        <button className="button button-primary" onClick={() => setFormIncident(null)}>
          <span aria-hidden="true">＋</span> New incident
        </button>
      </section>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>{error}</span>
          <button className="text-button" onClick={loadData}>Retry</button>
        </div>
      )}

      <section className="metrics-grid" aria-label="Incident metrics">
        <Metric label="Total incidents" value={dashboard?.total ?? '—'} note="All recorded incidents" />
        <Metric label="Open incidents" value={dashboard?.open ?? '—'} note="Needs attention" />
        <Metric label="Critical incidents" value={dashboard?.critical ?? '—'} note="Across all severities" />
        <Metric label="Resolved incidents" value={dashboard?.resolved ?? '—'} note="Successfully closed" />
      </section>

      <section className="workspace-grid">
        <div className="main-column">
          <section className="panel incident-panel">
            <div className="panel-heading">
              <div>
                <h2>Incidents</h2>
                <p>Manage and prioritize your team's active work.</p>
              </div>
              <span className="result-count">{incidents.length} shown</span>
            </div>
            <div className="filters" aria-label="Filter incidents">
              <label className="search-field">
                <span aria-hidden="true">⌕</span>
                <input name="q" value={filters.q} onChange={updateFilter} placeholder="Search incidents" aria-label="Search incidents by title" />
              </label>
              <select name="severity" value={filters.severity} onChange={updateFilter} aria-label="Filter by severity">
                <option value="">All severities</option>
                {SEVERITIES.map((severity) => <option key={severity}>{severity}</option>)}
              </select>
              <select name="status" value={filters.status} onChange={updateFilter} aria-label="Filter by status">
                <option value="">All statuses</option>
                {STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
              <input name="assignee" value={filters.assignee} onChange={updateFilter} placeholder="Assignee" aria-label="Filter by assignee" />
              <select name="sort" value={filters.sort} onChange={updateFilter} aria-label="Sort incidents">
                <option value="createdAt">Newest first</option>
                <option value="severity">Severity</option>
              </select>
            </div>

            {loading ? (
              <div className="state-message" role="status">Loading incidents…</div>
            ) : incidents.length === 0 ? (
              <div className="state-message empty-state">
                <span className="empty-icon">✓</span>
                <strong>No incidents found</strong>
                <span>Create an incident or adjust your filters.</span>
              </div>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr><th>Incident</th><th>Severity</th><th>Status</th><th>Assignee</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {incidents.map((incident) => (
                      <tr key={incident._id}>
                        <td>
                          <button className="incident-title" onClick={() => setSelectedIncident(incident)}>{incident.title}</button>
                          <span className="incident-description">{incident.description || 'No description'}</span>
                          {incident.alert && <span className="alert-count">{incident.alert.occurrenceCount} alert{incident.alert.occurrenceCount === 1 ? '' : 's'}</span>}
                        </td>
                        <td><span className={`severity-badge severity-${incident.severity.toLowerCase()}`}>{incident.severity}</span></td>
                        <td><span className={`status-badge status-${incident.status.toLowerCase()}`}>{incident.status}</span></td>
                        <td>{incident.assignee || <span className="muted">Unassigned</span>}</td>
                        <td className="date-cell">{formatDate(incident.createdAt)}</td>
                        <td>
                          <div className="row-actions">
                            {incident.status !== 'Resolved' && <button className="text-button" disabled={busyId === incident._id} onClick={() => changeStatus(incident)}>{NEXT_ACTION[incident.status]}</button>}
                            <button className="icon-button" aria-label={`Edit ${incident.title}`} onClick={() => setFormIncident(incident)}>Edit</button>
                            <button className="icon-button danger-text" aria-label={`Delete ${incident.title}`} disabled={busyId === incident._id} onClick={() => deleteIncident(incident)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel timing-panel">
            <div>
              <p className="eyebrow">RESPONSE TIMES</p>
              <h2>Team performance</h2>
              <p>Average time from incident creation to response or resolution.</p>
            </div>
            <div className="timing-metrics">
              <div><span>Mean time to acknowledge</span><strong>{dashboard?.mttaMinutes == null ? '—' : `${dashboard.mttaMinutes} min`}</strong></div>
              <div><span>Mean time to resolve</span><strong>{dashboard?.mttrMinutes == null ? '—' : `${dashboard.mttrMinutes} min`}</strong></div>
            </div>
          </section>
        </div>

        <aside className="panel severity-panel">
          <div className="panel-heading">
            <div><h2>Severity breakdown</h2><p>Incidents by priority</p></div>
          </div>
          <div className="severity-list">
            {SEVERITIES.slice().reverse().map((severity) => {
              const count = dashboard?.severityDistribution?.[severity] ?? 0
              const total = dashboard?.total ?? 0
              return (
                <div className="severity-item" key={severity}>
                  <div className="severity-item-label"><span className={`severity-dot severity-${severity.toLowerCase()}`} />{severity}<strong>{count}</strong></div>
                  <div className="progress-track"><span className={`progress-fill severity-${severity.toLowerCase()}`} style={{ width: `${total ? (count / total) * 100 : 0}%` }} /></div>
                </div>
              )
            })}
          </div>
          <div className="recent-section">
            <h3>Recent activity</h3>
            {!dashboard?.recentIncidents?.length ? (
              <p className="muted recent-empty">Activity will appear here when an incident is created.</p>
            ) : dashboard.recentIncidents.slice(0, 5).map((incident) => (
              <button className="recent-item" key={incident._id} onClick={() => setSelectedIncident(incident)}>
                <span className={`recent-indicator severity-${incident.severity.toLowerCase()}`} />
                <span className="recent-copy"><strong>{incident.title}</strong><small>{incident.status} · {formatDate(incident.createdAt)}</small></span>
              </button>
            ))}
          </div>
        </aside>
      </section>

      {formIncident !== undefined && (
        <IncidentForm
          incident={formIncident}
          onClose={() => setFormIncident(undefined)}
          onSave={saveIncident}
        />
      )}
      {selectedIncident && (
        <IncidentDetails
          incident={selectedIncident}
          onClose={() => setSelectedIncident(null)}
        />
      )}
    </main>
  )
}
