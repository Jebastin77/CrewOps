import { formatDuration } from "../../utils/formatDuration.js";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import ErrorMessage from "../common/ErrorMessage.jsx";

export default function MetricsBar({ metrics, loading, error, onRetry }) {
  if (loading && !metrics) return <LoadingSpinner label="Loading metrics" />;
  if (error) return <ErrorMessage message={error} onRetry={onRetry} />;
  if (!metrics) return null;

  const cards = [
    { label: "Active incidents", value: metrics.activeIncidents, hint: `${metrics.byStatus.OPEN} open · ${metrics.byStatus.INVESTIGATING} investigating` },
    { label: "Duplicate alerts prevented", value: metrics.duplicateAlertsPrevented, hint: "Additional alerts grouped into incidents" },
    { label: "MTTA", value: formatDuration(metrics.mttaMinutes), hint: `Mean time to acknowledge · ${metrics.mttaSampleSize} sample(s)` },
    { label: "MTTR", value: formatDuration(metrics.mttrMinutes), hint: `Mean time to resolve · ${metrics.mttrSampleSize} sample(s)` },
  ];

  return (
    <section className="kpi-grid" aria-label="Key metrics">
      {cards.map((card) => (
        <article key={card.label} className="kpi-card">
          <span className="kpi-label">{card.label}</span>
          <span className="kpi-value">{card.value}</span>
          <span className="kpi-hint">{card.hint}</span>
        </article>
      ))}
    </section>
  );
}
