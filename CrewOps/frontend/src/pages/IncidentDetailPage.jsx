import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useIncidentDetail } from "../hooks/useIncidents.js";
import { addIncidentComment, assignIncidentToMe, updateIncidentStatus } from "../api/incidentApi.js";
import { formatDateTime } from "../utils/formatDate.js";
import { formatDuration } from "../utils/formatDuration.js";
import SeverityBadge from "../components/incidents/SeverityBadge.jsx";
import StatusBadge from "../components/incidents/StatusBadge.jsx";
import IncidentTimeline from "../components/incidents/IncidentTimeline.jsx";
import Button from "../components/common/Button.jsx";
import ErrorMessage from "../components/common/ErrorMessage.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";

export default function IncidentDetailPage() {
  const { id } = useParams();
  const { incident, loading, error, setIncident } = useIncidentDetail(id);
  const [pending, setPending] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [comment, setComment] = useState("");

  const runAction = async (name, action) => {
    setPending(name);
    setActionError(null);
    try {
      const data = await action();
      setIncident(data.incident);
    } catch (err) {
      setActionError(err.userMessage || "The action could not be completed");
    } finally {
      setPending(null);
    }
  };

  const handleComment = async (event) => {
    event.preventDefault();
    const content = comment.trim();
    if (!content) return;
    await runAction("comment", () => addIncidentComment(id, content));
    setComment("");
  };

  if (loading) return <LoadingSpinner label="Loading incident" />;
  if (error) {
    return (
      <div className="page">
        <ErrorMessage message={error} />
        <Link to="/" className="btn btn-ghost">Back to dashboard</Link>
      </div>
    );
  }
  if (!incident) return null;

  const isResolved = incident.status === "RESOLVED";
  const canAcknowledge = incident.status === "OPEN";

  return (
    <div className="page">
      <Link to="/" className="back-link">← Operations dashboard</Link>

      <header className="page-header">
        <div>
          <h2>{incident.title}</h2>
          <div className="badge-row">
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <span className="muted">{incident.service} · <code>{incident.environment}</code></span>
          </div>
        </div>
        <div className="action-row">
          <Button variant="secondary" disabled={!canAcknowledge} loading={pending === "ack"} onClick={() => runAction("ack", () => updateIncidentStatus(id, "INVESTIGATING"))}>
            Acknowledge
          </Button>
          <Button variant="secondary" disabled={isResolved} loading={pending === "assign"} onClick={() => runAction("assign", () => assignIncidentToMe(id))}>
            Assign to me
          </Button>
          <Button variant="danger" disabled={isResolved} loading={pending === "resolve"} onClick={() => runAction("resolve", () => updateIncidentStatus(id, "RESOLVED"))}>
            Resolve
          </Button>
        </div>
      </header>

      <ErrorMessage message={actionError} />

      <div className="detail-grid">
        <section className="panel">
          <h3>Details</h3>
          <dl className="details">
            <dt>Alert key</dt><dd><code>{incident.alertKey}</code></dd>
            <dt>Occurrences</dt><dd>{incident.occurrenceCount}</dd>
            <dt>First seen</dt><dd>{formatDateTime(incident.firstSeenAt)}</dd>
            <dt>Last seen</dt><dd>{formatDateTime(incident.lastSeenAt)}</dd>
            <dt>Acknowledged</dt><dd>{formatDateTime(incident.acknowledgedAt)}</dd>
            <dt>Resolved</dt><dd>{formatDateTime(incident.resolvedAt)}</dd>
            <dt>Assignee</dt><dd>{incident.assignee?.name || "Unassigned"}</dd>
            <dt>Fingerprint</dt><dd><code className="fingerprint">{incident.fingerprint.slice(0, 16)}…</code></dd>
          </dl>
          {incident.acknowledgedAt && (
            <p className="muted small">Time to acknowledge: {formatDuration(
              (new Date(incident.acknowledgedAt) - new Date(incident.firstSeenAt)) / 60000
            )}</p>
          )}
        </section>

        <section className="panel">
          <h3>Audit timeline</h3>
          <IncidentTimeline timeline={incident.timeline} />

          <form className="comment-form" onSubmit={handleComment}>
            <label>
              <span>Add a responder comment</span>
              <textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share findings or next steps" />
            </label>
            <Button type="submit" loading={pending === "comment"} disabled={!comment.trim()}>
              Post comment
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
