import { createServer } from "node:http";

const sendJson = (response, statusCode, body) => {
  response.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
};

export const createMonitoredAppServer = () => {
  let healthy = true;

  return createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");

    if (request.method === "GET" && pathname === "/health") {
      const state = healthy ? "healthy" : "unhealthy";
      return sendJson(response, healthy ? 200 : 503, { status: state });
    }

    if (request.method === "POST" && pathname === "/simulate-failure") {
      healthy = false;
      return sendJson(response, 200, { status: "unhealthy" });
    }

    if (request.method === "POST" && pathname === "/restore") {
      healthy = true;
      return sendJson(response, 200, { status: "healthy" });
    }

    return sendJson(response, 404, { error: "Not found" });
  });
};
