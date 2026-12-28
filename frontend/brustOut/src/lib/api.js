import axios from "axios";

const USER_STORAGE_KEY = "emomate_user";
const TOKEN_STORAGE_KEY = "emomate_token";
const ROLE_STORAGE_KEY = "emomate_role";
const LISTENER_STORAGE_KEY = "emomate_listener";
const ADMIN_KEY_SESSION_KEY = "emomate_admin_key";

export const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{3,30}$/;
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_BYTES = 72;

export const SUPPORT_TOPICS = [
  "Breakup",
  "Anxiety",
  "Career stress",
  "Loneliness",
  "Family pressure",
  "Just vent",
];

export const SUPPORT_LANGUAGES = ["English", "Hindi", "Hinglish", "Marathi"];

export const getApiBaseUrl = () => {
  const configured =
    import.meta.env.VITE_API_URL || import.meta.env.VITE_SERVER_DOMAIN || "";
  const cleaned = configured.trim().replace(/\/+$/, "");
  if (cleaned) return cleaned;
  return import.meta.env.DEV ? "http://localhost:5000" : "";
};

export const buildApiUrl = (path) => {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new Error(
      "Backend API URL is not configured. Set VITE_API_URL in your environment."
    );
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
};

export const api = axios.create({
  timeout: 45000,
});

export const getStoredUser = () => {
  try {
    const value = localStorage.getItem(USER_STORAGE_KEY);
    if (!value) return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed === "undefined" || trimmed === "null") {
      localStorage.removeItem(USER_STORAGE_KEY);
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
};

export const getStoredRole = () => {
  try {
    const value = localStorage.getItem(ROLE_STORAGE_KEY);
    if (value === "listener" || value === "user") return value;
    return getStoredUser() ? "user" : null;
  } catch {
    return null;
  }
};

export const getStoredListener = () => {
  try {
    const raw = localStorage.getItem(LISTENER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    localStorage.removeItem(LISTENER_STORAGE_KEY);
    return null;
  }
};

const isJwtExpired = (token) => {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded));
    return typeof payload?.exp === "number" && Date.now() >= payload.exp * 1000;
  } catch {
    return false;
  }
};

export const getStoredToken = () => {
  try {
    const value = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!value) return null;
    const trimmed = value.trim();
    if (
      !trimmed ||
      trimmed === "undefined" ||
      trimmed === "null" ||
      isJwtExpired(trimmed)
    ) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
};

export const getAuthenticatedUser = () => {
  const user = getStoredUser();
  const token = getStoredToken();
  if (!user || !token) return null;
  return user;
};

export const getAuthenticatedListener = () => {
  const role = getStoredRole();
  const listener = getStoredListener();
  const token = getStoredToken();
  if (role !== "listener" || !listener || !token) return null;
  return listener;
};

export const setAuthSession = ({ username, token, role = "user", listener }) => {
  localStorage.setItem(USER_STORAGE_KEY, username);
  localStorage.setItem(ROLE_STORAGE_KEY, role);
  if (listener) {
    localStorage.setItem(LISTENER_STORAGE_KEY, JSON.stringify(listener));
  } else {
    localStorage.removeItem(LISTENER_STORAGE_KEY);
  }
  if (typeof token === "string" && token.trim()) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token.trim());
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  window.dispatchEvent(new Event("auth-change"));
};

export const clearAuthSession = () => {
  localStorage.removeItem(USER_STORAGE_KEY);
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(ROLE_STORAGE_KEY);
  localStorage.removeItem(LISTENER_STORAGE_KEY);
  window.dispatchEvent(new Event("auth-change"));
};

export const getAdminKey = () => {
  try {
    return sessionStorage.getItem(ADMIN_KEY_SESSION_KEY) || "";
  } catch {
    return "";
  }
};

export const setAdminKey = (key) => {
  sessionStorage.setItem(ADMIN_KEY_SESSION_KEY, key.trim());
};

export const clearAdminKey = () => {
  sessionStorage.removeItem(ADMIN_KEY_SESSION_KEY);
};

export const getAdminHeaders = () => {
  const key = getAdminKey();
  return key ? { "x-admin-key": key } : {};
};

export const getMissingTokenMessage = () => {
  const baseUrl = getApiBaseUrl() || window.location.origin;
  return `Your backend (${baseUrl}) did not return a login token. Make sure VITE_API_URL in Vercel points to your latest Render backend, then redeploy Vercel.`;
};

export const validateUsernameInput = (rawUsername) => {
  const username = typeof rawUsername === "string" ? rawUsername.trim() : "";
  if (username.length < 3) {
    return { valid: false, error: "Username must be at least 3 characters" };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return {
      valid: false,
      error:
        "Username must be 3-30 characters and contain only letters, numbers, hyphens, or underscores",
    };
  }
  return { valid: true, username };
};

export const validatePasswordInput = (password) => {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
    };
  }
  const byteLength = new TextEncoder().encode(password).length;
  if (byteLength > MAX_PASSWORD_BYTES) {
    return {
      valid: false,
      error: `Password must be at most ${MAX_PASSWORD_BYTES} bytes long`,
    };
  }
  return { valid: true };
};

export const getApiErrorMessage = (err, fallback) => {
  if (err?.response?.data?.error && typeof err.response.data.error === "string") {
    return err.response.data.error;
  }
  if (err?.response?.status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (err?.code === "ECONNABORTED") {
    return "Request timed out. The server may still be waking up—please try again in a few seconds.";
  }
  if (!err?.response && err?.message?.includes("VITE_API_URL")) {
    return err.message;
  }
  if (!err?.response && axios.isAxiosError(err)) {
    return "Cannot reach the server. Check that the backend is running and VITE_API_URL is correct.";
  }
  if (
    typeof err?.response?.data === "string" &&
    err.response.data.trimStart().startsWith("<")
  ) {
    return "Received HTML instead of API JSON. Check that VITE_API_URL points to your backend server.";
  }
  return fallback;
};

export const getAuthHeaders = () => {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const getSocketUrl = () => getApiBaseUrl() || "http://localhost:5000";
