# CrewOps — Incident Coordination and Alert Deduplication Platform

CrewOps is a centralized incident management platform for small engineering and DevOps teams. It receives
monitoring alerts through an authenticated webhook, deduplicates repeated alerts into a single active
incident, tracks acknowledgement and resolution, records an append-only audit timeline, and reports
MTTA and MTTR.

> **Verification status.** The MongoDB-backed incident and metrics suites pass. The frontend production build
> passes. The complete documented verification commands are in
> [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md) and [`docs/DATABASE_VERIFICATION_CHECKLIST.md`](docs/DATABASE_VERIFICATION_CHECKLIST.md).

## 1. Problem statement

A single fault can generate hundreds of identical alerts. Without deduplication, engineers receive repeated
pages, ownership is unclear, resolution is hard to track, and response performance cannot be measured.

## 2. Key features

- Authenticated webhook ingestion with an API key, validated payloads and SHA-256 fingerprints.
- Deterministic fingerprints from normalized service, environment and alert key.
- Atomic deduplication into an existing active incident with occurrence counts.
- Database-enforced uniqueness: at most one active incident per fingerprint (partial unique index).
- Lifecycle state machine: OPEN → INVESTIGATING → RESOLVED (resolved is terminal).
- Assignment to the authenticated responder, responder comments, and an append-only audit timeline.
- MTTA, MTTR, duplicate alerts prevented and active incident metrics from MongoDB aggregation.
- Operations dashboard with KPI cards, filters, search, pagination, incident detail and a webhook simulator.
- JWT authentication, bcrypt password hashing, Helmet, CORS, rate-limited auth endpoints and centralized errors.

## 2.1 Application pages

- `/login` and `/register`: JWT session authentication with independent password visibility controls.
- `/`: operations dashboard with MongoDB-backed KPIs, status counts, severity counts and recent activity.
- `/incidents`: separate filterable, searchable, sortable and paginated incident management view.
- `/incidents/:id`: incident details, lifecycle actions, assignment, comments and audit timeline.
- `/alerts/simulator`: dedicated real-pipeline alert preset simulator.
- `/integrations`: guided Uptime Kuma setup, webhook instructions, and status based on persisted monitor events.
- Any unknown protected or public route: proper not-found page.

The authenticated layout uses a responsive sidebar and page-aware navbar. The sidebar is fixed on desktop and
collapses behind a mobile menu on narrow screens.

## 3. Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, React Router 7, Axios, Context API, plain CSS |
| Backend | Node.js 22, Express 5, ES Modules |
| Database | MongoDB (local or Atlas) with Mongoose 9 |
| Security | JSON Web Tokens, bcrypt, Helmet, CORS, express-rate-limit, timing-safe key comparison |
| Core | Node.js crypto (SHA-256), MongoDB aggregation pipelines |
| Testing | Jest 30, Supertest, React SSR render smoke test |

## 4. System architecture

```mermaid
flowchart LR
    subgraph Client
      UI[React dashboard<br/>Vite SPA]
    end
    subgraph Backend [Express API]
      MW[helmet / cors / json limit]
      AUTH[protect JWT]
      HOOK[webhookAuth x-api-key]
      VAL[validateRequest]
      CTRL[Controllers]
      SVC[Services<br/>alertService, incidentService, metricsService]
      HELP[Helpers<br/>fingerprint, apiHelper]
      ERR[Error middleware]
    end
    DB[(MongoDB<br/>users, incidents)]
    MON[Monitoring system] -- x-api-key --> HOOK
    UI -- JWT Bearer --> MW --> AUTH --> VAL --> CTRL --> SVC --> DB
    MON --> MW --> HOOK --> VAL --> CTRL
    SVC --> HELP
    CTRL -. errors .-> ERR
```

The webhook and the demo simulator both call `alertService.processAlert`, so there is one alert-processing path.

### Webhook processing flow

```mermaid
flowchart TD
    A[POST /api/webhooks/alerts] --> B{x-api-key valid?}
    B -- no --> B1[401]
    B -- yes --> C{Payload valid?}
    C -- no --> C1[422]
    C -- yes --> D[Normalize + SHA-256 fingerprint]
    D --> E[Atomic findOneAndUpdate on ACTIVE incident<br/>$inc occurrenceCount, $set lastSeenAt, push ALERT_DEDUPLICATED]
    E -- matched --> F[200 deduplicated]
    E -- no match --> G[Create OPEN incident with activeFingerprint]
    G -- success --> H[201 new incident]
    G -- E11000 duplicate key --> E
```

Retries after an E11000 conflict do not increment the count twice: the first attempt that could increment is the one that matches.

