# CrewOps

### Webhook Alert Deduplication & Incident Coordination for Engineering Teams

## Overview

Production issues can generate repeated monitoring alerts. When every alert becomes a separate incident, engineering teams can lose track of the actual issue, duplicate their investigation efforts, and struggle to identify ownership.

**PulseOps** is a MERN-stack incident response platform that receives monitoring alerts through webhooks, groups duplicate events into existing active incidents, and helps engineering teams manage incidents from investigation to resolution.

The project focuses on three practical challenges: duplicate alerts, unclear incident ownership, and difficulty measuring incident response performance.

## Core Features

### 1. Deterministic Alert Deduplication
- Receive monitoring events through `POST /api/webhooks/alerts`.
- Generate a SHA-256 fingerprint from normalized `service`, `environment`, and `alertKey` values.
- When a matching alert arrives, update the existing incident's `occurrenceCount` and `lastSeenAt` if it is still Open or Investigating.
- When the matching incident is already Resolved, create a new incident instead of reopening the resolved one.

### 2. Controlled Incident Lifecycle
- Manage incidents through Open → Investigating → Resolved.
- Validate status transitions on the backend.
- Automatically record `acknowledgedAt` and `resolvedAt` timestamps.
- Reject invalid transitions with appropriate API responses.

### 3. Activity Timeline
- Record status changes, assignments, and responder comments.
- Store the actor, action, timestamp, and relevant change details.
- Display incident events in chronological order.

### 4. Response Performance Metrics
- Calculate Mean Time to Acknowledge (MTTA).
- Calculate Mean Time to Resolve (MTTR).
- Use recorded incident timestamps to derive response metrics.

### 5. Incident Dashboard
- Display total, active, and resolved incidents.
- Show incident counts by severity and status.
- Provide searchable and filterable incident records.

### 6. Responder Authentication
- Use JWT authentication for protected incident-management operations.
- Protect webhook ingestion using an API key supplied through the `x-api-key` header.

## Technology Stack

- **Frontend:** React.js, Vite, CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB, Mongoose
- **Authentication:** JSON Web Tokens (JWT)
- **Alert Security:** API key verification
- **API:** REST

## Project Scope

CrewOps is a focused prototype demonstrating webhook ingestion, alert deduplication, incident lifecycle enforcement, activity tracking, and response-time analytics. It is not intended to replace enterprise incident-management platforms.

The emphasis is on implementing these workflows with maintainable code, reliable database operations, meaningful validation, and testable backend logic.

## Standalone monitored-app demo

