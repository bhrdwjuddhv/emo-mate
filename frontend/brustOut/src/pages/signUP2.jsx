import { useCallback, useEffect, useRef, useState } from "react";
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
  const [wakingServer, setWakingServer] = useState(false);
  const [formError, setFormError] = useState("");
  const [checkState, setCheckState] = useState({
    username: "",
    status: "idle",
    message: "",
  });

  const genRequestIdRef = useRef(0);
  const wakeTimerRef = useRef(null);
  const mountedRef = useRef(true);
  const navigate = useNavigate();

  const startWakeTimer = useCallback(() => {
    if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    wakeTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setWakingServer(true);
    }, 3500);
  }, []);

  const stopWakeTimer = useCallback(() => {
    if (wakeTimerRef.current) {
      clearTimeout(wakeTimerRef.current);
      wakeTimerRef.current = null;
    }
    if (mountedRef.current) setWakingServer(false);
  }, []);

  const requestGeneratedUsername = useCallback(
    async (requestId) => {
      startWakeTimer();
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
        stopWakeTimer();
        if (mountedRef.current && requestId === genRequestIdRef.current) {
          setGenerating(false);
        }
      }
    },
    [startWakeTimer, stopWakeTimer]
  );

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
      if (wakeTimerRef.current) {
        clearTimeout(wakeTimerRef.current);
        wakeTimerRef.current = null;
      }
    };
  }, [requestGeneratedUsername]);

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
    startWakeTimer();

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
        role: "user",
      });

      navigate("/user-home");
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Signup failed. Please try again."));
    } finally {
      stopWakeTimer();
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md sanctuary-card p-8 sm:p-10">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7fb5a4]/30 bg-[#7fb5a4]/12 text-[#7fb5a4]">
            <Sprout className="h-5 w-5" />
          </div>
          <p className="sanctuary-eyebrow mb-2">Step inside quietly</p>
          <h1 className="font-display text-3xl text-[#f2ede4]">
            Create an anonymous alias
          </h1>
          <p className="mt-2 text-sm text-[#98a3a1]">
            No email. No real name. Just a safe handle only you know.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <label
            htmlFor="signup-username"
            className="text-xs font-medium text-[#98a3a1]"
          >
            Your anonymous name
          </label>

          <div className="mt-2 flex items-center gap-2">
            <input
              id="signup-username"
              name="username"
              type="text"
              autoComplete="username"
              value={formData.username}
              placeholder={generating ? "Generating alias…" : "e.g. SilentMoon421"}
              onChange={(e) => {
                setFormError("");
                setFormData((prev) => ({ ...prev, username: e.target.value }));
              }}
              className="sanctuary-input h-11 flex-1 px-4 text-sm font-mono-label"
            />

            <button
              type="button"
              onClick={generateUsername}
              disabled={generating || submitting}
              aria-label="Generate anonymous name"
              title="Generate anonymous name"
              className="sanctuary-ghost-btn flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#7fb5a4] ${
                  generating ? "animate-spin" : ""
                }`}
              />
            </button>
          </div>

          <div className="mt-2 min-h-4 text-xs">
            {trimmedUsername.length > 0 && !usernameCheck.valid && (
              <span className="text-[#e6b88a]">{usernameCheck.error}</span>
            )}
            {isCheckingCurrent && (
              <span className="text-[#98a3a1]">Checking availability…</span>
            )}
            {!isCheckingCurrent && isAvailableCurrent && (
              <span className="text-[#6ee7b7]">Available</span>
            )}
            {!isCheckingCurrent && isTakenCurrent && (
              <span className="text-[#f28482]">Already taken</span>
            )}
            {!isCheckingCurrent && checkErrorCurrent && (
              <span className="text-[#e6b88a]">{checkErrorCurrent}</span>
            )}
          </div>

          <label
            htmlFor="signup-password"
            className="mt-5 block text-xs font-medium text-[#98a3a1]"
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

          <div className="mt-5 flex items-start gap-2.5 text-xs text-[#98a3a1]">
            <input
              type="checkbox"
              id="terms"
              checked={acceptedTerms}
              onChange={(e) => {
                setFormError("");
                setAcceptedTerms(e.target.checked);
              }}
              className="mt-0.5 accent-[#7fb5a4]"
            />
            <label htmlFor="terms" className="leading-snug">
              I agree to the{" "}
              <Link
                to="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#7fb5a4] underline"
              >
                Terms &amp; Conditions
              </Link>{" "}
              and understand EmoMate is peer support, not a medical service.
            </label>
          </div>

          {wakingServer && (
            <p
              role="status"
              className="mt-4 rounded-xl border border-[#e6b88a]/35 bg-[#e6b88a]/10 px-3.5 py-2.5 text-xs text-[#e6b88a]"
            >
              Waking up the server — free hosting can take ~30s on the first
              visit. Thanks for waiting.
            </p>
          )}

          {formError && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-[#f28482]/40 bg-[#f28482]/10 px-3.5 py-2.5 text-xs text-[#f28482]"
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
            className="emomate-primary-btn mt-6 h-11 w-full rounded-full text-sm"
          >
            {submitting ? "Creating sanctuary…" : "Enter anonymously"}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[rgba(232,224,210,0.08)] flex flex-col gap-2 text-center text-xs text-[#98a3a1]">
          <p>
            Already have an alias?{" "}
            <Link to="/login" className="text-[#7fb5a4] hover:underline">
              Sign in
            </Link>
          </p>
          <p>
            Are you a listener?{" "}
            <Link to="/listener-login" className="text-[#e6b88a] hover:underline">
              Listener sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
