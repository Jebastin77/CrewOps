import { formatDateTime } from "../../utils/formatDate.js";

const TYPE_LABELS = {
  ALERT_TRIGGERED: "Alert triggered",
  ALERT_DEDUPLICATED: "Duplicate alert",
  RECOVERY_DETECTED: "Recovery detected",
  ACKNOWLEDGED: "Acknowledged",
  RESOLVED: "Resolved",
  ASSIGNED: "Assigned",
  COMMENT_ADDED: "Comment",
};

export default function IncidentTimeline({ timeline = [] }) {
  if (timeline.length === 0) {
    return <p className="muted">No activity recorded yet.</p>;
  }
  return (
    <ol className="timeline">
      {timeline.map((entry) => (
        <li key={entry.id || `${entry.type}-${entry.createdAt}`} className={`timeline-item event-${entry.type.toLowerCase()}`}>
          <div className="timeline-meta">
            <span className="timeline-type">{TYPE_LABELS[entry.type] || entry.type}</span>
            <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
          </div>
          <p className="timeline-message">{entry.message}</p>
          {entry.actor?.name && <span className="muted small">by {entry.actor.name}</span>}
        </li>
      ))}
    </ol>
  );
}
