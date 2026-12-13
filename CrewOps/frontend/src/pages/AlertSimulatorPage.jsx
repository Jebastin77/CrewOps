import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchDemoPresets, triggerDemoAlert } from "../api/demoApi.js";
import Button from "../components/common/Button.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import ErrorMessage from "../components/common/ErrorMessage.jsx";
import SeverityBadge from "../components/incidents/SeverityBadge.jsx";

export default function AlertSimulatorPage() {
  const [presets, setPresets] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [triggerError, setTriggerError] = useState(null);
  const [attempts, setAttempts] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetchDemoPresets()
      .then((data) => {
        if (!cancelled) {
          setPresets(data.presets);
          setSelectedId(data.presets[0]?.id || "");
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.userMessage || "Could not load alert presets");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const selected = presets.find((preset) => preset.id === selectedId);

  const trigger = async () => {
    if (!selected) return;
    setTriggering(true);
    setTriggerError(null);
    try {
      const result = await triggerDemoAlert(selected.id);
      setAttempts((previous) => [{
        number: previous.length + 1,
        preset: selected.label,
        result,
      }, ...previous]);
    } catch (err) {
      setTriggerError(err.userMessage || "The alert could not be triggered");
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="page simulator-page">
      <header className="page-header">
        <div>
          <h2>Alert simulator</h2>
          <p className="muted">Send real preset alerts through the CrewOps incident processing pipeline.</p>
        </div>
      </header>

      {loading && <LoadingSpinner label="Loading presets" />}
      <ErrorMessage message={loadError} />

      {!loading && presets.length > 0 && (
        <div className="simulator-grid">
          <section className="panel">
            <h3>Select an alert</h3>
            <fieldset className="preset-list">
              <legend className="sr-only">Monitoring alert presets</legend>
              {presets.map((preset) => (
                <label key={preset.id} className={`preset ${preset.id === selectedId ? "preset-active" : ""}`}>
                  <input type="radio" name="preset" value={preset.id} checked={preset.id === selectedId} onChange={() => setSelectedId(preset.id)} />
                  <span className="preset-label">{preset.label}</span>
                  <SeverityBadge severity={preset.severity} />
                </label>
              ))}
            </fieldset>

            {selected && (
              <>
                <h3 className="request-heading">Request details</h3>
                <pre>{JSON.stringify({
                  service: selected.service,
                  environment: selected.environment,
                  alertKey: selected.alertKey,
                  severity: selected.severity,
                  title: selected.title,
                }, null, 2)}</pre>
                <div className="modal-actions">
                  <Button onClick={trigger} loading={triggering}>
                    {attempts.length ? "Trigger same alert again" : "Trigger alert"}
                  </Button>
                </div>
              </>
            )}
            <ErrorMessage message={triggerError} />
          </section>

          <section className="panel">
            <h3>Processing results</h3>
            {attempts.length === 0 ? (
              <p className="muted">Trigger an alert to view the live result.</p>
            ) : (
              <ul className="attempt-log simulator-results">
                {attempts.map((attempt) => (
                  <li key={attempt.number} className={attempt.result.created ? "attempt-new" : "attempt-dedup"}>
                    <div className="attempt-title">
                      <strong>Attempt #{attempt.number}</strong>
                      <SeverityBadge severity={attempt.result.incident.severity} />
                    </div>
                    <p>{attempt.preset}</p>
                    <p>
                      {attempt.result.created ? "New incident created" : "Existing incident updated"} ·
                      {" "}{attempt.result.incident.occurrenceCount} occurrence(s)
                    </p>
                    <Link className="btn btn-secondary btn-small" to={`/incidents/${attempt.result.incident.id}`}>
                      View incident
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
