# CrewOps — Incident Coordination and Alert Deduplication Platform

CrewOps helps engineering teams coordinate incidents from monitoring alerts. It reduces alert noise by validating incoming webhooks, grouping repeated events into active incidents, and giving responders a shared workflow to investigate and resolve them.

## Features

- Authenticated monitoring webhook ingestion and payload validation.
- Deterministic SHA-256 fingerprints from normalized `service`, `environment`, and `alertKey` values.
- Atomic grouping of matching alerts into an active incident, with occurrence counts and timeline updates.
- `OPEN` → `INVESTIGATING` → `RESOLVED` lifecycle, responder assignment, comments, and an append-only audit timeline.
- Dashboard metrics for incident counts, duplicate alerts prevented, MTTA, and MTTR.
- Authenticated, preset-based alert simulator using the shared alert-processing service.
- Separate Uptime Kuma webhook: `DOWN` creates or deduplicates incidents; `UP` records recovery evidence without resolving an incident.
- Incident search, filtering, sorting, pagination, and detail views.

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

```mermaid
flowchart LR
    Monitor["Monitoring system"] -->|"Webhook + x-api-key"| API["Express API"]
    Browser["React application"] -->|"JWT Bearer requests"| API
    API --> Auth["Route-specific authentication"]
    Auth --> Validation["Request validation"]
    Validation --> Controller["Controllers"]
    Controller --> Kuma["Uptime Kuma service"]
    Controller --> Alert["Alert processing service"]
    Kuma -->|"DOWN"| Alert
    Kuma -->|"UP"| Recovery["Persist recovery evidence"]
    Alert --> Normalize["Normalize service, environment, alertKey"]
    Normalize --> Hash["SHA-256 fingerprint"]
    Hash --> Match{"Matching active incident?"}
    Match -->|"Yes"| Update["Atomic occurrence count + timeline update"]
    Match -->|"No"| Create["Create active incident"]
    Update --> DB[("MongoDB")]
    Create --> DB
    Recovery --> DB
    API --> DB
    DB --> API
    API --> Browser
```

### Backend

`CrewOps/backend/server.js` loads `src/config/config.env`, connects to MongoDB, and starts the server. `src/app.js` configures Express security, request parsing, health checks, routes, and centralized error handling. Backend modules are organized in `src/config`, `controllers`, `helpers`, `middleware`, `models`, `routes`, `services`, `tests`, `utils`, and `validators`.

The alert service normalizes `service`, `environment`, and `alertKey`, computes a SHA-256 fingerprint, and atomically updates a matching active incident or creates one. A partial unique index on `activeFingerprint` enforces one active incident per fingerprint; resolved incidents leave this index, so later alerts can create new incidents.

The Uptime Kuma adapter uses `POST /api/webhooks/uptime-kuma`. DOWN events use the alert-processing path. UP events append deduplicated recovery evidence to a matching active incident; they do not automatically resolve it. A recovery without a matching active incident is acknowledged without creating one.

Protected application APIs use JWT bearer tokens; webhook requests use `WEBHOOK_API_KEY`, compared in constant time. Passwords are stored as bcrypt hashes. Backend validators run before controller processing, and centralized middleware maps application, validation, authentication, and database errors to API responses. Never expose backend secrets through frontend `VITE_*` variables.

### Frontend

React Router handles public authentication and protected application routes. `AuthContext` manages the session. API modules use a shared Axios client configured with `VITE_API_BASE_URL`; it attaches the stored JWT as a bearer token for protected requests and normalizes API errors. Frontend modules are organized into `api`, `components`, `context`, `hooks`, `layouts`, `pages`, `routes`, `styles`, and `utils`.

## Quick Start

### Prerequisites

- Node.js **20.19+ or 22.12+** for the Vite 8 frontend toolchain; the backend package supports Node.js **18+**.
- npm.
- MongoDB running locally or available through a configured URI.

### Install and configure

