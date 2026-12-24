import crypto from "crypto";
import jwt from "jsonwebtoken";

let cachedEphemeralSecret = null;
let warnedMissingSecret = false;
let warnedShortSecret = false;

export const getJwtSecret = () => {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) {
    if (envSecret.length < 32 && !warnedShortSecret) {
      warnedShortSecret = true;
      console.warn(
        "Warning: JWT_SECRET is shorter than 32 characters. Use a stronger secret in production."
      );
    }
    return envSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable must be set in production");
  }

  if (!cachedEphemeralSecret) {
    cachedEphemeralSecret = crypto.randomBytes(32).toString("hex");
    if (!warnedMissingSecret) {
      warnedMissingSecret = true;
      console.warn(
        "Warning: JWT_SECRET is not set. Using a temporary secret for this process."
      );
    }
  }

  return cachedEphemeralSecret;
};

export const signToken = (payload) =>
  jwt.sign(payload, getJwtSecret(), {
    algorithm: "HS256",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

export const verifyToken = (token) => {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });
  if (decoded?.type === "room_invite") {
    throw new Error("Invite token cannot be used as an account token");
  }
  return decoded;
};

export const signRoomInviteToken = ({ roomId, role = "listener" }) =>
  jwt.sign(
    {
      type: "room_invite",
      roomId,
      role,
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      expiresIn: process.env.ROOM_INVITE_EXPIRES_IN || "2h",
    }
  );

export const verifyRoomInviteToken = (token) => {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });
  if (
    decoded?.type !== "room_invite" ||
    typeof decoded.roomId !== "string" ||
    !decoded.roomId.trim()
  ) {
    throw new Error("Invalid room invite token");
  }
  return decoded;
};

export const extractBearerToken = (headerValue) => {
  if (typeof headerValue !== "string") return null;
  const parts = headerValue.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") return null;
  return parts[1] || null;
};

export const requireAuth = (req, res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    req.user = verifyToken(token);
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};

export const attachOptionalUser = (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) return next();

  try {
    req.user = verifyToken(token);
  } catch {
    req.user = undefined;
  }
  return next();
};
