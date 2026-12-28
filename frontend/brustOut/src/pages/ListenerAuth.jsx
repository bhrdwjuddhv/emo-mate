import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, HeartHandshake } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getMissingTokenMessage,
  setAuthSession,
} from "../lib/api";

export default function ListenerAuth() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const email = formData.email.trim();
    const password = formData.password;
    if (!email || !password) {
      setError("Please enter both your email and password.");
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const res = await api.post(buildApiUrl("/listener/login"), {
        email,
        password,
      });

      const listener = res?.data?.listener;
      const token = res?.data?.token;
      if (!listener?.fullname) {
        throw new Error(
          "Unexpected server response during listener sign in. Check VITE_API_URL."
        );
      }
      if (typeof token !== "string" || !token.trim()) {
        throw new Error(getMissingTokenMessage());
      }

      setAuthSession({
        username: listener.fullname,
        token,
        role: "listener",
        listener,
      });

      navigate("/dashboard");
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Unable to sign in. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="hidden lg:block lg:col-span-6 space-y-5 pr-6">
          <p className="sanctuary-eyebrow">Listener desk</p>
          <h1 className="font-display text-5xl leading-[1.08] text-[#f2ede4]">
            Thank you for holding{" "}
            <span className="italic text-[#7fb5a4]">quiet space</span> for
            others.
          </h1>
          <p className="max-w-md text-base text-[#98a3a1] leading-relaxed">
            Sign in with your approved listener email to toggle your
            availability, view live support requests with mood &amp; language
            context, and join conversations safely.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-6 sanctuary-card mx-auto w-full max-w-md p-8 sm:p-10"
        >
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7fb5a4]/30 bg-[#7fb5a4]/12 text-[#7fb5a4]">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <h2 className="font-display text-2xl text-[#f2ede4]">
              Listener sign in
            </h2>
            <p className="mt-1 text-sm text-[#98a3a1]">
              Only approved listeners can access the live desk
            </p>
          </div>

          <label
            htmlFor="listener-email"
            className="mb-2 block text-xs font-medium text-[#98a3a1]"
          >
            Email address
          </label>
          <input
            id="listener-email"
            type="email"
            autoComplete="email"
            value={formData.email}
            onChange={(e) => {
              setError("");
              setFormData((prev) => ({ ...prev, email: e.target.value }));
            }}
            placeholder="you@example.com"
            className="sanctuary-input mb-5 h-11 w-full px-4 text-sm"
          />

          <label
            htmlFor="listener-password"
            className="mb-2 block text-xs font-medium text-[#98a3a1]"
          >
            Password
          </label>
          <div className="relative mb-6">
            <input
              id="listener-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={formData.password}
              onChange={(e) => {
                setError("");
                setFormData((prev) => ({ ...prev, password: e.target.value }));
              }}
              placeholder="Your password"
              className="sanctuary-input h-11 w-full px-4 pr-12 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#98a3a1] hover:text-[#f2ede4]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-[#f28482]/40 bg-[#f28482]/10 px-3.5 py-2.5 text-xs text-[#f28482]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="emomate-primary-btn h-11 w-full rounded-full text-sm"
          >
            {submitting ? "Signing in…" : "Open Listener Desk"}
          </button>

          <div className="mt-6 pt-5 border-t border-[rgba(232,224,210,0.08)] flex flex-col gap-2 text-center text-xs text-[#98a3a1]">
            <p>
              <Link
                to="/listener-reset-password"
                className="text-[#98a3a1] hover:text-[#f2ede4] hover:underline"
              >
                Forgot password?
              </Link>
            </p>
            <p>
              New listener?{" "}
              <Link
                to="/listener-onboarding"
                className="text-[#e6b88a] hover:underline"
              >
                Submit an application
              </Link>
            </p>
            <p>
              Need emotional support?{" "}
              <Link to="/login" className="text-[#7fb5a4] hover:underline">
                User sign in
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
