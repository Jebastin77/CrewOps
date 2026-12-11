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

PulseOps is a focused prototype demonstrating webhook ingestion, alert deduplication, incident lifecycle enforcement, activity tracking, and response-time analytics. It is not intended to replace enterprise incident-management platforms.

The emphasis is on implementing these workflows with maintainable code, reliable database operations, meaningful validation, and testable backend logic.
