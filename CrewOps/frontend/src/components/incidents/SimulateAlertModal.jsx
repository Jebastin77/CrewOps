import { useEffect, useState } from "react";
import Modal from "../common/Modal.jsx";
import Button from "../common/Button.jsx";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import ErrorMessage from "../common/ErrorMessage.jsx";
import SeverityBadge from "./SeverityBadge.jsx";
import { fetchDemoPresets, triggerDemoAlert } from "../../api/demoApi.js";

// Presets come from GET /api/demo/presets. The backend builds the webhook payload
// and runs the same processing path as the real webhook endpoint.
export default function SimulateAlertModal({ onClose, onChanged }) {
  const [presets, setPresets] = useState([]);
  const [loadError, setLoadError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [attempts, setAttempts] = useState([]);
  const [triggering, setTriggering] = useState(false);
  const [triggerError, setTriggerError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchDemoPresets()
      .then((data) => {
        if (cancelled) return;
        setPresets(data.presets);
        setSelectedId(data.presets[0]?.id || "");
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.userMessage || "Could not load alert presets");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = presets.find((preset) => preset.id === selectedId);

  const handleTrigger = async () => {
    if (!selected) return;
    setTriggering(true);
    setTriggerError(null);
    try {
      const result = await triggerDemoAlert(selected.id);
      setAttempts((prev) => [
        {
          number: prev.length + 1,
          preset: selected.label,
          outcome: result.created ? "New incident created" : "Deduplicated into existing incident",
          created: result.created,
          incidentId: result.incident.id,
          occurrenceCount: result.incident.occurrenceCount,
          status: result.incident.status,
        },
        ...prev,
      ]);
      onChanged?.();
    } catch (err) {
      setTriggerError(err.userMessage || "The alert could not be triggered");
    } finally {
      setTriggering(false);
    }
  };

  const payloadPreview = selected
    ? {
        service: selected.service,
        environment: selected.environment,
        alertKey: selected.alertKey,
        severity: selected.severity,
        title: selected.title,
      }
    : null;

  return (
    <Modal
      title="Simulate webhook alert"
      onClose={onClose}
      footer={<Button variant="ghost" onClick={onClose}>Close</Button>}
    >
      {loading && <LoadingSpinner label="Loading presets" />}
      <ErrorMessage message={loadError} />

      {presets.length > 0 && (
        <>
          <fieldset className="preset-list">
            <legend>Choose a monitoring alert</legend>
            {presets.map((preset) => (
              <label key={preset.id} className={`preset ${preset.id === selectedId ? "preset-active" : ""}`}>
                <input type="radio" name="preset" value={preset.id} checked={preset.id === selectedId} onChange={() => setSelectedId(preset.id)} />
                <span className="preset-label">{preset.label}</span>
                <SeverityBadge severity={preset.severity} />
              </label>
            ))}
          </fieldset>

          {payloadPreview && (
            <div className="payload">
              <p className="muted small">Payload sent through the alert pipeline:</p>
              <pre>{JSON.stringify(payloadPreview, null, 2)}</pre>
            </div>
          )}

          <div className="modal-actions">
            <Button onClick={handleTrigger} loading={triggering} disabled={!selected}>
              {attempts.length > 0 ? "Trigger alert again" : "Trigger alert"}
            </Button>
          </div>
          <ErrorMessage message={triggerError} />
        </>
      )}

      {attempts.length > 0 && (
        <section className="attempt-log" aria-label="Simulation results">
          <h3>Results</h3>
          <ul>
            {attempts.map((attempt) => (
              <li key={attempt.number} className={attempt.created ? "attempt-new" : "attempt-dedup"}>
                <strong>#{attempt.number}</strong> {attempt.preset}: {attempt.outcome}. Occurrence count is now{" "}
                <strong>{attempt.occurrenceCount}</strong> ({attempt.status}).
              </li>
            ))}
          </ul>
        </section>
      )}
    </Modal>
  );
}
