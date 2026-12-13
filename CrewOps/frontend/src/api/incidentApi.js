import apiClient, { unwrap } from "./axiosClient.js";

export const fetchIncidents = (params) => apiClient.get("/incidents", { params }).then(unwrap);
export const fetchIncident = (id) => apiClient.get(`/incidents/${id}`).then(unwrap);
export const updateIncidentStatus = (id, status) =>
  apiClient.patch(`/incidents/${id}/status`, { status }).then(unwrap);
export const assignIncidentToMe = (id) => apiClient.patch(`/incidents/${id}/assign`, {}).then(unwrap);
export const addIncidentComment = (id, content) =>
  apiClient.post(`/incidents/${id}/comments`, { content }).then(unwrap);
