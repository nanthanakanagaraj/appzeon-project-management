import axios from "axios";

export const TOKEN_KEY = "appzeon_token";
// Empty = same origin: Next.js proxies /api/* to the backend (see next.config.mjs).
// Set NEXT_PUBLIC_API_URL only to call a backend on another host directly.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    if (status === 401 && typeof window !== "undefined" && !url.includes("/auth/login")) {
      window.localStorage.removeItem(TOKEN_KEY);
      const path = window.location.pathname;
      if (path !== "/login" && path !== "/register") {
        window.location.href = `/login?expired=1&next=${encodeURIComponent(path)}`;
      }
    }
    return Promise.reject(error);
  }
);

/** Turn any API/network error into one readable sentence. */
export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  if (!error.response) {
    if (error.code === "ECONNABORTED") return "The server took too long to respond. Please try again.";
    return "Cannot reach the server. Check that the backend is running.";
  }
  const { status, data } = error.response;
  if (status === 422 && Array.isArray(data?.errors) && data.errors.length) {
    return data.errors.map((e) => (e.field ? `${humanize(e.field)}: ${e.message}` : e.message)).join(". ");
  }
  if (typeof data?.detail === "string") return data.detail;
  if (status === 403) return "You do not have permission to do that.";
  if (status === 404) return "Not found, or you do not have access to it.";
  if (status >= 500) return "Server error. Please try again later.";
  return fallback;
}

/** Map 422 field errors to { field: message } for inline form errors. */
export function getFieldErrors(error) {
  const errors = error?.response?.data?.errors;
  if (!Array.isArray(errors)) return {};
  return errors.reduce((acc, e) => {
    if (e.field) acc[e.field.split(".").pop()] = e.message;
    return acc;
  }, {});
}

function humanize(field) {
  const name = field.split(".").pop().replace(/_/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export default api;
