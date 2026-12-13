import apiClient, { unwrap } from "./axiosClient.js";

export const fetchDemoPresets = () => apiClient.get("/demo/presets").then(unwrap);
export const triggerDemoAlert = (presetId) => apiClient.post("/demo/alerts", { presetId }).then(unwrap);
