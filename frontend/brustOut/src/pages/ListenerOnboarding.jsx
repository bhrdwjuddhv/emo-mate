import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  SUPPORT_LANGUAGES,
  SUPPORT_TOPICS,
  validatePasswordInput,
} from "../lib/api";

const STEPS = [
  "Account & Basics",
  "Availability",
  "Experience",
  "Empathy",
  "Review & Submit",
];

export default function ListenerOnboarding() {
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [form, setForm] = useState({
    fullname: "",
    email: "",
    password: "",
    age: "",
    languages: [],
    hours: "",
    mode: [],
    experience: "",
    comfortAreas: [],
    whyListener: "",
    responseStyle: "",
    bio: "",
    ethicsAccepted: false,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setError("");

    if (type === "checkbox") {
      if (Array.isArray(form[name])) {
        setForm((prev) => ({
          ...prev,
          [name]: checked
            ? [...prev[name], value]
            : prev[name].filter((v) => v !== value),
        }));
      } else {
        setForm((prev) => ({ ...prev, [name]: checked }));
      }
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
  };

  const validateStep = () => {
    setError("");

    if (step === 0) {
      if (form.fullname.trim().length < 3) {
        setError("Please enter a preferred name (at least 3 characters).");
        return false;
      }
      if (!form.email.trim() || !form.email.includes("@")) {
        setError("Please enter a valid email address for your listener account.");
        return false;
      }
      const pCheck = validatePasswordInput(form.password);
      if (!pCheck.valid) {
        setError(pCheck.error);
        return false;
      }
      if (!form.age || Number(form.age) < 18) {
        setError("Listeners must be 18 or older.");
        return false;
      }
      if (form.languages.length === 0) {
        setError("Select at least one language you are comfortable with.");
        return false;
      }
    }

    if (step === 1) {
      if (!form.hours || form.mode.length === 0) {
        setError("Select your weekly availability and support mode(s).");
        return false;
      }
    }

    if (step === 2) {
      if (!form.experience || form.comfortAreas.length === 0) {
        setError("Select your experience level and comfort topics.");
        return false;
      }
    }

    if (step === 3) {
      if (
        !form.whyListener.trim() ||
        !form.responseStyle.trim() ||
        !form.ethicsAccepted
      ) {
        setError(
          "Please complete both reflection prompts and accept the safety guidelines."
        );
        return false;
      }
    }

    return true;
  };

  const nextStep = () => {
    if (validateStep()) {
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setError("");
    setSubmitting(true);

    try {
      await api.post(buildApiUrl("/listener/signup"), {
        fullname: form.fullname.trim(),
        email: form.email.trim(),
        password: form.password,
        age: Number(form.age),
        languages: form.languages,
        hours: form.hours,
        mode: form.mode,
        experience: form.experience,
        comfortAreas: form.comfortAreas,
        whyListener: form.whyListener.trim(),
        responseStyle: form.responseStyle.trim(),
        bio: form.bio.trim() || undefined,
        ethicsAccepted: form.ethicsAccepted,
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          "Could not submit your application. Please try again."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
        <div className="sanctuary-card max-w-lg w-full p-8 sm:p-10 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#7fb5a4]/15 text-[#7fb5a4]">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <p className="sanctuary-eyebrow">Application received</p>
          <h1 className="font-display text-3xl text-[#f2ede4]">
            Thank you for stepping forward, {form.fullname.trim()}.
          </h1>
          <p className="text-sm text-[#98a3a1] leading-relaxed">
            Your listener application has been saved for review. Once approved
            by an admin, you can sign in at the Listener Desk with{" "}
            <span className="font-mono-label text-[#f2ede4]">
              {form.email.trim().toLowerCase()}
            </span>
            .
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <Link
              to="/listener-login"
              className="emomate-primary-btn rounded-full px-6 py-2.5 text-sm"
            >
              Listener sign in
            </Link>
            <Link
              to="/"
              className="sanctuary-ghost-btn rounded-full px-6 py-2.5 text-sm"
            >
              Return home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl sanctuary-card p-7 sm:p-10">
        <div className="mb-8">
          <p className="sanctuary-eyebrow mb-2">
            Step {step + 1} of {STEPS.length} — {STEPS[step]}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#f2ede4]">
            Become a listener
          </h1>
          <p className="mt-2 text-sm text-[#98a3a1]">
            Empathy matters more than perfect answers. Every application is
            reviewed before access is granted.
          </p>

          <div className="mt-6 flex gap-2">
            {STEPS.map((label, i) => (
              <div
                key={label}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i <= step ? "bg-[#7fb5a4]" : "bg-[rgba(232,224,210,0.12)]"
                }`}
              />
            ))}
          </div>
        </div>

        {step === 0 && (
          <div className="space-y-4">
            <Field label="Preferred Name *" name="fullname" value={form.fullname} onChange={handleChange} placeholder="e.g. Ananya" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Email *" name="email" type="email" value={form.email} onChange={handleChange} placeholder="you@example.com" />
              <Field label="Age (18+) *" name="age" type="number" min={18} value={form.age} onChange={handleChange} placeholder="21" />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#98a3a1]">
                Create Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={form.password}
                  onChange={handleChange}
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

            <ChipGroup
              label="Languages you're comfortable with *"
              name="languages"
              options={SUPPORT_LANGUAGES}
              values={form.languages}
              onChange={handleChange}
            />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <div>
              <p className="mb-2.5 text-xs font-medium text-[#98a3a1]">
                Weekly Availability *
              </p>
              <div className="flex flex-wrap gap-2.5">
                {["2–4 hrs", "4–6 hrs", "6+ hrs"].map((opt) => (
                  <label
                    key={opt}
                    className={`cursor-pointer rounded-full border px-4 py-2 text-sm transition ${
                      form.hours === opt
                        ? "border-[#7fb5a4] bg-[#7fb5a4]/18 text-[#f2ede4]"
                        : "border-[rgba(232,224,210,0.14)] bg-[#0e1315] text-[#98a3a1]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="hours"
                      value={opt}
                      checked={form.hours === opt}
                      onChange={handleChange}
                      className="sr-only"
                    />
                    {opt}
                  </label>
                ))}
              </div>
            </div>

            <ChipGroup
              label="Modes you're comfortable supporting *"
              name="mode"
              options={["Text Chat", "Voice Call", "Video Call"]}
              values={form.mode}
              onChange={handleChange}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#98a3a1]">
                Listening Experience *
              </label>
              <select
                name="experience"
                value={form.experience}
                onChange={handleChange}
                className="sanctuary-input h-11 w-full px-4 text-sm"
              >
                <option value="">Select experience</option>
                {[
                  "Friends / Family",
                  "Online communities",
                  "Volunteering",
                  "No experience but willing to learn",
                ].map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <ChipGroup
              label="Topics you're comfortable supporting *"
              name="comfortAreas"
              options={SUPPORT_TOPICS}
              values={form.comfortAreas}
              onChange={handleChange}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <TextField
              label="Why do you want to be a listener? *"
              name="whyListener"
              value={form.whyListener}
              onChange={handleChange}
              placeholder="Share what drew you here…"
            />
            <TextField
              label="How do you respond when someone feels overwhelmed? *"
              name="responseStyle"
              value={form.responseStyle}
              onChange={handleChange}
              placeholder="Describe how you hold space without judging or forcing advice…"
            />
            <TextField
              label="Short bio (optional, max 500 chars)"
              name="bio"
              rows={2}
              value={form.bio}
              onChange={handleChange}
              placeholder="A warm 1–2 line introduction"
            />
            <label className="flex items-start gap-2.5 text-xs text-[#98a3a1] pt-1">
              <input
                type="checkbox"
                name="ethicsAccepted"
                checked={form.ethicsAccepted}
                onChange={handleChange}
                className="mt-0.5 accent-[#7fb5a4]"
              />
              <span>
                I agree to EmoMate&apos;s safety, privacy, and non-clinical
                ethics guidelines (no diagnosis, no harassment, respect
                anonymity). *
              </span>
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 rounded-2xl border border-[rgba(232,224,210,0.1)] bg-[#0e1315] p-5 text-sm">
            <ReviewRow label="Name" value={form.fullname} />
            <ReviewRow label="Email" value={form.email} />
            <ReviewRow label="Age" value={form.age} />
            <ReviewRow label="Languages" value={form.languages.join(", ")} />
            <ReviewRow label="Availability" value={`${form.hours} • ${form.mode.join(", ")}`} />
            <ReviewRow label="Experience" value={form.experience} />
            <ReviewRow label="Comfort topics" value={form.comfortAreas.join(", ")} />
            <ReviewRow label="Ethics accepted" value={form.ethicsAccepted ? "Yes" : "No"} />
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-[#f28482]/40 bg-[#f28482]/10 px-3.5 py-2.5 text-xs text-[#f28482]"
          >
            {error}
          </p>
        )}

        <div className="mt-8 flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="sanctuary-ghost-btn rounded-full px-6 py-2.5 text-sm"
            >
              Back
            </button>
          ) : (
            <Link to="/listener-login" className="text-xs text-[#98a3a1] hover:text-[#f2ede4]">
              Already approved? Sign in →
            </Link>
          )}

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={nextStep}
              className="emomate-primary-btn rounded-full px-7 py-2.5 text-sm"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="emomate-primary-btn rounded-full px-8 py-2.5 text-sm"
            >
              {submitting ? "Submitting…" : "Submit Application"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const Field = ({ label, ...props }) => (
  <div>
    <label className="mb-1.5 block text-xs font-medium text-[#98a3a1]">
      {label}
    </label>
    <input {...props} className="sanctuary-input h-11 w-full px-4 text-sm" />
  </div>
);

const TextField = ({ label, rows = 3, ...props }) => (
  <div>
    <label className="mb-1.5 block text-xs font-medium text-[#98a3a1]">
      {label}
    </label>
    <textarea
      {...props}
      rows={rows}
      className="sanctuary-input w-full px-4 py-3 text-sm"
    />
  </div>
);

const ChipGroup = ({ label, options, name, values, onChange }) => (
  <div>
    <p className="mb-2.5 text-xs font-medium text-[#98a3a1]">{label}</p>
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const selected = values.includes(opt);
        return (
          <label
            key={opt}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs sm:text-sm transition ${
              selected
                ? "border-[#7fb5a4] bg-[#7fb5a4]/18 text-[#f2ede4]"
                : "border-[rgba(232,224,210,0.14)] bg-[#0e1315] text-[#98a3a1] hover:border-[#7fb5a4]/50"
            }`}
          >
            <input
              type="checkbox"
              name={name}
              value={opt}
              checked={selected}
              onChange={onChange}
              className="sr-only"
            />
            {opt}
          </label>
        );
      })}
    </div>
  </div>
);

const ReviewRow = ({ label, value }) => (
  <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-[rgba(232,224,210,0.06)] pb-2 last:border-b-0 last:pb-0">
    <span className="font-mono-label text-[11px] uppercase text-[#98a3a1]">
      {label}
    </span>
    <span className="text-[#f2ede4]">{value || "—"}</span>
  </div>
);
