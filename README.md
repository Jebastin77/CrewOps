# CrewOps

CrewOps is a lightweight incident management and alert deduplication platform for small engineering teams. It helps teams record production incidents, assign ownership, follow response progress, and avoid creating duplicate incidents from repeated webhook alerts.

## Features

- Create, view, edit, and delete incidents with title, description, severity, status, assignee, and timestamps.
- Move incidents through **Open → Acknowledged → Investigating → Resolved**. Invalid lifecycle transitions are rejected and each change appears in the timeline.
- Receive webhook alerts at `POST /api/alerts`. Alerts with the same source and fingerprint update an active incident's occurrence count and last-seen time. A new incident is created after the previous one is resolved.
- Dashboard metrics for total, active, critical, and resolved incidents; MTTA, MTTR, recent activity, and severity distribution.
- Search by title, filter by severity, status, or assignee, and sort by newest or severity.
- Responsive React dashboard with loading, empty, and error states.

## Technology and architecture

- **Client:** React, Vite, plain CSS.
- **Server:** Node.js, Express, Mongoose.
- **Database:** MongoDB.
- `client/src/` contains the dashboard, reusable incident dialogs, and API service.
- `server/src/` separates routes, controllers, business services, models, and error middleware.
- `server/test/` contains focused API workflow tests using an isolated in-memory model.

## Requirements

- Node.js 20.19 or later.
- npm 10 or later.
- MongoDB locally or a MongoDB connection URI.

## Installation and setup

From the repository root, install the workspace dependencies:

```sh
npm install
```

Copy `server/.env.example` to `server/.env`, then set the MongoDB URI if needed:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/crewops
```

Do not commit `server/.env`. The API exits with a clear message if its MongoDB URI is missing or the database connection fails.

### Windows CMD setup

In the repository directory:

```cmd
npm install
copy server\.env.example server\.env
```

Open two CMD windows in the repository directory. Run the server in the first:

```cmd
npm run dev --workspace server
```

Run the frontend in the second:

```cmd
npm run dev --workspace client
```

Vite prints the local frontend URL (normally `http://localhost:5173`) and proxies `/api` requests to the server on port 5000.

### Other run commands

```sh
npm run dev --workspace server
npm run dev --workspace client
```

For production, build the client with `npm run build`; start the API with `npm run start --workspace server`. Configure the frontend hosting or reverse proxy to route `/api` to the server.

## API

All responses use `{ "success": true, "data": ... }` on success and `{ "success": false, "error": { "message": ... } }` on failure. JSON request bodies are limited to 100 KB.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check API availability |
| `GET` | `/api/dashboard` | Dashboard counts, MTTA/MTTR, severity distribution, recent incidents |
| `GET` | `/api/incidents` | List incidents; optional `q`, `severity`, `status`, `assignee`, and `sort=severity` query parameters |
| `POST` | `/api/incidents` | Create an incident (`title` required; `description`, `severity`, `assignee` optional) |
| `GET` | `/api/incidents/:id` | Get one incident with its timeline |
| `PATCH` | `/api/incidents/:id` | Update title, description, severity, assignee, or make the next lifecycle status transition |
| `DELETE` | `/api/incidents/:id` | Delete an incident |
| `POST` | `/api/alerts` | Ingest and deduplicate a webhook alert |

Example alert request:

```json
{
  "source": "payment-service",
  "fingerprint": "gateway-timeout",
  "title": "Payment gateway timeout",
  "description": "Elevated timeout rate in the primary region",
  "severity": "High"
}
```

`source`, `fingerprint`, and `title` are required. The endpoint returns `201` for a new incident and `200` when the alert updates an existing active incident. Supported severities are `Low`, `Medium`, `High`, and `Critical`; supported statuses are `Open`, `Acknowledged`, `Investigating`, and `Resolved`.

## Testing and quality checks

```sh
npm test
npm run lint
npm run build
```

The API tests cover incident creation and lifecycle history, lifecycle validation, alert deduplication and post-resolution re-alerting, filtering, updates, deletion, and validation errors. They run without a separate MongoDB service; configure a real MongoDB URI to run the application against persistent data.

## Limitations and future improvements

- Authentication and per-team authorization are not included; deploy only in a trusted environment.
- There is no pagination or retention policy yet, so the app is intended for small teams.
- MTTA and MTTR are simple averages in minutes; future work could add date-range filters, percentiles, and escalation policies.
- Webhook authentication, configurable alert-source mapping, notification integrations, and audit history could be added as teams' needs grow.
