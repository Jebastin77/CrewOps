import apiClient, { unwrap } from "./axiosClient.js";

export const registerUser = (payload) => apiClient.post("/users/register", payload).then(unwrap);
export const loginUser = (payload) => apiClient.post("/users/login", payload).then(unwrap);
export const getCurrentUser = () => apiClient.get("/users/me").then(unwrap);
