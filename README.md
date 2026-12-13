# CrewOps — Incident Coordination and Alert Deduplication Platform

CrewOps helps engineering teams coordinate operational incidents from incoming monitoring alerts. A single outage can generate repeated notifications, creating noise and fragmenting investigation work. CrewOps validates incoming alerts, groups matching events into one active incident, and gives responders a shared workflow to assign ownership, investigate, communicate, and resolve the issue.

## Features

- **Authenticated alert ingestion:** receive validated monitoring events through API-key-protected webhooks.
- **Deterministic deduplication:** normalize service, environment, and alert key values, then generate a SHA-256 fingerprint to identify matching alerts.
- **Incident grouping:** atomically update a matching active incident's occurrence count and audit timeline; create a new incident when no active match exists.
- **Incident lifecycle:** manage incidents through `OPEN`, `INVESTIGATING`, and `RESOLVED` states with validated transitions.
- **Ownership and collaboration:** assign an active incident to the authenticated responder, add comments, and review the chronological, append-only activity timeline.
- **Operations dashboard:** view incident counts, severity and status breakdowns, recent activity, and response metrics including MTTA and MTTR.
- **Alert simulator:** run an authenticated, preset-based alert through the same processing service used by the generic webhook.
- **Uptime Kuma integration:** ingest DOWN events as incidents and deduplicated alerts; persist UP recovery evidence separately from manual incident resolution.
- **Incident management:** search, filter, sort, paginate, and inspect incident records and their timelines.

## Technology Stack

| Area | Technologies |
|---|---|
| Backend | Node.js (ES modules), Express |
| Database | MongoDB, Mongoose |
| Frontend | React, React Router, Vite, Axios, CSS |
| Authentication and security | JWT, bcrypt, Helmet, CORS, express-rate-limit |
| Backend testing | Jest, Supertest |
| Frontend testing | Vitest, Testing Library, jsdom |

## Application Architecture

### Request and alert-processing flow

```mermaid
flowchart LR
    Monitor["Monitoring system"] -->|"Webhook + x-api-key"| API["Express API"]
    Browser["React application"] -->|"JWT Bearer requests"| API
    API --> Auth["Route-specific JWT or x-api-key authentication"]
    Auth --> Validation["Request validation"]
    Validation --> Controller["Controllers"]
    Controller --> Kuma["Uptime Kuma service"]
    Controller --> Alert["Alert processing service"]
    Kuma -->|"DOWN"| Alert
    Kuma -->|"UP"| Recovery["Persist recovery evidence"]
    Alert --> Normalize["Normalize service, environment, alert key"]
    Normalize --> Hash["SHA-256 fingerprint"]
    Hash --> Match{"Matching active incident?"}
    Match -->|"Yes"| Deduplicate["Atomic count and timeline update"]
    Match -->|"No"| Create["Create active incident"]
    Deduplicate --> DB[("MongoDB")]
    Create --> DB
    Recovery --> DB
    API --> DB
    DB --> API
    API --> Browser
```

### Backend

`CrewOps/backend/server.js` loads `src/config/config.env`, connects to MongoDB, and starts the HTTP server. `src/app.js` configures Express security middleware, request parsing, health checks, API routes, and centralized error handling.

The backend is organized by responsibility:

- `config`: database connection and the backend environment template.
- `controllers`: HTTP request and response handling.
- `helpers`: fingerprinting, response formatting, asynchronous handlers, and Uptime Kuma logging.
- `middleware`: JWT protection, webhook API-key authentication, request validation, rate limiting, not-found handling, and centralized errors.
- `models`: Mongoose user and incident schemas, indexes, and serialization rules.
- `routes`: user, webhook, incident, dashboard, and demo endpoints.
- `services`: alert processing, incident lifecycle, dashboard metrics, and Uptime Kuma event handling.
- `tests`: Jest unit, API, and MongoDB-backed integration suites.
- `utils`: shared errors, responses, constants, token generation, and simulator presets.
- `validators`: user, incident, generic webhook, Uptime Kuma, and simulator input rules.

