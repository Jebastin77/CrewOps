import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "config/config.env") });

const { dbConnect, dbDisconnect } = await import("./config/dbConnect.js");
const { default: User } = await import("./models/userModel.js");
const { default: Incident } = await import("./models/incidentModel.js");
const { generateFingerprint } = await import("./helpers/fingerprintHelper.js");
const { isValidPassword } = await import("./validators/userValidator.js");
const { TIMELINE_EVENT, INCIDENT_STATUS } = await import("./utils/constants.js");

// Fixed base time keeps seeding deterministic and idempotent across runs.
const BASE = Date.parse("2026-12-01T08:00:00Z");
const at = (minutes) => new Date(BASE + minutes * 60_000);

export const DEMO_USER = Object.freeze({
  name: "Demo Responder",
  email: "demo@crewops.dev",
});

// Sample incidents. Some demonstrate deduplication, MTTA, MTTR and historical
// resolved duplicates alongside a new active incident with the same fingerprint.
const sampleIncidents = (demoUserId) => [
  {
    alertKey: "database-timeout", service: "payment-service", environment: "prod",
    severity: "SEV1", title: "Database connection timeout",
    status: INCIDENT_STATUS.INVESTIGATING, occurrenceCount: 14,
    firstSeenAt: at(0), lastSeenAt: at(95), acknowledgedAt: at(4), assignee: demoUserId,
    timeline: [
      { type: TIMELINE_EVENT.ALERT_TRIGGERED, message: "Alert triggered: Database connection timeout", at: 0 },
      { type: TIMELINE_EVENT.ACKNOWLEDGED, message: "Incident acknowledged and under investigation", at: 4, actor: demoUserId },
      { type: TIMELINE_EVENT.ASSIGNED, message: `Assigned to ${DEMO_USER.name}`, at: 4, actor: demoUserId },
      { type: TIMELINE_EVENT.COMMENT_ADDED, message: "Connection pool exhausted on primary replica. Checking slow queries.", at: 20, actor: demoUserId },
      { type: TIMELINE_EVENT.ALERT_DEDUPLICATED, message: "Duplicate alert grouped into this active incident", at: 95 },
    ],
  },
  {
    alertKey: "login-latency-high", service: "auth-service", environment: "prod",
    severity: "SEV2", title: "Login p95 latency above 2s",
    status: INCIDENT_STATUS.OPEN, occurrenceCount: 5,
    firstSeenAt: at(30), lastSeenAt: at(72),
    timeline: [
      { type: TIMELINE_EVENT.ALERT_TRIGGERED, message: "Alert triggered: Login p95 latency above 2s", at: 30 },
      { type: TIMELINE_EVENT.ALERT_DEDUPLICATED, message: "Duplicate alert grouped into this active incident", at: 72 },
    ],
  },
  {
    alertKey: "index-lag", service: "search-service", environment: "staging",
    severity: "SEV3", title: "Search index is 15 minutes behind",
    status: INCIDENT_STATUS.RESOLVED, occurrenceCount: 3,
    firstSeenAt: at(10), lastSeenAt: at(40), acknowledgedAt: at(20), resolvedAt: at(55), assignee: demoUserId,
    timeline: [
      { type: TIMELINE_EVENT.ALERT_TRIGGERED, message: "Alert triggered: Search index is 15 minutes behind", at: 10 },
      { type: TIMELINE_EVENT.ACKNOWLEDGED, message: "Incident acknowledged and under investigation", at: 20, actor: demoUserId },
      { type: TIMELINE_EVENT.RESOLVED, message: "Incident resolved", at: 55, actor: demoUserId },
    ],
  },
  {
    alertKey: "http-5xx-spike", service: "checkout-api", environment: "prod",
    severity: "SEV1", title: "HTTP 5xx rate above 5%",
    status: INCIDENT_STATUS.RESOLVED, occurrenceCount: 22,
    firstSeenAt: at(120), lastSeenAt: at(160), acknowledgedAt: at(123), resolvedAt: at(160), assignee: demoUserId,
    timeline: [
      { type: TIMELINE_EVENT.ALERT_TRIGGERED, message: "Alert triggered: HTTP 5xx rate above 5%", at: 120 },
      { type: TIMELINE_EVENT.ACKNOWLEDGED, message: "Incident acknowledged and under investigation", at: 123, actor: demoUserId },
      { type: TIMELINE_EVENT.RESOLVED, message: "Incident resolved", at: 160, actor: demoUserId },
    ],
  },
  {
    alertKey: "queue-backlog", service: "notifications", environment: "dev",
    severity: "SEV3", title: "Notification queue backlog",
    status: INCIDENT_STATUS.RESOLVED, occurrenceCount: 2,
    firstSeenAt: at(200), lastSeenAt: at(205), acknowledgedAt: at(225), resolvedAt: at(290), assignee: demoUserId,
    timeline: [
      { type: TIMELINE_EVENT.ALERT_TRIGGERED, message: "Alert triggered: Notification queue backlog", at: 200 },
      { type: TIMELINE_EVENT.ACKNOWLEDGED, message: "Incident acknowledged and under investigation", at: 225, actor: demoUserId },
      { type: TIMELINE_EVENT.RESOLVED, message: "Incident resolved", at: 290, actor: demoUserId },
    ],
  },
  {
    // Historical resolved incident with the same fingerprint as the active payment incident.
    alertKey: "database-timeout", service: "payment-service", environment: "prod",
    severity: "SEV1", title: "Database connection timeout (earlier outage)",
    status: INCIDENT_STATUS.RESOLVED, occurrenceCount: 6,
    firstSeenAt: at(-600), lastSeenAt: at(-540), acknowledgedAt: at(-595), resolvedAt: at(-530), assignee: demoUserId,
    timeline: [
      { type: TIMELINE_EVENT.ALERT_TRIGGERED, message: "Alert triggered: Database connection timeout (earlier outage)", at: -600 },
      { type: TIMELINE_EVENT.ACKNOWLEDGED, message: "Incident acknowledged and under investigation", at: -595, actor: demoUserId },
      { type: TIMELINE_EVENT.RESOLVED, message: "Incident resolved", at: -530, actor: demoUserId },
    ],
  },
  {
    alertKey: "disk-usage-high", service: "inventory", environment: "prod",
    severity: "SEV2", title: "Disk usage above 90% on inventory-db-2",
    status: INCIDENT_STATUS.OPEN, occurrenceCount: 1,
    firstSeenAt: at(260), lastSeenAt: at(260),
    timeline: [
      { type: TIMELINE_EVENT.ALERT_TRIGGERED, message: "Alert triggered: Disk usage above 90% on inventory-db-2", at: 260 },
    ],
  },
];

