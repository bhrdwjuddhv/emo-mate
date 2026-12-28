import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  validatePasswordInput,
} from "../lib/api";

export default function ListenerResetPassword() {
  const location = useLocation();
  const token = new URLSearchParams(location.search).get("token")?.trim() || "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState("");
  const [error, setError] = useState("");

  const handleRequestReset = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid listener email address.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const res = await api.post(buildApiUrl("/listener/forgot-password"), {
        email: email.trim(),
      });
      setDoneMessage(
        res?.data?.message ||
          "If that listener account exists, a password reset link has been sent for review."
      );
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not request password reset."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const pCheck = validatePasswordInput(password);
    if (!pCheck.valid) {
      setError(pCheck.error);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const res = await api.post(buildApiUrl("/listener/reset-password"), {
        token,
        password,
      });
      setDoneMessage(
        res?.data?.message || "Password updated successfully. You can sign in now."
      );
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Invalid or expired reset link. Please request a new one.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
      <div className="sanctuary-card w-full max-w-md p-8 sm:p-10">
        {doneMessage ? (
          <div className="text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7fb5a4]/15 text-[#7fb5a4]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="font-display text-2xl text-[#f2ede4]">
              {token ? "Password updated" : "Reset link requested"}
            </h1>
            <p className="text-sm text-[#98a3a1] leading-relaxed">
              {doneMessage}
            </p>
            <Link
              to="/listener-login"
              className="emomate-primary-btn inline-block rounded-full px-6 py-2.5 text-sm"
            >
              Back to Listener Sign In
            </Link>
          </div>
        ) : token ? (
          <form onSubmit={handleConfirmReset} className="space-y-4" noValidate>
            <div className="text-center mb-6">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7fb5a4]/30 bg-[#7fb5a4]/12 text-[#7fb5a4]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h1 className="font-display text-2xl text-[#f2ede4]">
                Set a new password
              </h1>
              <p className="mt-1 text-xs text-[#98a3a1]">
                Choose a strong password for your listener account.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#98a3a1]">
                New password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setError("");
                    setPassword(e.target.value);
                  }}
                  placeholder="At least 6 characters"
                  className="sanctuary-input h-11 w-full px-4 pr-12 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#98a3a1]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#98a3a1]">
                Confirm new password
              </label>
              <input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => {
                  setError("");
                  setConfirmPassword(e.target.value);
                }}
                placeholder="Re-enter password"
                className="sanctuary-input h-11 w-full px-4 text-sm"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-[#f28482]/40 bg-[#f28482]/10 px-3.5 py-2.5 text-xs text-[#f28482]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="emomate-primary-btn h-11 w-full rounded-full text-sm"
            >
              {submitting ? "Updating…" : "Update Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRequestReset} className="space-y-4" noValidate>
            <div className="text-center mb-6">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e6b88a]/30 bg-[#e6b88a]/12 text-[#e6b88a]">
                <KeyRound className="h-5 w-5" />
              </div>
              <p className="sanctuary-eyebrow mb-1">Listener recovery</p>
              <h1 className="font-display text-2xl text-[#f2ede4]">
                Reset your password
              </h1>
              <p className="mt-1.5 text-xs text-[#98a3a1] leading-relaxed">
                Enter your registered email. A one-time 30-minute reset link
                will be sent to the EmoMate admin desk for safe verification.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#98a3a1]">
                Listener email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setError("");
                  setEmail(e.target.value);
                }}
                placeholder="you@example.com"
                className="sanctuary-input h-11 w-full px-4 text-sm"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-[#f28482]/40 bg-[#f28482]/10 px-3.5 py-2.5 text-xs text-[#f28482]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="emomate-primary-btn h-11 w-full rounded-full text-sm"
            >
              {submitting ? "Requesting…" : "Request Reset Link"}
            </button>

            <p className="pt-2 text-center text-xs text-[#98a3a1]">
              <Link to="/listener-login" className="text-[#7fb5a4] hover:underline">
                ← Back to Listener Sign In
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
