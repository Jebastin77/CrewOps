import { createMonitoredAppServer } from "./app.js";

const port = Number(process.env.PORT || 3002);
const host = process.env.HOST || "0.0.0.0";
const server = createMonitoredAppServer();

server.listen(port, host, () => {
  console.log(`[monitored-demo] Listening on http://${host}:${port}`);
});
