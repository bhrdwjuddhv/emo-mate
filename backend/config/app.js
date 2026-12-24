import "dotenv/config";
import crypto from "crypto";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

import User from "../schema/User.schema.js";
import Listener from "../schema/Listener.schema.js";
import Feedback, {
  FEEDBACK_EXPERIENCES,
  FEEDBACK_FEELINGS,
} from "../schema/Feedback.schema.js";
import Report, { REPORT_REASONS } from "../schema/Report.schema.js";
import {
  attachOptionalUser,
  requireAuth,
  signRoomInviteToken,
  signToken,
} from "../utils/auth.js";
import { createRateLimiter } from "../utils/rateLimit.js";
import {
  getFrontendBaseUrl,
  isTelegramConfigured,
  sendTelegramCallInvite,
} from "../utils/telegram.js";
import {
  MIN_FULLNAME_LENGTH,
  MAX_FULLNAME_LENGTH,
  MAX_BIO_LENGTH,
  corsOriginCheck,
  isPlainObject,
  isValidEmail,
  isValidUsername,
  normalizeEmail,
  normalizeUsername,
  validatePassword,
} from "../utils/validation.js";

const BCRYPT_SALT_ROUNDS = 10;
const MAX_USERNAME_GEN_ATTEMPTS = 25;
const ROOM_ID_PATTERN = /^[a-zA-Z0-9_-]{3,128}$/;
const DEFAULT_CALL_INVITE_COOLDOWN_MS = 3 * 60 * 1000;

const USERNAME_ADJECTIVES = [
  "Silent",
  "Calm",
  "Gentle",
  "Brave",
  "Kind",
  "Lonely",
  "Quiet",
  "Soft",
  "Hopeful",
  "Free",
];

const USERNAME_NOUNS = [
  "Sky",
  "Moon",
  "River",
  "Leaf",
  "Ocean",
  "Star",
  "Cloud",
  "Forest",
  "Stone",
  "Wind",
];

let dummyHashPromise = null;
const getDummyHash = () => {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash(
      crypto.randomBytes(16).toString("hex"),
      BCRYPT_SALT_ROUNDS
    );
  }
  return dummyHashPromise;
};

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const handleMongooseError = (err, res, duplicateMessage) => {
  if (err?.code === 11000) {
    return res.status(409).json({ error: duplicateMessage });
  }
  if (err?.name === "ValidationError") {
    const firstError = Object.values(err.errors || {})[0];
    return res
      .status(400)
      .json({ error: firstError?.message || "Invalid input" });
  }
  throw err;
};

export const connectDB = async () => {
  const dbUrl = process.env.DB_URL?.trim();
  if (!dbUrl) {
    throw new Error("DB_URL environment variable is required");
  }
  await mongoose.connect(dbUrl);
  console.log("✅ MongoDB Connected");
};

