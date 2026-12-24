export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 30;
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_BYTES = 72; // bcrypt silently truncates input beyond 72 UTF-8 bytes
export const MIN_FULLNAME_LENGTH = 3;
export const MAX_FULLNAME_LENGTH = 100;
export const MAX_BIO_LENGTH = 500;

const USERNAME_PATTERN = /^[a-z0-9_-]{3,30}$/;

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:4173",
  "https://emomate.vercel.app",
];

export const isPlainObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isNonEmptyString = (value, maxLength = Infinity) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.length <= maxLength;

export const normalizeUsername = (username) =>
  typeof username === "string" ? username.trim().toLowerCase() : "";

export const isValidUsername = (username) => {
  if (typeof username !== "string") return false;
  return USERNAME_PATTERN.test(normalizeUsername(username));
};

export const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

export const isValidEmail = (email) => {
  if (typeof email !== "string") return false;
  const normalized = email.trim();
  if (normalized.length < 3 || normalized.length > 254) return false;
  if (/\s/.test(normalized)) return false;

  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf("@")) return false;

  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);

  if (local.length > 64 || domain.length < 3 || domain.length > 253) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)) return false;

  const labels = domain.split(".");
  if (labels.length < 2) return false;

  for (const label of labels) {
    if (label.length === 0 || label.length > 63) return false;
    if (label.startsWith("-") || label.endsWith("-")) return false;
    if (!/^[a-z0-9-]+$/i.test(label)) return false;
  }

  const tld = labels[labels.length - 1];
  return /^[a-z]{2,}$/i.test(tld);
};

export const validatePassword = (password) => {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
    };
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return {
      valid: false,
      error: `Password must be at most ${MAX_PASSWORD_BYTES} bytes long`,
    };
  }
  return { valid: true };
};

export const getAllowedOrigins = () => {
  const raw = process.env.CORS_ORIGINS;
  if (!raw || !raw.trim()) {
    return DEFAULT_ALLOWED_ORIGINS;
  }
  const parsed = raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_ORIGINS;
};

export const corsOriginCheck = (origin, callback) => {
  if (!origin) {
    return callback(null, true);
  }
  if (getAllowedOrigins().includes(origin)) {
    return callback(null, true);
  }
  return callback(null, false);
};
