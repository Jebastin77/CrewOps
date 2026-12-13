const LABELS = { OPEN: "Open", INVESTIGATING: "Investigating", RESOLVED: "Resolved" };

export default function StatusBadge({ status }) {
  return <span className={`badge status status-${status?.toLowerCase()}`}>{LABELS[status] || status}</span>;
}
