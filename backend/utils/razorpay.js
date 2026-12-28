import crypto from "crypto";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";
const RAZORPAY_TIMEOUT_MS = 10000;

export const PLAN_CATALOG = [
  {
    id: "priority_voice_29",
    name: "Priority Voice Pass",
    badge: "One-time · UPI",
    tagline: "Skip the wait when a moment feels heavy",
    amountInr: 29,
    amountPaise: 2900,
    currency: "INR",
    type: "credits",
    priorityCredits: 1,
    passDays: 0,
    features: [
      "1 priority voice or extended session credit",
      "Highlights your room first for listeners",
      "No subscription or auto-debit",
    ],
  },
  {
    id: "comfort_pack_49",
    name: "3-Session Comfort Pack",
    badge: "Most popular",
    tagline: "Best value for tough weeks — use anytime",
    amountInr: 49,
    amountPaise: 4900,
    currency: "INR",
    type: "credits",
    priorityCredits: 3,
    passDays: 0,
    features: [
      "3 priority voice or extended session credits",
      "Credits never expire",
      "Priority badge when requesting favorite listeners",
    ],
  },
  {
    id: "monthly_pass_99",
    name: "30-Day Unlimited Pass",
    badge: "One-time pass",
    tagline: "Unlimited priority matching for a full month",
    amountInr: 99,
    amountPaise: 9900,
    currency: "INR",
    type: "pass",
    priorityCredits: 0,
    passDays: 30,
    features: [
      "Unlimited priority queue placement for 30 days",
      "Extended voice & video sessions",
      "No recurring auto-charge — renew only if you want",
    ],
  },
];

export const getPlanById = (planId) => {
  if (typeof planId !== "string") return null;
  return PLAN_CATALOG.find((plan) => plan.id === planId.trim()) || null;
};

export const getRazorpayConfig = () => ({
  keyId: process.env.RAZORPAY_KEY_ID?.trim() || "",
  keySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || "",
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "",
});

export const isRazorpayConfigured = () => {
  const { keyId, keySecret } = getRazorpayConfig();
  return Boolean(keyId && keySecret);
};

export const isRazorpayWebhookConfigured = () =>
  Boolean(getRazorpayConfig().webhookSecret);

const timingSafeHexEqual = (expectedHex, receivedHex) => {
  if (
    typeof expectedHex !== "string" ||
    typeof receivedHex !== "string" ||
    expectedHex.length !== receivedHex.length ||
    expectedHex.length % 2 !== 0
  ) {
    return false;
  }
  try {
    const a = Buffer.from(expectedHex, "hex");
    const b = Buffer.from(receivedHex, "hex");
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
};

export const verifyPaymentSignature = ({
  orderId,
  paymentId,
  signature,
  secret = getRazorpayConfig().keySecret,
}) => {
  if (!secret || !orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return timingSafeHexEqual(expected, signature);
};

export const verifyWebhookSignature = ({
  rawBody,
  signature,
  webhookSecret = getRazorpayConfig().webhookSecret,
}) => {
  if (!webhookSecret || !signature || !rawBody) return false;
  const payload = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody), "utf8");
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(payload)
    .digest("hex");
  return timingSafeHexEqual(expected, signature);
};

export const createRazorpayOrder = async ({
  amountPaise,
  currency = "INR",
  receipt,
  notes = {},
  fetchImpl = fetch,
  config = getRazorpayConfig(),
}) => {
  if (!config.keyId || !config.keySecret) {
    throw new Error("Razorpay is not configured");
  }
  const basicAuth = Buffer.from(
    `${config.keyId}:${config.keySecret}`,
    "utf8"
  ).toString("base64");

  const res = await fetchImpl(`${RAZORPAY_API_BASE}/orders`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency,
      receipt: String(receipt).slice(0, 40),
      notes,
    }),
    signal: AbortSignal.timeout(RAZORPAY_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Razorpay order creation failed (${res.status})${
        errText ? `: ${errText.slice(0, 160)}` : ""
      }`
    );
  }

  return res.json();
};
