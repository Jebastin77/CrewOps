// Preset monitoring alerts for the webhook simulator. The backend builds the
// payload from these presets, so the frontend can only choose a preset id.
// Keys match the seed data so simulated alerts deduplicate against seeded incidents.
export const DEMO_PRESETS = Object.freeze([
  {
    id: "payment-db-timeout",
    label: "Payment DB connection timeout",
    service: "payment-service",
    environment: "prod",
    alertKey: "database-timeout",
    severity: "SEV1",
    title: "Database connection timeout",
  },
  {
    id: "auth-login-latency",
    label: "Auth login latency high",
    service: "auth-service",
    environment: "prod",
    alertKey: "login-latency-high",
    severity: "SEV2",
    title: "Login p95 latency above 2s",
  },
  {
    id: "search-index-lag",
    label: "Search index lag",
    service: "search-service",
    environment: "staging",
    alertKey: "index-lag",
    severity: "SEV3",
    title: "Search index is 15 minutes behind",
  },
  {
    id: "checkout-5xx",
    label: "Checkout 5xx spike",
    service: "checkout-api",
    environment: "prod",
    alertKey: "http-5xx-spike",
    severity: "SEV1",
    title: "HTTP 5xx rate above 5%",
  },
]);

export const findDemoPreset = (id) => DEMO_PRESETS.find((preset) => preset.id === id) || null;