From the repository root in Windows PowerShell:

```powershell
npm --prefix CrewOps\backend install
npm --prefix CrewOps\frontend install
Copy-Item CrewOps\backend\src\config\config.env.example CrewOps\backend\src\config\config.env
Copy-Item CrewOps\frontend\.env.example CrewOps\frontend\.env
```

Set the backend `MONGO_URI`, `JWT_SECRET`, and `WEBHOOK_API_KEY` in `CrewOps\backend\src\config\config.env`. The template's local MongoDB URI is `mongodb://127.0.0.1:27017/crewops`; configure a reachable database for your environment. The backend defaults to port `5000` and `CLIENT_ORIGIN=http://localhost:5173`.

Set `VITE_API_BASE_URL` in `CrewOps\frontend\.env` as needed; the local value is `http://localhost:5000/api`. `VITE_UPTIME_KUMA_WEBHOOK_URL` is optional and supplies the public webhook endpoint displayed by the integrations page. Do not put `WEBHOOK_API_KEY`, `JWT_SECRET`, passwords, or other backend secrets in frontend `VITE_*` variables.

### Run locally

Start MongoDB, then run the backend and frontend in separate PowerShell terminals from the repository root:

```powershell
npm --prefix CrewOps\backend run dev
npm --prefix CrewOps\frontend run dev
```

The frontend is at `http://localhost:5173`. The API base URL is `http://localhost:5000/api`; its health endpoint is `http://localhost:5000/api/health`. MongoDB must be reachable for the backend to start. Uptime Kuma is optional for the core application; see the [Uptime Kuma guide](docs/UPTIME_KUMA.md) for integration setup and a safe local demo.

## Testing

Run the backend Jest/Supertest suite, frontend Vitest/Testing Library suite, and frontend production build:

```powershell
npm --prefix CrewOps\backend test
npm --prefix CrewOps\frontend test
npm --prefix CrewOps\frontend run build
```

Coverage includes API validation and authentication, SHA-256 fingerprint normalization, concurrent alert deduplication, incident lifecycle and assignment, comments, metrics, and Uptime Kuma payload/DOWN/UP behavior. Frontend tests cover the Monitoring Integrations setup, copy controls, demo guidance, and persisted-event status.

Database-backed backend suites require `RUN_DB_TESTS=true` and `MONGO_TEST_URI`. The test harness deletes collections in the selected database and refuses database names without `test`; use only a disposable, isolated test database, never development or production. Without these settings, database suites are skipped. The [Uptime Kuma guide](docs/UPTIME_KUMA.md) documents focused test commands and safety requirements.

For manual verification, use the authenticated preset simulator or follow the local Uptime Kuma demo instructions. Confirm persisted DOWN incident and UP recovery evidence in CrewOps; a provider test notification or passing automated tests alone does not establish live webhook delivery. For local debugging, check `MONGO_URI`, backend `PORT`, frontend `VITE_API_BASE_URL`, `CLIENT_ORIGIN`, and backend logs. Do not print or share environment files or credentials.

## Screenshots and Demonstration

### Operations dashboard

![CrewOps operations dashboard showing incident metrics, status and severity breakdowns, and recent operational activity.](docs/screenshots/crewops-dashboard.png)

*The displayed values reflect the state captured in this screenshot; they are not live public-demo or production monitoring results.*

**Public demo pending:** No public CrewOps demo link is documented. The localhost URLs above are local development addresses, not public deployments.

## AI Development Experience — Code0

Code0 was not used for this project because its additional token and time costs were not practical for the work. GitHub Copilot Agent was used for AI-assisted development; its suggestions were reviewed, and relevant tests were run before changes were accepted. No Code0-assisted work is claimed.

## Documentation

- [Uptime Kuma setup, webhook contract, local demo, troubleshooting, and testing](docs/UPTIME_KUMA.md)
- [Application architecture and API reference](CrewOps/README.md)
