import { useState } from "react";
import { AlertCircle, X } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getAuthHeaders,
} from "../lib/api";

const REPORT_REASONS = [
  "Harassment",
  "Inappropriate content",
  "Unsafe advice",
  "Spam or scam",
  "Privacy violation",
  "Other",
];

export default function ReportModal({
  isOpen,
  onClose,
  roomId,
  listenerId,
  title = "Report a safety concern",
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleClose = () => {
    setError("");
    setSubmitted(false);
    setDetails("");
    setReason(REPORT_REASONS[0]);
    onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);

    try {
      const url = buildApiUrl("/api/reports");
      await api.post(
        url,
        {
          reason,
          details: details.trim(),
          ...(roomId ? { roomId } : {}),
          ...(listenerId ? { listenerId } : {}),
        },
        { headers: getAuthHeaders() }
      );
      setSubmitted(true);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Unable to submit report right now. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#5048e5]/30 bg-[#0f1729] p-6 text-white shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-red-400" />
            <h2 id="report-modal-title" className="text-lg font-semibold">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close report dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="space-y-4 py-4 text-center">
            <p className="text-base font-semibold text-[#91c3fd]">
              Report submitted safely
            </p>
            <p className="text-sm text-white/70">
              Thank you for speaking up. Our team will review this concern.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="emomate-primary-btn rounded-xl px-6 py-2.5 text-sm font-semibold"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="report-reason"
                className="mb-1.5 block text-xs font-medium text-[#91c3fd]/85"
              >
                Reason
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#5048e5]/30 bg-[#020517] px-3 text-sm text-white focus:border-[#91c3fd] focus:outline-none"
              >
                {REPORT_REASONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="mb-1.5 block text-xs font-medium text-[#91c3fd]/85"
              >
                Additional details (optional)
              </label>
              <textarea
                id="report-details"
                rows={4}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share anything that helps us review this safely…"
                className="w-full rounded-xl border border-[#5048e5]/30 bg-[#020517] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#91c3fd] focus:outline-none"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300"
              >
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-white/15 bg-transparent px-4 py-2 text-sm text-white/80 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit Report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
