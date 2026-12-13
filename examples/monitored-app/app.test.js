import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createMonitoredAppServer } from "./app.js";

describe("monitored demo application", () => {
  let server;
  let baseUrl;

  before(async () => {
    server = createMonitoredAppServer();
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("reports healthy with HTTP 200 initially", async () => {
    const response = await fetch(`${baseUrl}/health`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "healthy" });
  });

  it("changes health to HTTP 503 after failure simulation and restores HTTP 200", async () => {
    const failure = await fetch(`${baseUrl}/simulate-failure`, { method: "POST" });
    assert.equal(failure.status, 200);

    const unhealthy = await fetch(`${baseUrl}/health`);
    assert.equal(unhealthy.status, 503);
    assert.deepEqual(await unhealthy.json(), { status: "unhealthy" });

    const restore = await fetch(`${baseUrl}/restore`, { method: "POST" });
    assert.equal(restore.status, 200);

    const healthy = await fetch(`${baseUrl}/health`);
    assert.equal(healthy.status, 200);
    assert.deepEqual(await healthy.json(), { status: "healthy" });
  });
});