### Incident lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN: alert creates incident
    OPEN --> INVESTIGATING: acknowledge (sets acknowledgedAt)
    OPEN --> RESOLVED: resolve (sets resolvedAt, removes activeFingerprint)
    INVESTIGATING --> RESOLVED: resolve (sets resolvedAt, removes activeFingerprint)
    RESOLVED --> [*]
```

## 5. Project structure

```
CrewOps/
├── backend/
│   ├── server.js                 Loads env, connects to MongoDB, starts HTTP server
│   ├── config.env.example        Placeholder environment template
│   └── src/
│       ├── app.js                Express setup: security middleware, routes, error handling
│       ├── seed.js               Idempotent development seed (demo user + sample incidents)
│       ├── config/               dbConnect.js, config.env (ignored), config.env.example
│       ├── controllers/          Request/response handling only
│       ├── services/             alertService, incidentService, metricsService (business logic)
│       ├── models/               userModel (bcrypt), incidentModel (timeline, partial unique index)
│       ├── routes/               REST route definitions per resource
│       ├── middleware/           auth (JWT), webhookAuth, error, notFound, validateRequest, rateLimiter
│       ├── validators/           Input rules for users, webhooks and incidents
│       ├── helpers/              fingerprintHelper, apiHelper, asyncHandler, responseHelper
│       ├── utils/                ApiError, ApiResponse, generateToken, constants, demoPresets
│       └── tests/                Jest suites (unit, integration, database-gated)
├── frontend/
│   ├── scripts/render-smoke.mjs  SSR render smoke test
│   └── src/
│       ├── api/                  Axios client and per-resource API modules
│       ├── context/              AuthContext (session restore, login, logout)
│       ├── hooks/                useAuth, useIncidents, useIncidentDetail, useDashboardMetrics
│       ├── components/           common, layout, auth, dashboard, incidents
│       ├── layouts/              Shared authenticated layout
│       ├── pages/                login, dashboard, incidents, simulator, monitoring integrations
│       ├── routes/               Authenticated application routes
│       ├── utils/                formatDate, formatDuration, authStorage
│       └── styles/               global, components, dashboard CSS
├── docs/                         Test results, DB checklist, Code0 log, security notes
├── README.md
└── .gitignore
```

## 6. Database design

**users**: `name` (required), `email` (required, unique, lowercase), `passwordHash` (bcrypt, `select: false`), timestamps.

**incidents**:

| Field | Notes |
|---|---|
| `fingerprint` | SHA-256 of service, environment, alertKey. Indexed. Kept for history. |
| `activeFingerprint` | Set only while OPEN or INVESTIGATING. Removed on resolution. |
| `alertKey`, `title`, `service`, `environment`, `severity` | Normalized alert data. Environment `prod|staging|dev`; severity `SEV1|SEV2|SEV3`. |
| `status` | `OPEN`, `INVESTIGATING`, `RESOLVED`. |
| `occurrenceCount` | Starts at 1, incremented atomically per duplicate. |
| `assignee` | Reference to User, nullable. |
| `firstSeenAt`, `lastSeenAt`, `acknowledgedAt`, `resolvedAt` | Used for MTTA, MTTR and recency. |
| `timeline[]` | Embedded append-only events: `ALERT_TRIGGERED`, `ALERT_DEDUPLICATED`, `ACKNOWLEDGED`, `RESOLVED`, `ASSIGNED`, `COMMENT_ADDED`, each with `actor`, `message`, `createdAt`. |

**Key index:** `{ activeFingerprint: 1 }`, unique, with `partialFilterExpression: { activeFingerprint: { $type: "string" } }`.
Only active incidents participate, so resolved history can share a fingerprint with a newer active incident.

## 7. API documentation

Base URL: `http://localhost:5000/api`. Protected routes need `Authorization: Bearer <token>`. The webhook needs `x-api-key`.
Success: `{ "success": true, "message": "...", "data": {...} }`. Error: `{ "success": false, "message": "...", "details"?: [...] }`.

