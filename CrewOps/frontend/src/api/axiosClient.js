import axios from "axios";
import { clearStoredToken, getStoredToken } from "../utils/authStorage.js";

export const UNAUTHORIZED_EVENT = "crewops:unauthorized";

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api",
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

// Attach the JWT to every request when one is stored.
apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Normalize errors and handle expired sessions centrally.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    const hadSession = Boolean(getStoredToken());

    if (status === 401 && hadSession && !url.includes("/users/login")) {
      clearStoredToken();
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }

    error.userMessage =
      error.response?.data?.message ||
      (error.code === "ECONNABORTED" ? "The request timed out" : "Unable to reach the CrewOps API");
    error.details = error.response?.data?.details || null;
    return Promise.reject(error);
  }
);

// Unwraps the standard { success, message, data } envelope.
export const unwrap = (response) => response.data.data;

export default apiClient;
