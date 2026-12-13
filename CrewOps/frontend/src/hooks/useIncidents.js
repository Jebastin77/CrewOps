import { useCallback, useEffect, useState } from "react";
import { fetchIncident, fetchIncidents } from "../api/incidentApi.js";
import { fetchDashboardMetrics } from "../api/dashboardApi.js";

// Re-runs when the filter values change. Stale responses are ignored.
export function useIncidents(filters) {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ incidents: [], pagination: null, loading: true, error: null });
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    fetchIncidents(JSON.parse(filterKey))
      .then((data) => {
        if (!cancelled) setState({ incidents: data.incidents, pagination: data.pagination, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState((prev) => ({ ...prev, loading: false, error: err.userMessage || "Failed to load incidents" }));
      });
    return () => {
      cancelled = true;
    };
  }, [filterKey, reloadKey]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);
  return { ...state, refresh };
}

export function useIncidentDetail(id) {
  const [state, setState] = useState({ incident: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState({ incident: null, loading: true, error: null });
    fetchIncident(id)
      .then((data) => {
        if (!cancelled) setState({ incident: data.incident, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ incident: null, loading: false, error: err.userMessage || "Failed to load incident" });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const setIncident = useCallback((incident) => setState((prev) => ({ ...prev, incident })), []);
  return { ...state, setIncident };
}

export function useDashboardMetrics() {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ metrics: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    fetchDashboardMetrics()
      .then((metrics) => {
        if (!cancelled) setState({ metrics, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState((prev) => ({ ...prev, loading: false, error: err.userMessage || "Failed to load metrics" }));
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);
  return { ...state, refresh };
}
