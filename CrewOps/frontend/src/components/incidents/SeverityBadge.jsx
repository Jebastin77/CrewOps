export default function SeverityBadge({ severity }) {
  return <span className={`badge severity severity-${severity?.toLowerCase()}`}>{severity}</span>;
}
