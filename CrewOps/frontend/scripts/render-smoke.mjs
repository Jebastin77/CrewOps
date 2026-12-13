// Server-side render smoke test. Loads real page components through Vite's SSR
// module loader and renders them with a stub auth context. No browser, no network.
// It catches runtime render errors and missing imports. It does NOT verify
// interaction, API integration or visual layout.
import { createServer } from "vite";
import React from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });

let failures = 0;
const check = async (label, modulePath, exportName, props = {}, authValue = {}) => {
  try {
    const mod = await server.ssrLoadModule(modulePath);
    const Component = mod[exportName];
    const { AuthContext } = await server.ssrLoadModule("/src/context/AuthContext.jsx");
    const value = {
      user: null, loading: false, isAuthenticated: false,
      login: async () => {}, register: async () => {}, logout: () => {},
      ...authValue,
    };
    const html = renderToString(
      React.createElement(MemoryRouter, { initialEntries: ["/"] },
        React.createElement(AuthContext.Provider, { value },
          React.createElement(Component, props)))
    );
    console.log(`PASS render ${label} (${html.length} chars)`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL render ${label}: ${err.message.split("\n")[0]}`);
  }
};

const authUser = { user: { id: "1", name: "Demo", email: "d@x.io" }, isAuthenticated: true };

await check("LoginPage", "/src/pages/LoginPage.jsx", "default");
await check("RegisterPage", "/src/pages/RegisterPage.jsx", "default");
await check("NotFoundPage", "/src/pages/NotFoundPage.jsx", "default");
await check("DashboardPage (authenticated, initial loading state)", "/src/pages/DashboardPage.jsx", "default", {}, authUser);
await check("IncidentFilters", "/src/components/incidents/IncidentFilters.jsx", "default", { values: { status: "", severity: "", environment: "", service: "", search: "" }, onChange() {}, onClear() {} });
await check("IncidentTimeline (empty)", "/src/components/incidents/IncidentTimeline.jsx", "default", { timeline: [] });
await check("MetricsBar (null duration safe)", "/src/components/dashboard/MetricsBar.jsx", "default", {
  metrics: { activeIncidents: 0, duplicateAlertsPrevented: 0, mttaMinutes: null, mttaSampleSize: 0, mttrMinutes: null, mttrSampleSize: 0, byStatus: { OPEN: 0, INVESTIGATING: 0, RESOLVED: 0 } },
  loading: false, error: null,
});

await server.close();
if (failures > 0) {
  console.log(`${failures} render check(s) failed`);
  process.exit(1);
}
console.log("All render smoke checks passed");
