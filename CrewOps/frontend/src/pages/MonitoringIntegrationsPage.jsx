import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchDashboardMetrics } from "../api/dashboardApi.js";
import Button from "../components/common/Button.jsx";
import ErrorMessage from "../components/common/ErrorMessage.jsx";
import { formatDateTime } from "../utils/formatDate.js";

const SETUP_STEPS = [
  {
    title: "Open Uptime Kuma",
    description: "Sign in to your local or hosted Uptime Kuma instance.",
  },
  {
    title: "Create an HTTP(s) monitor",
    description: "Add the CrewOps Production Website monitor using the example values.",
  },
  {
    title: "Configure the webhook notification",
    description: "Create a Webhook notification that sends authenticated events to CrewOps.",
  },
  {
    title: "Attach the notification and enable events",
    description: "Select the saved notification on the monitor and enable DOWN and UP.",
  },
];

const TABS = [
  { id: "setup", label: "Setup Steps" },
  { id: "demo", label: "Test & Demo" },
  { id: "troubleshooting", label: "Troubleshooting" },
];

const WEBHOOK_HEADER = JSON.stringify({ "x-api-key": "<CREWOPS_WEBHOOK_API_KEY>" }, null, 2);
const LOCAL_DASHBOARD_URL = "http://localhost:3001/dashboard";
const LOCAL_NOTIFICATIONS_URL = "http://localhost:3001/notifications";
const MONITORED_DEMO_URL = "http://host.docker.internal:3002/health";
const DEMO_COMMANDS = [
  {
    label: "Start the demo app",
    value: "Set-Location .\\examples\\monitored-app\nnpm start",
    copyLabel: "Copy start command",
  },
  {
    label: "Run the monitor flow",
    value: "Set-Location .\\examples\\monitored-app\n.\\test-monitor-flow.ps1",
    copyLabel: "Copy monitor flow command",
  },
];

const getConfiguredWebhookEndpoint = () => {
  const configuredEndpoint = import.meta.env.VITE_UPTIME_KUMA_WEBHOOK_URL?.trim();
  if (!configuredEndpoint) return "";
  try {
    const url = new URL(configuredEndpoint);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return "";
    }
    return url.href;
  } catch {
    return "";
  }
};

const getMonitoringEventTimestamp = (monitoring) =>
  monitoring.state === "UP"
    ? monitoring.recoveryDetectedAt || monitoring.lastDetectedAt
    : monitoring.lastDetectedAt;

const getUptimeKumaIncidents = (metrics) =>
  (metrics?.recentMonitoringIncidents || [])
    .filter((incident) => incident.monitoring?.provider === "uptime-kuma");

const getLatestMonitoringIncident = (metrics) =>
  getUptimeKumaIncidents(metrics)
    .sort((first, second) =>
      new Date(getMonitoringEventTimestamp(second.monitoring)).getTime() -
      new Date(getMonitoringEventTimestamp(first.monitoring)).getTime()
    )[0] || null;

