import "dotenv/config";
import crypto from "crypto";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

import User from "../schema/User.schema.js";
import Listener, { LISTENER_AVAILABILITIES } from "../schema/Listener.schema.js";
import Feedback, {
  FEEDBACK_EXPERIENCES,
  FEEDBACK_FEELINGS,
} from "../schema/Feedback.schema.js";
import Report, { REPORT_REASONS } from "../schema/Report.schema.js";
import RoomRequest from "../schema/RoomRequest.schema.js";
import PushSubscription from "../schema/PushSubscription.schema.js";
import PaymentOrder from "../schema/PaymentOrder.schema.js";
import {
  PLAN_CATALOG,
  createRazorpayOrder,
  getPlanById,
  getRazorpayConfig,
  isRazorpayConfigured,
  isRazorpayWebhookConfigured,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "../utils/razorpay.js";
import {
  getVapidConfig,
  isSafePushEndpoint,
  isWebPushConfigured,
  sendWebPushNotification,
} from "../utils/webPush.js";
import { getWarmupReply } from "../utils/warmupCompanion.js";
import {
  attachOptionalUser,
  requireAdminKey,
  requireAuth,
  requireAuthOrInvite,
  requireRole,
  signRoomInviteToken,
  signToken,
} from "../utils/auth.js";
import { createRateLimiter } from "../utils/rateLimit.js";
import {
  getFrontendBaseUrl,
  isAdminTelegramConfigured,
  isTelegramConfigured,
  sendTelegramCallInvite,
  sendTelegramLowRatingAlert,
  sendTelegramPasswordResetAlert,
  sendTelegramReportAlert,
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

const sanitizeStringArray = (value, { maxItems = 10, maxLen = 60 } = {}) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  if (value.length > maxItems) return null;
  const cleaned = [];
  for (const item of value) {
    if (typeof item !== "string") return null;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > maxLen) return null;
    cleaned.push(trimmed);
  }
  return [...new Set(cleaned)];
};

const toPublicListener = (listener) => ({
  id: listener._id,
  fullname: listener.fullname,
  email: listener.email,
  role: listener.role,
  status: listener.status,
  availability: listener.availability || "offline",
  age: listener.age,
  languages: listener.languages || [],
  hours: listener.hours || "",
  mode: listener.mode || [],
  experience: listener.experience || "",
  comfortAreas: listener.comfortAreas || [],
  whyListener: listener.whyListener || "",
  responseStyle: listener.responseStyle || "",
  ethicsAccepted: Boolean(listener.ethicsAccepted),
  bio: listener.bio || "",
  trainingCompleted: Boolean(listener.trainingCompleted),
  isActive: Boolean(listener.isActive),
  lastActiveAt: listener.lastActiveAt,
  createdAt: listener.createdAt,
});

export const recordListenerJoinedSession = async ({
  roomId,
  listenerId,
  listenerName,
}) => {
  if (!roomId || !ROOM_ID_PATTERN.test(roomId)) return null;
  const doc = await RoomRequest.findOne({ roomId });
  if (!doc || doc.listenerJoinedAt) return doc;

  const now = new Date();
  const createdMs = doc.createdAt ? new Date(doc.createdAt).getTime() : now.getTime();
  const timeToListenerJoinSec = Math.max(0, Math.round((now.getTime() - createdMs) / 1000));
  const updates = {
    listenerJoinedAt: now,
    timeToListenerJoinSec,
    ...(doc.status === "waiting" ? { status: "claimed" } : {}),
  };
  if (listenerId && mongoose.Types.ObjectId.isValid(listenerId) && !doc.claimedBy) {
    updates.claimedBy = listenerId;
  }
  if (listenerName && !doc.claimedByName) {
    updates.claimedByName = String(listenerName).slice(0, 100);
  }
  if (!doc.claimedAt) {
    updates.claimedAt = now;
  }
  return RoomRequest.findOneAndUpdate({ roomId }, updates, { new: true });
};

export const recordSessionEnded = async ({
  roomId,
  endedBy = "system",
  io = null,
}) => {
  if (!roomId || !ROOM_ID_PATTERN.test(roomId)) return null;
  const doc = await RoomRequest.findOne({ roomId });
  if (!doc || doc.status === "completed") return doc;

  const now = new Date();
  const startRef = doc.listenerJoinedAt || doc.claimedAt || doc.createdAt || now;
  const durationSec = Math.max(
    0,
    Math.round((now.getTime() - new Date(startRef).getTime()) / 1000)
  );
  const safeEndedBy = ["user", "listener", "system"].includes(endedBy)
    ? endedBy
    : "system";

  const updated = await RoomRequest.findOneAndUpdate(
    { roomId },
    {
      status: "completed",
      endedAt: now,
      completedAt: now,
      durationSec,
      endedBy: safeEndedBy,
    },
    { new: true }
  );

  if (io) {
    io.to("listeners-lobby").emit("room-request-updated", {
      roomId,
      status: "completed",
    });
  }
  return updated;
};

const toPublicFavoriteListener = (listener) => ({
  id: listener._id,
  fullname: listener.fullname,
  availability: listener.availability || "offline",
  languages: listener.languages || [],
  comfortAreas: listener.comfortAreas || [],
});

