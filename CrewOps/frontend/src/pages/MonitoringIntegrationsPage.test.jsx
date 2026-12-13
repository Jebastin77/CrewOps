import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchDashboardMetrics } from "../api/dashboardApi.js";
import MonitoringIntegrationsPage from "./MonitoringIntegrationsPage.jsx";

vi.mock("../api/dashboardApi.js", () => ({
  fetchDashboardMetrics: vi.fn(),
}));

describe("MonitoringIntegrationsPage", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_UPTIME_KUMA_WEBHOOK_URL", "https://api.example.com/api/webhooks/uptime-kuma");
    fetchDashboardMetrics.mockResolvedValue({ recentMonitoringIncidents: [] });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("provides three accessible tabs with keyboard navigation", async () => {
    render(<MonitoringIntegrationsPage />);

    const setupTab = screen.getByRole("tab", { name: "Setup Steps" });
    const demoTab = screen.getByRole("tab", { name: "Test & Demo" });
    const troubleshootingTab = screen.getByRole("tab", { name: "Troubleshooting" });
    expect(await screen.findByText("Not yet verified")).toBeInTheDocument();
    expect(setupTab).toHaveAttribute("aria-selected", "true");
    expect(document.getElementById("integration-panel-setup")).toBeVisible();
    expect(document.getElementById("integration-panel-demo")).not.toBeVisible();

    fireEvent.keyDown(setupTab, { key: "ArrowRight" });
    expect(demoTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(demoTab);

    fireEvent.keyDown(demoTab, { key: "End" });
    expect(troubleshootingTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(troubleshootingTab);

    fireEvent.keyDown(troubleshootingTab, { key: "Home" });
    expect(setupTab).toHaveAttribute("aria-selected", "true");
  });

  it("shows compact setup steps, example values, and safe local links", async () => {
    render(<MonitoringIntegrationsPage />);
    await screen.findByText("Not yet verified");

    const dashboardLink = screen.getByRole("link", { name: /Open Uptime Kuma/ });
    expect(dashboardLink).toHaveAttribute("href", "http://localhost:3001/dashboard");
    expect(dashboardLink).toHaveAttribute("target", "_blank");
    expect(dashboardLink).toHaveAttribute("rel", "noopener noreferrer");
    const deploymentNote = document.querySelector(".local-instance-note").textContent;
    expect(deploymentNote).toMatch(/localhost.*same machine/i);
    expect(deploymentNote).toMatch(/public Uptime Kuma URL.*publicly reachable CrewOps backend URL/i);

    fireEvent.click(screen.getByText("Create an HTTP(s) monitor"));
    const setupPanel = document.querySelector(".setup-panel");
    expect(setupPanel).toHaveTextContent("CrewOps Production Website");
    expect(setupPanel).toHaveTextContent("https://pdf-watermark-scroll-studio.vercel.app/");
    expect(setupPanel).toHaveTextContent("60 seconds");
    expect(screen.getByText(/Keep this monitor read-only/)).toBeInTheDocument();

    fireEvent.click(screen.getByText("Configure the webhook notification"));
    const notificationsLink = screen.getByRole("link", { name: "local Notifications page" });
    expect(notificationsLink).toHaveAttribute("href", "http://localhost:3001/notifications");
    expect(notificationsLink).toHaveAttribute("target", "_blank");
    expect(notificationsLink).toHaveAttribute("rel", "noopener noreferrer");
    const requestSettings = document.querySelector(".webhook-request-settings");
    expect(requestSettings).toHaveTextContent("POST");
    expect(requestSettings).toHaveTextContent("application/json");
    expect(screen.getByText(/standard Uptime Kuma JSON webhook body/i)).toBeInTheDocument();
    expect(screen.getAllByText(/WEBHOOK_API_KEY/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText("Attach the notification and enable events"));
    expect(setupPanel).toHaveTextContent(/enable both/i);
    expect(document.querySelector(".integration-workspace")).toBeInTheDocument();
    expect(document.querySelector(".verification-panel")).toBeInTheDocument();
  });

  it("copies the configured endpoint and header template without exposing a secret", async () => {
    render(<MonitoringIntegrationsPage />);
    await screen.findByText("Not yet verified");
    fireEvent.click(screen.getByText("Configure the webhook notification"));

    fireEvent.click(screen.getByRole("button", { name: "Copy endpoint" }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        "https://api.example.com/api/webhooks/uptime-kuma"
      );
    });
    expect(await screen.findByText("Webhook endpoint copied.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy header" }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(
        '{\n  "x-api-key": "<CREWOPS_WEBHOOK_API_KEY>"\n}'
      );
    });
    expect(await screen.findByText("Header template copied.")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("test-only-webhook-key");
  });

  it("keeps the endpoint copy control unavailable when public configuration is unsafe", async () => {
    vi.stubEnv("VITE_UPTIME_KUMA_WEBHOOK_URL", "https://api.example.com/hook?key=private");

    render(<MonitoringIntegrationsPage />);
    await screen.findByText("Not yet verified");
    fireEvent.click(screen.getByText("Configure the webhook notification"));

    expect(await screen.findByText(/externally reachable CrewOps webhook URL/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy endpoint" })).toBeDisabled();
  });

  it("supports an optional custom Kuma URL without saving or verifying it", async () => {
    render(<MonitoringIntegrationsPage />);
    await screen.findByText("Not yet verified");

    fireEvent.change(screen.getByPlaceholderText("https://uptime.example.com"), {
      target: { value: "javascript:alert(1)" },
    });
    expect(screen.queryByRole("link", { name: "Open configured Uptime Kuma" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("https://uptime.example.com"), {
      target: { value: "https://kuma.example.com" },
    });
    const openLink = screen.getByRole("link", { name: "Open configured Uptime Kuma" });
    expect(openLink).toHaveAttribute("href", "https://kuma.example.com/");
    expect(openLink).toHaveAttribute("target", "_blank");
    expect(openLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("Not yet verified")).toBeInTheDocument();
  });

  it("copies demo commands and describes safe DOWN and UP verification", async () => {
    render(<MonitoringIntegrationsPage />);
    await screen.findByText("Not yet verified");
    fireEvent.click(screen.getByRole("tab", { name: "Test & Demo" }));

    expect(screen.getByText("CrewOps Monitored Demo - Local")).toBeInTheDocument();
    expect(screen.getByText("http://host.docker.internal:3002/health")).toBeInTheDocument();
    expect(screen.getByText("20 seconds")).toBeInTheDocument();
    expect(screen.getByText("0", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText(/confirm the incident in CrewOps/)).toBeInTheDocument();
    expect(screen.getByText("/simulate-failure")).toBeInTheDocument();
    expect(screen.getByText("/restore")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy start command" }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        "Set-Location .\\examples\\monitored-app\nnpm start"
      );
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy monitor flow command" }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(
        "Set-Location .\\examples\\monitored-app\n.\\test-monitor-flow.ps1"
      );
    });
  });

  it("shows concise troubleshooting in its own tab", async () => {
    render(<MonitoringIntegrationsPage />);
    await screen.findByText("Not yet verified");
    fireEvent.click(screen.getByRole("tab", { name: "Troubleshooting" }));

    expect(screen.getByText("HTTP 401 — Authentication failed")).toBeInTheDocument();
    expect(screen.getByText("Webhook URL is unreachable")).toBeInTheDocument();
    expect(screen.getByText("Alerts or incidents are missing")).toBeInTheDocument();
    expect(screen.getByText(/Restart the backend after changing its environment/)).toBeInTheDocument();
    expect(screen.getByText(/port 5000 is accessible/)).toBeInTheDocument();
    expect(screen.getByText(/both DOWN and UP events are enabled/)).toBeInTheDocument();
  });

  it("updates verification only from persisted DOWN and UP evidence", async () => {
    fetchDashboardMetrics.mockResolvedValueOnce({
      recentMonitoringIncidents: [{
        monitoring: {
          provider: "uptime-kuma",
          applicationName: "Payments HTTP",
          state: "DOWN",
          lastDetectedAt: "2026-12-13T06:00:00.000Z",
          recoveryDetectedAt: null,
        },
      }],
    });
    render(<MonitoringIntegrationsPage />);

    expect(await screen.findByText("Webhook event received")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 real-event checks confirmed")).toBeInTheDocument();
    expect(screen.getByText("Webhook event persisted")).toBeInTheDocument();
    expect(screen.getByText("DOWN received; awaiting UP")).toBeInTheDocument();

    fetchDashboardMetrics.mockResolvedValueOnce({
      recentMonitoringIncidents: [{
        monitoring: {
          provider: "uptime-kuma",
          applicationName: "Payments HTTP",
          state: "UP",
          lastDetectedAt: "2026-12-13T06:00:00.000Z",
          recoveryDetectedAt: "2026-12-13T06:02:00.000Z",
        },
      }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Refresh integration status" }));
    expect(await screen.findByText("2 of 2 real-event checks confirmed")).toBeInTheDocument();
    expect(screen.getByText("UP recovery persisted")).toBeInTheDocument();
    expect(screen.getByText(/Last event: UP/)).toBeInTheDocument();
  });

  it("does not claim verification after a failed status request", async () => {
    const error = new Error("API unavailable");
    error.userMessage = "API unavailable";
    fetchDashboardMetrics.mockRejectedValueOnce(error);

    render(<MonitoringIntegrationsPage />);

    expect(await screen.findByText("Status unavailable")).toBeInTheDocument();
    expect(screen.getByText("API unavailable")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});