const seedDemoUser = async (password) => {
  let user = await User.findOne({ email: DEMO_USER.email });
  if (user) {
    console.log(`[seed] Demo user exists: ${DEMO_USER.email}`);
    return user;
  }
  user = await User.createWithPassword({ ...DEMO_USER, password });
  console.log(`[seed] Created demo user: ${DEMO_USER.email}`);
  return user;
};

const seedIncidents = async (demoUserId) => {
  let created = 0;
  let skipped = 0;
  for (const sample of sampleIncidents(demoUserId)) {
    const fingerprint = generateFingerprint(sample);
    const exists = await Incident.exists({ fingerprint, title: sample.title, firstSeenAt: sample.firstSeenAt });
    if (exists) {
      skipped += 1;
      continue;
    }
    const isActive = sample.status !== INCIDENT_STATUS.RESOLVED;
    if (isActive) {
      const activeConflict = await Incident.exists({ activeFingerprint: fingerprint });
      if (activeConflict) {
        console.log(`[seed] Skipped "${sample.title}": an active incident already exists for this fingerprint`);
        skipped += 1;
        continue;
      }
    }
    const { timeline, ...rest } = sample;
    await Incident.create({
      ...rest,
      fingerprint,
      ...(isActive ? { activeFingerprint: fingerprint } : {}),
      timeline: sample.timeline.map(({ at: offset, ...entry }) => ({
        ...entry,
        actor: entry.actor ?? null,
        createdAt: at(offset),
      })),
    });
    created += 1;
  }
  console.log(`[seed] Incidents created: ${created}, skipped (already present): ${skipped}`);
};

const run = async () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data when NODE_ENV=production");
  }
  const password = process.env.DEMO_USER_PASSWORD;
  if (!password || !isValidPassword(password)) {
    throw new Error("DEMO_USER_PASSWORD is missing or does not meet the password policy");
  }
  await dbConnect();
  try {
    const demoUser = await seedDemoUser(password);
    await seedIncidents(demoUser._id);
    console.log("[seed] Done. Development-only demo credentials are documented in README.md.");
  } finally {
    await dbDisconnect();
  }
};

run().catch((err) => {
  console.error("[seed] Failed:", err.message);
  process.exit(1);
});