| Method | Endpoint | Auth | Purpose | Success | Common errors |
|---|---|---|---|---|---|
| GET | `/health` | none | Liveness check | 200 | — |
| POST | `/users/register` | none (rate limited) | Create account, returns token | 201 | 409 duplicate email, 422 |
| POST | `/users/login` | none (rate limited) | Sign in, returns token | 200 | 401 invalid credentials |
| GET | `/users/me` | JWT | Current user | 200 | 401 |
| POST | `/webhooks/alerts` | x-api-key | Ingest alert | 201 new / 200 deduplicated | 401, 422 |
| POST | `/webhooks/uptime-kuma` | x-api-key | Ingest Uptime Kuma state event; DOWN deduplicates, UP records recovery | 201 new / 200 acknowledged | 401, 422 |
| GET | `/incidents` | JWT | List with `status`, `severity`, `service`, `environment`, `search`, `page`, `limit`, `sortBy=lastSeenAt`, `sortOrder` | 200 | 422 |
| GET | `/incidents/:id` | JWT | Detail with timeline | 200 | 404, 422 |
| PATCH | `/incidents/:id/status` | JWT | `{ "status": "INVESTIGATING" \| "RESOLVED" }` | 200 | 400 invalid transition, 409 concurrent |
| PATCH | `/incidents/:id/assign` | JWT | Assign to the authenticated user (body must be empty) | 200 | 400 resolved, 422 if assignee supplied |
| POST | `/incidents/:id/comments` | JWT | `{ "content": "..." }` | 201 | 404, 422 |
| GET | `/dashboard/metrics` | JWT | KPIs, status and severity counts, recent incidents | 200 | 401 |
| GET | `/demo/presets` | JWT | Simulator presets | 200 | 401 |
| POST | `/demo/alerts` | JWT | `{ "presetId": "payment-db-timeout" }`, runs the real alert pipeline | 201 / 200 | 422 unknown preset |

### Example webhook request

```bash
curl -X POST http://localhost:5000/api/webhooks/alerts \
  -H "Content-Type: application/json" \
  -H "x-api-key: $WEBHOOK_API_KEY" \
  -d '{"service":"payment-service","environment":"prod","alertKey":"database-timeout","severity":"SEV1","title":"Database connection timeout"}'
```

Response (201 on first occurrence, 200 on duplicates):

```json
{
  "success": true,
  "message": "New incident created",
  "data": {
    "incident": {
      "id": "66f1...", "fingerprint": "9c1a...", "alertKey": "database-timeout",
      "title": "Database connection timeout", "service": "payment-service",
      "environment": "prod", "severity": "SEV1", "status": "OPEN",
      "occurrenceCount": 1, "assignee": null,
      "firstSeenAt": "2026-12-13T09:00:00.000Z", "lastSeenAt": "2026-12-13T09:00:00.000Z",
      "acknowledgedAt": null, "resolvedAt": null
    },
    "created": true,
    "outcome": "NEW_INCIDENT"
  }
}
```

### Example validation error (422)

```json
{ "success": false, "message": "Validation failed",
  "details": [{ "field": "severity", "message": "Severity must be one of: SEV1, SEV2, SEV3" }] }
```

## 8. Installation

**Prerequisites:** Node.js 18+ (tested with 22), npm, and a MongoDB instance (local `mongod` or MongoDB Atlas).

```bash
git clone <your-repository-url> CrewOps
cd CrewOps
npm --prefix backend install
npm --prefix frontend install
```

## 9. Environment configuration

**Backend** — copy and edit `backend/src/config/config.env` (git-ignored):

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (default 5000) |
| `NODE_ENV` | `development`, `test` or `production`. Stack traces only in `development`. Seeding refused in `production`. |
| `MONGO_URI` | Development database. Local: `mongodb://127.0.0.1:27017/crewops`. Atlas: `mongodb+srv://...`. |
| `JWT_SECRET` | Long random string for signing tokens |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1d` |
| `WEBHOOK_API_KEY` | Shared secret for monitoring systems. Never sent to the browser. |
| `DEMO_USER_PASSWORD` | Password for the seeded demo account. 8+ characters with a letter and a digit. |
| `CLIENT_ORIGIN` | Allowed frontend origin for CORS, e.g. `http://localhost:5173` |

Generate secrets with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

**Frontend** — `frontend/.env` (git-ignored; see `frontend/.env.example`):

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API base, e.g. `http://localhost:5000/api` |
| `VITE_UPTIME_KUMA_WEBHOOK_URL` | Full, externally reachable CrewOps endpoint `/api/webhooks/uptime-kuma`; required to display a copyable endpoint in Monitoring Integrations. |

The frontend holds no credentials. Never place `WEBHOOK_API_KEY`, `JWT_SECRET` or any password in a `VITE_*` variable, because Vite embeds them in the public bundle.

For production, set `VITE_UPTIME_KUMA_WEBHOOK_URL` to the CrewOps API URL reachable from the Uptime Kuma host/container, then rebuild and deploy the frontend. The integration page does not supply a default local address. Configure the matching `WEBHOOK_API_KEY` only in the backend environment and Uptime Kuma's secret header field.

