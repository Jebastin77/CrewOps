import { Link } from "react-router-dom";
import SeverityBadge from "./SeverityBadge.jsx";
import StatusBadge from "./StatusBadge.jsx";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import ErrorMessage from "../common/ErrorMessage.jsx";
import EmptyState from "../common/EmptyState.jsx";
import { formatDateTime } from "../../utils/formatDate.js";

export default function IncidentTable({ incidents, loading, error, onRetry }) {
  if (loading && incidents.length === 0) return <LoadingSpinner label="Loading incidents" />;
  if (error) return <ErrorMessage message={error} onRetry={onRetry} />;
  if (incidents.length === 0) {
    return <EmptyState title="No incidents match these filters" description="Try clearing filters or simulate a monitoring alert." />;
  }

  return (
    <div className="table-wrap">
      <table className="incident-table">
        <thead>
          <tr>
            <th>Severity</th>
            <th>Incident</th>
            <th>Service</th>
            <th>Environment</th>
            <th>Status</th>
            <th className="num">Occurrences</th>
            <th>Assignee</th>
            <th>Last seen</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((incident) => (
            <tr key={incident.id}>
              <td><SeverityBadge severity={incident.severity} /></td>
              <td className="title-cell">
                <Link to={`/incidents/${incident.id}`}>{incident.title}</Link>
              </td>
              <td>{incident.service}</td>
              <td><code>{incident.environment}</code></td>
              <td><StatusBadge status={incident.status} /></td>
              <td className="num">{incident.occurrenceCount}</td>
              <td>{incident.assignee?.name || <span className="muted">Unassigned</span>}</td>
              <td>{formatDateTime(incident.lastSeenAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
