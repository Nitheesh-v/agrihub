import axios from "axios";

/**
 * The single HTTP client for the whole app.
 *
 * Everything goes through here so the base URL, auth header, and error
 * normalisation are handled once. The old code appended
 * `headers: { Authorization: ... }` in every service function and had one
 * function pointing at `http://localhost:5000` by hand, which broke the
 * deployed build.
 */
const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

const TOKEN_KEY = "agrihub.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Attach the bearer token to every request. */
API.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/**
 * Normalise errors and handle expired sessions in one place.
 *
 * `err.friendlyMessage` is always safe to show to a user — no more
 * `err.response?.data?.message || "Something failed"` scattered across pages.
 */
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const data = error.response?.data;

    if (status === 401 && !error.config?.url?.includes("/auth/login")) {
      tokenStore.clear();
      localStorage.removeItem("agrihub.user");
      if (!window.location.pathname.startsWith("/login")) {
        window.location.assign("/login?session=expired");
      }
    }

    const friendlyMessage =
      data?.message ||
      (error.code === "ECONNABORTED"
        ? "The server took too long to respond. Please try again."
        : !error.response
          ? "Cannot reach the server. Check your connection and try again."
          : "Something went wrong. Please try again.");

    return Promise.reject(
      Object.assign(error, { friendlyMessage, status, details: data?.details })
    );
  }
);

export default API;