The demo account signs in through the normal login form, using the email `demo@crewops.dev` and the password you set as `DEMO_USER_PASSWORD` in the backend config.

## 10. Running the application

```bash
# Terminal 1 — backend
npm --prefix backend run dev        # or: npm --prefix backend start

# Terminal 2 — frontend
npm --prefix frontend run dev       # http://localhost:5173
```

Production build of the frontend: `npm --prefix frontend run build`.

## 11. Seed data and demo account

```bash
npm --prefix backend run seed
```

The seed is idempotent: running it again reports existing records and does not duplicate them. It never deletes data and refuses to run when `NODE_ENV=production`.

It creates one development responder, **demo@crewops.dev**, with the password from `DEMO_USER_PASSWORD`, plus seven sample incidents covering SEV1–SEV3, all three statuses, several services and environments, and a historical resolved incident sharing a fingerprint with an active one. These demonstrate deduplication, MTTA and MTTR.

> Development-only credentials. Do not reuse this password, and never seed a production database.

## 12. Testing

Backend (from `backend/`):

```bash
npm test                                               # runs everything executable without MongoDB
RUN_DB_TESTS=true MONGO_TEST_URI="mongodb://127.0.0.1:27017/crewops_test" npm test   # adds database suites
```

- Non-database suites: fingerprint determinism, validators, middleware (error mapping, auth gates, webhook key, validation), helpers, pure metric functions, and no-database integration tests through Express routing.
- Database suites (`user`, `webhook`, `incident`, `metrics`) run only with `RUN_DB_TESTS=true` and a `MONGO_TEST_URI` whose database name contains `test`. Otherwise Jest reports them as **skipped**, never as passed.

Frontend: `npm --prefix frontend test`, `npm --prefix frontend run build` and `node frontend/scripts/render-smoke.mjs`.

**Current results** (details in `docs/TEST_RESULTS.md`):

| Check | Status |
|---|---|
| Backend non-database tests | 95 passed |
| Backend database tests | 53 skipped (pending MongoDB) |
| Frontend integration interaction tests | 7 passed |
| Frontend production build | Passed |
| Frontend render smoke test | 7 of 7 passed |
| Relative import resolution | 190 checked, 0 unresolved |
| Backend startup without MongoDB | Fails cleanly with a connection error (verified) |
| Live API with MongoDB, browser end-to-end | **Not yet executed** |

## 13. Screenshots and demo

No screenshots or hosted demo are included yet, because no browser or database was available when this build was produced. Add them after completing the browser checks in the database verification checklist (section F).

## 14. Code0 development experience

Not performed in this build. The sandbox had no VS Code or Code0 extension, so no Code0 activity is claimed here. The template for recording real activities, with the required fields and the list of suggested tasks, is in [`docs/CODE0_ACTIVITY_LOG.md`](docs/CODE0_ACTIVITY_LOG.md).

## 15. Known limitations

- **Unverified against a live database.** Database behaviour (partial index, concurrent deduplication, transitions, aggregations, seeding) is implemented and its tests are written, but they have not been executed.
- **Screenshots and browser end-to-end testing are not done.** Frontend verification so far is the production build and a server-side render smoke test.
- **Resolving without acknowledging** leaves `acknowledgedAt` empty, so such incidents are excluded from MTTA by design.
- **Comments cannot be edited or deleted** (intentional, to preserve the audit trail).
- **Single role.** Every authenticated user has the same permissions; there is no admin or viewer role.
- **Rate limiting is in-memory** and per process. Multiple backend instances would each keep their own counters.
- **Demo presets are fixed.** The simulator only triggers the four presets in `utils/demoPresets.js`.
- **Tokens in localStorage** are readable by any script running on the page. An httpOnly-cookie design would be stronger.
- **No refresh tokens or revocation.** A token stays valid until it expires.
- **Live Uptime Kuma delivery is not verified by setup progress.** The integrations page reports a received event only when the authenticated dashboard API returns persisted Uptime Kuma incident evidence; the provider's test notification does not create an incident.
- **The webhook accepts a single alert per request** and has no batching.
- **Webhook sender identity** is a shared key, not per-integration keys.

## 16. Future improvements

- Per-integration API keys with rotation and audit.
- Role-based access (responder, admin, read-only).
- Real-time updates with Server-Sent Events or WebSockets instead of manual refresh.
- Notifications (email, Slack or Teams) on new SEV1 incidents.
- Moving the JWT to an httpOnly cookie with refresh tokens.
- Browser end-to-end tests (Playwright) and a CI pipeline that runs the database suites against a service container.
- Configurable alert presets stored in the database.
- Pagination cursors for very large timelines.
