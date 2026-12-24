import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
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
  const [error, setError] = useState("");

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

      setAuthSession({
        username: loggedInUsername.trim(),
        token: res?.data?.token,
      });

      navigate("/user-home");
    } catch (err) {
      setError(getApiErrorMessage(err, "Login failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020517] flex items-center justify-center px-4">
      <div className="flex flex-col lg:flex-row items-center gap-24 w-full max-w-6xl">
        {/* LOGIN CARD */}
        <form
          onSubmit={handleLogin}
          noValidate
          className="
            bg-[#0f1729]
            text-white
            rounded-2xl
            w-full max-w-md
            border border-[#5048e5]/20
            p-10
            shadow-2xl
          "
        >
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#5048e5]/20">
                <span className="text-xl">🌱</span>
              </div>
            </div>

            <h2 className="text-xl font-semibold text-white">Welcome back</h2>
            <p className="text-sm text-[#91c3fd]/70 mt-1">
              Enter using your anonymous name
            </p>
          </div>

          {/* USERNAME */}
          <label
            htmlFor="login-username"
            className="block mb-2 text-sm text-[#91c3fd]/80"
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
            className="
              w-full mb-6
              px-4 py-3
              rounded-xl
              bg-[#020517]
              text-white placeholder:text-[#91c3fd]/50
              border border-[#5048e5]/30
              focus:border-[#91c3fd]
              focus:ring-4 focus:ring-[#5048e5]/30
              outline-none
            "
          />

          {/* PASSWORD */}
          <label
            htmlFor="login-password"
            className="block mb-2 text-sm text-[#91c3fd]/80"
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
              className="
                w-full h-11 px-4 pr-12
                rounded-xl
                bg-[#020517]
                text-white placeholder:text-[#91c3fd]/50
                border border-[#5048e5]/30
                focus:border-[#91c3fd]
                focus:ring-4 focus:ring-[#5048e5]/30
                outline-none
              "
            />

            {/* Eye toggle */}
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="
                absolute right-2 top-1/2 -translate-y-1/2
                w-8 h-8
                flex items-center justify-center
                rounded-lg
                text-[#91c3fd]/60
                hover:text-[#91c3fd]
                hover:bg-[#5048e5]/10
                transition
              "
            >
              {showPassword ? "🙈" : "👁️"}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300"
            >
              {error}
            </p>
          )}

          {/* LOGIN BUTTON */}
          <button
            type="submit"
            disabled={submitting}
            className="
              emomate-primary-btn
              w-full h-11
              rounded-xl
              text-white font-medium
              transition
              disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            {submitting ? "Signing in…" : "Enter anonymously"}
          </button>

          {/* FOOTER */}
          <p className="text-center text-xs text-[#91c3fd]/60 mt-6">
            New here?{" "}
            <Link to="/signup" className="text-[#91c3fd] hover:underline">
              Create an anonymous name
            </Link>
          </p>
        </form>

        {/* IMAGE */}
        <img
          src="/dashboard.webp"
          alt="dashboard"
          className="
            hidden lg:block
            h-auto
            w-175
            transition-transform duration-700 ease-out
            transform-gpu
            rotate-x-12 rotate-y-12
            hover:rotate-x-0 hover:rotate-y-0 hover:scale-[1.02]
          "
        />
      </div>
    </div>
  );
}