const getValidInstanceUrl = (value) => {
  if (!value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
};

function CopyableCommand({ label, value, copyLabel, onCopy }) {
  return (
    <section className="integration-command">
      <div className="integration-command-heading">
        <strong>{label}</strong>
        <Button
          variant="ghost"
          onClick={() => onCopy(value, label)}
          aria-label={copyLabel}
        >
          Copy
        </Button>
      </div>
      <pre>{value}</pre>
    </section>
  );
}

export default function MonitoringIntegrationsPage() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [instanceInput, setInstanceInput] = useState("");
  const [copyFeedback, setCopyFeedback] = useState("");
  const [activeTab, setActiveTab] = useState("setup");
  const tabRefs = useRef({});

  const webhookEndpoint = getConfiguredWebhookEndpoint();
  const instanceUrl = useMemo(() => getValidInstanceUrl(instanceInput), [instanceInput]);
  const monitoringIncidents = getUptimeKumaIncidents(metrics);
  const latestIncident = getLatestMonitoringIncident(metrics);
  const hasDownEvent = monitoringIncidents.length > 0;
  const hasRecoveryEvent = monitoringIncidents.some(
    (incident) => Boolean(incident.monitoring.recoveryDetectedAt)
  );
  const verifiedChecks = [hasDownEvent, hasRecoveryEvent];
  const verifiedCheckCount = verifiedChecks.filter(Boolean).length;
  const progress = Math.round((verifiedCheckCount / verifiedChecks.length) * 100);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setMetrics(await fetchDashboardMetrics());
    } catch (error) {
      setLoadError(error.userMessage || "Unable to retrieve recorded integration events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const copyText = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyFeedback(`${label} copied.`);
    } catch {
      setCopyFeedback("Clipboard access is unavailable. Select and copy the displayed value instead.");
    }
  };

  const statusHeading = loading && !metrics
    ? "Checking recorded events"
    : loadError && !metrics
      ? "Status unavailable"
      : latestIncident
        ? "Webhook event received"
        : "Not yet verified";
  const latestState = latestIncident?.monitoring?.state;
  const progressDescription = loading && !metrics
    ? "Checking persisted CrewOps events…"
    : loadError && !metrics
      ? "Backend evidence unavailable"
      : `${verifiedCheckCount} of ${verifiedChecks.length} real-event checks confirmed`;

  const getStepStatus = (index) => {
    if (index === 0) {
      return { complete: false, manual: true, label: "Manual; not tracked" };
    }
    if (index === 1) {
      return { complete: false, manual: true, label: "Settings not stored by CrewOps" };
    }
    if (!metrics) {
      return { complete: false, label: loadError ? "Unable to check" : "Checking" };
    }
    if (index === 2 && hasDownEvent) {
      return { complete: true, label: "Webhook event persisted" };
    }
    if (index === 3 && hasRecoveryEvent) {
      return { complete: true, label: "UP recovery persisted" };
    }
    if (index === 3 && hasDownEvent) {
      return { complete: false, label: "DOWN received; awaiting UP" };
    }
    return { complete: false, label: "Awaiting a real monitor event" };
  };

  const handleTabKeyDown = (event, currentIndex) => {
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    else return;

    event.preventDefault();
    const nextTab = TABS[nextIndex];
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <div className="page integrations-page">
      <header className="page-header integrations-page-header">
        <div>
          <h2>Monitoring Integrations</h2>
          <p className="muted">Configure Uptime Kuma alerts and monitor real delivery evidence.</p>
        </div>
      </header>

      <section className="panel integration-summary" aria-labelledby="uptime-kuma-title">
        <div className="integration-summary-top">
          <div className="integration-brand">
            <div className="integration-icon" aria-hidden="true">UK</div>
            <div>
              <h3 id="uptime-kuma-title">Uptime Kuma</h3>
              <p className="muted">HTTP monitoring for CrewOps incident response.</p>
            </div>
          </div>
          <div className="integration-status" role="status" aria-live="polite">
            <span className={`integration-status-badge ${latestIncident ? "integration-status-badge-received" : ""}`}>
              <span className="integration-status-dot" aria-hidden="true" />
              {statusHeading}
            </span>
            {latestIncident && (
              <span className="integration-last-event">
                Last event: {latestState || "Unknown"} · {formatDateTime(getMonitoringEventTimestamp(latestIncident.monitoring))}
              </span>
            )}
            <Button
              variant="ghost"
              onClick={refreshStatus}
              loading={loading}
              aria-label="Refresh integration status"
            >
              Refresh
            </Button>
          </div>
        </div>
        <div className="integration-capabilities" aria-label="Uptime Kuma capabilities">
          {[
            "HTTP Monitoring",
            "Incident Creation",
            "Alert Deduplication",
            "Recovery Event Tracking",
          ].map((capability) => (
            <span className="capability-chip" key={capability}>
              <span aria-hidden="true">✓</span> {capability}
            </span>
          ))}
        </div>
        <ErrorMessage message={loadError} />
      </section>

      <div className="integration-tabs" role="tablist" aria-label="Uptime Kuma integration sections">
        {TABS.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => { tabRefs.current[tab.id] = element; }}
            id={`integration-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`integration-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={`integration-tab ${activeTab === tab.id ? "integration-tab-active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {copyFeedback && <p className="copy-feedback" role="status">{copyFeedback}</p>}

      <section
        id="integration-panel-setup"
        className="integration-tab-panel"
        role="tabpanel"
        aria-labelledby="integration-tab-setup"
        tabIndex={0}
        hidden={activeTab !== "setup"}
      >
        <div className="integration-workspace">
          <section className="panel setup-panel" aria-labelledby="setup-title">
            <div className="panel-heading setup-panel-heading">
              <div>
                <p className="eyebrow">Guided setup</p>
                <h3 id="setup-title">Setup steps</h3>
              </div>
              <span className="setup-progress-label">{progressDescription}</span>
            </div>
            <div
              className="setup-progress-track"
              role="progressbar"
              aria-label="Persisted event verification progress"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={progress}
              aria-valuetext={progressDescription}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
            <p className="muted small evidence-explanation">
              Only persisted DOWN and UP events change tracked states. Opening links, switching tabs, and clicking controls do not.
            </p>

            <div className="setup-step-list">
              {SETUP_STEPS.map((step, index) => {
                const stepStatus = getStepStatus(index);
                return (
                  <details
                    className={`setup-step-card ${stepStatus.complete ? "setup-step-complete" : ""}`}
                    key={step.title}
                    open={index === 0}
                  >
                    <summary className="setup-step-summary">
                      <span className="setup-step-number" aria-hidden="true">
                        {stepStatus.complete ? "✓" : index + 1}
                      </span>
                      <span className="setup-step-heading">
                        <strong>{step.title}</strong>
                        <span className="muted small">{step.description}</span>
                      </span>
                      <span className={`setup-step-state ${stepStatus.complete ? "setup-step-state-verified" : stepStatus.manual ? "setup-step-state-manual" : "setup-step-state-pending"}`}>
                        {stepStatus.label}
                      </span>
                      <span className="setup-step-chevron" aria-hidden="true">⌄</span>
                    </summary>
                    <div className="setup-step-body">
                      {index === 0 && (
                        <div className="setup-instructions">
                          <a
                            className="btn btn-secondary btn-small"
                            href={LOCAL_DASHBOARD_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open Uptime Kuma <span aria-hidden="true">↗</span>
                          </a>
                          <p className="local-instance-note">
                            The localhost shortcut works only when Kuma is running on the same machine as your browser.
                            Deployed environments must use their public Uptime Kuma URL and a publicly reachable CrewOps backend URL.
                            Opening a page is not tracked by CrewOps.
                          </p>
                          <label className="instance-url-field">
                            <span>Optional hosted or custom Uptime Kuma URL</span>
                            <input
                              type="url"
                              inputMode="url"
                              placeholder="https://uptime.example.com"
                              value={instanceInput}
                              onChange={(event) => setInstanceInput(event.target.value)}
                              aria-invalid={Boolean(instanceInput && !instanceUrl)}
                              aria-describedby="instance-url-hint"
                            />
                            <span className="muted small" id="instance-url-hint">
                              Used only to open a new tab; CrewOps does not save or track this URL.
                            </span>
                            {instanceInput && !instanceUrl && (
                              <span className="small config-missing" role="alert">
                                Enter a valid HTTP(S) URL without embedded credentials.
                              </span>
                            )}
                          </label>
                          {instanceUrl && (
                            <a className="btn btn-ghost btn-small configured-instance-link" href={instanceUrl} target="_blank" rel="noopener noreferrer">
                              Open configured Uptime Kuma <span aria-hidden="true">↗</span>
                            </a>
                          )}
                        </div>
                      )}

                      {index === 1 && (
                        <div className="setup-instructions">
                          <ol className="instruction-list">
                            <li>In the dashboard, click <strong>Add New Monitor</strong>.</li>
                            <li>Choose <strong>HTTP(s)</strong>, enter these values, then click <strong>Save</strong>.</li>
                          </ol>
                          <dl className="monitor-example-values">
                            <div><dt>Name</dt><dd>CrewOps Production Website</dd></div>
                            <div><dt>URL</dt><dd><code>https://pdf-watermark-scroll-studio.vercel.app/</code></dd></div>
                            <div><dt>Interval</dt><dd>60 seconds</dd></div>
                          </dl>
                          <p className="setup-safety-note">
                            Keep this monitor read-only. Run outage tests only on the local demo service.
                          </p>
                        </div>
                      )}

                      {index === 2 && (
                        <div className="setup-instructions">
                          <ol className="instruction-list">
                            <li>
                              Open the{" "}
                              <a href={LOCAL_NOTIFICATIONS_URL} target="_blank" rel="noopener noreferrer">
                                local Notifications page
                              </a>
                              {" "}or use <strong>Settings → Notifications</strong> in your hosted Kuma instance.
                            </li>
                            <li>Click <strong>Setup Notification</strong>, choose <strong>Webhook</strong>, and enter the Post URL below.</li>
                            <li>Use <strong>POST</strong>, <strong>application/json</strong>, and the standard Kuma JSON body.</li>
                            <li>
                              Under <strong>Additional Headers</strong>, use <code>x-api-key</code> as the name and enter
                              the actual backend <code>WEBHOOK_API_KEY</code> as its value, in Kuma only.
                            </li>
                            <li>Click Kuma's <strong>Test</strong> button if desired, then <strong>Save</strong> the notification.</li>
                          </ol>
                          <div className="webhook-config">
                            <div className="config-item">
                              <div className="config-item-heading">
                                <strong>Post URL</strong>
                                <Button
                                  variant="ghost"
                                  disabled={!webhookEndpoint}
                                  onClick={() => copyText(webhookEndpoint, "Webhook endpoint")}
                                >
                                  Copy endpoint
                                </Button>
                              </div>
                              {webhookEndpoint ? (
                                <code className="config-value">{webhookEndpoint}</code>
                              ) : (
                                <p className="config-missing" role="note">
                                  Set <code>VITE_UPTIME_KUMA_WEBHOOK_URL</code> to the externally reachable CrewOps
                                  webhook URL, then rebuild the frontend.
                                </p>
                              )}
                            </div>
                            <dl className="webhook-request-settings" aria-label="Webhook request settings">
                              <div><dt>Method</dt><dd>POST</dd></div>
                              <div><dt>Content type</dt><dd>application/json</dd></div>
                              <div><dt>Body</dt><dd>Standard Uptime Kuma JSON webhook body</dd></div>
                              <div><dt>Header name</dt><dd><code>x-api-key</code></dd></div>
                              <div><dt>Header value</dt><dd>Backend <code>WEBHOOK_API_KEY</code> (Kuma only)</dd></div>
                            </dl>
                            <div className="config-item">
                              <div className="config-item-heading">
                                <strong>Additional Headers template</strong>
                                <Button variant="ghost" onClick={() => copyText(WEBHOOK_HEADER, "Header template")}>
                                  Copy header
                                </Button>
                              </div>
                              <pre className="config-value config-header">{WEBHOOK_HEADER}</pre>
                              <p className="muted small">
                                The template contains a placeholder, never your secret. Replace the value directly in
                                Uptime Kuma. CrewOps never requests or displays the actual key.
                              </p>
                            </div>
                          </div>
                          <p className="setup-safety-note">
                            Kuma's built-in Test button does not verify a real monitor heartbeat and does not change checklist status.
                          </p>
                        </div>
                      )}

                      {index === 3 && (
                        <div className="setup-instructions">
                          <ol className="instruction-list">
                            <li>Return to the dashboard and open <strong>CrewOps Production Website</strong>.</li>
                            <li>Choose <strong>Edit</strong> and open its <strong>Notifications</strong> settings.</li>
                            <li>Select the saved Webhook notification.</li>
                            <li>Enable both <strong>DOWN</strong> and <strong>UP</strong>, then click <strong>Save</strong>.</li>
                          </ol>
                          <p className="muted small">
                            CrewOps tracks DOWN incidents and UP recovery evidence separately; an UP event does not resolve an incident.
                          </p>
                        </div>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>

          <aside className="panel verification-panel" aria-labelledby="verification-title">
            <p className="eyebrow">Live evidence</p>
            <h3 id="verification-title">What counts as connected?</h3>
            <ul className="connection-facts">
              <li><strong>DOWN:</strong> A persisted incident confirms alert ingestion.</li>
              <li><strong>UP:</strong> A persisted recovery timestamp confirms recovery evidence.</li>
              <li><strong>Duplicates:</strong> Repeated matching DOWN events are deduplicated.</li>
              <li><strong>Test:</strong> Kuma's built-in Test is ignored; it is not verification.</li>
            </ul>
            {latestIncident ? (
              <div className="verified-event">
                <strong>{latestIncident.monitoring.applicationName}</strong>
                <span className="muted small">
                  Last persisted event: {latestState || "Unknown"} ·{" "}
                  {formatDateTime(getMonitoringEventTimestamp(latestIncident.monitoring))}
                </span>
              </div>
            ) : (
              <p className="muted small">
                {loadError
                  ? "CrewOps could not read persisted events. Resolve the API error and refresh."
                  : "No persisted Uptime Kuma incident is available yet."}
              </p>
            )}
          </aside>
        </div>
      </section>

      <section
        id="integration-panel-demo"
        className="integration-tab-panel"
        role="tabpanel"
        aria-labelledby="integration-tab-demo"
        tabIndex={0}
        hidden={activeTab !== "demo"}
      >
        <div className="panel demo-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Safe local verification</p>
              <h3>Test &amp; Demo</h3>
            </div>
          </div>
          <p>
            Keep the production monitor read-only. Use the included <code>examples/monitored-app</code> to produce a
            real DOWN incident and UP recovery without interrupting the production website.
          </p>
          <div className="demo-grid">
            <section className="demo-instructions">
              <h4>1. Start the demo app</h4>
              <p className="muted small">From the repository root, start it in a separate PowerShell window.</p>
              <CopyableCommand {...DEMO_COMMANDS[0]} onCopy={copyText} />

              <h4>2. Add a separate HTTP(s) monitor in Kuma</h4>
              <dl className="monitor-example-values">
                <div><dt>Name</dt><dd>CrewOps Monitored Demo - Local</dd></div>
                <div><dt>URL</dt><dd><code>{MONITORED_DEMO_URL}</code></dd></div>
                <div><dt>Interval</dt><dd>20 seconds</dd></div>
                <div><dt>Retries</dt><dd>0</dd></div>
              </dl>
              <p className="muted small">
                Attach the saved Webhook notification and enable both DOWN and UP. The host.docker.internal URL is
                specific to Uptime Kuma in Docker Desktop on this Windows machine.
              </p>
            </section>

            <section className="demo-instructions">
              <h4>3. Run the monitor flow</h4>
              <p className="muted small">
                Start this in a second PowerShell window after the demo app, CrewOps backend, database, and Kuma
                container are running.
              </p>
              <CopyableCommand {...DEMO_COMMANDS[1]} onCopy={copyText} />
              <p>
                The script triggers <code>/simulate-failure</code>, then waits for you to confirm the incident in
                CrewOps. It restores the service with <code>/restore</code> and waits for you to confirm the recovery
                event. It also attempts cleanup restoration if the flow fails.
              </p>
            </section>
          </div>
        </div>
      </section>

      <section
        id="integration-panel-troubleshooting"
        className="integration-tab-panel"
        role="tabpanel"
        aria-labelledby="integration-tab-troubleshooting"
        tabIndex={0}
        hidden={activeTab !== "troubleshooting"}
      >
        <section className="panel troubleshooting-panel" aria-labelledby="troubleshooting-title">
          <p className="eyebrow">Help &amp; diagnostics</p>
          <h3 id="troubleshooting-title">Troubleshooting</h3>
          <details>
            <summary>HTTP 401 — Authentication failed</summary>
            <p>
              Confirm Uptime Kuma's <code>x-api-key</code> value exactly matches the backend's <code>WEBHOOK_API_KEY</code>.
              Restart the backend after changing its environment. Never show or log the secret.
            </p>
          </details>
          <details>
            <summary>Webhook URL is unreachable</summary>
            <p>
              Confirm the backend is running and port 5000 is accessible. For local Docker Kuma, use{" "}
              <code>host.docker.internal</code> to reach the host backend. Hosted environments need a publicly reachable
              HTTPS backend URL.
            </p>
          </details>
          <details>
            <summary>Alerts or incidents are missing</summary>
            <p>
              Check that the notification is attached to the monitor and both DOWN and UP events are enabled. Review
              the monitor's notification settings and backend logs without exposing credentials. Kuma's built-in Test
              notification is not a real monitor event.
            </p>
          </details>
        </section>
      </section>
    </div>
  );
}
