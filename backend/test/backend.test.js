import test, { describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import bcrypt from "bcrypt";

import User from "../schema/User.schema.js";
import Listener from "../schema/Listener.schema.js";
import Feedback from "../schema/Feedback.schema.js";
import Report from "../schema/Report.schema.js";
import RoomRequest from "../schema/RoomRequest.schema.js";
import PushSubscription from "../schema/PushSubscription.schema.js";
import PaymentOrder from "../schema/PaymentOrder.schema.js";
import { createApp } from "../config/app.js";
import initSocket from "../socket/socket.js";
import {
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "../utils/razorpay.js";
import {
  buildVapidAuthHeader,
  encryptWebPushPayload,
  generateVapidKeys,
  isSafePushEndpoint,
} from "../utils/webPush.js";
import {
  signRoomInviteToken,
  signToken,
  verifyRoomInviteToken,
  verifyToken,
} from "../utils/auth.js";
import { createRateLimiter } from "../utils/rateLimit.js";
import {
  isValidEmail,
  isValidUsername,
  validatePassword,
  corsOriginCheck,
} from "../utils/validation.js";
import { sendTelegramCallInvite, escapeHtml } from "../utils/telegram.js";

process.env.JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";

const startTestServer = async (appOptions) => {
  const app = createApp(appOptions);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { server, baseUrl };
};

const closeServer = (server) =>
  new Promise((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );

const jsonFetch = async (url, options = {}) => {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let body = text;
  try {
    body = JSON.parse(text);
  } catch {
    // plain text response
  }
  return { status: res.status, headers: res.headers, body };
};

const createFakeSocketHarness = () => {
  const middlewares = [];
  let connectionHandler = null;
  const rooms = new Map();
  const socketMap = new Map();

  const io = {
    sockets: { adapter: { rooms }, sockets: socketMap },
    use(fn) {
      middlewares.push(fn);
    },
    on(event, fn) {
      if (event === "connection") connectionHandler = fn;
    },
  };

  initSocket(io);

  const connectSocket = async (id, handshake = {}) => {
    const handlers = new Map();
    const emitted = [];
    const roomEmits = [];
    const socket = {
      id,
      handshake: { auth: {}, headers: {}, ...handshake },
      data: {},
      rooms: new Set([id]),
      on(event, fn) {
        handlers.set(event, fn);
      },
      emit(event, ...args) {
        emitted.push({ event, args });
      },
      join(roomId) {
        socket.rooms.add(roomId);
        if (!rooms.has(roomId)) rooms.set(roomId, new Set());
        rooms.get(roomId).add(id);
      },
      leave(roomId) {
        socket.rooms.delete(roomId);
        const set = rooms.get(roomId);
        if (set) {
          set.delete(id);
          if (set.size === 0) rooms.delete(roomId);
        }
      },
      to(roomId) {
        return {
          emit(event, ...args) {
            roomEmits.push({ roomId, event, args });
          },
        };
      },
      trigger(event, ...args) {
        const fn = handlers.get(event);
        if (fn) fn(...args);
      },
      emitted,
      roomEmits,
    };

    for (const mw of middlewares) {
      await new Promise((resolve, reject) => {
        mw(socket, (err) => (err ? reject(err) : resolve()));
      });
    }

    socketMap.set(id, socket);
    connectionHandler(socket);
    return socket;
  };

  return { connectSocket, rooms };
};

describe("Schemas", () => {
  test("User schema trims/lowercases username and enforces role enum", () => {
    const user = new User({ username: "  SilentMoon42  ", password: "hashedpassword" });
    assert.equal(user.username, "silentmoon42");
    assert.equal(user.role, "user");
    assert.equal(user.validateSync(), undefined);

    const shortUser = new User({ username: "  ab  ", password: "hashedpassword" });
    assert.ok(shortUser.validateSync()?.errors?.username);

    const badRole = new User({
      username: "validuser",
      password: "hashedpassword",
      role: "admin",
    });
    assert.ok(badRole.validateSync()?.errors?.role);
  });

  test("Listener schema trims/lowercases email and defaults role to lowercase listener", () => {
    const listener = new Listener({
      fullname: "  Alice Smith  ",
      email: "  Alice+Test@Example.INFO  ",
      password: "hashedpassword",
    });
    assert.equal(listener.fullname, "Alice Smith");
    assert.equal(listener.email, "alice+test@example.info");
    assert.equal(listener.role, "listener");
    assert.equal(listener.validateSync(), undefined);

    const badFullname = new Listener({
      fullname: "   ",
      email: "a@b.com",
      password: "hashedpassword",
    });
    assert.ok(badFullname.validateSync()?.errors?.fullname);
  });
});

describe("Validation helpers", () => {
  test("isValidEmail handles modern emails and avoids ReDoS", () => {
    assert.equal(isValidEmail("user+tag@gmail.com"), true);
    assert.equal(isValidEmail("alice@example.info"), true);
    assert.equal(isValidEmail("alice@sub.example.online"), true);
    assert.equal(isValidEmail("bad"), false);
    assert.equal(isValidEmail("a..b@example.com"), false);
    assert.equal(isValidEmail(".a@example.com"), false);
    assert.equal(isValidEmail("a@-example.com"), false);
    assert.equal(isValidEmail("a b@example.com"), false);
    assert.equal(isValidEmail(undefined), false);
    assert.equal(isValidEmail({ $ne: "" }), false);

    const start = Date.now();
    assert.equal(isValidEmail(`${"a.".repeat(50)}!@example.com`), false);
    assert.ok(Date.now() - start < 100);
  });

  test("validatePassword rejects undefined, short, and >72-byte passwords", () => {
    assert.equal(validatePassword(undefined).valid, false);
    assert.equal(validatePassword(null).valid, false);
    assert.equal(validatePassword("12345").valid, false);
    assert.equal(validatePassword("123456").valid, true);
    assert.equal(validatePassword("a".repeat(73)).valid, false);
    assert.equal(validatePassword("😀".repeat(19)).valid, false); // 76 UTF-8 bytes
  });

  test("isValidUsername rejects whitespace, arrays, objects, and bad chars", () => {
    assert.equal(isValidUsername("SilentMoon421"), true);
    assert.equal(isValidUsername("calm_moon-1"), true);
    assert.equal(isValidUsername("   "), false);
    assert.equal(isValidUsername("ab"), false);
    assert.equal(isValidUsername("a".repeat(31)), false);
    assert.equal(isValidUsername("bad name"), false);
    assert.equal(isValidUsername(["abc"]), false);
    assert.equal(isValidUsername({ $ne: "" }), false);
  });

  test("corsOriginCheck allows configured origins and blocks others", () => {
    let allowed;
    corsOriginCheck(undefined, (_err, result) => {
      allowed = result;
    });
    assert.equal(allowed, true);

    corsOriginCheck("https://emomate.vercel.app", (_err, result) => {
      allowed = result;
    });
    assert.equal(allowed, true);

    corsOriginCheck("https://evil.example", (_err, result) => {
      allowed = result;
    });
    assert.equal(allowed, false);
  });
});

describe("HTTP routes", () => {
  const servers = [];

  afterEach(async (t) => {
    t.mock.restoreAll();
    while (servers.length > 0) {
      await closeServer(servers.pop());
    }
  });

  test("root, 404, malformed JSON, and x-powered-by disabled", async () => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    const root = await fetch(`${baseUrl}/`);
    assert.equal(root.status, 200);
    assert.equal(root.headers.get("x-powered-by"), null);

    const missing = await jsonFetch(`${baseUrl}/does-not-exist`);
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.body, { error: "Route not found" });

    const malformed = await jsonFetch(`${baseUrl}/user/login`, {
      method: "POST",
      body: "{bad-json",
    });
    assert.equal(malformed.status, 400);
    assert.deepEqual(malformed.body, { error: "Invalid JSON payload" });
  });

  test("generate-username succeeds and returns 503 when pool is exhausted", async (t) => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    t.mock.method(User, "exists", async () => null);
    const ok = await jsonFetch(`${baseUrl}/user/generate-username`);
    assert.equal(ok.status, 200);
    assert.equal(typeof ok.body.username, "string");

    t.mock.restoreAll();
    t.mock.method(User, "exists", async () => ({ _id: "1" }));
    const exhausted = await jsonFetch(`${baseUrl}/user/generate-username`);
    assert.equal(exhausted.status, 503);
  });

  test("check-username rejects invalid types and catches DB errors", async (t) => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    const arr = await jsonFetch(`${baseUrl}/user/check-username?username=abc&username=def`);
    assert.equal(arr.status, 400);

    const obj = await jsonFetch(`${baseUrl}/user/check-username?username[$ne]=x`);
    assert.equal(obj.status, 400);

    t.mock.method(User, "exists", async (filter) => {
      assert.equal(filter.username, "silentmoon");
      return null;
    });
    const ok = await jsonFetch(`${baseUrl}/user/check-username?username=%20SilentMoon%20`);
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body, { available: true });

    t.mock.restoreAll();
    t.mock.method(User, "exists", async () => {
      throw new Error("secret db error");
    });
    const dbErr = await jsonFetch(`${baseUrl}/user/check-username?username=SilentMoon`);
    assert.equal(dbErr.status, 500);
    assert.deepEqual(dbErr.body, { error: "Internal server error" });
  });

  test("user signup validates inputs, handles race condition, and issues JWT", async (t) => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    assert.equal(
      (await jsonFetch(`${baseUrl}/user/signup`, { method: "POST", body: "{}" })).status,
      400
    );
    assert.equal(
      (
        await jsonFetch(`${baseUrl}/user/signup`, {
          method: "POST",
          body: JSON.stringify({ username: "validuser" }),
        })
      ).status,
      400
    );

    t.mock.method(User, "exists", async () => null);
    t.mock.method(User.prototype, "save", async function () {
      assert.equal(this.username, "silentmoon");
      assert.equal(this.role, "user");
      return { _id: "507f1f77bcf86cd799439011", username: this.username, role: this.role };
    });

    const created = await jsonFetch(`${baseUrl}/user/signup`, {
      method: "POST",
      body: JSON.stringify({ username: " SilentMoon ", password: "password123" }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.username, "silentmoon");
    const decoded = verifyToken(created.body.token);
    assert.equal(decoded.sub, "507f1f77bcf86cd799439011");
    assert.equal(decoded.role, "user");

    // Duplicate race condition (11000)
    t.mock.restoreAll();
    t.mock.method(User, "exists", async () => null);
    t.mock.method(User.prototype, "save", async () => {
      const err = new Error("duplicate key");
      err.code = 11000;
      throw err;
    });
    const conflict = await jsonFetch(`${baseUrl}/user/signup`, {
      method: "POST",
      body: JSON.stringify({ username: "silentmoon", password: "password123" }),
    });
    assert.equal(conflict.status, 409);
    assert.deepEqual(conflict.body, { error: "Username already taken" });
  });

  test("user login blocks NoSQL objects, avoids enumeration, handles bcrypt errors, and issues JWT", async (t) => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    const nosql = await jsonFetch(`${baseUrl}/user/login`, {
      method: "POST",
      body: JSON.stringify({ username: { $ne: "" }, password: "password123" }),
    });
    assert.equal(nosql.status, 400);

    const hashedPassword = await bcrypt.hash("password123", 4);

    t.mock.method(User, "findOne", async () => null);
    const missing = await jsonFetch(`${baseUrl}/user/login`, {
      method: "POST",
      body: JSON.stringify({ username: "ghost", password: "password123" }),
    });
    assert.equal(missing.status, 401);
    assert.deepEqual(missing.body, { error: "Invalid username or password" });

    t.mock.restoreAll();
    t.mock.method(User, "findOne", async (filter) => {
      assert.equal(filter.username, "silentmoon");
      return {
        _id: "507f1f77bcf86cd799439011",
        username: "silentmoon",
        password: hashedPassword,
        role: "user",
      };
    });

    const wrongPass = await jsonFetch(`${baseUrl}/user/login`, {
      method: "POST",
      body: JSON.stringify({ username: "SilentMoon", password: "wrong" }),
    });
    assert.equal(wrongPass.status, 401);
    assert.deepEqual(wrongPass.body, { error: "Invalid username or password" });

    const ok = await jsonFetch(`${baseUrl}/user/login`, {
      method: "POST",
      body: JSON.stringify({ username: "SilentMoon", password: "password123" }),
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.username, "silentmoon");
    assert.equal(verifyToken(ok.body.token).username, "silentmoon");

    t.mock.method(bcrypt, "compare", async () => {
      throw new Error("bcrypt boom");
    });
    const bcryptErr = await jsonFetch(`${baseUrl}/user/login`, {
      method: "POST",
      body: JSON.stringify({ username: "SilentMoon", password: "password123" }),
    });
    assert.equal(bcryptErr.status, 500);
    assert.deepEqual(bcryptErr.body, { error: "Internal server error" });
  });

  test("listener signup fixes fullname typo, email casing/regex, bcrypt error, and role", async (t) => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    const missingName = await jsonFetch(`${baseUrl}/listener/signup`, {
      method: "POST",
      body: JSON.stringify({ email: "a@b.com", password: "password123" }),
    });
    assert.equal(missingName.status, 400);

    const shortName = await jsonFetch(`${baseUrl}/listener/signup`, {
      method: "POST",
      body: JSON.stringify({
        fullname: "ab",
        email: "a@b.com",
        password: "password123",
      }),
    });
    assert.equal(shortName.status, 400);

    t.mock.method(Listener.prototype, "save", async function () {
      assert.equal(this.fullname, "Alice Listener");
      assert.equal(this.email, "alice+care@example.info");
      assert.equal(this.role, "listener");
      assert.equal(this.status, "pending");
      return this;
    });

    const created = await jsonFetch(`${baseUrl}/listener/signup`, {
      method: "POST",
      body: JSON.stringify({
        fullname: "  Alice Listener  ",
        email: "  Alice+Care@Example.INFO  ",
        password: "password123",
        bio: "  Here to listen  ",
      }),
    });
    assert.equal(created.status, 201);

    t.mock.restoreAll();
    t.mock.method(bcrypt, "hash", async () => {
      throw new Error("hash failure");
    });
    const hashErr = await jsonFetch(`${baseUrl}/listener/signup`, {
      method: "POST",
      body: JSON.stringify({
        fullname: "Alice Listener",
        email: "alice@example.com",
        password: "password123",
      }),
    });
    assert.equal(hashErr.status, 500);
    assert.deepEqual(hashErr.body, { error: "Internal server error" });
  });

  test("listener login blocks NoSQL objects, checks password before status, checks isActive, and issues JWT", async (t) => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    const nosql = await jsonFetch(`${baseUrl}/listener/login`, {
      method: "POST",
      body: JSON.stringify({ email: { $ne: "" }, password: "password123" }),
    });
    assert.equal(nosql.status, 400);

    const hashedPassword = await bcrypt.hash("password123", 4);
    let mockListener = {
      _id: "507f1f77bcf86cd799439022",
      fullname: "Alice",
      email: "alice@example.com",
      password: hashedPassword,
      role: "listener",
      status: "pending",
      isActive: true,
    };

    t.mock.method(Listener, "findOne", async (filter) => {
      assert.equal(filter.email, "alice@example.com");
      return mockListener;
    });

    // Wrong password on pending account must return 401, not 403
    const wrongPassPending = await jsonFetch(`${baseUrl}/listener/login`, {
      method: "POST",
      body: JSON.stringify({ email: "ALICE@EXAMPLE.COM", password: "wrong" }),
    });
    assert.equal(wrongPassPending.status, 401);

    const pending = await jsonFetch(`${baseUrl}/listener/login`, {
      method: "POST",
      body: JSON.stringify({ email: "ALICE@EXAMPLE.COM", password: "password123" }),
    });
    assert.equal(pending.status, 403);
    assert.equal(pending.body.error, "Your account is not approved yet");

    mockListener = { ...mockListener, status: "rejected" };
    const rejected = await jsonFetch(`${baseUrl}/listener/login`, {
      method: "POST",
      body: JSON.stringify({ email: "alice@example.com", password: "password123" }),
    });
    assert.equal(rejected.status, 403);
    assert.equal(rejected.body.error, "Your listener application was not approved");

    mockListener = { ...mockListener, status: "approved", isActive: false };
    const inactive = await jsonFetch(`${baseUrl}/listener/login`, {
      method: "POST",
      body: JSON.stringify({ email: "alice@example.com", password: "password123" }),
    });
    assert.equal(inactive.status, 403);
    assert.equal(inactive.body.error, "Your account has been deactivated");

    mockListener = { ...mockListener, status: "approved", isActive: true };
    const ok = await jsonFetch(`${baseUrl}/listener/login`, {
      method: "POST",
      body: JSON.stringify({ email: "alice@example.com", password: "password123" }),
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.listener.email, "alice@example.com");
    assert.equal(verifyToken(ok.body.token).role, "listener");
  });

  test("rate limiter returns 429 with Retry-After header", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2, message: "Slow down" });
    const req = { ip: "127.0.0.1" };
    let nextCalls = 0;
    const headers = {};
    let statusCode = null;
    let payload = null;
    const res = {
      set(k, v) {
        headers[k] = v;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        payload = body;
      },
    };

    limiter(req, res, () => {
      nextCalls += 1;
    });
    limiter(req, res, () => {
      nextCalls += 1;
    });
    limiter(req, res, () => {
      nextCalls += 1;
    });

    assert.equal(nextCalls, 2);
    assert.equal(statusCode, 429);
    assert.deepEqual(payload, { error: "Slow down" });
    assert.ok(Number(headers["Retry-After"]) >= 1);
  });

  test("call-invite requires auth, validates roomId, handles unconfigured Telegram, sends & enforces cooldown", async () => {
    const savedToken = process.env.TELEGRAM_BOT_TOKEN;
    const savedChats = process.env.TELEGRAM_CHAT_IDS;
    const savedFrontend = process.env.FRONTEND_URL;

    try {
      delete process.env.TELEGRAM_BOT_TOKEN;
      delete process.env.TELEGRAM_CHAT_IDS;
      process.env.FRONTEND_URL = "https://emomate.vercel.app";

      const sentPayloads = [];
      const { server, baseUrl } = await startTestServer({
        sendCallInvite: async (payload) => {
          sentPayloads.push(payload);
          return { sentCount: 2, failedCount: 0, total: 2 };
        },
      });
      servers.push(server);

      // No auth
      const unauth = await jsonFetch(`${baseUrl}/notifications/call-invite`, {
        method: "POST",
        body: JSON.stringify({ roomId: "room-123" }),
      });
      assert.equal(unauth.status, 401);

      const token = signToken({ sub: "u1", username: "quietriver", role: "user" });
      const authHeaders = { Authorization: `Bearer ${token}` };

      // Invalid roomId
      const badRoom = await jsonFetch(`${baseUrl}/notifications/call-invite`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ roomId: "../bad room!" }),
      });
      assert.equal(badRoom.status, 400);

      // Unconfigured Telegram
      const unconfigured = await jsonFetch(`${baseUrl}/notifications/call-invite`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ roomId: "room-123" }),
      });
      assert.equal(unconfigured.status, 503);

      // Configured Telegram sends with server-trusted FRONTEND_URL & JWT username
      process.env.TELEGRAM_BOT_TOKEN = "123456:fake-token";
      process.env.TELEGRAM_CHAT_IDS = "111111,-222222";

      const ok = await jsonFetch(`${baseUrl}/notifications/call-invite`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ roomId: "room-123", name: "SpoofedName" }),
      });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.notified, true);
      assert.equal(ok.body.recipients, 2);
      assert.equal(sentPayloads.length, 1);
      assert.equal(sentPayloads[0].callerName, "quietriver");
      const inviteUrl = new URL(sentPayloads[0].joinUrl);
      assert.equal(inviteUrl.origin, "https://emomate.vercel.app");
      assert.equal(inviteUrl.pathname, "/room/room-123");
      assert.equal(inviteUrl.searchParams.get("name"), "Listener");
      const inviteToken = inviteUrl.searchParams.get("invite");
      assert.ok(inviteToken);
      assert.equal(verifyRoomInviteToken(inviteToken).roomId, "room-123");
      assert.throws(() => verifyToken(inviteToken));

      // Cooldown blocks repeat alert for same room
      const cooled = await jsonFetch(`${baseUrl}/notifications/call-invite`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ roomId: "room-123" }),
      });
      assert.equal(cooled.status, 429);
      assert.ok(cooled.headers.get("Retry-After"));
    } finally {
      if (savedToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = savedToken;
      if (savedChats === undefined) delete process.env.TELEGRAM_CHAT_IDS;
      else process.env.TELEGRAM_CHAT_IDS = savedChats;
      if (savedFrontend === undefined) delete process.env.FRONTEND_URL;
      else process.env.FRONTEND_URL = savedFrontend;
    }
  });

  test("health, rooms/invite, feedback, and reports endpoints work cleanly", async (t) => {
    const { server, baseUrl } = await startTestServer();
    servers.push(server);

    const health = await jsonFetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.equal(health.body.status, "ok");
    assert.equal(typeof health.body.uptimeSeconds, "number");

    // Invite token cannot authenticate /rooms/invite
    const inviteOnly = signRoomInviteToken({ roomId: "room-999" });
    const rejectedInvite = await jsonFetch(`${baseUrl}/rooms/invite`, {
      method: "POST",
      headers: { Authorization: `Bearer ${inviteOnly}` },
      body: JSON.stringify({ roomId: "room-999" }),
    });
    assert.equal(rejectedInvite.status, 401);

    const userToken = signToken({
      sub: "507f1f77bcf86cd799439011",
      username: "quietriver",
      role: "user",
    });
    const createdInvite = await jsonFetch(`${baseUrl}/rooms/invite`, {
      method: "POST",
      headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({ roomId: "room-999" }),
    });
    assert.equal(createdInvite.status, 200);
    assert.equal(
      verifyRoomInviteToken(createdInvite.body.inviteToken).roomId,
      "room-999"
    );

    // Feedback validation & save (anonymous allowed)
    const badFeedback = await jsonFetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      body: JSON.stringify({ rating: 0 }),
    });
    assert.equal(badFeedback.status, 400);

    t.mock.method(Feedback.prototype, "save", async function () {
      assert.equal(this.rating, 5);
      assert.equal(this.experience, "Excellent");
      assert.equal(this.roomId, "room-999");
      return { _id: "507f1f77bcf86cd799439033" };
    });
    const goodFeedback = await jsonFetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      body: JSON.stringify({
        rating: 5,
        experience: "Excellent",
        feeling: "Yes, much better",
        likedMost: ["Good listener"],
        thoughts: "  Felt heard  ",
        roomId: "room-999",
      }),
    });
    assert.equal(goodFeedback.status, 201);
    assert.equal(goodFeedback.body.feedbackId, "507f1f77bcf86cd799439033");

    // Report validation & save
    const badReport = await jsonFetch(`${baseUrl}/api/reports`, {
      method: "POST",
      body: JSON.stringify({ reason: "NotAReason" }),
    });
    assert.equal(badReport.status, 400);

    t.mock.method(Report.prototype, "save", async function () {
      assert.equal(this.reason, "Harassment");
      assert.equal(String(this.reporterId), "507f1f77bcf86cd799439011");
      return { _id: "507f1f77bcf86cd799439044" };
    });
    const goodReport = await jsonFetch(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        reason: "Harassment",
        details: "Rude message",
        roomId: "room-999",
      }),
    });
    assert.equal(goodReport.status, 201);
    assert.equal(goodReport.body.reportId, "507f1f77bcf86cd799439044");
  });

  test("listener onboarding, availability, room request/claim, and admin endpoints work cleanly", async (t) => {
    const savedAdminKey = process.env.ADMIN_KEY;
    try {
      const { server, baseUrl } = await startTestServer();
      servers.push(server);

      // Onboarding rejects under-18 & missing ethicsAccepted
      const underage = await jsonFetch(`${baseUrl}/listener/signup`, {
        method: "POST",
        body: JSON.stringify({
          fullname: "Young Applicant",
          email: "young@example.com",
          password: "password123",
          age: 16,
          languages: ["English"],
          ethicsAccepted: true,
        }),
      });
      assert.equal(underage.status, 400);

      const noEthics = await jsonFetch(`${baseUrl}/listener/signup`, {
        method: "POST",
        body: JSON.stringify({
          fullname: "No Ethics",
          email: "noethics@example.com",
          password: "password123",
          age: 22,
          languages: ["Hindi"],
          ethicsAccepted: false,
        }),
      });
      assert.equal(noEthics.status, 400);

      // Online summary (public aggregate only)
      t.mock.method(Listener, "find", async () => [
        { availability: "online", languages: ["Hindi", "English"] },
        { availability: "busy", languages: ["Marathi"] },
      ]);
      const summary = await jsonFetch(`${baseUrl}/listeners/online-summary`);
      assert.equal(summary.status, 200);
      assert.equal(summary.body.onlineCount, 1);
      assert.equal(summary.body.busyCount, 1);
      assert.deepEqual(summary.body.languages, ["Hindi", "English"]);

      // Role guard: regular user cannot toggle listener availability
      const userToken = signToken({
        sub: "507f1f77bcf86cd799439011",
        username: "quietriver",
        role: "user",
      });
      const forbidden = await jsonFetch(`${baseUrl}/listener/availability`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ availability: "online" }),
      });
      assert.equal(forbidden.status, 403);

      // Listener can toggle availability
      const listenerToken = signToken({
        sub: "507f1f77bcf86cd799439022",
        fullname: "Ananya",
        email: "ananya@example.com",
        role: "listener",
      });
      t.mock.method(Listener, "findByIdAndUpdate", () => ({
        select: async () => ({
          _id: "507f1f77bcf86cd799439022",
          fullname: "Ananya",
          email: "ananya@example.com",
          role: "listener",
          status: "approved",
          availability: "online",
          isActive: true,
        }),
      }));
      const avail = await jsonFetch(`${baseUrl}/listener/availability`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${listenerToken}` },
        body: JSON.stringify({ availability: "online" }),
      });
      assert.equal(avail.status, 200);
      assert.equal(avail.body.availability, "online");

      // User creates room request, listener claims atomically
      t.mock.method(RoomRequest, "findOneAndUpdate", async (_filter, update) => {
        if (update.status === "waiting") {
          return {
            roomId: "room-claim-1",
            callerName: "quietriver",
            topic: "Anxiety",
            language: "Hinglish",
            status: "waiting",
          };
        }
        return {
          roomId: "room-claim-1",
          callerName: "quietriver",
          topic: "Anxiety",
          language: "Hinglish",
          status: "claimed",
          claimedByName: "Ananya",
        };
      });

      const createdReq = await jsonFetch(`${baseUrl}/rooms/request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({
          roomId: "room-claim-1",
          topic: "Anxiety",
          language: "Hinglish",
        }),
      });
      assert.equal(createdReq.status, 201);

      const claimed = await jsonFetch(`${baseUrl}/rooms/room-claim-1/claim`, {
        method: "POST",
        headers: { Authorization: `Bearer ${listenerToken}` },
      });
      assert.equal(claimed.status, 200);
      assert.equal(claimed.body.claimed, true);
      assert.equal(
        verifyRoomInviteToken(claimed.body.inviteToken).roomId,
        "room-claim-1"
      );

      // Admin key checks: 503 when unset, 401 when wrong, 200 when valid
      delete process.env.ADMIN_KEY;
      assert.equal(
        (await jsonFetch(`${baseUrl}/admin/verify`, { method: "POST" })).status,
        503
      );

      process.env.ADMIN_KEY = "super-secret-admin-key-123456";
      assert.equal(
        (
          await jsonFetch(`${baseUrl}/admin/verify`, {
            method: "POST",
            headers: { "x-admin-key": "wrong" },
          })
        ).status,
        401
      );
      assert.equal(
        (
          await jsonFetch(`${baseUrl}/admin/verify`, {
            method: "POST",
            headers: { "x-admin-key": "super-secret-admin-key-123456" },
          })
        ).status,
        200
      );
    } finally {
      if (savedAdminKey === undefined) delete process.env.ADMIN_KEY;
      else process.env.ADMIN_KEY = savedAdminKey;
    }
  });

  test("auto-notifies on room open, alerts admin on low rating, deletes user account, and resets listener password", async (t) => {
    const savedToken = process.env.TELEGRAM_BOT_TOKEN;
    const savedChats = process.env.TELEGRAM_CHAT_IDS;
    const savedAdminChats = process.env.TELEGRAM_ADMIN_CHAT_IDS;
    const callInvites = [];
    const lowRatingAlerts = [];
    const resetAlerts = [];

    try {
      process.env.TELEGRAM_BOT_TOKEN = "123456:fake-token";
      process.env.TELEGRAM_CHAT_IDS = "111";
      process.env.TELEGRAM_ADMIN_CHAT_IDS = "999";

      const { server, baseUrl } = await startTestServer({
        sendCallInvite: async (payload) => {
          callInvites.push(payload);
          return { sentCount: 1, failedCount: 0, total: 1 };
        },
        sendLowRatingAlert: async (payload) => {
          lowRatingAlerts.push(payload);
          return { sentCount: 1, failedCount: 0, total: 1 };
        },
        sendPasswordResetAlert: async (payload) => {
          resetAlerts.push(payload);
          return { sentCount: 1, failedCount: 0, total: 1 };
        },
      });
      servers.push(server);

      const userToken = signToken({
        sub: "507f1f77bcf86cd799439011",
        username: "softwind",
        role: "user",
      });

      // Auto-notify when opening private room
      t.mock.method(RoomRequest, "findOneAndUpdate", async () => ({
        roomId: "room-auto-1",
        callerName: "softwind",
        topic: "Breakup",
        language: "Hindi",
        status: "waiting",
      }));
      const opened = await jsonFetch(`${baseUrl}/rooms/request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({
          roomId: "room-auto-1",
          topic: "Breakup",
          language: "Hindi",
        }),
      });
      assert.equal(opened.status, 201);
      assert.equal(opened.body.telegramNotified, true);
      assert.equal(callInvites.length, 1);
      assert.equal(callInvites[0].topic, "Breakup");

      // Low-rating (1-2 stars) triggers admin alert
      t.mock.method(Feedback.prototype, "save", async () => ({
        _id: "507f1f77bcf86cd799439055",
      }));
      const lowFb = await jsonFetch(`${baseUrl}/api/feedback`, {
        method: "POST",
        body: JSON.stringify({ rating: 2, thoughts: "Long wait" }),
      });
      assert.equal(lowFb.status, 201);
      assert.equal(lowRatingAlerts.length, 1);
      assert.equal(lowRatingAlerts[0].rating, 2);

      // Delete anonymous account
      t.mock.method(User, "findByIdAndDelete", async () => ({
        _id: "507f1f77bcf86cd799439011",
      }));
      t.mock.method(RoomRequest, "updateMany", async () => ({ modifiedCount: 1 }));
      t.mock.method(Feedback, "updateMany", async () => ({ modifiedCount: 1 }));
      const delRes = await jsonFetch(`${baseUrl}/user/me`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.body.deleted, true);

      // Listener forgot-password stores hash & sends alert; reset-password consumes token
      let savedHash = null;
      t.mock.method(Listener, "findOne", async (filter) => {
        if (filter.email === "ananya@example.com") {
          return { _id: "507f1f77bcf86cd799439022", email: "ananya@example.com" };
        }
        if (filter.resetPasswordTokenHash === savedHash) {
          return { _id: "507f1f77bcf86cd799439022", email: "ananya@example.com" };
        }
        return null;
      });
      t.mock.method(Listener, "findByIdAndUpdate", async (_id, update) => {
        if (update.resetPasswordTokenHash) savedHash = update.resetPasswordTokenHash;
        return { _id };
      });

      const forgot = await jsonFetch(`${baseUrl}/listener/forgot-password`, {
        method: "POST",
        body: JSON.stringify({ email: "ananya@example.com" }),
      });
      assert.equal(forgot.status, 200);
      assert.equal(resetAlerts.length, 1);
      const resetToken = new URL(resetAlerts[0].resetUrl).searchParams.get("token");
      assert.ok(resetToken && savedHash && savedHash !== resetToken);

      const resetOk = await jsonFetch(`${baseUrl}/listener/reset-password`, {
        method: "POST",
        body: JSON.stringify({ token: resetToken, password: "newpassword123" }),
      });
      assert.equal(resetOk.status, 200);
    } finally {
      if (savedToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = savedToken;
      if (savedChats === undefined) delete process.env.TELEGRAM_CHAT_IDS;
      else process.env.TELEGRAM_CHAT_IDS = savedChats;
      if (savedAdminChats === undefined) delete process.env.TELEGRAM_ADMIN_CHAT_IDS;
      else process.env.TELEGRAM_ADMIN_CHAT_IDS = savedAdminChats;
    }
  });

  test("GET /api/ice-servers requires auth or invite token and parses TURN config", async () => {
    const savedUrl = process.env.TURN_URL;
    const savedUser = process.env.TURN_USERNAME;
    const savedCred = process.env.TURN_CREDENTIAL;

    try {
      delete process.env.TURN_URL;
      delete process.env.TURN_USERNAME;
      delete process.env.TURN_CREDENTIAL;

      const { server, baseUrl } = await startTestServer();
      servers.push(server);

      const unauth = await jsonFetch(`${baseUrl}/api/ice-servers`);
      assert.equal(unauth.status, 401);

      const badInvite = await jsonFetch(`${baseUrl}/api/ice-servers`, {
        headers: { "x-invite-token": "not-a-valid-invite" },
      });
      assert.equal(badInvite.status, 401);

      const userToken = signToken({
        sub: "507f1f77bcf86cd799439011",
        username: "quietriver",
        role: "user",
      });
      const stunOnly = await jsonFetch(`${baseUrl}/api/ice-servers`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(stunOnly.status, 200);
      assert.equal(stunOnly.body.turnConfigured, false);
      assert.equal(stunOnly.body.iceServers.length, 2);

      // Invite token also grants access and picks up comma-separated TURN env vars
      process.env.TURN_URL =
        "turn:relay1.example.com:3478, http://ignored.example.com, turns:relay2.example.com:5349";
      process.env.TURN_USERNAME = "turn-user";
      process.env.TURN_CREDENTIAL = "turn-secret";

      const inviteToken = signRoomInviteToken({ roomId: "room-turn-1" });
      const withTurn = await jsonFetch(`${baseUrl}/api/ice-servers`, {
        headers: { "x-invite-token": inviteToken },
      });
      assert.equal(withTurn.status, 200);
      assert.equal(withTurn.body.turnConfigured, true);
      assert.equal(withTurn.body.iceServers.length, 3);
      assert.deepEqual(withTurn.body.iceServers[2], {
        urls: [
          "turn:relay1.example.com:3478",
          "turns:relay2.example.com:5349",
        ],
        username: "turn-user",
        credential: "turn-secret",
      });
    } finally {
      if (savedUrl === undefined) delete process.env.TURN_URL;
      else process.env.TURN_URL = savedUrl;
      if (savedUser === undefined) delete process.env.TURN_USERNAME;
      else process.env.TURN_USERNAME = savedUser;
      if (savedCred === undefined) delete process.env.TURN_CREDENTIAL;
      else process.env.TURN_CREDENTIAL = savedCred;
    }
  });

  test("retention endpoints: sessions metadata, favorites, push, warmup, room end, admin sessions", async (t) => {
    const savedVapidPub = process.env.VAPID_PUBLIC_KEY;
    const savedVapidPriv = process.env.VAPID_PRIVATE_KEY;
    const savedAdminKey = process.env.ADMIN_KEY;
    const savedGemini = process.env.GEMINI_API_KEY;

    try {
      delete process.env.VAPID_PUBLIC_KEY;
      delete process.env.VAPID_PRIVATE_KEY;
      delete process.env.GEMINI_API_KEY;
      process.env.ADMIN_KEY = "retention-admin-key-123456";

      const { server, baseUrl } = await startTestServer();
      servers.push(server);

      const userToken = signToken({
        sub: "507f1f77bcf86cd799439011",
        username: "softwind",
        role: "user",
      });
      const listenerToken = signToken({
        sub: "507f1f77bcf86cd799439022",
        fullname: "Ananya",
        role: "listener",
      });

      // Push key disabled by default
      const unconfPush = await jsonFetch(`${baseUrl}/api/push/public-key`);
      assert.equal(unconfPush.status, 200);
      assert.deepEqual(unconfPush.body, { configured: false, publicKey: null });

      // Enable VAPID keys and verify subscribe validation
      const keys = generateVapidKeys();
      process.env.VAPID_PUBLIC_KEY = keys.publicKey;
      process.env.VAPID_PRIVATE_KEY = keys.privateKey;

      const confPush = await jsonFetch(`${baseUrl}/api/push/public-key`);
      assert.equal(confPush.body.configured, true);
      assert.equal(confPush.body.publicKey, keys.publicKey);

      const badPush = await jsonFetch(`${baseUrl}/listener/push-subscribe`, {
        method: "POST",
        headers: { Authorization: `Bearer ${listenerToken}` },
        body: JSON.stringify({
          endpoint: "http://insecure.example.com/push",
          keys: { p256dh: "abc", auth: "def" },
        }),
      });
      assert.equal(badPush.status, 400);

      t.mock.method(PushSubscription, "findOneAndUpdate", async () => ({ _id: "p1" }));
      const goodPush = await jsonFetch(`${baseUrl}/listener/push-subscribe`, {
        method: "POST",
        headers: { Authorization: `Bearer ${listenerToken}` },
        body: JSON.stringify({
          endpoint: "https://fcm.googleapis.com/fcm/send/sample",
          keys: { p256dh: "BKey", auth: "AuthKey" },
        }),
      });
      assert.equal(goodPush.status, 201);
      assert.equal(goodPush.body.subscribed, true);

      // Warm-up companion requires auth & falls back honestly to guided mode
      const warmupUnauth = await jsonFetch(`${baseUrl}/api/warmup-companion`, {
        method: "POST",
        body: JSON.stringify({ topic: "Anxiety", message: "feeling overwhelmed" }),
      });
      assert.equal(warmupUnauth.status, 401);

      const warmupOk = await jsonFetch(`${baseUrl}/api/warmup-companion`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ topic: "Anxiety", message: "feeling overwhelmed", step: 1 }),
      });
      assert.equal(warmupOk.status, 200);
      assert.equal(warmupOk.body.mode, "guided");
      assert.ok(warmupOk.body.disclaimer.toLowerCase().includes("not a human"));

      // User sessions metadata + favorites
      t.mock.method(RoomRequest, "find", () => ({
        select: () => ({
          sort: () => ({
            limit: async () => [
              {
                roomId: "room-hist-1",
                topic: "Breakup",
                language: "Hindi",
                status: "completed",
                claimedBy: "507f1f77bcf86cd799439022",
                claimedByName: "Ananya",
                durationSec: 420,
                timeToListenerJoinSec: 18,
                rating: 5,
                createdAt: new Date("2026-12-01T10:00:00Z"),
              },
            ],
          }),
        }),
      }));
      t.mock.method(User, "findById", () => ({
        select: () => ({
          populate: async () => ({
            favoriteListeners: [
              {
                _id: "507f1f77bcf86cd799439022",
                fullname: "Ananya",
                availability: "online",
                languages: ["Hindi"],
                comfortAreas: ["Breakup"],
              },
            ],
          }),
        }),
      }));

      const userSessions = await jsonFetch(`${baseUrl}/user/sessions`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(userSessions.status, 200);
      assert.equal(userSessions.body.sessions.length, 1);
      assert.equal(userSessions.body.sessions[0].timeToListenerJoinSec, 18);
      assert.equal(userSessions.body.favoriteListeners[0].fullname, "Ananya");

      // Favorite listener add/remove
      t.mock.method(Listener, "findOne", () => ({
        select: async () => ({
          _id: "507f1f77bcf86cd799439022",
          fullname: "Ananya",
          availability: "online",
          languages: ["Hindi"],
          comfortAreas: ["Breakup"],
        }),
      }));
      t.mock.method(User, "findByIdAndUpdate", async () => ({}));
      const addFav = await jsonFetch(`${baseUrl}/user/favorites`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ listenerId: "507f1f77bcf86cd799439022" }),
      });
      assert.equal(addFav.status, 200);
      assert.equal(addFav.body.favorited, true);

      const remFav = await jsonFetch(
        `${baseUrl}/user/favorites/507f1f77bcf86cd799439022`,
        { method: "DELETE", headers: { Authorization: `Bearer ${userToken}` } }
      );
      assert.equal(remFav.status, 200);
      assert.equal(remFav.body.favorited, false);

      // Listener session stats compute real KPIs
      const listenerSessions = await jsonFetch(`${baseUrl}/listener/sessions`, {
        headers: { Authorization: `Bearer ${listenerToken}` },
      });
      assert.equal(listenerSessions.status, 200);
      assert.equal(listenerSessions.body.stats.totalCompleted, 1);
      assert.equal(listenerSessions.body.stats.avgTimeToJoinSec, 18);
      assert.equal(listenerSessions.body.stats.avgDurationSec, 420);
      assert.equal(listenerSessions.body.stats.avgRating, 5);

      // Room end enforces invite room scope and computes duration
      const wrongInvite = signRoomInviteToken({ roomId: "other-room" });
      const forbiddenEnd = await jsonFetch(`${baseUrl}/rooms/room-end-1/end`, {
        method: "POST",
        headers: { "x-invite-token": wrongInvite },
      });
      assert.equal(forbiddenEnd.status, 403);

      t.mock.method(RoomRequest, "findOne", async () => ({
        roomId: "room-end-1",
        status: "claimed",
        createdAt: new Date(Date.now() - 120_000),
        listenerJoinedAt: new Date(Date.now() - 90_000),
      }));
      t.mock.method(RoomRequest, "findOneAndUpdate", async (_filter, update) => ({
        roomId: "room-end-1",
        ...update,
      }));
      const rightInvite = signRoomInviteToken({ roomId: "room-end-1" });
      const okEnd = await jsonFetch(`${baseUrl}/rooms/room-end-1/end`, {
        method: "POST",
        headers: { "x-invite-token": rightInvite },
      });
      assert.equal(okEnd.status, 200);
      assert.equal(okEnd.body.ended, true);
      assert.ok(okEnd.body.durationSec >= 85 && okEnd.body.durationSec <= 100);

      // Admin sessions requires key
      const adminUnauth = await jsonFetch(`${baseUrl}/admin/sessions`);
      assert.equal(adminUnauth.status, 401);
      const adminSessions = await jsonFetch(`${baseUrl}/admin/sessions`, {
        headers: { "x-admin-key": "retention-admin-key-123456" },
      });
      assert.equal(adminSessions.status, 200);
      assert.equal(adminSessions.body.sessions.length, 1);
    } finally {
      if (savedVapidPub === undefined) delete process.env.VAPID_PUBLIC_KEY;
      else process.env.VAPID_PUBLIC_KEY = savedVapidPub;
      if (savedVapidPriv === undefined) delete process.env.VAPID_PRIVATE_KEY;
      else process.env.VAPID_PRIVATE_KEY = savedVapidPriv;
      if (savedAdminKey === undefined) delete process.env.ADMIN_KEY;
      else process.env.ADMIN_KEY = savedAdminKey;
      if (savedGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = savedGemini;
    }
  });

  test("Razorpay micro-packs: server-side pricing, client verify does NOT grant, webhook grants idempotently", async (t) => {
    const savedKeyId = process.env.RAZORPAY_KEY_ID;
    const savedKeySecret = process.env.RAZORPAY_KEY_SECRET;
    const savedWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    try {
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.RAZORPAY_KEY_SECRET;
      delete process.env.RAZORPAY_WEBHOOK_SECRET;

      const createdOrders = [];
      const { server, baseUrl } = await startTestServer({
        createPaymentOrder: async (params) => {
          createdOrders.push(params);
          return { id: "order_test_123", amount: params.amountPaise, currency: params.currency };
        },
      });
      servers.push(server);

      const userToken = signToken({
        sub: "507f1f77bcf86cd799439011",
        username: "softwind",
        role: "user",
      });

      // Public plans always available and honest when unconfigured
      const plansRes = await jsonFetch(`${baseUrl}/api/plans`);
      assert.equal(plansRes.status, 200);
      assert.equal(plansRes.body.configured, false);
      assert.deepEqual(
        plansRes.body.plans.map((p) => p.amountInr),
        [29, 49, 99]
      );

      // Order returns 503 when unconfigured
      const unconfOrder = await jsonFetch(`${baseUrl}/api/payments/razorpay/order`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ planId: "comfort_pack_49" }),
      });
      assert.equal(unconfOrder.status, 503);

      // Configure Razorpay test secrets
      process.env.RAZORPAY_KEY_ID = "rzp_test_abc";
      process.env.RAZORPAY_KEY_SECRET = "test_key_secret_123456";
      process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret_123456";

      // Reject unknown plan
      const badPlan = await jsonFetch(`${baseUrl}/api/payments/razorpay/order`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ planId: "hack_free_pack" }),
      });
      assert.equal(badPlan.status, 400);

      // In-memory order & user entitlement store for full lifecycle test
      let storedOrder = null;
      let storedUser = {
        _id: "507f1f77bcf86cd799439011",
        entitlements: { priorityCredits: 0, passExpiresAt: null, totalPaidInr: 0 },
      };

      t.mock.method(PaymentOrder, "create", async (doc) => {
        storedOrder = { _id: "po1", ...doc };
        return storedOrder;
      });
      t.mock.method(PaymentOrder, "findOne", async (filter) => {
        if (storedOrder && filter.razorpayOrderId === storedOrder.razorpayOrderId) {
          return storedOrder;
        }
        return null;
      });
      t.mock.method(PaymentOrder, "findOneAndUpdate", async (filter, update) => {
        if (!storedOrder || filter.razorpayOrderId !== storedOrder.razorpayOrderId) {
          if (!filter._id || filter._id !== storedOrder?._id) return null;
        }
        if (
          filter.entitlementGranted === false &&
          storedOrder.entitlementGranted === true
        ) {
          return null; // atomic idempotency guard!
        }
        storedOrder = { ...storedOrder, ...update };
        return storedOrder;
      });
      t.mock.method(User, "findById", () => ({
        select: async () => storedUser,
      }));
      t.mock.method(User, "findByIdAndUpdate", async (_id, update) => {
        if (update.$inc) {
          storedUser.entitlements.priorityCredits +=
            update.$inc["entitlements.priorityCredits"] || 0;
          storedUser.entitlements.totalPaidInr +=
            update.$inc["entitlements.totalPaidInr"] || 0;
        }
        if (update.$set?.["entitlements.passExpiresAt"]) {
          storedUser.entitlements.passExpiresAt =
            update.$set["entitlements.passExpiresAt"];
        }
        return storedUser;
      });

      // Client tries to spoof amountPaise=100; backend MUST charge catalog price 4900
      const orderRes = await jsonFetch(`${baseUrl}/api/payments/razorpay/order`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ planId: "comfort_pack_49", amountPaise: 100 }),
      });
      assert.equal(orderRes.status, 201);
      assert.equal(orderRes.body.amountPaise, 4900);
      assert.equal(createdOrders[0].amountPaise, 4900);

      // Client verify checks signature but MUST NOT grant credits
      const badClientSig = await jsonFetch(
        `${baseUrl}/api/payments/razorpay/verify-client`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${userToken}` },
          body: JSON.stringify({
            razorpay_order_id: "order_test_123",
            razorpay_payment_id: "pay_test_456",
            razorpay_signature: "0000",
          }),
        }
      );
      assert.equal(badClientSig.status, 400);

      const goodClientSigHex = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update("order_test_123|pay_test_456")
        .digest("hex");
      const goodClientVerify = await jsonFetch(
        `${baseUrl}/api/payments/razorpay/verify-client`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${userToken}` },
          body: JSON.stringify({
            razorpay_order_id: "order_test_123",
            razorpay_payment_id: "pay_test_456",
            razorpay_signature: goodClientSigHex,
          }),
        }
      );
      assert.equal(goodClientVerify.status, 200);
      assert.equal(goodClientVerify.body.verified, true);
      assert.equal(goodClientVerify.body.entitlementGranted, false);
      assert.equal(storedUser.entitlements.priorityCredits, 0);

      // Webhook rejects invalid signature
      const webhookPayload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: { id: "pay_test_456", order_id: "order_test_123" },
          },
        },
      });
      const badWebhook = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": "deadbeef",
        },
        body: webhookPayload,
      });
      assert.equal(badWebhook.status, 401);
      assert.equal(storedUser.entitlements.priorityCredits, 0);

      // Valid signed webhook grants 3 credits for ₹49 Comfort Pack
      const validWebhookSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(Buffer.from(webhookPayload, "utf8"))
        .digest("hex");
      const okWebhook = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": validWebhookSig,
          "x-razorpay-event-id": "evt_1",
        },
        body: webhookPayload,
      });
      const okWebhookJson = await okWebhook.json();
      assert.equal(okWebhook.status, 200);
      assert.equal(okWebhookJson.entitlementGranted, true);
      assert.equal(storedUser.entitlements.priorityCredits, 3);
      assert.equal(storedUser.entitlements.totalPaidInr, 49);

      // Duplicate webhook replay MUST be idempotent (still 3 credits, not 6!)
      const replayWebhook = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": validWebhookSig,
          "x-razorpay-event-id": "evt_1",
        },
        body: webhookPayload,
      });
      const replayJson = await replayWebhook.json();
      assert.equal(replayWebhook.status, 200);
      assert.equal(replayJson.duplicate, true);
      assert.equal(storedUser.entitlements.priorityCredits, 3);

      // Verify signature helper unit assertions
      assert.equal(
        verifyPaymentSignature({
          orderId: "order_test_123",
          paymentId: "pay_test_456",
          signature: goodClientSigHex,
          secret: process.env.RAZORPAY_KEY_SECRET,
        }),
        true
      );
      assert.equal(
        verifyWebhookSignature({
          rawBody: Buffer.from(webhookPayload, "utf8"),
          signature: validWebhookSig,
          webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
        }),
        true
      );
      assert.equal(
        verifyWebhookSignature({
          rawBody: Buffer.from(webhookPayload + " ", "utf8"),
          signature: validWebhookSig,
          webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
        }),
        false
      );
    } finally {
      if (savedKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
      else process.env.RAZORPAY_KEY_ID = savedKeyId;
      if (savedKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
      else process.env.RAZORPAY_KEY_SECRET = savedKeySecret;
      if (savedWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
      else process.env.RAZORPAY_WEBHOOK_SECRET = savedWebhookSecret;
    }
  });
});

describe("Web Push utility (RFC 8291 / VAPID)", () => {
  test("validates endpoints, signs verifiable ES256 VAPID JWT, and encrypts decryptable aes128gcm payload", () => {
    assert.equal(isSafePushEndpoint("https://fcm.googleapis.com/fcm/send/abc"), true);
    assert.equal(isSafePushEndpoint("http://fcm.googleapis.com/fcm/send/abc"), false);
    assert.equal(isSafePushEndpoint("https://localhost/push"), false);

    const vapid = generateVapidKeys();
    const header = buildVapidAuthHeader("https://fcm.googleapis.com/fcm/send/abc", {
      ...vapid,
      subject: "mailto:test@emomate.app",
    });
    assert.match(header, /^vapid t=[^.]+\.[^.]+\.[^,]+, k=.+$/);

    // Verify JWT signature against the public key
    const jwt = header.split("t=")[1].split(",")[0];
    const [h, p, s] = jwt.split(".");
    const rawPub = Buffer.from(vapid.publicKey, "base64url");
    const pubKeyObj = crypto.createPublicKey({
      key: {
        kty: "EC",
        crv: "P-256",
        x: rawPub.subarray(1, 33).toString("base64url"),
        y: rawPub.subarray(33, 65).toString("base64url"),
      },
      format: "jwk",
    });
    assert.equal(
      crypto.verify(
        "sha256",
        Buffer.from(`${h}.${p}`, "utf8"),
        { key: pubKeyObj, dsaEncoding: "ieee-p1363" },
        Buffer.from(s, "base64url")
      ),
      true
    );

    // Full RFC 8291 round-trip decryption check
    const ua = crypto.createECDH("prime256v1");
    ua.generateKeys();
    const uaPub = ua.getPublicKey(null, "uncompressed");
    const authSecret = crypto.randomBytes(16);
    const plaintext = JSON.stringify({ title: "New Request", roomId: "r-1" });

    const encrypted = encryptWebPushPayload(Buffer.from(plaintext, "utf8"), {
      p256dh: uaPub.toString("base64url"),
      auth: authSecret.toString("base64url"),
    });

    const salt = encrypted.subarray(0, 16);
    const rs = encrypted.readUInt32BE(16);
    const idLen = encrypted.readUInt8(20);
    const asPub = encrypted.subarray(21, 21 + idLen);
    const bodyWithTag = encrypted.subarray(21 + idLen);
    const authTag = bodyWithTag.subarray(bodyWithTag.length - 16);
    const ciphertext = bodyWithTag.subarray(0, bodyWithTag.length - 16);

    assert.equal(rs, 4096);
    assert.equal(idLen, 65);

    const sharedSecret = ua.computeSecret(asPub);
    const prkKey = crypto
      .createHmac("sha256", authSecret)
      .update(sharedSecret)
      .digest();
    const ikm = crypto
      .createHmac("sha256", prkKey)
      .update(Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub, Buffer.from([1])]))
      .digest();
    const prk = crypto.createHmac("sha256", salt).update(ikm).digest();
    const cek = crypto
      .createHmac("sha256", prk)
      .update(Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])]))
      .digest()
      .subarray(0, 16);
    const nonce = crypto
      .createHmac("sha256", prk)
      .update(Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])]))
      .digest()
      .subarray(0, 12);

    const decipher = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    assert.equal(decrypted[decrypted.length - 1], 0x02);
    assert.equal(decrypted.subarray(0, decrypted.length - 1).toString("utf8"), plaintext);
  });
});

describe("Telegram utility", () => {
  test("escapes HTML, sends inline button for public HTTPS, omits for localhost", async () => {
    const savedToken = process.env.TELEGRAM_BOT_TOKEN;
    const savedChats = process.env.TELEGRAM_CHAT_IDS;

    try {
      process.env.TELEGRAM_BOT_TOKEN = "123456:fake-token";
      process.env.TELEGRAM_CHAT_IDS = "111, invalid, -222, 111";

      const requests = [];
      const fakeFetch = async (url, init) => {
        requests.push({ url, body: JSON.parse(init.body) });
        return {
          ok: true,
          json: async () => ({ ok: true }),
        };
      };

      assert.equal(escapeHtml("<b>&\"'</b>"), "&lt;b&gt;&amp;&quot;&#39;&lt;/b&gt;");

      const prodRes = await sendTelegramCallInvite({
        roomId: "room-abc",
        callerName: "<script>hi</script>",
        joinUrl: "https://emomate.vercel.app/room/room-abc?name=Listener",
        fetchImpl: fakeFetch,
      });
      assert.deepEqual(prodRes, { sentCount: 2, failedCount: 0, total: 2 });
      assert.equal(requests.length, 2);
      assert.equal(requests[0].body.text.includes("<script>"), false);
      assert.ok(requests[0].body.reply_markup?.inline_keyboard?.[0]?.[0]?.url);

      requests.length = 0;
      await sendTelegramCallInvite({
        roomId: "room-local",
        callerName: "quietriver",
        joinUrl: "http://localhost:5173/room/room-local?name=Listener",
        fetchImpl: fakeFetch,
      });
      assert.equal(requests[0].body.reply_markup, undefined);
    } finally {
      if (savedToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = savedToken;
      if (savedChats === undefined) delete process.env.TELEGRAM_CHAT_IDS;
      else process.env.TELEGRAM_CHAT_IDS = savedChats;
    }
  });
});

describe("Socket.IO handlers", () => {
  const savedRequireSocketAuth = process.env.REQUIRE_SOCKET_AUTH;

  test.beforeEach(() => {
    delete process.env.REQUIRE_SOCKET_AUTH;
  });

  afterEach((t) => {
    delete process.env.REQUIRE_SOCKET_AUTH;
    t.mock.restoreAll();
  });

  test.after(() => {
    if (savedRequireSocketAuth === undefined) {
      delete process.env.REQUIRE_SOCKET_AUTH;
    } else {
      process.env.REQUIRE_SOCKET_AUTH = savedRequireSocketAuth;
    }
  });

  test("handles malformed payloads, prevents echo/logging, enforces room cap & membership", async (t) => {
    const logs = [];
    t.mock.method(console, "log", (...args) => logs.push(args));

    const { connectSocket } = createFakeSocketHarness();
    const s1 = await connectSocket("s1");
    const s2 = await connectSocket("s2");
    const s3 = await connectSocket("s3");

    // Malformed payloads must not throw
    s1.trigger("join-room", null);
    s1.trigger("send-message", undefined);
    s1.trigger("offer", "bad");

    // Cannot emit to room before joining
    s1.trigger("send-message", { roomId: "room-1", message: "hi" });
    s1.trigger("offer", { roomId: "room-1", offer: { type: "offer", sdp: "x" } });
    assert.equal(s1.roomEmits.length, 0);

    // Join room (max 2 peers)
    s1.trigger("join-room", { roomId: "room-1", name: "Alice" });
    s2.trigger("join-room", { roomId: "room-1", name: "Bob" });
    assert.deepEqual(s2.emitted, [
      {
        event: "room-peers",
        args: [
          {
            roomId: "room-1",
            peers: [{ socketId: "s1", name: "Alice" }],
          },
        ],
      },
    ]);
    s3.trigger("join-room", { roomId: "room-1", name: "Eve" });
    assert.deepEqual(s3.emitted, [{ event: "room-full", args: [{ roomId: "room-1" }] }]);

    // Chat message uses socket.to (no echo), uses stored name (no spoof), and never logs content
    s1.trigger("send-message", {
      roomId: "room-1",
      message: "  private feeling  ",
      name: "SpoofedName",
    });
    assert.deepEqual(s1.roomEmits, [
      {
        roomId: "room-1",
        event: "user-joined",
        args: [{ name: "Alice", socketId: "s1" }],
      },
      {
        roomId: "room-1",
        event: "receive-message",
        args: [{ message: "private feeling", name: "Alice", socketId: "s1" }],
      },
    ]);
    assert.equal(
      logs.some((entry) => JSON.stringify(entry).includes("private feeling")),
      false
    );

    // Signaling emits raw payload first + sender socketId second
    const offer = { type: "offer", sdp: "abc" };
    s1.trigger("offer", { roomId: "room-1", offer });
    assert.deepEqual(s1.roomEmits[2], {
      roomId: "room-1",
      event: "offer",
      args: [offer, "s1"],
    });

    // End call notifies the other participant (and non-members cannot emit it)
    s3.trigger("end-call", { roomId: "room-1" });
    assert.equal(s3.roomEmits.length, 0);
    s1.trigger("end-call", { roomId: "room-1" });
    assert.deepEqual(s1.roomEmits[3], {
      roomId: "room-1",
      event: "call-ended",
      args: [{ name: "Alice", socketId: "s1" }],
    });

    // Disconnecting notifies peer
    s2.trigger("disconnecting");
    assert.deepEqual(s2.roomEmits, [
      {
        roomId: "room-1",
        event: "user-joined",
        args: [{ name: "Bob", socketId: "s2" }],
      },
      {
        roomId: "room-1",
        event: "user-left",
        args: [{ name: "Bob", socketId: "s2" }],
      },
    ]);
  });

  test("validates JWT on socket handshake and enforces REQUIRE_SOCKET_AUTH", async () => {
    const { connectSocket } = createFakeSocketHarness();
    const token = signToken({ sub: "u1", username: "calmstar", role: "user" });

    const authed = await connectSocket("s1", { auth: { token } });
    authed.trigger("join-room", { roomId: "room-auth", name: "FakeName" });
    authed.trigger("send-message", { roomId: "room-auth", message: "hello" });
    assert.equal(authed.roomEmits[0].event, "user-joined");
    assert.equal(authed.roomEmits[0].args[0].name, "calmstar");
    assert.equal(authed.roomEmits[1].event, "receive-message");
    assert.equal(authed.roomEmits[1].args[0].name, "calmstar");

    await assert.rejects(
      () => connectSocket("s2", { auth: { token: "invalid-token" } }),
      /Invalid or expired token/
    );

    process.env.REQUIRE_SOCKET_AUTH = "true";
    await assert.rejects(
      () => connectSocket("s3"),
      /Authentication required/
    );

    // Room-scoped invite token works under REQUIRE_SOCKET_AUTH and is locked to its room
    const inviteToken = signRoomInviteToken({ roomId: "room-invite-1" });
    const listenerSocket = await connectSocket("s4", { auth: { inviteToken } });
    listenerSocket.trigger("join-room", { roomId: "other-room", name: "Hacker" });
    assert.equal(listenerSocket.emitted[0].event, "room-error");
    assert.equal(listenerSocket.rooms.has("other-room"), false);

    listenerSocket.trigger("join-room", { roomId: "room-invite-1", name: "Spoof" });
    assert.equal(listenerSocket.rooms.has("room-invite-1"), true);
    listenerSocket.trigger("send-message", { roomId: "room-invite-1", message: "Here to listen" });
    assert.equal(listenerSocket.roomEmits[1].args[0].name, "Listener");

    // Listeners lobby requires role === "listener"
    delete process.env.REQUIRE_SOCKET_AUTH;
    const regularUserSocket = await connectSocket("s5", {
      auth: { token: signToken({ sub: "u2", username: "moon", role: "user" }) },
    });
    regularUserSocket.trigger("join-listeners-lobby");
    assert.equal(regularUserSocket.rooms.has("listeners-lobby"), false);

    const listenerLobbySocket = await connectSocket("s6", {
      auth: {
        token: signToken({
          sub: "l1",
          fullname: "Ananya",
          role: "listener",
        }),
      },
    });
    listenerLobbySocket.trigger("join-listeners-lobby");
    assert.equal(listenerLobbySocket.rooms.has("listeners-lobby"), true);
  });

  test("relays typing and call-mode-change only for room members with valid payloads", async () => {
    const { connectSocket } = createFakeSocketHarness();
    const s1 = await connectSocket("s1");
    const s2 = await connectSocket("s2");
    const outsider = await connectSocket("s3");

    s1.trigger("join-room", { roomId: "room-rtc", name: "Alice" });
    s2.trigger("join-room", { roomId: "room-rtc", name: "Bob" });

    // Non-member events ignored
    outsider.trigger("typing", { roomId: "room-rtc", isTyping: true });
    outsider.trigger("call-mode-change", {
      roomId: "room-rtc",
      mode: "audio",
      reason: "weak-network",
    });
    assert.equal(outsider.roomEmits.length, 0);

    // Invalid call mode ignored
    s1.trigger("call-mode-change", { roomId: "room-rtc", mode: "screen" });
    assert.equal(s1.roomEmits.length, 1); // only user-joined

    // Typing relayed with stored name
    s1.trigger("typing", { roomId: "room-rtc", isTyping: true });
    assert.deepEqual(s1.roomEmits[1], {
      roomId: "room-rtc",
      event: "peer-typing",
      args: [{ name: "Alice", isTyping: true, socketId: "s1" }],
    });

    // Weak-network downgrade relayed and unknown reason normalized to "user"
    s1.trigger("call-mode-change", {
      roomId: "room-rtc",
      mode: "audio",
      reason: "weak-network",
    });
    assert.deepEqual(s1.roomEmits[2], {
      roomId: "room-rtc",
      event: "call-mode-change",
      args: [
        {
          name: "Alice",
          mode: "audio",
          reason: "weak-network",
          socketId: "s1",
        },
      ],
    });

    s2.trigger("call-mode-change", {
      roomId: "room-rtc",
      mode: "video",
      reason: "arbitrary-value",
    });
    assert.deepEqual(s2.roomEmits[1], {
      roomId: "room-rtc",
      event: "call-mode-change",
      args: [{ name: "Bob", mode: "video", reason: "user", socketId: "s2" }],
    });
  });

  test("invokes optional onListenerJoined and onSessionEnded lifecycle hooks", async () => {
    const joinedEvents = [];
    const endedEvents = [];
    const rooms = new Map();
    const socketMap = new Map();
    let connHandler = null;
    const io = {
      sockets: { adapter: { rooms }, sockets: socketMap },
      use() {},
      on(ev, fn) {
        if (ev === "connection") connHandler = fn;
      },
    };
    initSocket(io, {
      onListenerJoined: (info) => joinedEvents.push(info),
      onSessionEnded: (info) => endedEvents.push(info),
    });

    const makeSocket = (id, data) => {
      const handlers = new Map();
      const s = {
        id,
        data,
        rooms: new Set([id]),
        on(ev, fn) {
          handlers.set(ev, fn);
        },
        emit() {},
        join(roomId) {
          s.rooms.add(roomId);
          if (!rooms.has(roomId)) rooms.set(roomId, new Set());
          rooms.get(roomId).add(id);
        },
        leave(roomId) {
          s.rooms.delete(roomId);
          rooms.get(roomId)?.delete(id);
        },
        to() {
          return { emit() {} };
        },
        trigger(ev, ...args) {
          handlers.get(ev)?.(...args);
        },
      };
      socketMap.set(id, s);
      connHandler(s);
      return s;
    };

    const userSocket = makeSocket("u-1", {
      user: { sub: "u1", username: "moon", role: "user" },
    });
    const listenerSocket = makeSocket("l-1", {
      user: { sub: "l1", fullname: "Ananya", role: "listener" },
    });

    userSocket.trigger("join-room", { roomId: "room-kpi-1" });
    assert.equal(joinedEvents.length, 0);

    listenerSocket.trigger("join-room", { roomId: "room-kpi-1" });
    assert.equal(joinedEvents.length, 1);
    assert.equal(joinedEvents[0].roomId, "room-kpi-1");
    assert.equal(joinedEvents[0].listenerName, "Ananya");

    listenerSocket.trigger("end-call", { roomId: "room-kpi-1" });
    assert.equal(endedEvents.length, 1);
    assert.deepEqual(endedEvents[0], { roomId: "room-kpi-1", endedBy: "listener" });
  });
});
