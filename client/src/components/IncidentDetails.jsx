function formatDate(value) {
  return new Date(value).toLocaleString()
}

export default function IncidentDetails({ incident, onClose }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card details-card" role="dialog" aria-modal="true" aria-labelledby="incident-details-title">
        <div className="modal-heading">
          <div><p className="eyebrow">INCIDENT TIMELINE</p><h2 id="incident-details-title">{incident.title}</h2></div>
          <button className="close-button" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        <p className="details-description">{incident.description || 'No description provided.'}</p>
        <div className="details-meta">
          <span className={`severity-badge severity-${incident.severity.toLowerCase()}`}>{incident.severity}</span>
          <span className={`status-badge status-${incident.status.toLowerCase()}`}>{incident.status}</span>
          <span>{incident.assignee || 'Unassigned'}</span>
        </div>
        {incident.alert && <p className="alert-source">Source: {incident.alert.source} · {incident.alert.occurrenceCount} occurrence(s) · Last seen {formatDate(incident.alert.lastSeenAt)}</p>}
        <ol className="timeline-list">
          {(incident.timeline || []).map((entry, index) => (
            <li key={`${entry.at}-${index}`}><span className="timeline-dot" /><div><strong>{entry.message}</strong><small>{formatDate(entry.at)} · {entry.actor}</small></div></li>
          ))}
        </ol>
      </section>
    </div>
  )
}
