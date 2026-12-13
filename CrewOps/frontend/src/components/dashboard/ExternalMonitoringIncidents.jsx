import { Link } from "react-router-dom";
import { formatDateTime } from "../../utils/formatDate.js";
import EmptyState from "../common/EmptyState.jsx";
import SeverityBadge from "../incidents/SeverityBadge.jsx";
import StatusBadge from "../incidents/StatusBadge.jsx";

const STATE_LABELS = {
  DOWN: "Down",
  UP: "Up",
  UNKNOWN: "No status reported",
};

export default function ExternalMonitoringIncidents({ incidents = [], loading = false }) {
  if (loading) {
    return <p className="muted">Loading external monitoring incidents…</p>;
  }
  if (incidents.length === 0) {
    return (
      <EmptyState
        title="No external monitoring incidents"
        description="No Uptime Kuma DOWN notifications have been recorded. No service status is assumed."
      />
    );
  }

  return (
    <div className="monitoring-incident-grid">
      {incidents.map((incident) => {
        const monitoring = incident.monitoring || {};
        const state = monitoring.state || "UNKNOWN";
        return (
          <article className="monitoring-incident-card" key={incident.id}>
            <header className="monitoring-incident-header">
              <span
                className={`service-state-indicator service-state-${state.toLowerCase()}`}
                aria-hidden="true"
              />
              <div className="monitoring-incident-title">
                <h4>{monitoring.applicationName || incident.service}</h4>
                <span className="muted small">
                  {monitoring.provider === "uptime-kuma" ? "Uptime Kuma" : "External monitor"}
                </span>
              </div>
              <span className={`badge monitor-state monitor-state-${state.toLowerCase()}`}>
                Last reported service state: {STATE_LABELS[state] || STATE_LABELS.UNKNOWN}
              </span>
            </header>

            {monitoring.url && (
              <a className="monitoring-url" href={monitoring.url} target="_blank" rel="noreferrer">
                {monitoring.url}
              </a>
            )}

            <dl className="monitoring-incident-details">
              <div><dt>Severity</dt><dd><SeverityBadge severity={incident.severity} /></dd></div>
              <div><dt>Incident status</dt><dd><StatusBadge status={incident.status} /></dd></div>
              <div><dt>Occurrences</dt><dd>{incident.occurrenceCount}</dd></div>
              <div><dt>Last detection</dt><dd>{formatDateTime(monitoring.lastDetectedAt)}</dd></div>
              <div>
                <dt>Recovery detected</dt>
                <dd>{monitoring.recoveryDetectedAt ? formatDateTime(monitoring.recoveryDetectedAt) : "Not received"}</dd>
              </div>
            </dl>

            <p className="muted small monitoring-incident-note">
              Monitor state and CrewOps incident resolution are tracked separately.
            </p>
            <Link className="muted small" to={`/incidents/${incident.id}`}>View incident</Link>
          </article>
        );
      })}
    </div>
  );
}
