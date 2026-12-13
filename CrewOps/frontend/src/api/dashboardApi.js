import apiClient, { unwrap } from "./axiosClient.js";

export const fetchDashboardMetrics = () => apiClient.get("/dashboard/metrics").then(unwrap);