export const createApp = ({
  sendCallInvite = sendTelegramCallInvite,
  sendReportAlert = sendTelegramReportAlert,
  sendLowRatingAlert = sendTelegramLowRatingAlert,
  sendPasswordResetAlert = sendTelegramPasswordResetAlert,
  sendWebPush = sendWebPushNotification,
  warmupReply = getWarmupReply,
  createPaymentOrder = createRazorpayOrder,
} = {}) => {
  const app = express();

  app.disable("x-powered-by");

  if (process.env.TRUST_PROXY === "true" || process.env.TRUST_PROXY === "1") {
    app.set("trust proxy", 1);
  }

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

  const passwordResetLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: "Too many password reset requests. Please try again later.",
  });

  const warmupLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 25,
    message: "Too many warm-up prompts sent. Please take a slow breath and try again shortly.",
  });

  const paymentOrderLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: "Too many checkout attempts. Please wait a few minutes.",
  });

  // Mount Razorpay webhook with raw body BEFORE express.json so HMAC uses exact untouched bytes
  app.post(
    "/api/payments/razorpay/webhook",
    express.raw({ type: "application/json", limit: "64kb" }),
    asyncHandler(async (req, res) => {
      const { webhookSecret } = getRazorpayConfig();
      if (!webhookSecret) {
        return res.status(503).json({
          error: "Razorpay webhook secret is not configured on the server.",
        });
      }

      const signature = req.headers["x-razorpay-signature"];
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
      if (!signature || rawBody.length === 0) {
        return res.status(400).json({ error: "Missing webhook signature or payload." });
      }

      if (
        !verifyWebhookSignature({
          rawBody,
          signature: String(signature),
          webhookSecret,
        })
      ) {
        return res.status(401).json({ error: "Invalid webhook signature." });
      }

      let event;
      try {
        event = JSON.parse(rawBody.toString("utf8"));
      } catch {
        return res.status(400).json({ error: "Invalid webhook JSON payload." });
      }

      const eventType = event?.event || "";
      const eventId = String(req.headers["x-razorpay-event-id"] || "").slice(0, 128);
      const paymentEntity = event?.payload?.payment?.entity || null;
      const orderEntity = event?.payload?.order?.entity || null;
      const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id || "";
      const razorpayPaymentId = paymentEntity?.id || "";

      if (!razorpayOrderId) {
        return res.status(200).json({ received: true, ignored: true });
      }

      if (eventType === "payment.captured" || eventType === "order.paid") {
        // Atomic idempotency guard: entitlementGranted flips false -> true at most once
        const paidOrder = await PaymentOrder.findOneAndUpdate(
          { razorpayOrderId, entitlementGranted: false },
          {
            status: "paid",
            entitlementGranted: true,
            verifiedVia: "webhook",
            ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
            ...(eventId ? { webhookEventId: eventId } : {}),
            paidAt: new Date(),
          },
          { new: true }
        );

        if (!paidOrder) {
          return res.status(200).json({ received: true, duplicate: true });
        }

        const plan = getPlanById(paidOrder.planId);
        if (plan && paidOrder.userId) {
          const user = await User.findById(paidOrder.userId).select("entitlements");
          if (user) {
            const now = new Date();
            const amountInr = Math.round(paidOrder.amountPaise / 100);
            const currentExpiry = user.entitlements?.passExpiresAt
              ? new Date(user.entitlements.passExpiresAt)
              : null;
            const baseExpiry =
              currentExpiry && currentExpiry > now ? currentExpiry : now;
            const nextUpdates = {
              $inc: {
                "entitlements.totalPaidInr": amountInr,
                ...(plan.priorityCredits > 0
                  ? { "entitlements.priorityCredits": plan.priorityCredits }
                  : {}),
              },
            };
            if (plan.passDays > 0) {
              const newExpiry = new Date(
                baseExpiry.getTime() + plan.passDays * 24 * 60 * 60 * 1000
              );
              nextUpdates.$set = { "entitlements.passExpiresAt": newExpiry };
            }
            await User.findByIdAndUpdate(paidOrder.userId, nextUpdates);
          }
        }

        return res.status(200).json({
          received: true,
          entitlementGranted: true,
          orderId: razorpayOrderId,
        });
      }

      if (eventType === "payment.failed") {
        await PaymentOrder.findOneAndUpdate(
          { razorpayOrderId, status: { $nin: ["paid", "refunded"] } },
          {
            status: "failed",
            ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
          }
        );
        return res.status(200).json({ received: true, status: "failed" });
      }

      return res.status(200).json({ received: true, ignored: true });
    })
  );

  app.use(cors({ origin: corsOriginCheck }));
  app.use(express.json({ limit: "16kb" }));

  const dispatchWebPushAlerts = async ({
    roomId,
    callerName,
    topic,
    language,
    preferredListenerId,
    joinUrl,
  }) => {
    if (!isWebPushConfigured()) return { sentCount: 0 };
    try {
      const subs = await PushSubscription.find({}).limit(200);
      if (!Array.isArray(subs) || subs.length === 0) return { sentCount: 0 };

      const results = await Promise.allSettled(
        subs.map(async (sub) => {
          const isPreferred =
            preferredListenerId &&
            String(sub.listenerId) === String(preferredListenerId);
          const payload = {
            title: isPreferred
              ? "A returning user requested you"
              : "New EmoMate Support Request",
            body: `${callerName} · ${topic || "Just vent"} (${language || "English"})`,
            url: joinUrl,
            roomId,
          };
          const result = await sendWebPush(sub, payload);
          if (result?.gone && sub._id) {
            await PushSubscription.deleteOne({ _id: sub._id }).catch(() => {});
          }
          return result?.ok;
        })
      );
      const sentCount = results.filter(
        (r) => r.status === "fulfilled" && r.value
      ).length;
      return { sentCount };
    } catch {
      return { sentCount: 0 };
    }
  };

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
      webPushConfigured: isWebPushConfigured(),
      aiWarmupConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      razorpayConfigured: isRazorpayConfigured(),
      razorpayWebhookConfigured: isRazorpayWebhookConfigured(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  // Public server-authoritative micro-pack & pass catalog (never exposes secrets)
  app.get("/api/plans", (_req, res) => {
    return res.status(200).json({
      configured: isRazorpayConfigured(),
      webhookConfigured: isRazorpayWebhookConfigured(),
      plans: PLAN_CATALOG,
    });
  });

  // Create a Razorpay order using server-side catalog pricing (never trusts client amount)
  app.post(
    "/api/payments/razorpay/order",
    requireAuth,
    requireRole("user"),
    paymentOrderLimiter,
    asyncHandler(async (req, res) => {
      if (!isRazorpayConfigured()) {
        return res.status(503).json({
          error:
            "Razorpay payments are not configured on the server yet. Core peer support remains free.",
          configured: false,
        });
      }

      const body = isPlainObject(req.body) ? req.body : {};
      const plan = getPlanById(body.planId);
      if (!plan) {
        return res.status(400).json({ error: "Invalid plan selected." });
      }

      const receipt = `em_${String(req.user.sub).slice(-6)}_${Date.now()}`.slice(
        0,
        40
      );
      const order = await createPaymentOrder({
        amountPaise: plan.amountPaise,
        currency: plan.currency,
        receipt,
        notes: {
          planId: plan.id,
          userId: String(req.user.sub),
        },
      });

      if (!order?.id) {
        return res
          .status(502)
          .json({ error: "Could not create Razorpay order right now." });
      }

      await PaymentOrder.create({
        userId: req.user.sub,
        planId: plan.id,
        amountPaise: plan.amountPaise,
        currency: plan.currency,
        razorpayOrderId: order.id,
        status: "created",
        entitlementGranted: false,
      });

      return res.status(201).json({
        keyId: getRazorpayConfig().keyId,
        orderId: order.id,
        amountPaise: plan.amountPaise,
        currency: plan.currency,
        plan,
      });
    })
  );

  // Client checkout signature check only — DOES NOT grant entitlements (webhook-only!)
  app.post(
    "/api/payments/razorpay/verify-client",
    requireAuth,
    requireRole("user"),
    asyncHandler(async (req, res) => {
      if (!isRazorpayConfigured()) {
        return res.status(503).json({ error: "Razorpay is not configured." });
      }

      const body = isPlainObject(req.body) ? req.body : {};
      const orderId =
        typeof body.razorpay_order_id === "string"
          ? body.razorpay_order_id.trim()
          : "";
      const paymentId =
        typeof body.razorpay_payment_id === "string"
          ? body.razorpay_payment_id.trim()
          : "";
      const signature =
        typeof body.razorpay_signature === "string"
          ? body.razorpay_signature.trim()
          : "";

      if (!orderId || !paymentId || !signature) {
        return res.status(400).json({ error: "Missing Razorpay payment fields." });
      }

      if (!verifyPaymentSignature({ orderId, paymentId, signature })) {
        return res.status(400).json({ error: "Invalid payment signature." });
      }

      const orderDoc = await PaymentOrder.findOne({
        razorpayOrderId: orderId,
        userId: req.user.sub,
      });
      if (!orderDoc) {
        return res.status(404).json({ error: "Payment order not found." });
      }

      if (orderDoc.status === "created") {
        await PaymentOrder.findOneAndUpdate(
          { _id: orderDoc._id, status: "created" },
          { status: "signature_verified", razorpayPaymentId: paymentId }
        );
      }

      return res.status(200).json({
        verified: true,
        entitlementGranted: Boolean(orderDoc.entitlementGranted),
        status:
          orderDoc.status === "created" ? "signature_verified" : orderDoc.status,
        message: orderDoc.entitlementGranted
          ? "Payment verified and added to your account."
          : "Payment signature verified. Entitlements unlock as soon as Razorpay's server webhook confirms capture.",
      });
    })
  );

  // User entitlements & recent payment orders
  app.get(
    "/user/entitlements",
    requireAuth,
    requireRole("user"),
    asyncHandler(async (req, res) => {
      const user = await User.findById(req.user.sub).select("entitlements");
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      const passExpiresAt = user.entitlements?.passExpiresAt || null;
      const isPassActive = Boolean(
        passExpiresAt && new Date(passExpiresAt).getTime() > Date.now()
      );
      const orders = await PaymentOrder.find({ userId: req.user.sub })
        .select(
          "planId amountPaise currency razorpayOrderId status entitlementGranted paidAt createdAt"
        )
        .sort({ createdAt: -1 })
        .limit(10);

      return res.status(200).json({
        priorityCredits: Number(user.entitlements?.priorityCredits) || 0,
        passExpiresAt,
        isPassActive,
        totalPaidInr: Number(user.entitlements?.totalPaidInr) || 0,
        orders,
      });
    })
  );

  // Public VAPID key for listener Web Push subscriptions
  app.get("/api/push/public-key", (_req, res) => {
    const { publicKey } = getVapidConfig();
    const configured = isWebPushConfigured();
    return res.status(200).json({
      configured,
      publicKey: configured ? publicKey : null,
    });
  });

  // Optional AI / guided warm-up companion while waiting for a human listener
  app.post(
    "/api/warmup-companion",
    requireAuth,
    warmupLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const topic =
        typeof body.topic === "string" && body.topic.trim()
          ? body.topic.trim().slice(0, 60)
          : "Just vent";
      const message =
        typeof body.message === "string" ? body.message.trim().slice(0, 600) : "";
      const step = Number.isInteger(body.step) ? body.step : 0;

      const result = await warmupReply({ topic, message, step });
      return res.status(200).json(result);
    })
  );

  // WebRTC ICE server config (STUN defaults + optional TURN relay behind auth/invite)
  app.get("/api/ice-servers", requireAuthOrInvite, (_req, res) => {
    const iceServers = [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ];

    const rawTurnUrls = process.env.TURN_URL?.trim();
    let turnConfigured = false;
    if (rawTurnUrls) {
      const urls = rawTurnUrls
        .split(",")
        .map((u) => u.trim())
        .filter((u) => /^turns?:/i.test(u));
      if (urls.length > 0) {
        const turnServer = { urls };
        const username = process.env.TURN_USERNAME?.trim();
        const credential = process.env.TURN_CREDENTIAL?.trim();
        if (username) turnServer.username = username;
        if (credential) turnServer.credential = credential;
        iceServers.push(turnServer);
        turnConfigured = true;
      }
    }

    return res.status(200).json({ iceServers, turnConfigured });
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

  // Delete authenticated anonymous user account & unlink metadata
  app.delete(
    "/user/me",
    requireAuth,
    requireRole("user"),
    asyncHandler(async (req, res) => {
      const userId = req.user.sub;
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({ error: "Invalid user id" });
      }

      const deleted = await User.findByIdAndDelete(userId);
      if (!deleted) {
        return res.status(404).json({ error: "Account not found" });
      }

      await Promise.allSettled([
        RoomRequest.updateMany(
          { userId },
          { $unset: { userId: "" }, callerName: "Deleted user" }
        ),
        Feedback.updateMany({ userId }, { $unset: { userId: "" } }),
        PaymentOrder.updateMany({ userId }, { $unset: { userId: "" } }),
      ]);

      return res.status(200).json({
        deleted: true,
        message: "Your anonymous account has been deleted.",
      });
    })
  );

  // User metadata-only session history & favorite listeners
  app.get(
    "/user/sessions",
    requireAuth,
    requireRole("user"),
    asyncHandler(async (req, res) => {
      const userId = req.user.sub;
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({ error: "Invalid user id" });
      }

      const [sessions, userDoc] = await Promise.all([
        RoomRequest.find({ userId })
          .select(
            "roomId topic language status claimedBy claimedByName preferredListenerId preferredListenerName createdAt claimedAt listenerJoinedAt endedAt durationSec timeToListenerJoinSec rating"
          )
          .sort({ createdAt: -1 })
          .limit(25),
        User.findById(userId)
          .select("favoriteListeners")
          .populate({
            path: "favoriteListeners",
            match: { status: "approved", isActive: true },
            select: "fullname availability languages comfortAreas",
          }),
      ]);

      const favoriteListeners = Array.isArray(userDoc?.favoriteListeners)
        ? userDoc.favoriteListeners
            .filter(Boolean)
            .map(toPublicFavoriteListener)
        : [];

      return res.status(200).json({
        sessions,
        favoriteListeners,
      });
    })
  );

  app.post(
    "/user/favorites",
    requireAuth,
    requireRole("user"),
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { listenerId } = body;
      if (
        typeof listenerId !== "string" ||
        !mongoose.Types.ObjectId.isValid(listenerId)
      ) {
        return res.status(400).json({ error: "Invalid listenerId" });
      }

      const listener = await Listener.findOne({
        _id: listenerId,
        status: "approved",
        isActive: true,
      }).select("fullname availability languages comfortAreas");

      if (!listener) {
        return res.status(404).json({ error: "Listener not available" });
      }

      await User.findByIdAndUpdate(req.user.sub, {
        $addToSet: { favoriteListeners: listener._id },
      });

      return res.status(200).json({
        favorited: true,
        listener: toPublicFavoriteListener(listener),
      });
    })
  );

  app.delete(
    "/user/favorites/:listenerId",
    requireAuth,
    requireRole("user"),
    asyncHandler(async (req, res) => {
      const { listenerId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(listenerId)) {
        return res.status(400).json({ error: "Invalid listenerId" });
      }

      await User.findByIdAndUpdate(req.user.sub, {
        $pull: { favoriteListeners: listenerId },
      });

      return res.status(200).json({ favorited: false, listenerId });
    })
  );

  // Listener signup
  app.post(
    "/listener/signup",
    signupLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const {
        fullname: rawFullname,
        email: rawEmail,
        password,
        bio: rawBio,
        age: rawAge,
        languages: rawLanguages,
        hours: rawHours,
        mode: rawMode,
        experience: rawExperience,
        comfortAreas: rawComfortAreas,
        whyListener: rawWhyListener,
        responseStyle: rawResponseStyle,
        ethicsAccepted: rawEthicsAccepted,
      } = body;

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

      let age;
      if (rawAge !== undefined && rawAge !== null && rawAge !== "") {
        const parsedAge = Number(rawAge);
        if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 100) {
          return res
            .status(400)
            .json({ error: "Listeners must be at least 18 years old." });
        }
        age = parsedAge;
      }

      const languages = sanitizeStringArray(rawLanguages, { maxItems: 10, maxLen: 40 });
      if (languages === null) {
        return res.status(400).json({ error: "Invalid languages selection." });
      }

      const mode = sanitizeStringArray(rawMode, { maxItems: 5, maxLen: 40 });
      if (mode === null) {
        return res.status(400).json({ error: "Invalid support mode selection." });
      }

      const comfortAreas = sanitizeStringArray(rawComfortAreas, {
        maxItems: 12,
        maxLen: 50,
      });
      if (comfortAreas === null) {
        return res.status(400).json({ error: "Invalid comfort areas selection." });
      }

      const hours =
        typeof rawHours === "string" ? rawHours.trim().slice(0, 40) : undefined;
      const experience =
        typeof rawExperience === "string"
          ? rawExperience.trim().slice(0, 100)
          : undefined;
      const whyListener =
        typeof rawWhyListener === "string"
          ? rawWhyListener.trim().slice(0, 1000)
          : undefined;
      const responseStyle =
        typeof rawResponseStyle === "string"
          ? rawResponseStyle.trim().slice(0, 1000)
          : undefined;

      const isOnboardingSubmission =
        rawAge !== undefined ||
        rawLanguages !== undefined ||
        rawEthicsAccepted !== undefined;
      if (isOnboardingSubmission && rawEthicsAccepted !== true) {
        return res.status(400).json({
          error: "Please accept EmoMate's safety & ethics guidelines.",
        });
      }

      const email = normalizeEmail(rawEmail);
      const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

      try {
        const listener = new Listener({
          fullname,
          email,
          password: hashedPassword,
          bio,
          age,
          languages,
          hours,
          mode,
          experience,
          comfortAreas,
          whyListener,
          responseStyle,
          ethicsAccepted: Boolean(rawEthicsAccepted),
          availability: "offline",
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
          availability: listener.availability || "offline",
          languages: listener.languages || [],
          comfortAreas: listener.comfortAreas || [],
        },
      });
    })
  );

  // Listener forgot password (sends single-use expiring link to admin Telegram)
  app.post(
    "/listener/forgot-password",
    passwordResetLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { email: rawEmail } = body;

      if (typeof rawEmail !== "string" || !isValidEmail(rawEmail)) {
        return res.status(400).json({ error: "Please enter a valid email." });
      }

      const email = normalizeEmail(rawEmail);
      const listener = await Listener.findOne({ email });

      if (listener) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto
          .createHash("sha256")
          .update(rawToken)
          .digest("hex");
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

        await Listener.findByIdAndUpdate(listener._id, {
          resetPasswordTokenHash: tokenHash,
          resetPasswordExpiresAt: expiresAt,
        });

        const resetUrl = `${getFrontendBaseUrl()}/listener-reset-password?token=${encodeURIComponent(
          rawToken
        )}`;

        if (isAdminTelegramConfigured()) {
          Promise.resolve(
            sendPasswordResetAlert({ email: listener.email, resetUrl })
          ).catch(() => {});
        }
      }

      return res.status(200).json({
        message:
          "If that listener account exists, a password reset link has been sent for review.",
      });
    })
  );

  // Listener complete password reset using single-use token
  app.post(
    "/listener/reset-password",
    passwordResetLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { token, password } = body;

      if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token.trim())) {
        return res.status(400).json({ error: "Invalid or expired reset token." });
      }

      const passwordCheck = validatePassword(password);
      if (!passwordCheck.valid) {
        return res.status(400).json({ error: passwordCheck.error });
      }

      const tokenHash = crypto
        .createHash("sha256")
        .update(token.trim())
        .digest("hex");

      const listener = await Listener.findOne({
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: { $gt: new Date() },
      });

      if (!listener) {
        return res.status(400).json({ error: "Invalid or expired reset token." });
      }

      const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
      await Listener.findByIdAndUpdate(listener._id, {
        password: hashedPassword,
        $unset: { resetPasswordTokenHash: "", resetPasswordExpiresAt: "" },
      });

      return res.status(200).json({
        message: "Password updated successfully. You can sign in now.",
      });
    })
  );

  // Public aggregate of listener availability (no personal info or emails)
  app.get(
    "/listeners/online-summary",
    asyncHandler(async (_req, res) => {
      const activeListeners = await Listener.find(
        { status: "approved", isActive: true, availability: { $in: ["online", "busy"] } },
        "availability languages"
      );

      let onlineCount = 0;
      let busyCount = 0;
      const languageSet = new Set();

      for (const l of activeListeners) {
        if (l.availability === "online") onlineCount += 1;
        if (l.availability === "busy") busyCount += 1;
        for (const lang of l.languages || []) {
          if (l.availability === "online") languageSet.add(lang);
        }
      }

      return res.status(200).json({
        onlineCount,
        busyCount,
        languages: [...languageSet],
      });
    })
  );

  // Authenticated listener profile
  app.get(
    "/listener/me",
    requireAuth,
    requireRole("listener"),
    asyncHandler(async (req, res) => {
      const listener = await Listener.findById(req.user.sub).select("-password");
      if (!listener) {
        return res.status(404).json({ error: "Listener not found" });
      }
      return res.status(200).json({ listener: toPublicListener(listener) });
    })
  );

  // Authenticated listener availability toggle
  app.patch(
    "/listener/availability",
    requireAuth,
    requireRole("listener"),
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const { availability } = body;

      if (
        typeof availability !== "string" ||
        !LISTENER_AVAILABILITIES.includes(availability)
      ) {
        return res.status(400).json({
          error: "Availability must be 'online', 'busy', or 'offline'.",
        });
      }

      const listener = await Listener.findByIdAndUpdate(
        req.user.sub,
        { availability, lastActiveAt: new Date() },
        { new: true }
      ).select("-password");

      if (!listener) {
        return res.status(404).json({ error: "Listener not found" });
      }

      const io = app.get("io");
      if (io) {
        const onlineCount = await Listener.countDocuments({
          status: "approved",
          isActive: true,
          availability: "online",
        });
        io.emit("listeners-online-count", { onlineCount });
      }

      return res.status(200).json({
        availability: listener.availability,
        listener: toPublicListener(listener),
      });
    })
  );

  // Listener metadata-only session history & KPI stats
  app.get(
    "/listener/sessions",
    requireAuth,
    requireRole("listener"),
    asyncHandler(async (req, res) => {
      const listenerId = req.user.sub;
      const sessions = await RoomRequest.find({ claimedBy: listenerId })
        .select(
          "roomId callerName topic language status createdAt claimedAt listenerJoinedAt endedAt durationSec timeToListenerJoinSec rating"
        )
        .sort({ createdAt: -1 })
        .limit(25);

      const completed = sessions.filter((s) => s.status === "completed");
      const joinTimes = sessions
        .map((s) => s.timeToListenerJoinSec)
        .filter((n) => typeof n === "number" && Number.isFinite(n));
      const durations = completed
        .map((s) => s.durationSec)
        .filter((n) => typeof n === "number" && Number.isFinite(n));
      const ratings = sessions
        .map((s) => s.rating)
        .filter((n) => typeof n === "number" && n >= 1 && n <= 5);

      const avg = (arr) =>
        arr.length > 0
          ? Number((arr.reduce((sum, val) => sum + val, 0) / arr.length).toFixed(1))
          : 0;

      return res.status(200).json({
        sessions,
        stats: {
          totalCompleted: completed.length,
          avgTimeToJoinSec: Math.round(avg(joinTimes)),
          avgDurationSec: Math.round(avg(durations)),
          avgRating: avg(ratings),
        },
      });
    })
  );

  // Save/update a Web Push subscription for an authenticated listener
  app.post(
    "/listener/push-subscribe",
    requireAuth,
    requireRole("listener"),
    asyncHandler(async (req, res) => {
      if (!isWebPushConfigured()) {
        return res.status(503).json({
          error: "Web Push notifications are not configured on the server yet.",
        });
      }

      const body = isPlainObject(req.body) ? req.body : {};
      const { endpoint, keys } = body;
      if (
        typeof endpoint !== "string" ||
        endpoint.trim().length > 1024 ||
        !isSafePushEndpoint(endpoint.trim())
      ) {
        return res.status(400).json({ error: "Invalid push subscription endpoint." });
      }
      if (
        !isPlainObject(keys) ||
        typeof keys.p256dh !== "string" ||
        !keys.p256dh.trim() ||
        typeof keys.auth !== "string" ||
        !keys.auth.trim()
      ) {
        return res.status(400).json({ error: "Invalid push subscription keys." });
      }

      await PushSubscription.findOneAndUpdate(
        { endpoint: endpoint.trim() },
        {
          listenerId: req.user.sub,
          endpoint: endpoint.trim(),
          keys: {
            p256dh: keys.p256dh.trim().slice(0, 256),
            auth: keys.auth.trim().slice(0, 128),
          },
          userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
        },
        { upsert: true, new: true }
      );

      return res.status(201).json({ subscribed: true });
    })
  );

  app.delete(
    "/listener/push-unsubscribe",
    requireAuth,
    requireRole("listener"),
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
      if (!endpoint) {
        return res.status(400).json({ error: "Endpoint is required." });
      }
      await PushSubscription.deleteOne({
        endpoint,
        listenerId: req.user.sub,
      });
      return res.status(200).json({ subscribed: false });
    })
  );

  // Create or update a waiting room request with topic & language context
  app.post(
    "/rooms/request",
    requireAuth,
    roomInviteLimiter,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const {
        roomId: rawRoomId,
        topic: rawTopic,
        language: rawLanguage,
        preferredListenerId: rawPreferredId,
        usePriority: rawUsePriority,
      } = body;

      if (typeof rawRoomId !== "string" || !ROOM_ID_PATTERN.test(rawRoomId.trim())) {
        return res.status(400).json({
          error:
            "Invalid roomId. Use 3-128 letters, numbers, hyphens, or underscores.",
        });
      }

      const roomId = rawRoomId.trim();
      const topic =
        typeof rawTopic === "string" && rawTopic.trim()
          ? rawTopic.trim().slice(0, 60)
          : "Just vent";
      const language =
        typeof rawLanguage === "string" && rawLanguage.trim()
          ? rawLanguage.trim().slice(0, 40)
          : "English";
      const callerName =
        req.user?.username || req.user?.fullname || "Anonymous";
      const userId =
        req.user?.sub && mongoose.Types.ObjectId.isValid(req.user.sub)
          ? req.user.sub
          : undefined;

      let preferredListenerId;
      let preferredListenerName;
      if (
        typeof rawPreferredId === "string" &&
        rawPreferredId.trim() &&
        mongoose.Types.ObjectId.isValid(rawPreferredId.trim())
      ) {
        const preferred = await Listener.findOne({
          _id: rawPreferredId.trim(),
          status: "approved",
          isActive: true,
        }).select("fullname");
        if (preferred) {
          preferredListenerId = preferred._id;
          preferredListenerName = preferred.fullname;
        }
      }

      let isPriority = false;
      if (rawUsePriority === true && req.user?.role === "user" && userId) {
        const userEnt = await User.findById(userId).select("entitlements");
        const passExpiresAt = userEnt?.entitlements?.passExpiresAt;
        if (passExpiresAt && new Date(passExpiresAt).getTime() > Date.now()) {
          isPriority = true;
        } else {
          const decremented = await User.findOneAndUpdate(
            { _id: userId, "entitlements.priorityCredits": { $gte: 1 } },
            { $inc: { "entitlements.priorityCredits": -1 } },
            { new: true }
          );
          if (decremented) {
            isPriority = true;
          }
        }
      }

      const updatePayload = {
        roomId,
        userId,
        callerName,
        topic,
        language,
        status: "waiting",
        isPriority,
        createdAt: new Date(),
        ...(preferredListenerId
          ? { preferredListenerId, preferredListenerName }
          : {}),
        $unset: {
          claimedBy: "",
          claimedByName: "",
          claimedAt: "",
          listenerJoinedAt: "",
          timeToListenerJoinSec: "",
          endedAt: "",
          completedAt: "",
          durationSec: "",
          endedBy: "",
          ...(!preferredListenerId
            ? { preferredListenerId: "", preferredListenerName: "" }
            : {}),
        },
      };

      const request = await RoomRequest.findOneAndUpdate(
        { roomId },
        updatePayload,
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );

      const io = app.get("io");
      if (io) {
        io.to("listeners-lobby").emit("room-request-updated", {
          roomId: request.roomId,
          status: request.status,
          preferredListenerId: request.preferredListenerId || null,
        });
      }

      // Automatically notify listeners via Telegram & Web Push when a user opens a private room
      let telegramNotified = false;
      let webPushNotified = 0;
      const now = Date.now();
      const cooldownUntil = roomInviteTimestamps.get(roomId);
      const canNotify = !cooldownUntil || now >= cooldownUntil;
      if (canNotify && (isTelegramConfigured() || isWebPushConfigured())) {
        const inviteToken = signRoomInviteToken({ roomId, role: "listener" });
        const joinUrl = `${getFrontendBaseUrl()}/room/${encodeURIComponent(
          roomId
        )}?name=Listener&invite=${encodeURIComponent(inviteToken)}`;

        if (isTelegramConfigured()) {
          try {
            const result = await sendCallInvite({
              roomId,
              callerName,
              topic,
              language,
              preferredListenerName,
              isPriority,
              joinUrl,
            });
            if (result && result.sentCount > 0) {
              telegramNotified = true;
            }
          } catch {
            // Non-blocking: room request still succeeds even if Telegram fails
          }
        }

        if (isWebPushConfigured()) {
          const pushRes = await dispatchWebPushAlerts({
            roomId,
            callerName,
            topic,
            language,
            preferredListenerId,
            joinUrl,
          });
          webPushNotified = pushRes.sentCount;
        }

        if (telegramNotified || webPushNotified > 0) {
          roomInviteTimestamps.set(roomId, now + callInviteCooldownMs);
        }
      }

      return res.status(201).json({
        request,
        telegramNotified,
        webPushNotified,
      });
    })
  );

  // List active waiting room requests for listeners
  app.get(
    "/rooms/requests",
    requireAuth,
    requireRole("listener"),
    asyncHandler(async (req, res) => {
      const listenerId = req.user.sub;
      const requests = await RoomRequest.find({
        $or: [
          { status: "waiting" },
          { status: "claimed", claimedBy: listenerId },
        ],
      })
        .sort({ isPriority: -1, createdAt: -1 })
        .limit(30);

      return res.status(200).json({ requests });
    })
  );

  // Public room status (non-sensitive context + claimed status only)
  app.get(
    "/rooms/:roomId/status",
    asyncHandler(async (req, res) => {
      const roomId = req.params.roomId?.trim();
      if (!roomId || !ROOM_ID_PATTERN.test(roomId)) {
        return res.status(400).json({ error: "Invalid roomId" });
      }
      const request = await RoomRequest.findOne({ roomId }).select(
        "roomId status topic language claimedBy claimedByName preferredListenerId preferredListenerName claimedAt listenerJoinedAt timeToListenerJoinSec endedAt durationSec rating createdAt"
      );
      if (!request) {
        return res.status(200).json({ roomId, status: "unknown" });
      }
      return res.status(200).json({
        roomId: request.roomId,
        status: request.status,
        topic: request.topic,
        language: request.language,
        listenerId: request.claimedBy || null,
        claimedByName: request.claimedByName || null,
        preferredListenerId: request.preferredListenerId || null,
        preferredListenerName: request.preferredListenerName || null,
        claimedAt: request.claimedAt || null,
        listenerJoinedAt: request.listenerJoinedAt || null,
        timeToListenerJoinSec: request.timeToListenerJoinSec ?? null,
        endedAt: request.endedAt || null,
        durationSec: request.durationSec ?? null,
        rating: request.rating ?? null,
        createdAt: request.createdAt || null,
      });
    })
  );

  // Explicitly mark a session completed with duration metadata (no message content)
  app.post(
    "/rooms/:roomId/end",
    requireAuthOrInvite,
    asyncHandler(async (req, res) => {
      const roomId = req.params.roomId?.trim();
      if (!roomId || !ROOM_ID_PATTERN.test(roomId)) {
        return res.status(400).json({ error: "Invalid roomId" });
      }
      if (!req.user && req.invite && req.invite.roomId !== roomId) {
        return res.status(403).json({ error: "Invite token is not valid for this room" });
      }

      const endedBy =
        req.user?.role === "listener" || req.invite ? "listener" : "user";
      const updated = await recordSessionEnded({
        roomId,
        endedBy,
        io: app.get("io"),
      });

      return res.status(200).json({
        ended: true,
        durationSec: updated?.durationSec ?? null,
      });
    })
  );

  // Atomically claim a waiting room as an approved listener
  app.post(
    "/rooms/:roomId/claim",
    requireAuth,
    requireRole("listener"),
    asyncHandler(async (req, res) => {
      const roomId = req.params.roomId?.trim();
      if (!roomId || !ROOM_ID_PATTERN.test(roomId)) {
        return res.status(400).json({ error: "Invalid roomId" });
      }

      const listenerName = req.user?.fullname || "Listener";
      const listenerId = req.user.sub;

      const claimed = await RoomRequest.findOneAndUpdate(
        {
          roomId,
          $or: [{ status: "waiting" }, { status: "claimed", claimedBy: listenerId }],
        },
        {
          status: "claimed",
          claimedBy: listenerId,
          claimedByName: listenerName,
          claimedAt: new Date(),
        },
        { new: true }
      );

      if (!claimed) {
        return res.status(409).json({
          error: "This room has already been claimed by another listener.",
        });
      }

      const inviteToken = signRoomInviteToken({ roomId, role: "listener" });
      const joinUrl = `${getFrontendBaseUrl()}/room/${encodeURIComponent(
        roomId
      )}?name=${encodeURIComponent(listenerName)}&invite=${encodeURIComponent(
        inviteToken
      )}`;

      const io = app.get("io");
      if (io) {
        io.to(roomId).emit("room-claimed", {
          roomId,
          listenerName,
        });
        io.to("listeners-lobby").emit("room-request-updated", {
          roomId,
          status: "claimed",
          claimedByName: listenerName,
        });
      }

      return res.status(200).json({
        claimed: true,
        request: claimed,
        inviteToken,
        joinUrl,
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
      const topic =
        typeof body.topic === "string" && body.topic.trim()
          ? body.topic.trim().slice(0, 60)
          : undefined;
      const language =
        typeof body.language === "string" && body.language.trim()
          ? body.language.trim().slice(0, 40)
          : undefined;
      const inviteToken = signRoomInviteToken({ roomId, role: "listener" });
      const joinUrl = `${getFrontendBaseUrl()}/room/${encodeURIComponent(
        roomId
      )}?name=Listener&invite=${encodeURIComponent(inviteToken)}`;

      const result = await sendCallInvite({
        roomId,
        callerName,
        topic,
        language,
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

        if (safeRoomId) {
          Promise.resolve(
            RoomRequest.findOneAndUpdate({ roomId: safeRoomId }, { rating })
          ).catch(() => {});
        }

        if (rating <= 2 && isAdminTelegramConfigured()) {
          Promise.resolve(
            sendLowRatingAlert({
              rating,
              experience: safeExperience,
              feeling: safeFeeling,
              thoughts: safeThoughts,
              roomId: safeRoomId,
            })
          ).catch(() => {});
        }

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

        if (isAdminTelegramConfigured()) {
          Promise.resolve(
            sendReportAlert({
              reason,
              details: safeDetails,
              roomId: safeRoomId,
              listenerId: safeListenerId,
            })
          ).catch(() => {});
        }

        return res.status(201).json({
          message: "Report submitted safely. Our team will review it.",
          reportId: saved._id,
        });
      } catch (err) {
        return handleMongooseError(err, res, "Report could not be saved");
      }
    })
  );

  // Admin endpoints (protected by ADMIN_KEY env secret)
  app.post("/admin/verify", requireAdminKey, (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get(
    "/admin/overview",
    requireAdminKey,
    asyncHandler(async (_req, res) => {
      const [
        pendingListeners,
        approvedListeners,
        rejectedListeners,
        onlineListeners,
        openReports,
        totalFeedbacks,
        waitingRooms,
        totalCompletedSessions,
        ratingAgg,
        sessionAgg,
      ] = await Promise.all([
        Listener.countDocuments({ status: "pending" }),
        Listener.countDocuments({ status: "approved" }),
        Listener.countDocuments({ status: "rejected" }),
        Listener.countDocuments({
          status: "approved",
          isActive: true,
          availability: "online",
        }),
        Report.countDocuments({ status: "open" }),
        Feedback.countDocuments({}),
        RoomRequest.countDocuments({ status: "waiting" }),
        RoomRequest.countDocuments({ status: "completed" }),
        Feedback.aggregate([
          { $group: { _id: null, avgRating: { $avg: "$rating" } } },
        ]),
        RoomRequest.aggregate([
          {
            $group: {
              _id: null,
              avgTimeToJoinSec: { $avg: "$timeToListenerJoinSec" },
              avgDurationSec: { $avg: "$durationSec" },
            },
          },
        ]),
      ]);

      return res.status(200).json({
        pendingListeners,
        approvedListeners,
        rejectedListeners,
        onlineListeners,
        openReports,
        totalFeedbacks,
        waitingRooms,
        totalCompletedSessions,
        avgTimeToJoinSec: sessionAgg?.[0]?.avgTimeToJoinSec
          ? Math.round(sessionAgg[0].avgTimeToJoinSec)
          : 0,
        avgDurationSec: sessionAgg?.[0]?.avgDurationSec
          ? Math.round(sessionAgg[0].avgDurationSec)
          : 0,
        avgRating: ratingAgg?.[0]?.avgRating
          ? Number(ratingAgg[0].avgRating.toFixed(1))
          : 0,
      });
    })
  );

  app.get(
    "/admin/sessions",
    requireAdminKey,
    asyncHandler(async (_req, res) => {
      const sessions = await RoomRequest.find({})
        .select(
          "roomId callerName topic language status claimedByName preferredListenerName createdAt claimedAt listenerJoinedAt endedAt durationSec timeToListenerJoinSec rating endedBy"
        )
        .sort({ createdAt: -1 })
        .limit(50);
      return res.status(200).json({ sessions });
    })
  );

  app.get(
    "/admin/listeners",
    requireAdminKey,
    asyncHandler(async (req, res) => {
      const filter = {};
      if (
        typeof req.query.status === "string" &&
        ["pending", "approved", "rejected"].includes(req.query.status)
      ) {
        filter.status = req.query.status;
      }

      const listeners = await Listener.find(filter)
        .select("-password")
        .sort({ createdAt: -1 })
        .limit(100);

      return res.status(200).json({
        listeners: listeners.map(toPublicListener),
      });
    })
  );

  app.patch(
    "/admin/listeners/:id",
    requireAdminKey,
    asyncHandler(async (req, res) => {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: "Invalid listener id" });
      }

      const body = isPlainObject(req.body) ? req.body : {};
      const updates = {};

      if (body.status !== undefined) {
        if (!["pending", "approved", "rejected"].includes(body.status)) {
          return res.status(400).json({ error: "Invalid status value" });
        }
        updates.status = body.status;
      }
      if (body.isActive !== undefined) {
        if (typeof body.isActive !== "boolean") {
          return res.status(400).json({ error: "isActive must be boolean" });
        }
        updates.isActive = body.isActive;
        if (!body.isActive) {
          updates.availability = "offline";
        }
      }
      if (body.trainingCompleted !== undefined) {
        if (typeof body.trainingCompleted !== "boolean") {
          return res
            .status(400)
            .json({ error: "trainingCompleted must be boolean" });
        }
        updates.trainingCompleted = body.trainingCompleted;
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: "No valid fields to update" });
      }

      const updated = await Listener.findByIdAndUpdate(id, updates, {
        new: true,
      }).select("-password");

      if (!updated) {
        return res.status(404).json({ error: "Listener not found" });
      }

      return res.status(200).json({ listener: toPublicListener(updated) });
    })
  );

  app.get(
    "/admin/feedbacks",
    requireAdminKey,
    asyncHandler(async (_req, res) => {
      const feedbacks = await Feedback.find({})
        .sort({ createdAt: -1 })
        .limit(50);
      return res.status(200).json({ feedbacks });
    })
  );

  app.get(
    "/admin/reports",
    requireAdminKey,
    asyncHandler(async (_req, res) => {
      const reports = await Report.find({}).sort({ createdAt: -1 }).limit(50);
      return res.status(200).json({ reports });
    })
  );

  app.patch(
    "/admin/reports/:id",
    requireAdminKey,
    asyncHandler(async (req, res) => {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: "Invalid report id" });
      }

      const body = isPlainObject(req.body) ? req.body : {};
      if (!["open", "reviewed", "resolved"].includes(body.status)) {
        return res.status(400).json({ error: "Invalid report status" });
      }

      const report = await Report.findByIdAndUpdate(
        id,
        { status: body.status },
        { new: true }
      );
      if (!report) {
        return res.status(404).json({ error: "Report not found" });
      }
      return res.status(200).json({ report });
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
