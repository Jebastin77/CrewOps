# CrewOps
CrewOps is an incident management platform for engineering teams. It ingests authenticated monitoring alerts, groups repeated alerts into active incidents, tracks response and recovery, and provides an operational dashboard.

## Features

- Authenticated alert ingestion with deterministic deduplication.
- Incident ownership, lifecycle management, comments, and an audit timeline.
- Dashboard metrics including MTTA and MTTR.
- Uptime Kuma integration for DOWN alerts and UP recovery evidence.

## Technology

- **Frontend:** React, Vite
- **Backend:** Node.js, Express
- **Database:** MongoDB with Mongoose
- **Authentication:** JWT for users; API key for monitoring webhooks

## Quick start
Prerequisites: Node.js 18 or later, npm, and a MongoDB instance.

From the repository root, install dependencies:

```
npm --prefix CrewOps\backend install
npm --prefix CrewOps\frontend install
```
Copy and configure `CrewOps\backend\src\config\config.env.example` as `config.env`, and copy `CrewOps\frontend\.env.example` to `.env` inside the frontend directory.

Set the backend database URI, JWT secret, and `WEBHOOK_API_KEY`; configure the frontend API URL as needed. Never put backend secrets in frontend `VITE_*` variables.

Run the backend and frontend in separate terminals:

```
npm --prefix CrewOps\backend run dev
npm --prefix CrewOps\frontend run dev
```

## Testing

```
npm --prefix CrewOps\backend test
npm --prefix CrewOps\frontend test
npm --prefix CrewOps\frontend run build
```
Database-backed backend tests require a disposable test database; see the Uptime Kuma guide for its safety requirements and focused commands.

## Documentation

- [Uptime Kuma setup, webhook contract, local demo, troubleshooting, and testing](docs/UPTIME_KUMA.md)
- [Application architecture and API reference](CrewOps/README.md)