export const createApp = ({ sendCallInvite = sendTelegramCallInvite } = {}) => {
  const app = express();

  app.disable("x-powered-by");

  if (process.env.TRUST_PROXY === "true" || process.env.TRUST_PROXY === "1") {
    app.set("trust proxy", 1);
  }

  app.use(cors({ origin: corsOriginCheck }));
  app.use(express.json({ limit: "16kb" }));

  const usernameLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    message: "Too many username requests. Please try again shortly.",
  });

  const signupLimiter = createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 15,
    message: "Too many signup attempts. Please try again later.",
  });

  const loginLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: "Too many login attempts. Please try again later.",
  });

  const callInviteLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: "Too many call notifications sent. Please wait before trying again.",
  });

  const roomInviteLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: "Too many invite link requests. Please try again later.",
  });

  const feedbackLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many feedback submissions. Please try again later.",
  });

  const reportLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many reports submitted. Please wait before trying again.",
  });

  const parsedCooldown = Number(process.env.CALL_INVITE_COOLDOWN_MS);
  const callInviteCooldownMs =
    Number.isFinite(parsedCooldown) && parsedCooldown > 0
      ? parsedCooldown
      : DEFAULT_CALL_INVITE_COOLDOWN_MS;
  const roomInviteTimestamps = new Map();
  const cooldownCleanup = setInterval(() => {
    const now = Date.now();
    for (const [roomKey, expiresAt] of roomInviteTimestamps) {
      if (now >= expiresAt) {
        roomInviteTimestamps.delete(roomKey);
      }
    }
  }, callInviteCooldownMs);
  cooldownCleanup.unref();

  app.get("/", (req, res) => {
    res.send("EmoMate Backend is Live 🚀");
  });

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "ok",
      database:
        mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      telegramConfigured: isTelegramConfigured(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  // Username generator
  app.get(
    "/user/generate-username",
    usernameLimiter,
    asyncHandler(async (req, res) => {
      const tryGenerate = async (minSuffix, maxSuffixExclusive) => {
        for (let attempt = 0; attempt < MAX_USERNAME_GEN_ATTEMPTS; attempt += 1) {
          const adj = USERNAME_ADJECTIVES[crypto.randomInt(USERNAME_ADJECTIVES.length)];
          const noun = USERNAME_NOUNS[crypto.randomInt(USERNAME_NOUNS.length)];
          const suffix = crypto.randomInt(minSuffix, maxSuffixExclusive);
          const candidate = `${adj}${noun}${suffix}`;
          const exists = await User.exists({ username: candidate.toLowerCase() });
          if (!exists) {
            return candidate;
          }
        }
        return null;
      };

      const username =
        (await tryGenerate(100, 1000)) || (await tryGenerate(100000, 1000000));

      if (!username) {
        return res
          .status(503)
          .json({ error: "Unable to generate a unique username right now" });
      }

      return res.status(200).json({ username });
    })
  );

  // Check username availability
  app.get(
    "/user/check-username",
    usernameLimiter,
    asyncHandler(async (req, res) => {
      const rawUsername = req.query.username;

      if (typeof rawUsername !== "string" || !isValidUsername(rawUsername)) {
        return res.status(400).json({
          available: false,
          error:
            "Username must be 3-30 characters and contain only letters, numbers, hyphens, or underscores",
        });
      }

      const username = normalizeUsername(rawUsername);
      const exists = await User.exists({ username });

      return res.status(200).json({ available: !exists });
    })
  );

  // User signup
  app.post(
    "/user/signup",
    signupLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { username: rawUsername, password } = body;

      if (typeof rawUsername !== "string" || !isValidUsername(rawUsername)) {
        return res.status(400).json({
          error:
            "Username must be 3-30 characters and contain only letters, numbers, hyphens, or underscores",
        });
      }

      const passwordCheck = validatePassword(password);
      if (!passwordCheck.valid) {
        return res.status(400).json({ error: passwordCheck.error });
      }

      const username = normalizeUsername(rawUsername);

      const existing = await User.exists({ username });
      if (existing) {
        return res.status(409).json({ error: "Username already taken" });
      }

      const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

      try {
        const user = new User({
          username,
          password: hashedPassword,
          role: "user",
        });
        const savedUser = await user.save();

        const token = signToken({
          sub: String(savedUser._id),
          username: savedUser.username,
          role: savedUser.role,
        });

        return res.status(201).json({
          message: "User registered successfully",
          userId: savedUser._id,
          username: savedUser.username,
          token,
        });
      } catch (err) {
        return handleMongooseError(err, res, "Username already taken");
      }
    })
  );

  // User login
  app.post(
    "/user/login",
    loginLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { username: rawUsername, password } = body;

      if (typeof rawUsername !== "string" || typeof password !== "string") {
        return res.status(400).json({ error: "All fields are required" });
      }

      const username = normalizeUsername(rawUsername);
      if (!username || !password) {
        return res.status(400).json({ error: "All fields are required" });
      }

      const user = await User.findOne({ username });
      const hashToCompare = user ? user.password : await getDummyHash();
      const isPasswordValid = await bcrypt.compare(password, hashToCompare);

      if (!user || !isPasswordValid) {
        return res.status(401).json({ error: "Invalid username or password" });
      }

      const token = signToken({
        sub: String(user._id),
        username: user.username,
        role: user.role,
      });

      return res.status(200).json({
        username: user.username,
        token,
      });
    })
  );

  // Listener signup
  app.post(
    "/listener/signup",
    signupLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { fullname: rawFullname, email: rawEmail, password, bio: rawBio } = body;

      if (typeof rawFullname !== "string") {
        return res.status(400).json({
          error: `Fullname must be between ${MIN_FULLNAME_LENGTH} and ${MAX_FULLNAME_LENGTH} characters long`,
        });
      }

      const fullname = rawFullname.trim();
      if (
        fullname.length < MIN_FULLNAME_LENGTH ||
        fullname.length > MAX_FULLNAME_LENGTH
      ) {
        return res.status(400).json({
          error: `Fullname must be between ${MIN_FULLNAME_LENGTH} and ${MAX_FULLNAME_LENGTH} characters long`,
        });
      }

      if (typeof rawEmail !== "string" || !isValidEmail(rawEmail)) {
        return res.status(400).json({ error: "Invalid email" });
      }

      const passwordCheck = validatePassword(password);
      if (!passwordCheck.valid) {
        return res.status(400).json({ error: passwordCheck.error });
      }

      let bio;
      if (rawBio !== undefined && rawBio !== null) {
        if (typeof rawBio !== "string") {
          return res.status(400).json({ error: "Bio must be a string" });
        }
        bio = rawBio.trim();
        if (bio.length > MAX_BIO_LENGTH) {
          return res
            .status(400)
            .json({ error: `Bio must be at most ${MAX_BIO_LENGTH} characters long` });
        }
      }

      const email = normalizeEmail(rawEmail);
      const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

      try {
        const listener = new Listener({
          fullname,
          email,
          password: hashedPassword,
          bio,
          role: "listener",
          status: "pending",
        });
        await listener.save();

        return res.status(201).json({
          message: "Listener registered. Awaiting admin approval.",
        });
      } catch (err) {
        return handleMongooseError(err, res, "Email already exists");
      }
    })
  );

  // Listener login
  app.post(
    "/listener/login",
    loginLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { email: rawEmail, password } = body;

      if (typeof rawEmail !== "string" || typeof password !== "string") {
        return res.status(400).json({ error: "All fields are required" });
      }

      const email = normalizeEmail(rawEmail);
      if (!email || !password) {
        return res.status(400).json({ error: "All fields are required" });
      }

      const listener = await Listener.findOne({ email });
      const hashToCompare = listener ? listener.password : await getDummyHash();
      const isPasswordValid = await bcrypt.compare(password, hashToCompare);

      if (!listener || !isPasswordValid) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      if (!listener.isActive) {
        return res.status(403).json({
          error: "Your account has been deactivated",
        });
      }

      if (listener.status === "rejected") {
        return res.status(403).json({
          error: "Your listener application was not approved",
        });
      }

      if (listener.status !== "approved") {
        return res.status(403).json({
          error: "Your account is not approved yet",
        });
      }

      const token = signToken({
        sub: String(listener._id),
        email: listener.email,
        fullname: listener.fullname,
        role: listener.role,
      });

      return res.status(200).json({
        message: "Login successful",
        token,
        listener: {
          id: listener._id,
          fullname: listener.fullname,
          email: listener.email,
          role: listener.role,
        },
      });
    })
  );

  // Generate a signed, expiring listener invite link for a room
  app.post(
    "/rooms/invite",
    requireAuth,
    roomInviteLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const rawRoomId = body.roomId;

      if (typeof rawRoomId !== "string" || !ROOM_ID_PATTERN.test(rawRoomId.trim())) {
        return res.status(400).json({
          error:
            "Invalid roomId. Use 3-128 letters, numbers, hyphens, or underscores.",
        });
      }

      const roomId = rawRoomId.trim();
      const inviteToken = signRoomInviteToken({ roomId, role: "listener" });
      const joinUrl = `${getFrontendBaseUrl()}/room/${encodeURIComponent(
        roomId
      )}?name=Listener&invite=${encodeURIComponent(inviteToken)}`;

      return res.status(200).json({
        roomId,
        inviteToken,
        joinUrl,
      });
    })
  );

  // Notify listeners via Telegram when a user starts a call
  app.post(
    "/notifications/call-invite",
    requireAuth,
    callInviteLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const rawRoomId = body.roomId;

      if (typeof rawRoomId !== "string" || !ROOM_ID_PATTERN.test(rawRoomId.trim())) {
        return res.status(400).json({
          error:
            "Invalid roomId. Use 3-128 letters, numbers, hyphens, or underscores.",
        });
      }

      if (!isTelegramConfigured()) {
        return res.status(503).json({
          error: "Telegram notifications are not configured on the server yet.",
          configured: false,
        });
      }

      const roomId = rawRoomId.trim();
      const now = Date.now();
      const cooldownUntil = roomInviteTimestamps.get(roomId);
      if (cooldownUntil && now < cooldownUntil) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((cooldownUntil - now) / 1000)
        );
        res.set("Retry-After", String(retryAfterSeconds));
        return res.status(429).json({
          error: "Listeners were already notified recently for this room.",
          retryAfterSeconds,
        });
      }

      const callerName =
        req.user?.username || req.user?.fullname || "Anonymous user";
      const inviteToken = signRoomInviteToken({ roomId, role: "listener" });
      const joinUrl = `${getFrontendBaseUrl()}/room/${encodeURIComponent(
        roomId
      )}?name=Listener&invite=${encodeURIComponent(inviteToken)}`;

      const result = await sendCallInvite({
        roomId,
        callerName,
        joinUrl,
      });

      if (!result || result.sentCount === 0) {
        return res.status(502).json({
          error: "Unable to deliver Telegram notification right now.",
        });
      }

      roomInviteTimestamps.set(roomId, now + callInviteCooldownMs);

      return res.status(200).json({
        notified: true,
        recipients: result.sentCount,
        joinUrl,
      });
    })
  );

  // Submit anonymous or authenticated feedback
  app.post(
    "/api/feedback",
    attachOptionalUser,
    feedbackLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { rating, experience, feeling, likedMost, thoughts, roomId, listenerId } =
        body;

      if (
        typeof rating !== "number" ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
      ) {
        return res
          .status(400)
          .json({ error: "Please select a rating between 1 and 5." });
      }

      let safeExperience = "";
      if (experience !== undefined && experience !== null && experience !== "") {
        if (
          typeof experience !== "string" ||
          !FEEDBACK_EXPERIENCES.includes(experience)
        ) {
          return res.status(400).json({ error: "Invalid experience value." });
        }
        safeExperience = experience;
      }

      let safeFeeling = "";
      if (feeling !== undefined && feeling !== null && feeling !== "") {
        if (typeof feeling !== "string" || !FEEDBACK_FEELINGS.includes(feeling)) {
          return res.status(400).json({ error: "Invalid feeling value." });
        }
        safeFeeling = feeling;
      }

      let safeLikedMost = [];
      if (likedMost !== undefined && likedMost !== null) {
        if (
          !Array.isArray(likedMost) ||
          likedMost.length > 10 ||
          !likedMost.every(
            (item) => typeof item === "string" && item.trim().length > 0 && item.length <= 60
          )
        ) {
          return res
            .status(400)
            .json({ error: "Invalid likedMost selections." });
        }
        safeLikedMost = [...new Set(likedMost.map((item) => item.trim()))];
      }

      let safeThoughts = "";
      if (thoughts !== undefined && thoughts !== null) {
        if (typeof thoughts !== "string" || thoughts.trim().length > 1000) {
          return res
            .status(400)
            .json({ error: "Feedback thoughts must be at most 1000 characters." });
        }
        safeThoughts = thoughts.trim();
      }

      let safeRoomId;
      if (roomId !== undefined && roomId !== null && roomId !== "") {
        if (typeof roomId !== "string" || !ROOM_ID_PATTERN.test(roomId.trim())) {
          return res.status(400).json({ error: "Invalid roomId." });
        }
        safeRoomId = roomId.trim();
      }

      let safeListenerId;
      if (listenerId !== undefined && listenerId !== null && listenerId !== "") {
        if (
          typeof listenerId !== "string" ||
          !mongoose.Types.ObjectId.isValid(listenerId)
        ) {
          return res.status(400).json({ error: "Invalid listenerId." });
        }
        safeListenerId = listenerId;
      }

      const userId =
        req.user?.sub && mongoose.Types.ObjectId.isValid(req.user.sub)
          ? req.user.sub
          : undefined;

      try {
        const feedback = new Feedback({
          rating,
          experience: safeExperience,
          feeling: safeFeeling,
          likedMost: safeLikedMost,
          thoughts: safeThoughts,
          roomId: safeRoomId,
          listenerId: safeListenerId,
          userId,
        });
        const saved = await feedback.save();
        return res.status(201).json({
          message: "Thank you for your feedback",
          feedbackId: saved._id,
        });
      } catch (err) {
        return handleMongooseError(err, res, "Feedback could not be saved");
      }
    })
  );

  // Submit a safety report
  app.post(
    "/api/reports",
    attachOptionalUser,
    reportLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { reason, details, roomId, listenerId } = body;

      if (typeof reason !== "string" || !REPORT_REASONS.includes(reason)) {
        return res
          .status(400)
          .json({ error: "Please select a valid report reason." });
      }

      let safeDetails = "";
      if (details !== undefined && details !== null) {
        if (typeof details !== "string" || details.trim().length > 1000) {
          return res
            .status(400)
            .json({ error: "Report details must be at most 1000 characters." });
        }
        safeDetails = details.trim();
      }

      let safeRoomId;
      if (roomId !== undefined && roomId !== null && roomId !== "") {
        if (typeof roomId !== "string" || !ROOM_ID_PATTERN.test(roomId.trim())) {
          return res.status(400).json({ error: "Invalid roomId." });
        }
        safeRoomId = roomId.trim();
      }

      let safeListenerId;
      if (listenerId !== undefined && listenerId !== null && listenerId !== "") {
        if (typeof listenerId !== "string" || listenerId.trim().length > 128) {
          return res.status(400).json({ error: "Invalid listenerId." });
        }
        safeListenerId = listenerId.trim();
      }

      const reporterId =
        req.user?.sub && mongoose.Types.ObjectId.isValid(req.user.sub)
          ? req.user.sub
          : undefined;

      try {
        const report = new Report({
          reason,
          details: safeDetails,
          roomId: safeRoomId,
          listenerId: safeListenerId,
          reporterId,
          status: "open",
        });
        const saved = await report.save();
        return res.status(201).json({
          message: "Report submitted safely. Our team will review it.",
          reportId: saved._id,
        });
      } catch (err) {
        return handleMongooseError(err, res, "Report could not be saved");
      }
    })
  );

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  // Global error handler
  app.use((err, req, res, _next) => {
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Invalid JSON payload" });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "Payload too large" });
    }
    console.error("Unhandled server error:", err?.message || err);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
};

const app = createApp();

export default app;