CrewOps can receive real HTTP alert notifications from [Uptime Kuma](https://github.com/louislam/uptime-kuma). The separate sample monitored application in `examples/monitored-app` has no dependency on the CrewOps backend or frontend. It exposes a health check whose status can be changed through its simulation endpoints.

### Run the monitored application independently

Requirements: Node.js 18 or later. In PowerShell, from the repository root:

```powershell
Set-Location .\examples\monitored-app
npm test
$env:PORT = "3002"
$env:HOST = "0.0.0.0"
npm start
```

The sample listens on `http://0.0.0.0:3002` by default. Binding to `0.0.0.0` allows a Dockerized Uptime Kuma to reach it through `host.docker.internal`; because the simulation endpoints are unauthenticated, restrict access with Windows Firewall and use this only on a trusted machine/network.

- `GET /health` returns HTTP 200 while healthy and HTTP 503 while unhealthy.
- `POST /simulate-failure` changes its in-memory health state to unhealthy.
- `POST /restore` changes its in-memory health state back to healthy.

In another PowerShell window, exercise the endpoints:

```powershell
$baseUrl = "http://127.0.0.1:3002"
Invoke-RestMethod -Uri "$baseUrl/health"
Invoke-RestMethod -Uri "$baseUrl/simulate-failure" -Method Post
try {
    Invoke-WebRequest -Uri "$baseUrl/health" -UseBasicParsing
} catch {
    $_.Exception.Response.StatusCode
}
Invoke-RestMethod -Uri "$baseUrl/restore" -Method Post
Invoke-RestMethod -Uri "$baseUrl/health"
```

The simulation endpoints are unauthenticated and are for local demonstration only. Do not expose this sample application to an untrusted network. The Docker-specific monitor and safe interactive test flow are documented in the external monitoring section below.

## External Monitoring Integration — Uptime Kuma

This adapter accepts Uptime Kuma webhook notifications separately from the existing `POST /api/webhooks/alerts` contract. The existing generic webhook remains unchanged.

### Architecture and installation

Uptime Kuma checks the deployed PDF Watermark Scroll Studio application. On a monitor state change it sends its JSON webhook to CrewOps, which authenticates the `x-api-key`, validates the payload, and handles the numeric heartbeat status. DOWN events use the existing atomic `processAlert()` path and active-fingerprint uniqueness; UP events append a deduplicated recovery timeline entry without resolving the incident. CrewOps persists monitor identity and state with the incident, and the dashboard displays this separately from incident lifecycle status.

Production target: [https://pdf-watermark-scroll-studio-8rrt.vercel.app](https://pdf-watermark-scroll-studio-8rrt.vercel.app)

Install Uptime Kuma using its [official project instructions](https://github.com/louislam/uptime-kuma). For Docker Desktop on Windows, the official Docker image can be started from PowerShell:

```powershell
docker run -d --restart=always -p 3001:3001 -v uptime-kuma:/app/data --name uptime-kuma louislam/uptime-kuma:2
```

Open `http://localhost:3001`, create its administrator account, and confirm the UI is reachable before configuring a monitor. On the same Windows machine, when Uptime Kuma runs in Docker and CrewOps listens on port 5000 on the host, use `host.docker.internal` for the CrewOps host. Allow the container to reach host port 5000 through the local firewall; do not publish the webhook key or expose CrewOps beyond a trusted network.

### Configure the production monitor

Create an **HTTP(s)** monitor with:

- **Name:** `PDF Watermark Scroll Studio - Production`
- **URL:** `https://pdf-watermark-scroll-studio-8rrt.vercel.app`
- **Method:** `GET`
- **Heartbeat interval:** 60 seconds
- **Retries:** 2, with a 60-second retry interval (adjust to your alerting latency needs)
- **Accepted status codes:** Uptime Kuma's HTTP monitor default of `200-299`

Attach the webhook notification below to this monitor and enable notifications for both DOWN and UP state changes. Detection latency depends on the interval and retry settings.

### Configure the local demonstration monitor

Create a separate **HTTP(s)** monitor for exercising real DOWN and UP transitions without taking the production application offline:

- **Name:** `CrewOps Monitored Demo - Local`
- **URL:** `http://host.docker.internal:3002/health`
- **Method:** `GET`
- **Heartbeat interval:** 20 seconds
- **Retries:** 0
- **Accepted status codes:** `200-299`

Attach the same Uptime Kuma webhook notification below and enable notifications for both DOWN and UP. Use the local monitor for the interactive script; do not trigger `/simulate-failure` on the production URL.

### Configure the Uptime Kuma webhook notification

Create a **Webhook** notification:

- **Post URL:** `http://host.docker.internal:5000/api/webhooks/uptime-kuma`
- **Method / Content Type:** `POST` / `application/json`
- **Additional Headers:**

  ```json
  {
    "x-api-key": "<CREWOPS_WEBHOOK_API_KEY>"
  }
  ```

- **Body:** use Uptime Kuma's standard JSON webhook body (do not replace it with a fixed test payload). The adapter consumes `heartbeat`, `monitor`, and `msg`; status and heartbeat time must be the live values supplied by Uptime Kuma.

Example shape from the [Uptime Kuma webhook provider](https://github.com/louislam/uptime-kuma/blob/master/server/notification-providers/webhook.js):

```json
{
  "heartbeat": {
    "monitorID": 1,
    "status": 0,
    "time": "2026-12-13 06:00:00.000",
    "msg": "Request failed with status code 503"
  },
  "monitor": {
    "id": 1,
    "name": "PDF Watermark Scroll Studio - Production",
    "url": "https://pdf-watermark-scroll-studio-8rrt.vercel.app",
    "type": "http"
  },
  "msg": "[PDF Watermark Scroll Studio - Production] [Down] Request failed with status code 503"
}
```

The sample shows a DOWN event; an UP notification uses the same object shape with `heartbeat.status: 1` and the success heartbeat/message values. Uptime Kuma supplies `heartbeat.status` as a number: `0` DOWN, `1` UP, `2` PENDING, or `3` MAINTENANCE. Its test notification may contain `heartbeat: null` and `monitor: null`; CrewOps acknowledges that test without creating an incident. `heartbeat.monitorID` must match `monitor.id`, and the URL must be a valid HTTP(S) URL. Keep the same Uptime Kuma monitor ID for the lifetime of that monitor; a newly created monitor has a different identity.

Use the secret configured as CrewOps `WEBHOOK_API_KEY` as the placeholder value in Uptime Kuma. Never put this key in frontend code, this README, or source control. The backend must be running and reachable at port 5000 from Uptime Kuma. The Docker URL `host.docker.internal` is for Kuma on Docker Desktop on the same Windows host; it is not the monitored application's URL.

### Start services and exercise the real monitor flow

Run each service in its own PowerShell window. Start CrewOps using its existing backend configuration and MongoDB:

```powershell
Set-Location .\CrewOps\backend
npm start
```

In another window, start the demo application (the defaults are Docker-reachable):

```powershell
Set-Location .\examples\monitored-app
npm start
```

Before creating an incident, run the network-only preflight:

```powershell
Set-Location .\examples\monitored-app
.\test-monitor-flow.ps1 -PreflightOnly
```

When both monitors and notifications are configured, run the interactive flow in a normal PowerShell console:

```powershell
.\test-monitor-flow.ps1
```

The script verifies host and container reachability, changes the demo application's actual `/health` state to HTTP 503, and waits for an operator to confirm that Kuma reports DOWN and CrewOps shows the incident. Only then does it restore HTTP 200 and wait for confirmation of Kuma UP and the CrewOps `RECOVERY_DETECTED` event. It attempts to restore the demo in `finally` if a check fails or the flow is interrupted. The operator confirmations are not automated evidence; report a live integration as verified only after observing the actual Uptime Kuma event and corresponding CrewOps incident/timeline.

### Troubleshooting and current verification status

- Check `docker logs --tail 100 uptime-kuma` for notification delivery errors. Confirm the notification URL uses `host.docker.internal`, the backend is listening on port 5000, and the secret header matches CrewOps' configured `WEBHOOK_API_KEY`.
- Check the CrewOps backend console for structured `[uptime-kuma]` logs. The logs include monitor ID/name, heartbeat status, abbreviated fingerprint, outcome and HTTP status; API keys, monitored URLs, webhook messages and raw payloads are not logged.
- If the app is reachable from Windows but not Kuma, check that the demo and CrewOps listeners bind to `0.0.0.0` and that Windows Firewall permits traffic from Docker. The demo's unauthenticated failure/restore controls should remain restricted to a trusted machine/network.
- A generic request to `POST /api/webhooks/alerts` continues to use its original payload contract. Use the dedicated `/api/webhooks/uptime-kuma` endpoint for Uptime Kuma so DOWN and UP are distinguished; a static generic alert body does not carry Kuma recovery semantics.
- A recent request to the configured production URL redirected to Vercel SSO (`302` to a login page; following the redirect returned the login page with `200`). A redirect-following HTTP monitor could therefore report the login page as UP rather than verifying the application. Until the deployment is publicly reachable or an approved authenticated health check is configured, set the production monitor's maximum redirects to `0` so this redirect is treated as not healthy; do not treat a green result from the login page as proof of application availability.
- A real local Uptime Kuma check observed the demo return HTTP 503 and later HTTP 200. The webhook attempt was rejected with HTTP 401 while the notification still contained the API-key placeholder, so no incident was created; the placeholder notification is unassigned until a valid key is saved. This is not a successful end-to-end integration.
- The production monitor observed HTTP 302 to Vercel SSO and is configured not to follow redirects, so it reports the protected endpoint as down rather than treating the login page as healthy. Its CrewOps notification remains unassigned until the deployment's access/health-check behavior is resolved.
- Automated tests and successful local network preflight do not prove successful webhook delivery. Do not claim production monitoring is effective until a valid secret is configured, a real notification creates or updates an incident, and the application's health endpoint is suitable for monitoring.

### Event handling and dashboard

- **DOWN (`0`):** creates or updates the active incident with a stable service identity derived from the Uptime Kuma monitor ID, environment `prod`, severity `SEV2`, the stable alert key `application-unavailable`, the monitor name and URL in monitoring metadata, and the failure message in the audit timeline. Repeated DOWN notifications for that monitor reuse the existing active incident and increment its occurrence count using the existing alert service.
- **UP (`1`):** appends one `RECOVERY_DETECTED` audit event to the matching active incident, records its recovery timestamp, and does not change `occurrenceCount` or incident status. Repeated UP events are idempotent until a new DOWN is observed. If there is no active incident, the recovery is acknowledged but ignored; resolved history is never reopened.
- **PENDING (`2`), MAINTENANCE (`3`), and Uptime Kuma test notifications:** acknowledged and ignored; they do not create incidents.
- **Manual lifecycle:** a reported UP state is not an incident resolution. Responders must acknowledge/investigate and resolve incidents through the normal CrewOps workflow.

The dashboard's **External monitoring incidents** panel shows the application, provider, monitored URL, last reported service state, incident severity and lifecycle status, occurrence count, last detection, and recovery detection time when present. It shows no UP state when no monitor event has been recorded. The displayed monitor state and the CrewOps incident status are intentionally separate.

### Testing and verification

From PowerShell, run the MongoDB-backed adapter integration tests:

```powershell
Set-Location .\CrewOps\backend
$env:RUN_DB_TESTS = "true"
$env:MONGO_TEST_URI = "mongodb://127.0.0.1:27017/crewops_test"
npm test -- --runTestsByPath src/tests/uptimeKuma.test.js
```

Use only a disposable, isolated MongoDB test database; the database test harness deletes its collections and refuses a database name that does not contain `test`. If `RUN_DB_TESTS` and a safe `MONGO_TEST_URI` are not configured, MongoDB integration suites are skipped. The adapter integration suite covers DOWN creation/deduplication, UP recovery, idempotency, orphan recovery, PENDING, MAINTENANCE, test notifications, malformed payloads, API-key authentication, multiple monitors, timeline preservation, and compatibility with the generic webhook. Payload validation and no-database API tests can be run with `npm test -- --runTestsByPath src/tests/unit.validators.test.js src/tests/integration.noDb.test.js`.

Automated tests validate the adapter against Uptime Kuma's documented/source-defined payload shape; they do not prove delivery from a running Uptime Kuma instance or availability of the deployed Vercel URL. To verify the live integration, configure the monitor and notification above, observe a real DOWN notification reach CrewOps and create/update the corresponding dashboard incident, then observe an UP notification append a recovery event without changing the incident's manual lifecycle status.
