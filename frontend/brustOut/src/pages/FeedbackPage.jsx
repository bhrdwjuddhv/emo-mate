import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Heart, Star } from "lucide-react";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getAuthenticatedUser,
  getAuthHeaders,
  getStoredRole,
} from "../lib/api";

export default function FeedbackPage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const roomId = params.get("room")?.trim() || "";
  const sessionEnded = params.get("ended") === "1";
  const isSignedIn = Boolean(getAuthenticatedUser());
  const isRegularUser = isSignedIn && getStoredRole() === "user";

  const [rating, setRating] = useState(0);
  const [roomListener, setRoomListener] = useState(null);
  const [favorited, setFavorited] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const [experience, setExperience] = useState("");
  const [feeling, setFeeling] = useState("");
  const [likedMost, setLikedMost] = useState([]);
  const [thoughts, setThoughts] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    api
      .get(buildApiUrl(`/rooms/${encodeURIComponent(roomId)}/status`))
      .then((res) => {
        if (!active || !res?.data?.listenerId) return;
        setRoomListener({
          id: res.data.listenerId,
          name: res.data.claimedByName || "your listener",
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [roomId]);

  const handleSaveFavorite = async () => {
    if (!roomListener?.id || favBusy || favorited) return;
    setFavBusy(true);
    try {
      await api.post(
        buildApiUrl("/user/favorites"),
        { listenerId: roomListener.id },
        { headers: getAuthHeaders() }
      );
      setFavorited(true);
    } catch {
      // Non-blocking
    } finally {
      setFavBusy(false);
    }
  };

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
      ...(roomListener?.id ? { listenerId: roomListener.id } : {}),
    };

    try {
      const url = buildApiUrl("/api/feedback");
      await api.post(url, payload, { headers: getAuthHeaders() });
      setSubmitted(true);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to submit feedback right now."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 py-12 sm:py-16">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          {sessionEnded && (
            <p className="mb-3 inline-flex items-center rounded-full border border-[#7fb5a4]/35 bg-[#7fb5a4]/12 px-3.5 py-1 font-mono-label text-[11px] text-[#7fb5a4]">
              Session ended — thank you for connecting
            </p>
          )}
          <h1 className="font-display text-3xl sm:text-4xl text-[#f2ede4] mb-2">
            How did that session feel?
          </h1>
          <p className="text-[#98a3a1] text-sm sm:text-base">
            Your reflection stays private and helps keep EmoMate gentle and safe.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="sanctuary-card p-6 sm:p-9">
          {submitted ? (
            <div className="py-10 text-center space-y-4">
              <p className="font-display text-2xl text-[#7fb5a4]">
                Thank you for sharing
              </p>
              <p className="text-sm text-[#98a3a1]">
                Take good care of yourself today. Whenever you need to talk, a
                quiet room is here.
              </p>
              {isRegularUser && roomListener?.id && (
                <div>
                  <button
                    type="button"
                    disabled={favBusy || favorited}
                    onClick={handleSaveFavorite}
                    className="sanctuary-ghost-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs text-[#f2ede4] hover:border-[#e6b88a]/60"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        favorited
                          ? "fill-[#e6b88a] text-[#e6b88a]"
                          : "text-[#e6b88a]"
                      }`}
                    />
                    {favorited
                      ? `Saved ${roomListener.name} as a favorite`
                      : `Reconnect later: favorite ${roomListener.name}`}
                  </button>
                </div>
              )}
              <Link
                to={isSignedIn ? "/user-home" : "/"}
                className="emomate-primary-btn inline-block px-7 py-2.5 rounded-full text-sm"
              >
                {isSignedIn ? "Back to Dashboard" : "Back to Home"}
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-7">
                <p className="sanctuary-eyebrow mb-3 text-center">
                  Rate your session
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      onClick={() => setRating(star)}
                      type="button"
                      aria-label={`Rate ${star} out of 5`}
                      className="p-2 rounded-xl hover:bg-[#e6b88a]/12 transition"
                    >
                      <Star
                        className={`w-8 h-8 transition ${
                          star <= rating
                            ? "fill-[#e6b88a] text-[#e6b88a]"
                            : "text-[#334043]"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-7">
                <p className="mb-3 text-xs font-medium text-[#98a3a1]">
                  Overall experience on EmoMate
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {["Excellent", "Good", "Average", "Not so good"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setExperience(opt)}
                      className={`px-4 py-3 rounded-xl border text-sm transition ${
                        experience === opt
                          ? "bg-[#7fb5a4]/18 border-[#7fb5a4] text-[#f2ede4]"
                          : "bg-[#0e1315] border-[rgba(232,224,210,0.12)] text-[#98a3a1] hover:border-[#7fb5a4]/45"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-7">
                <p className="mb-3 text-xs font-medium text-[#98a3a1]">
                  Did you feel lighter after talking?
                </p>
                <div className="flex flex-col gap-2.5">
                  {["Yes, much better", "A little better", "No change"].map(
                    (opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFeeling(opt)}
                        className={`px-4 py-3 rounded-xl border text-left text-sm transition ${
                          feeling === opt
                            ? "bg-[#e6b88a]/18 border-[#e6b88a] text-[#f2ede4]"
                            : "bg-[#0e1315] border-[rgba(232,224,210,0.12)] text-[#98a3a1] hover:border-[#e6b88a]/45"
                        }`}
                      >
                        {opt}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="mb-7">
                <p className="mb-3 text-xs font-medium text-[#98a3a1]">
                  What helped most?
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
                      className={`px-4 py-3 rounded-xl border text-left text-sm transition ${
                        likedMost.includes(opt)
                          ? "bg-[#7fb5a4]/18 border-[#7fb5a4] text-[#f2ede4]"
                          : "bg-[#0e1315] border-[rgba(232,224,210,0.12)] text-[#98a3a1] hover:border-[#7fb5a4]/45"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-6">
                <label
                  htmlFor="feedback-thoughts"
                  className="mb-2 block text-xs font-medium text-[#98a3a1]"
                >
                  Anything else you&apos;d like to share? (optional)
                </label>
                <textarea
                  id="feedback-thoughts"
                  value={thoughts}
                  onChange={(e) => setThoughts(e.target.value)}
                  rows={4}
                  placeholder="Your reflection stays safe here…"
                  className="sanctuary-input w-full px-4 py-3 text-sm"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="mb-4 rounded-xl border border-[#e6b88a]/40 bg-[#e6b88a]/10 px-3.5 py-2.5 text-xs text-[#e6b88a]"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="emomate-primary-btn w-full py-3.5 rounded-full text-sm"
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
