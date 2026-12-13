import { useDashboardMetrics } from "../hooks/useIncidents.js";
import MetricsBar from "../components/dashboard/MetricsBar.jsx";
import RecentIncidents from "../components/dashboard/RecentIncidents.jsx";
import ExternalMonitoringIncidents from "../components/dashboard/ExternalMonitoringIncidents.jsx";
import { Link } from "react-router-dom";

export default function DashboardPage() {
  const metrics = useDashboardMetrics();

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2>Operations dashboard</h2>
          <p className="muted">Live incident state from the CrewOps database.</p>
        </div>
        <Link className="btn btn-primary" to="/alerts/simulator">Simulate webhook alert</Link>
      </header>

      <MetricsBar metrics={metrics.metrics} loading={metrics.loading} error={metrics.error} onRetry={metrics.refresh} />

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <h3>Incident status</h3>
            <Link className="muted small" to="/incidents">View all incidents</Link>
          </div>
          {metrics.metrics ? (
            <div className="status-grid">
              {Object.entries(metrics.metrics.byStatus).map(([status, count]) => (
                <div className="status-stat" key={status}>
                  <span>{status}</span>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
          ) : null}

          <h3 className="section-heading">Active incident severity</h3>
          {metrics.metrics ? (
            <div className="status-grid severity-grid">
              {Object.entries(metrics.metrics.activeBySeverity).map(([severity, count]) => (
                <div className="status-stat" key={severity}>
                  <span>{severity}</span>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <aside className="panel panel-side">
          <h3>Recent operational activity</h3>
          <RecentIncidents incidents={metrics.metrics?.recentIncidents || []} />
        </aside>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <h3>External monitoring incidents</h3>
        </div>
        <ExternalMonitoringIncidents
          incidents={metrics.metrics?.recentMonitoringIncidents || []}
          loading={metrics.loading}
        />
      </section>
    </div>
  );
}
