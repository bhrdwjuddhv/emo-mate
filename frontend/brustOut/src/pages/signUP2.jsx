import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { Eye, EyeOff, RefreshCw, Sprout } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getMissingTokenMessage,
  setAuthSession,
  validatePasswordInput,
  validateUsernameInput,
} from "../lib/api";

export default function SignUpPage() {
  const [formData, setFormData] = useState({
    username: "",
    password: "",
  });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [generating, setGenerating] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [checkState, setCheckState] = useState({
    username: "",
    status: "idle",
    message: "",
  });

  const genRequestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const navigate = useNavigate();

  const requestGeneratedUsername = async (requestId) => {
    try {
      const url = buildApiUrl("/user/generate-username");
      const res = await api.get(url);
      const generated = res?.data?.username;

      if (typeof generated !== "string" || !generated.trim()) {
        throw new Error(
          "Could not load a generated anonymous name. Check VITE_API_URL."
        );
      }

      if (!mountedRef.current || requestId !== genRequestIdRef.current) return;

      setFormData((prev) => ({ ...prev, username: generated.trim() }));
      setFormError("");
    } catch (err) {
      if (!mountedRef.current || requestId !== genRequestIdRef.current) return;
      setFormError(
        getApiErrorMessage(
          err,
          "Could not generate an anonymous name. Please enter one manually or retry."
        )
      );
    } finally {
      if (mountedRef.current && requestId === genRequestIdRef.current) {
        setGenerating(false);
      }
    }
  };

  const generateUsername = () => {
    const requestId = ++genRequestIdRef.current;
    setGenerating(true);
    setFormError("");
    requestGeneratedUsername(requestId);
  };

  useEffect(() => {
    mountedRef.current = true;
    const requestId = ++genRequestIdRef.current;
    requestGeneratedUsername(requestId);

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const trimmedUsername = formData.username.trim();
  const usernameCheck = validateUsernameInput(formData.username);

  useEffect(() => {
    if (!usernameCheck.valid) return;

    const controller = new AbortController();
    let cancelled = false;
    const targetUsername = usernameCheck.username;

    const timer = setTimeout(async () => {
      if (cancelled) return;
      setCheckState({ username: targetUsername, status: "checking", message: "" });

      try {
        const url = buildApiUrl(
          `/user/check-username?username=${encodeURIComponent(targetUsername)}`
        );
        const res = await api.get(url, { signal: controller.signal });

        if (typeof res?.data?.available !== "boolean") {
          throw new Error(
            "Invalid server response while checking username. Check VITE_API_URL."
          );
        }

        if (!cancelled) {
          setCheckState({
            username: targetUsername,
            status: res.data.available ? "available" : "taken",
            message: "",
          });
        }
      } catch (err) {
        if (cancelled || axios.isCancel(err)) return;
        setCheckState({
          username: targetUsername,
          status: "error",
          message: getApiErrorMessage(err, "Unable to verify username right now"),
        });
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [usernameCheck.valid, usernameCheck.username]);

  const isCheckingCurrent =
    usernameCheck.valid &&
    (checkState.username !== usernameCheck.username ||
      checkState.status === "checking");
  const isAvailableCurrent =
    usernameCheck.valid &&
    checkState.username === usernameCheck.username &&
    checkState.status === "available";
  const isTakenCurrent =
    usernameCheck.valid &&
    checkState.username === usernameCheck.username &&
    checkState.status === "taken";
  const checkErrorCurrent =
    usernameCheck.valid &&
    checkState.username === usernameCheck.username &&
    checkState.status === "error"
      ? checkState.message
      : "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setFormError("");

    const uCheck = validateUsernameInput(formData.username);
    if (!uCheck.valid) {
      setFormError(uCheck.error);
      return;
    }

    const pCheck = validatePasswordInput(formData.password);
    if (!pCheck.valid) {
      setFormError(pCheck.error);
      return;
    }

    if (!acceptedTerms) {
      setFormError("Please accept the Terms & Conditions to continue.");
      return;
    }

    if (isTakenCurrent) {
      setFormError("That anonymous name is already taken. Try another one.");
      return;
    }

    setSubmitting(true);

    try {
      const url = buildApiUrl("/user/signup");
      const res = await api.post(url, {
        username: uCheck.username,
        password: formData.password,
      });

      const savedUsername = res?.data?.username;
      if (typeof savedUsername !== "string" || !savedUsername.trim()) {
        throw new Error(
          "Unexpected server response during signup. Check VITE_API_URL."
        );
      }

      const token = res?.data?.token;
      if (typeof token !== "string" || !token.trim()) {
        throw new Error(getMissingTokenMessage());
      }

      setAuthSession({
        username: savedUsername.trim(),
        token,
      });

      navigate("/user-home");
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Signup failed. Please try again."));
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-[#020517] via-[#020517] to-[#0f1729] px-4">
      <div className="w-full max-w-sm">
        <div className="bg-[#0c1324] rounded-2xl px-7 py-8 border border-[#5048e5]/15 shadow-xl">
          {/* Icon */}
          <div className="flex justify-center mb-4">
            <div className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#5048e5]/20 text-[#91c3fd]">
              <Sprout className="w-6 h-6" />
            </div>
          </div>

          {/* Heading */}
          <h1 className="text-center text-xl font-semibold text-white">
            A safe place to talk
          </h1>
          <p className="text-center text-sm text-[#91c3fd] mt-1 mb-6">
            No email. No real name. Just you.
          </p>

          <form onSubmit={handleSubmit} noValidate>
            {/* Username */}
            <label
              htmlFor="signup-username"
              className="text-xs text-[#91c3fd]/70"
            >
              Your anonymous name
            </label>
            <span
              title="This name hides your real identity. You can change it."
              className="ml-2 cursor-help text-gray-600"
            >
              ℹ
            </span>

            <div className="flex items-center gap-2 mt-2">
              <input
                id="signup-username"
                name="username"
                type="text"
                autoComplete="username"
                value={formData.username}
                placeholder={generating ? "Generating name…" : "e.g. SilentMoon421"}
                onChange={(e) => {
                  setFormError("");
                  setFormData((prev) => ({ ...prev, username: e.target.value }));
                }}
                className="
                  flex-1 h-11 px-4
                  bg-[#020517]
                  border border-[#5048e5]/30
                  rounded-xl
                  text-white text-sm placeholder:text-[#91c3fd]/40
                  focus:outline-none focus:ring-2 focus:ring-[#5048e5]/40
                "
              />

              <button
                type="button"
                onClick={generateUsername}
                disabled={generating || submitting}
                aria-label="Generate anonymous name"
                title="Generate anonymous name"
                className="
                  h-11 w-11 flex items-center justify-center
                  rounded-xl
                  bg-[#5048e5]/20
                  hover:bg-[#5048e5]/30
                  disabled:opacity-50 disabled:cursor-not-allowed
                  text-white
                "
              >
                <RefreshCw
                  className={`w-4 h-4 ${generating ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            <div className="text-xs mt-2 min-h-4">
              {trimmedUsername.length > 0 && !usernameCheck.valid && (
                <span className="text-yellow-400">{usernameCheck.error}</span>
              )}

              {isCheckingCurrent && (
                <span className="text-[#91c3fd]/50">Checking…</span>
              )}

              {!isCheckingCurrent && isAvailableCurrent && (
                <span className="text-green-400">Available</span>
              )}

              {!isCheckingCurrent && isTakenCurrent && (
                <span className="text-red-400">Taken</span>
              )}

              {!isCheckingCurrent && checkErrorCurrent && (
                <span className="text-yellow-400">{checkErrorCurrent}</span>
              )}
            </div>

            {/* Password */}
            <label
              htmlFor="signup-password"
              className="text-xs text-[#91c3fd]/70 mt-4 block"
            >
              Create a password
            </label>

            <div className="relative mt-2">
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="new-password"
                value={formData.password}
                onChange={(e) => {
                  setFormError("");
                  setFormData((prev) => ({ ...prev, password: e.target.value }));
                }}
                placeholder="At least 6 characters"
                className="
                  w-full h-11 px-4 pr-12
                  bg-[#020517]
                  border border-[#5048e5]/30
                  rounded-xl
                  text-white text-sm placeholder:text-[#91c3fd]/40
                  focus:outline-none focus:ring-2 focus:ring-[#5048e5]/40
                "
              />

              {/* Eye Toggle */}
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="
                  absolute right-2 top-1/2 -translate-y-1/2
                  w-8 h-8
                  flex items-center justify-center
                  rounded-lg
                  text-[#91c3fd]/60
                  hover:text-[#91c3fd]
                  hover:bg-[#5048e5]/5
                  transition
                "
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Terms & Conditions */}
            <div className="mt-4 flex items-start gap-2 text-xs text-[#91c3fd]/70">
              <input
                type="checkbox"
                id="terms"
                checked={acceptedTerms}
                onChange={(e) => {
                  setFormError("");
                  setAcceptedTerms(e.target.checked);
                }}
                className="mt-1 accent-[#5048e5]"
              />

              <label htmlFor="terms" className="leading-snug">
                I agree to the{" "}
                <Link
                  to="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#91c3fd] underline hover:text-white"
                >
                  Terms & Conditions
                </Link>{" "}
                of EmoMate and understand this is not a medical service.
              </label>
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={
                !acceptedTerms ||
                isTakenCurrent ||
                isCheckingCurrent ||
                generating ||
                submitting
              }
              className="
                emomate-primary-btn
                w-full h-11 mt-6
                rounded-xl
                text-white text-sm font-medium
                disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              {submitting ? "Creating account…" : "Enter anonymously"}
            </button>
          </form>

          {/* Footer */}
          <p className="text-center text-xs text-[#91c3fd]/60 mt-4">
            Already have a name?{" "}
            <Link to="/login" className="text-[#91c3fd] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
