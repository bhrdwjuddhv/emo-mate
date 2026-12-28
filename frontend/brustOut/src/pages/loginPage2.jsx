import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Moon } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getMissingTokenMessage,
  setAuthSession,
} from "../lib/api";

export default function Login() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    username: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);
  const [error, setError] = useState("");
  const wakeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const username = formData.username.trim();
    const password = formData.password;

    if (!username || !password) {
      setError("All fields are required");
      return;
    }

    setError("");
    setSubmitting(true);
    setWakingServer(false);
    if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    wakeTimerRef.current = setTimeout(() => setWakingServer(true), 3500);

    try {
      const url = buildApiUrl("/user/login");
      const res = await api.post(url, {
        username,
        password,
      });

      const loggedInUsername = res?.data?.username;
      if (typeof loggedInUsername !== "string" || !loggedInUsername.trim()) {
        throw new Error(
          "Unexpected server response during login. Check VITE_API_URL."
        );
      }

      const token = res?.data?.token;
      if (typeof token !== "string" || !token.trim()) {
        throw new Error(getMissingTokenMessage());
      }

      setAuthSession({
        username: loggedInUsername.trim(),
        token,
        role: "user",
      });

      navigate("/user-home");
    } catch (err) {
      setError(getApiErrorMessage(err, "Login failed. Please try again."));
    } finally {
      if (wakeTimerRef.current) {
        clearTimeout(wakeTimerRef.current);
        wakeTimerRef.current = null;
      }
      setWakingServer(false);
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 hidden lg:block space-y-6 pr-6">
          <p className="sanctuary-eyebrow">Welcome back</p>
          <h1 className="font-display text-5xl leading-[1.08] text-[#f2ede4]">
            Your quiet corner is{" "}
            <span className="italic text-[#e6b88a]">still waiting.</span>
          </h1>
          <p className="text-base text-[#98a3a1] leading-relaxed max-w-md">
            Step back in with your anonymous alias. Choose what’s on your mind,
            pick a language, and connect with a listener who actually listens.
          </p>
        </div>

        <form
          onSubmit={handleLogin}
          noValidate
          className="lg:col-span-6 sanctuary-card mx-auto w-full max-w-md p-8 sm:p-10"
        >
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e6b88a]/30 bg-[#e6b88a]/12 text-[#e6b88a]">
              <Moon className="h-5 w-5" />
            </div>
            <h2 className="font-display text-2xl text-[#f2ede4]">Sign in</h2>
            <p className="mt-1 text-sm text-[#98a3a1]">
              Enter using your anonymous alias
            </p>
          </div>

          <label
            htmlFor="login-username"
            className="block mb-2 text-xs font-medium text-[#98a3a1]"
          >
            Anonymous name
          </label>
          <input
            id="login-username"
            name="username"
            type="text"
            autoComplete="username"
            value={formData.username}
            onChange={(e) => {
              setError("");
              setFormData((prev) => ({ ...prev, username: e.target.value }));
            }}
            placeholder="e.g. SilentMoon421"
            className="sanctuary-input mb-5 h-11 w-full px-4 text-sm font-mono-label"
          />

          <label
            htmlFor="login-password"
            className="block mb-2 text-xs font-medium text-[#98a3a1]"
          >
            Password
          </label>
          <div className="relative mb-6">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={formData.password}
              onChange={(e) => {
                setError("");
                setFormData((prev) => ({ ...prev, password: e.target.value }));
              }}
              placeholder="Only you will know this"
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

          {wakingServer && (
            <p
              role="status"
              className="mb-4 rounded-xl border border-[#e6b88a]/35 bg-[#e6b88a]/10 px-3.5 py-2.5 text-xs text-[#e6b88a]"
            >
              Waking up the server — free hosting can take ~30s on the first
              visit. Thanks for waiting.
            </p>
          )}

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
            {submitting ? "Signing in…" : "Enter anonymously"}
          </button>

          <div className="mt-6 pt-5 border-t border-[rgba(232,224,210,0.08)] flex flex-col gap-2 text-center text-xs text-[#98a3a1]">
            <p>
              New here?{" "}
              <Link to="/signup" className="text-[#7fb5a4] hover:underline">
                Create an anonymous alias
              </Link>
            </p>
            <p>
              Are you a listener?{" "}
              <Link to="/listener-login" className="text-[#e6b88a] hover:underline">
                Listener sign in
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
