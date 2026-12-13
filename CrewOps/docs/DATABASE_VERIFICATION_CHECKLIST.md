# Database Verification Checklist

Complete these steps once a MongoDB instance is available. Nothing in this list has been executed yet.
Tick a box only after you have run the step and observed the expected result.

## A. Prerequisites

- [ ] MongoDB reachable. Either a local `mongod` (`mongodb://127.0.0.1:27017`) or an Atlas cluster (`mongodb+srv://...`).
- [ ] Use a **separate test database** whose name contains `test` (for example `crewops_test`). The
      test harness refuses to run against any database whose name does not contain "test".
- [ ] `backend/src/config/config.env` exists with real values (never committed).
- [ ] Node dependencies installed: `cd backend && npm install`.

## B. Automated database test suites

Run from `backend/`:

```bash
RUN_DB_TESTS=true MONGO_TEST_URI="mongodb://127.0.0.1:27017/crewops_test" npm test
```

Atlas example: `MONGO_TEST_URI="mongodb+srv://<user>:<pass>@<cluster>/crewops_test?retryWrites=true&w=majority"`

- [ ] user.test.js: 8 tests pass (registration, hashing storage, duplicate 409, login, uniform 401, /me, expired token, deleted user).
- [ ] webhook.test.js: 8 tests pass (create 201, dedupe 200, lastSeenAt update, case-insensitive dedupe, resolved not reopened, **10 concurrent identical webhooks produce 1 active incident with occurrenceCount 10**, demo simulator auth, demo preset restriction).
- [ ] incident.test.js: lifecycle, repeated acknowledgement, terminal RESOLVED, **concurrent RESOLVED: exactly one succeeds**, E11000 on duplicate active fingerprint, resolved duplicates allowed, assign, comments, chronological timeline, list filters, search, pagination, regex-safe search.
- [ ] metrics.test.js: empty dataset returns null (not NaN), and MTTA=20, MTTR=40, duplicates=7, activeIncidents=3 match hand-calculated fixtures.

Record the actual `Tests:` summary line here: ______________________

## C. Index verification (MongoDB shell or Compass)

- [ ] `db.incidents.getIndexes()` shows `uniq_active_fingerprint` with `unique: true` and a `partialFilterExpression` on `activeFingerprint` `$type: "string"`.
- [ ] After resolving an incident, `activeFingerprint` is absent from that document (not null).
- [ ] Index creation completed (on a fresh database, the model `init()` builds it; check for build errors in the log).

## D. Seed data

- [ ] `DEMO_USER_PASSWORD` in config.env meets the policy (8+ chars, a letter and a digit).
- [ ] Run `cd backend && npm run seed` against the **development** database (`MONGO_URI`).
- [ ] Output reports the demo user created (first run) and incidents created (7 on first run).
- [ ] Run the seed a second time: the user is reported as existing and all incidents as skipped (idempotent).
- [ ] Seed refuses to run when `NODE_ENV=production` (confirm the error message).

## E. Manual API checks (or Postman)

For each, replace `$TOKEN` with the `token` from `POST /api/users/login`, and `$KEY` with `WEBHOOK_API_KEY`.

- [ ] `POST /api/webhooks/alerts` with the spec payload: 201 first time, 200 on repeat, same `incident.id`, `occurrenceCount` increments.
- [ ] `PATCH /api/incidents/:id/status` `{"status":"INVESTIGATING"}`: 200, `acknowledgedAt` set, `ACKNOWLEDGED` event with your user as actor.
- [ ] Repeat the same PATCH: 400 and the timeline length is unchanged.
- [ ] `PATCH /api/incidents/:id/status` `{"status":"RESOLVED"}`: 200, `resolvedAt` set, `activeFingerprint` removed.
- [ ] Send the same webhook again: 201 with a NEW incident id; the old resolved incident stays RESOLVED.
- [ ] `PATCH /api/incidents/:id/status` `{"status":"INVESTIGATING"}` on a resolved incident: 400.
- [ ] `PATCH /api/incidents/:id/assign` with body `{"assignee":"<other id>"}`: 422.
- [ ] `PATCH /api/incidents/:id/assign` with `{}`: 200, assignee is you.
- [ ] `POST /api/incidents/:id/comments` `{"content":"..."}`: 201, `COMMENT_ADDED` appended.
- [ ] `GET /api/dashboard/metrics`: all numbers come from the database; `mttaMinutes` is `null` when there are no acknowledged incidents.
- [ ] `GET /api/incidents?status=OPEN&severity=SEV1&page=1&limit=5`: filtered and paginated.
- [ ] Without `Authorization`: 401 on every protected route.
- [ ] Without `x-api-key` on the webhook: 401.

## F. Frontend end-to-end (browser)

- [ ] Start backend and frontend; open http://localhost:5173.
- [ ] Register a new account; confirm redirect to the dashboard.
- [ ] Log out; log in with the same account; confirm the session persists after a page refresh.
- [ ] Demo account signs in through the normal login form (email `demo@crewops.dev`, password from backend `DEMO_USER_PASSWORD`). Confirm no password appears in the built bundle: `grep -r "DEMO_USER_PASSWORD\|VITE_DEMO" frontend/dist` returns nothing.
- [ ] Dashboard KPI cards show real values that match `GET /api/dashboard/metrics`.
- [ ] Status, severity, environment, service and search filters change the table; pagination works.
- [ ] Simulator: trigger the same preset twice; the second result says "Deduplicated" and the count increases.
- [ ] Incident detail: acknowledge, resolve, assign to me and post a comment; the timeline updates without a reload.
- [ ] Expired or invalid token: the app returns to the login page.
- [ ] Responsive: check widths around 1280, 900 and 375 pixels.

## G. Sign-off

Date: ____________  Tester: ____________  MongoDB version / host: ____________
