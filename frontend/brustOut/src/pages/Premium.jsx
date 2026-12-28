import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ShieldCheck, Sparkles, Zap } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getAuthenticatedUser,
  getAuthHeaders,
  getStoredRole,
} from "../lib/api";

const FALLBACK_PLANS = [
  {
    id: "priority_voice_29",
    name: "Priority Voice Pass",
    badge: "One-time · UPI",
    tagline: "Skip the wait when a moment feels heavy",
    amountInr: 29,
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
    features: [
      "Unlimited priority queue placement for 30 days",
      "Extended voice & video sessions",
      "No recurring auto-charge — renew only if you want",
    ],
  },
];

const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

export default function Premium() {
  const navigate = useNavigate();
  const signedInUser = getAuthenticatedUser();
  const isRegularUser = Boolean(signedInUser) && getStoredRole() === "user";

  const [plans, setPlans] = useState(FALLBACK_PLANS);
  const [configured, setConfigured] = useState(false);
  const [entitlements, setEntitlements] = useState(null);
  const [busyPlanId, setBusyPlanId] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState("info");

  const showNotice = (text, tone = "info") => {
    setNotice(text);
    setNoticeTone(tone);
  };

  const fetchEntitlements = useCallback(async () => {
    if (!isRegularUser) return null;
    try {
      const res = await api.get(buildApiUrl("/user/entitlements"), {
        headers: getAuthHeaders(),
      });
      setEntitlements(res?.data || null);
      return res?.data || null;
    } catch {
      return null;
    }
  }, [isRegularUser]);

  useEffect(() => {
    let active = true;
    api
      .get(buildApiUrl("/api/plans"))
      .then((res) => {
        if (!active || !res?.data) return;
        setConfigured(Boolean(res.data.configured));
        if (Array.isArray(res.data.plans) && res.data.plans.length > 0) {
          setPlans(res.data.plans);
        }
      })
      .catch(() => {
        // Keep fallback catalog visible while offline/waking
      });

    fetchEntitlements();
    return () => {
      active = false;
    };
  }, [fetchEntitlements]);

  const pollUntilWebhookConfirms = async (orderId) => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const fresh = await fetchEntitlements();
      const matched = fresh?.orders?.find(
        (order) => order.razorpayOrderId === orderId
      );
      if (matched?.entitlementGranted) {
        showNotice(
          "Payment verified by server webhook! Your priority access is now active.",
          "success"
        );
        return;
      }
    }
    showNotice(
      "Payment received. Entitlements unlock automatically as soon as Razorpay's webhook confirms capture — check your dashboard shortly.",
      "info"
    );
  };

  const handleCheckout = async (plan) => {
    if (!isRegularUser) {
      navigate("/login");
      return;
    }
    if (!configured || busyPlanId) return;

    setBusyPlanId(plan.id);
    setNotice("");

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay Checkout. Check your connection.");
      }

      const orderRes = await api.post(
        buildApiUrl("/api/payments/razorpay/order"),
        { planId: plan.id },
        { headers: getAuthHeaders() }
      );

      const { keyId, orderId, amountPaise, currency } = orderRes.data || {};
      if (!keyId || !orderId) {
        throw new Error("Unexpected response while creating checkout order.");
      }

      const rzp = new window.Razorpay({
        key: keyId,
        amount: amountPaise,
        currency: currency || "INR",
        name: "EmoMate",
        description: plan.name,
        order_id: orderId,
        theme: { color: "#7fb5a4" },
        prefill: { name: signedInUser || "" },
        handler: async (response) => {
          try {
            const verifyRes = await api.post(
              buildApiUrl("/api/payments/razorpay/verify-client"),
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
              { headers: getAuthHeaders() }
            );
            if (verifyRes?.data?.entitlementGranted) {
              await fetchEntitlements();
              showNotice(
                "Payment verified and added to your account.",
                "success"
              );
            } else {
              showNotice(
                "Payment captured — waiting for server webhook confirmation…",
                "info"
              );
              await pollUntilWebhookConfirms(response.razorpay_order_id);
            }
          } catch (err) {
            showNotice(
              getApiErrorMessage(
                err,
                "Could not confirm payment signature right now."
              ),
              "warning"
            );
          } finally {
            setBusyPlanId("");
          }
        },
        modal: {
          ondismiss: () => {
            setBusyPlanId("");
          },
        },
      });

      rzp.on("payment.failed", (resp) => {
        setBusyPlanId("");
        showNotice(
          resp?.error?.description || "Payment was not completed.",
          "warning"
        );
      });

      rzp.open();
    } catch (err) {
      setBusyPlanId("");
      showNotice(
        getApiErrorMessage(
          err,
          "Could not start Razorpay checkout right now."
        ),
        "warning"
      );
    }
  };

  const noticeClasses =
    noticeTone === "success"
      ? "border-[#6ee7b7]/35 bg-[#6ee7b7]/10 text-[#6ee7b7]"
      : noticeTone === "warning"
      ? "border-[#f28482]/40 bg-[#f28482]/10 text-[#f28482]"
      : "border-[#e6b88a]/35 bg-[#e6b88a]/10 text-[#e6b88a]";

  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 py-14 sm:py-16">
      <div className="mx-auto max-w-6xl space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <p className="sanctuary-eyebrow">Fair, low-friction pricing</p>
          <h1 className="font-display text-3xl sm:text-5xl text-[#f2ede4]">
            Anonymous text stays free.{" "}
            <span className="italic text-[#e6b88a]">Pay only when you need more.</span>
          </h1>
          <p className="text-sm text-[#98a3a1]">
            One-time micro-packs via UPI, GPay, PhonePe, or cards through
            Razorpay. No forced subscriptions, and entitlements unlock only after
            server-side webhook verification.
          </p>
        </div>

        {isRegularUser && entitlements && (
          <div className="sanctuary-card mx-auto max-w-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2 text-[#f2ede4]">
              <Zap className="h-4 w-4 text-[#e6b88a]" />
              <span>
                <strong>{entitlements.priorityCredits}</strong> priority credit
                {entitlements.priorityCredits === 1 ? "" : "s"}
              </span>
              {entitlements.isPassActive && entitlements.passExpiresAt && (
                <span className="rounded-full bg-[#6ee7b7]/15 px-2.5 py-0.5 text-[#6ee7b7]">
                  Pass active until{" "}
                  {new Date(entitlements.passExpiresAt).toLocaleDateString()}
                </span>
              )}
            </span>
            <Link to="/user-home" className="text-[#7fb5a4] hover:underline">
              Use in dashboard →
            </Link>
          </div>
        )}

        {!configured && (
          <p
            role="status"
            className="mx-auto max-w-2xl rounded-2xl border border-[#e6b88a]/35 bg-[#e6b88a]/10 px-4 py-3 text-center text-xs text-[#e6b88a]"
          >
            Razorpay UPI checkout isn&apos;t active on this server yet. All core
            anonymous peer support remains completely free in the meantime.
          </p>
        )}

        {notice && (
          <p
            role="status"
            className={`mx-auto max-w-2xl rounded-2xl border px-4 py-3 text-center text-xs ${noticeClasses}`}
          >
            {notice}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Free Tier */}
          <div className="sanctuary-card p-6 flex flex-col justify-between">
            <div>
              <span className="inline-flex w-fit items-center rounded-full border border-[rgba(232,224,210,0.16)] bg-[#0e1315] px-2.5 py-0.5 font-mono-label text-[10px] uppercase text-[#98a3a1]">
                Always free
              </span>
              <h2 className="mt-4 font-display text-2xl text-[#f2ede4]">
                Peer Chat
              </h2>
              <p className="mt-1 text-xs text-[#98a3a1]">
                When you just need someone to listen right now
              </p>
              <p className="mt-4 font-mono-label text-2xl text-[#7fb5a4]">
                ₹0
              </p>
              <ul className="mt-6 space-y-2.5 text-xs text-[#f2ede4]/85">
                {[
                  "Anonymous text support",
                  "Topic & language picker",
                  "1-min calm wait room",
                  "Instant listener alerts",
                ].map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7fb5a4]" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              to={signedInUser ? "/user-home" : "/signup"}
              className="sanctuary-ghost-btn mt-7 flex h-10 w-full items-center justify-center rounded-full text-xs font-medium"
            >
              {signedInUser ? "Open Dashboard" : "Start Free"}
            </Link>
          </div>

          {/* Micro-packs & One-time Pass */}
          {plans.map((plan) => {
            const featured = plan.id === "comfort_pack_49";
            const isBusy = busyPlanId === plan.id;
            return (
              <div
                key={plan.id}
                className={`sanctuary-card p-6 flex flex-col justify-between relative overflow-hidden ${
                  featured ? "border-[#e6b88a]/55" : ""
                }`}
              >
                {featured && (
                  <div className="pointer-events-none absolute -top-16 -right-14 h-40 w-40 rounded-full bg-[#e6b88a]/12 blur-3xl" />
                )}
                <div>
                  <span
                    className={`inline-flex w-fit items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-label text-[10px] uppercase ${
                      featured
                        ? "border-[#e6b88a]/45 bg-[#e6b88a]/15 text-[#e6b88a]"
                        : "border-[#7fb5a4]/35 bg-[#7fb5a4]/12 text-[#7fb5a4]"
                    }`}
                  >
                    {featured && <Sparkles className="h-3 w-3" />}
                    {plan.badge}
                  </span>
                  <h2 className="mt-4 font-display text-2xl text-[#f2ede4]">
                    {plan.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#98a3a1]">{plan.tagline}</p>
                  <p className="mt-4 font-mono-label text-2xl text-[#e6b88a]">
                    ₹{plan.amountInr}
                    <span className="ml-1 text-[11px] text-[#98a3a1]">
                      one-time
                    </span>
                  </p>
                  <ul className="mt-6 space-y-2.5 text-xs text-[#f2ede4]/85">
                    {(plan.features || []).map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7fb5a4]" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={!configured || Boolean(busyPlanId)}
                  onClick={() => handleCheckout(plan)}
                  className={`mt-7 h-10 w-full rounded-full text-xs font-semibold transition disabled:opacity-50 ${
                    featured
                      ? "emomate-primary-btn"
                      : "border border-[#e6b88a]/40 bg-[#e6b88a]/12 text-[#f2ede4] hover:bg-[#e6b88a]/22"
                  }`}
                >
                  {isBusy
                    ? "Opening Razorpay…"
                    : !isRegularUser
                    ? "Sign in to buy"
                    : configured
                    ? `Pay ₹${plan.amountInr} with UPI`
                    : "Checkout activating soon"}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mx-auto max-w-2xl text-center text-xs text-[#98a3a1] flex items-center justify-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#7fb5a4]" />
          <span>
            Payments are verified server-side via signed Razorpay webhooks before
            any credits or passes are activated.
          </span>
        </div>
      </div>
    </div>
  );
}
