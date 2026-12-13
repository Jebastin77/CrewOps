import { Link } from "react-router-dom";
import { formatDateTime } from "../../utils/formatDate.js";
import EmptyState from "../common/EmptyState.jsx";

export default function RecentIncidents({ incidents = [] }) {
  if (incidents.length === 0) {
    return <EmptyState title="No recent activity" description="Incidents will appear here as alerts arrive." />;
  }
  return (
    <ul className="recent-list">
      {incidents.map((incident) => (
        <li key={incident.id}>
          <Link to={`/incidents/${incident.id}`}>{incident.title}</Link>
          <span className="muted small">
            {incident.service} · {incident.status} · {formatDateTime(incident.lastSeenAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}
