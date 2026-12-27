import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Star } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getAuthenticatedUser,
  getAuthHeaders,
} from "../lib/api";

export default function FeedbackPage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const roomId = params.get("room")?.trim() || "";
  const sessionEnded = params.get("ended") === "1";
  const isSignedIn = Boolean(getAuthenticatedUser());

  const [rating, setRating] = useState(0);
  const [experience, setExperience] = useState("");
  const [feeling, setFeeling] = useState("");
  const [likedMost, setLikedMost] = useState([]);
  const [thoughts, setThoughts] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleLikedMostToggle = (option) => {
    setLikedMost((prev) =>
      prev.includes(option)
        ? prev.filter((item) => item !== option)
        : [...prev, option]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || submitted) return;

    if (rating < 1 || rating > 5) {
      setError("Please select a star rating before submitting.");
      return;
    }

    setError("");
    setSubmitting(true);

    const payload = {
      rating,
      experience,
      feeling,
      likedMost,
      thoughts: thoughts.trim(),
      ...(roomId ? { roomId } : {}),
    };

    try {
      const url = buildApiUrl("/api/feedback");
      await api.post(url, payload, { headers: getAuthHeaders() });
      setSubmitted(true);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Unable to submit feedback right now.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020517] text-white px-4 py-10 sm:py-14">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          {sessionEnded && (
            <p className="mb-3 inline-flex items-center rounded-full border border-[#5048e5]/40 bg-[#5048e5]/15 px-3 py-1 text-xs font-medium text-[#91c3fd]">
              Session ended — thank you for connecting
            </p>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold text-[#91c3fd] mb-2">
            Your experience matters to us
          </h1>
          <p className="text-white/65 text-sm sm:text-base">
            Thank you for taking a moment to share your thoughts.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-[#0f1729] rounded-2xl p-6 sm:p-8 shadow-xl border border-[#5048e5]/20"
        >
          {submitted ? (
            <div className="py-10 text-center space-y-4">
              <p className="text-xl font-semibold text-[#91c3fd]">
                Thank you for sharing your feedback
              </p>
              <p className="text-sm text-white/70">
                Your reflection helps us keep EmoMate safe and supportive.
              </p>
              <Link
                to={isSignedIn ? "/user-home" : "/"}
                className="emomate-primary-btn inline-block px-6 py-2.5 rounded-xl text-sm font-semibold text-white"
              >
                {isSignedIn ? "Back to Dashboard" : "Back to Home"}
              </Link>
            </div>
          ) : (
            <>
              {/* Rating */}
              <div className="mb-7">
                <p className="mb-3 text-sm text-[#91c3fd]/85 font-medium">
                  Rate your session
                </p>
                <div className="flex flex-wrap gap-2 justify-start sm:justify-center">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      onClick={() => setRating(star)}
                      type="button"
                      aria-label={`Rate ${star} out of 5`}
                      className="p-1.5 rounded-lg hover:bg-[#5048e5]/15 transition"
                    >
                      <Star
                        className={`w-8 h-8 transition ${
                          star <= rating
                            ? "fill-[#91c3fd] text-[#91c3fd]"
                            : "text-slate-600"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Experience */}
              <div className="mb-7">
                <p className="mb-3 text-sm text-[#91c3fd]/85 font-medium">
                  Overall experience on EmoMate
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {["Excellent", "Good", "Average", "Not so good"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setExperience(opt)}
                      className={`px-4 py-3 rounded-xl border text-sm sm:text-base transition ${
                        experience === opt
                          ? "bg-[#5048e5]/25 border-[#5048e5] text-[#91c3fd]"
                          : "bg-[#020517] border-white/10 text-white/80 hover:border-[#5048e5]/50"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Feeling */}
              <div className="mb-7">
                <p className="mb-3 text-sm text-[#91c3fd]/85 font-medium">
                  Did you feel better after the session?
                </p>
                <div className="flex flex-col gap-3">
                  {["Yes, much better", "A little better", "No change"].map(
                    (opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFeeling(opt)}
                        className={`px-4 py-3 rounded-xl border text-left text-sm sm:text-base transition ${
                          feeling === opt
                            ? "bg-[#5048e5]/25 border-[#5048e5] text-[#91c3fd]"
                            : "bg-[#020517] border-white/10 text-white/80 hover:border-[#5048e5]/50"
                        }`}
                      >
                        {opt}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Liked most */}
              <div className="mb-7">
                <p className="mb-3 text-sm text-[#91c3fd]/85 font-medium">
                  What did you like about the listener?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    "Good listener",
                    "Very understanding",
                    "Helpful perspective",
                    "Made me feel comfortable",
                  ].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleLikedMostToggle(opt)}
                      className={`px-4 py-3 rounded-xl border text-left text-sm sm:text-base transition ${
                        likedMost.includes(opt)
                          ? "bg-[#5048e5]/25 border-[#5048e5] text-[#91c3fd]"
                          : "bg-[#020517] border-white/10 text-white/80 hover:border-[#5048e5]/50"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Thoughts */}
              <div className="mb-6">
                <label
                  htmlFor="feedback-thoughts"
                  className="mb-3 block text-sm text-[#91c3fd]/85 font-medium"
                >
                  Anything else you&apos;d like to share?
                </label>
                <textarea
                  id="feedback-thoughts"
                  value={thoughts}
                  onChange={(e) => setThoughts(e.target.value)}
                  rows={4}
                  placeholder="Your thoughts are safe here…"
                  className="w-full bg-[#020517] border border-[#5048e5]/30 rounded-xl px-4 py-3 text-sm sm:text-base text-white placeholder:text-[#91c3fd]/40 focus:border-[#91c3fd] focus:ring-2 focus:ring-[#5048e5]/30 outline-none"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="mb-4 rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-200"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="emomate-primary-btn w-full py-3.5 rounded-xl font-semibold text-sm sm:text-base"
              >
                {submitting ? "Submitting…" : "Submit Feedback"}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