For generic alerts, the alert service normalizes `service`, `environment`, and `alertKey` before hashing their canonical values. It first atomically updates an active incident with the same fingerprint. A partial unique MongoDB index prevents multiple active incidents for one fingerprint; a duplicate-key race is retried against the active record. A matching alert after resolution creates a new incident instead of reopening history.

Uptime Kuma uses the separate `POST /api/webhooks/uptime-kuma` endpoint. DOWN events use the alert-processing path. UP events append deduplicated recovery evidence to a matching active incident and do not resolve it. A recovery without a matching active incident is acknowledged without creating one.

Webhook requests use `WEBHOOK_API_KEY`; protected application APIs use JWT bearer tokens. Webhook authentication compares keys in constant time. User passwords are stored as bcrypt hashes. Validators run before controller processing, and centralized middleware maps application, validation, authentication, and database errors to API responses.

### Frontend

The React application uses React Router for public authentication routes and protected incident-management routes. `src/api` contains Axios-based API modules; the shared client uses `VITE_API_BASE_URL`, attaches a stored JWT to protected requests, and normalizes API errors. `AuthContext` manages the authenticated session.

The frontend is organized into `components` (auth, common, dashboard, incidents, and layout), `context`, `hooks`, `layouts`, `pages`, `routes`, `styles`, `api`, and `utils`. Pages cover login, registration, dashboard, incident lists and details, alert simulation, and monitoring integrations. The dashboard and incident pages render data returned by the Express API; they do not contain a production mock dataset.

### Data and authentication flow

MongoDB stores users, incidents, incident lifecycle timestamps, assignments, monitoring state, and append-only timeline events. The dashboard API calculates metrics from stored incident data. The browser communicates with the API using the configured base URL; JWTs authorize user-facing operations, while monitoring systems authenticate webhook requests with the separate API key.

## Quick Start

### Prerequisites

- Node.js **20.19 or later**, or **22.12 or later**, for the current Vite 8 frontend toolchain. The backend package itself supports Node.js 18 or later.
- npm.
- MongoDB running locally or a reachable MongoDB instance.

### Install dependencies

From the repository root in Windows PowerShell:

```
npm --prefix CrewOps\backend install
npm --prefix CrewOps\frontend install
```

### Configure environments

Copy `CrewOps\backend\src\config\config.env.example` to `config.env` in the same directory:

```
Copy-Item CrewOps\backend\src\config\config.env.example CrewOps\backend\src\config\config.env
```

Set the backend MongoDB URI (`MONGO_URI`), JWT signing secret (`JWT_SECRET`), and webhook key (`WEBHOOK_API_KEY`) in `CrewOps\backend\src\config\config.env`. The template's local MongoDB URI is `mongodb://127.0.0.1:27017/crewops`; use a reachable database URI for your environment. The backend defaults to port `5000` and allows the frontend origin at `http://localhost:5173` unless configured otherwise.

Copy `CrewOps\frontend\.env.example` to `.env` inside the frontend directory:

```
Copy-Item CrewOps\frontend\.env.example CrewOps\frontend\.env
```

Set `VITE_API_BASE_URL` to the CrewOps API base URL as needed; the local example is `http://localhost:5000/api`. `VITE_UPTIME_KUMA_WEBHOOK_URL` is an optional public endpoint setting for the integrations page. Never put `WEBHOOK_API_KEY`, `JWT_SECRET`, passwords, or other backend secrets in frontend `VITE_*` variables because Vite embeds those values in the browser bundle.

### Start the application

Run the backend and frontend in separate PowerShell terminals from the repository root:

```
npm --prefix CrewOps\backend run dev
npm --prefix CrewOps\frontend run dev
```

The local frontend is available at `http://localhost:5173`; the API base URL is `http://localhost:5000/api`, with a health endpoint at `http://localhost:5000/api/health`. MongoDB must be running and reachable for the backend to start. Uptime Kuma is optional for the core incident application and is required only to exercise the monitoring integration.

## Running the Application

The Vite development server listens on port `5173`; the backend server defaults to port `5000`. The frontend's Axios client sends requests to `VITE_API_BASE_URL` (default `http://localhost:5000/api`) and attaches the user's JWT to protected requests. The backend connects to the configured MongoDB instance before listening.

For a local run, start MongoDB, then run the backend and frontend commands in separate terminals as shown in [Quick Start](#quick-start). To use Uptime Kuma, configure a monitor and the separate CrewOps webhook endpoint; the full setup and safe local DOWN/UP demo are documented in [Uptime Kuma setup](docs/UPTIME_KUMA.md). Localhost URLs are for the user's own machine and are not public demo links.

## Testing

Run the backend tests, frontend tests, and frontend production build from the repository root:

```
npm --prefix CrewOps\backend test
npm --prefix CrewOps\frontend test
npm --prefix CrewOps\frontend run build
```

### Coverage

The backend Jest suites cover fingerprint normalization and determinism, generic webhook validation and authentication, user authentication, incident lifecycle transitions, assignment and comments, concurrency-safe deduplication, metrics calculations, and Uptime Kuma payload validation and event handling. Uptime Kuma tests cover DOWN creation and deduplication, UP recovery, ignored statuses and test notifications, malformed payloads, and compatibility with the generic webhook.

The frontend Vitest and Testing Library suite exercises the Monitoring Integrations page, including its accessible tabs, setup instructions, copy controls, demo guidance, troubleshooting, and persisted-event status handling.

### Database tests

Database-backed backend suites run only when `RUN_DB_TESTS=true` and `MONGO_TEST_URI` are set. The test harness deletes collections in the selected database and refuses database names that do not contain `test`. Use only a disposable, isolated test database—never a development or production database. Without the database-test settings, MongoDB-backed suites are skipped; they are not counted as passing. The focused Uptime Kuma test commands and safety details are in [docs/UPTIME_KUMA.md](docs/UPTIME_KUMA.md).

### Manual verification and debugging

The authenticated alert simulator uses fixed presets and the same alert-processing service as the generic webhook. For end-to-end Uptime Kuma verification, use the local monitored-app instructions in the integration guide and confirm persisted DOWN incident and UP recovery evidence in CrewOps. A test notification or passing automated tests alone does not establish live webhook delivery.

For local connectivity, verify `MONGO_URI`, backend `PORT`, frontend `VITE_API_BASE_URL`, and backend `CLIENT_ORIGIN`. Inspect backend logs for API startup and request errors; do not print or share environment files, API keys, JWT secrets, or passwords.

## Screenshots and Demonstration

**Screenshots pending:** No application screenshots are currently committed (the repository's image asset is the frontend favicon). Add genuine screenshots under `docs/screenshots/` and embed them in this section when available.

**Public demo pending:** No publicly hosted CrewOps demo link is documented. The `localhost` URLs in this README and the Uptime Kuma guide are local development addresses, not public deployments.

## AI Development Experience — Code0

The repository's Code0 activity log currently records no completed Code0 sessions. The table below contains editable placeholders only. Complete a row after a genuine Code0 activity and independently verify the resulting work; do not attribute work from other AI tools to Code0.

| No. | Development Activity | How Code0 Assisted | Independent Verification | Outcome |
|---:|---|---|---|---|
| 1 | Backend API development | [Complete after genuine Code0 use] | [Record an actual verification] | [Record the verified outcome] |
| 2 | MongoDB integration | [Complete after genuine Code0 use] | [Record an actual verification] | [Record the verified outcome] |
| 3 | Alert deduplication implementation | [Complete after genuine Code0 use] | [Record an actual verification] | [Record the verified outcome] |
| 4 | Frontend integration | [Complete after genuine Code0 use] | [Record an actual verification] | [Record the verified outcome] |
| 5 | Testing and debugging | [Complete after genuine Code0 use] | [Record an actual verification] | [Record the verified outcome] |

See the [Code0 activity log](CrewOps/docs/CODE0_ACTIVITY_LOG.md) for the existing record and instructions.

## Documentation

- [Uptime Kuma setup, webhook contract, local demo, troubleshooting, and testing](docs/UPTIME_KUMA.md)
- [Application architecture and API reference](CrewOps/README.md)
