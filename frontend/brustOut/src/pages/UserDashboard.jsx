import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  Globe,
  Heart,
  HeartHandshake,
  History,
  Sparkles,
  Star,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  api,
  buildApiUrl,
  clearAuthSession,
  getApiErrorMessage,
  getAuthenticatedUser,
  getAuthHeaders,
  getStoredToken,
  getStoredUser,
  SUPPORT_LANGUAGES,
  SUPPORT_TOPICS,
} from "../lib/api";
import socket from "../socket/socket.jsx";
import InstallPwaButton from "../components/InstallPwaButton";

const formatDuration = (seconds) => {
  if (typeof seconds !== "number" || seconds < 0) return "—";
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
};

const createRoomId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `room-${Date.now()}`;

const UserDashboard = () => {
  const navigate = useNavigate();

  const [username, setUsername] = useState(() => getAuthenticatedUser());
  const [selectedTopic, setSelectedTopic] = useState(SUPPORT_TOPICS[0]);
  const [selectedLanguage, setSelectedLanguage] = useState(SUPPORT_LANGUAGES[0]);
  const [onlineInfo, setOnlineInfo] = useState({
    onlineCount: 0,
    busyCount: 0,
    languages: [],
  });
  const [starting, setStarting] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [favoriteListeners, setFavoriteListeners] = useState([]);
  const [preferredListener, setPreferredListener] = useState(null);
  const [entitlements, setEntitlements] = useState({
    priorityCredits: 0,
    isPassActive: false,
    passExpiresAt: null,
  });
  const [usePriority, setUsePriority] = useState(false);
  const [favBusyId, setFavBusyId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    const syncAuth = () => {
      setUsername(getAuthenticatedUser());
    };
    window.addEventListener("storage", syncAuth);
    window.addEventListener("auth-change", syncAuth);
    return () => {
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("auth-change", syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!username) {
      if (getStoredUser() || getStoredToken()) {
        clearAuthSession();
      }
      navigate("/login", { replace: true });
    }
  }, [username, navigate]);

  useEffect(() => {
    let active = true;
    const loadSummary = async () => {
      try {
        const res = await api.get(buildApiUrl("/listeners/online-summary"));
        if (active && res?.data) {
          setOnlineInfo({
            onlineCount: Number(res.data.onlineCount) || 0,
            busyCount: Number(res.data.busyCount) || 0,
            languages: Array.isArray(res.data.languages) ? res.data.languages : [],
          });
        }
      } catch {
        // Non-blocking
      }
    };
    loadSummary();
    const timer = setInterval(loadSummary, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const loadUserHistory = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const [sesRes, entRes] = await Promise.all([
        api.get(buildApiUrl("/user/sessions"), { headers: getAuthHeaders() }),
        api
          .get(buildApiUrl("/user/entitlements"), { headers: getAuthHeaders() })
          .catch(() => null),
      ]);
      if (Array.isArray(sesRes?.data?.sessions)) {
        setSessions(sesRes.data.sessions);
      }
      if (Array.isArray(sesRes?.data?.favoriteListeners)) {
        setFavoriteListeners(sesRes.data.favoriteListeners);
      }
      if (entRes?.data) {
        setEntitlements({
          priorityCredits: Number(entRes.data.priorityCredits) || 0,
          isPassActive: Boolean(entRes.data.isPassActive),
          passExpiresAt: entRes.data.passExpiresAt || null,
        });
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    if (!username) return;
    loadUserHistory();
  }, [username, loadUserHistory]);

  const handleToggleFavorite = async (listenerId) => {
    if (!listenerId || favBusyId) return;
    const isFav = favoriteListeners.some(
      (fav) => String(fav.id) === String(listenerId)
    );
    setFavBusyId(listenerId);
    try {
      if (isFav) {
        await api.delete(
          buildApiUrl(`/user/favorites/${encodeURIComponent(listenerId)}`),
          { headers: getAuthHeaders() }
        );
        setFavoriteListeners((prev) =>
          prev.filter((fav) => String(fav.id) !== String(listenerId))
        );
        if (preferredListener && String(preferredListener.id) === String(listenerId)) {
          setPreferredListener(null);
        }
      } else {
        const res = await api.post(
          buildApiUrl("/user/favorites"),
          { listenerId },
          { headers: getAuthHeaders() }
        );
        if (res?.data?.listener) {
          setFavoriteListeners((prev) => [
            res.data.listener,
            ...prev.filter((fav) => String(fav.id) !== String(listenerId)),
          ]);
        }
      }
    } catch {
      // Keep existing state unchanged on error
    } finally {
      setFavBusyId("");
    }
  };

  const handleStartRoom = async (overrideListener = null) => {
    if (!username || starting) return;
    setStarting(true);

    const targetListener = overrideListener || preferredListener;
    const roomId = createRoomId();
    let notified = false;
    try {
      const res = await api.post(
        buildApiUrl("/rooms/request"),
        {
          roomId,
          topic: selectedTopic,
          language: selectedLanguage,
          ...(targetListener?.id
            ? { preferredListenerId: String(targetListener.id) }
            : {}),
          ...(usePriority &&
          (entitlements.isPassActive || entitlements.priorityCredits > 0)
            ? { usePriority: true }
            : {}),
        },
        { headers: getAuthHeaders() }
      );
      notified = Boolean(res?.data?.telegramNotified);
    } catch {
      // Still let user enter room and ping Telegram even if request log fails
    }

    const params = new URLSearchParams({
      name: username,
      topic: selectedTopic,
      lang: selectedLanguage,
    });
    if (notified) params.set("notified", "1");
    setStarting(false);
    navigate(`/room/${encodeURIComponent(roomId)}?${params.toString()}`);
  };

  const handleDeleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await api.delete(buildApiUrl("/user/me"), { headers: getAuthHeaders() });
      if (socket.connected) socket.disconnect();
      clearAuthSession();
      navigate("/", { replace: true });
    } catch (err) {
      setDeleteError(
        getApiErrorMessage(err, "Could not delete your account right now.")
      );
    } finally {
      setDeleting(false);
    }
  };

  if (!username) return null;

  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 sm:px-6 py-10">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="sanctuary-eyebrow mb-2">Your quiet space</p>
            <h1 className="font-display text-3xl sm:text-5xl text-[#f2ede4]">
              Hello, <span className="italic text-[#e6b88a]">{username}</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <InstallPwaButton />
            <div className="inline-flex w-fit items-center gap-2.5 rounded-full border border-[rgba(232,224,210,0.14)] bg-[#13191b] px-4 py-2 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  onlineInfo.onlineCount > 0
                    ? "bg-[#6ee7b7] animate-pulse"
                    : "bg-[#e6b88a]"
                }`}
              />
              <span className="font-mono-label text-[#f2ede4]">
                {onlineInfo.onlineCount > 0
                  ? `${onlineInfo.onlineCount} online now`
                  : onlineInfo.busyCount > 0
                  ? `${onlineInfo.busyCount} currently in a session`
                  : "Listeners alerted via Telegram"}
              </span>
            </div>
          </div>
        </div>

        {/* Pre-Chat Topic & Language Picker */}
        <section className="sanctuary-card p-7 sm:p-10 space-y-8">
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl text-[#f2ede4]">
              What&apos;s weighing on you right now?
            </h2>
            <p className="text-sm text-[#98a3a1]">
              Picking a topic and language helps a listener arrive prepared—no
              need to explain everything from scratch.
            </p>
          </div>

          {/* Topics */}
          <div className="space-y-3">
            <p className="sanctuary-eyebrow">Choose a topic</p>
            <div className="flex flex-wrap gap-2.5">
              {SUPPORT_TOPICS.map((topic) => {
                const active = selectedTopic === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setSelectedTopic(topic)}
                    className={`rounded-full border px-4 py-2 text-sm transition ${
                      active
                        ? "border-[#e6b88a] bg-[#e6b88a]/18 text-[#f2ede4] font-medium"
                        : "border-[rgba(232,224,210,0.14)] bg-[#0e1315] text-[#98a3a1] hover:border-[#e6b88a]/50 hover:text-[#f2ede4]"
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Languages */}
          <div className="space-y-3">
            <p className="sanctuary-eyebrow inline-flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5" />
              Preferred language
            </p>
            <div className="flex flex-wrap gap-2.5">
              {SUPPORT_LANGUAGES.map((lang) => {
                const active = selectedLanguage === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setSelectedLanguage(lang)}
                    className={`rounded-full border px-4 py-2 text-sm transition ${
                      active
                        ? "border-[#7fb5a4] bg-[#7fb5a4]/18 text-[#f2ede4] font-medium"
                        : "border-[rgba(232,224,210,0.14)] bg-[#0e1315] text-[#98a3a1] hover:border-[#7fb5a4]/50 hover:text-[#f2ede4]"
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          {preferredListener && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e6b88a]/35 bg-[#e6b88a]/10 px-4 py-2.5 text-xs">
              <span className="text-[#f2ede4]">
                Requesting{" "}
                <strong className="text-[#e6b88a]">
                  {preferredListener.fullname}
                </strong>{" "}
                first — if they&apos;re away, another approved listener can still join.
              </span>
              <button
                type="button"
                onClick={() => setPreferredListener(null)}
                aria-label="Clear preferred listener"
                className="text-[#98a3a1] hover:text-[#f2ede4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {(entitlements.isPassActive || entitlements.priorityCredits > 0) && (
            <label className="flex items-center gap-2.5 rounded-2xl border border-[#e6b88a]/35 bg-[#e6b88a]/10 px-4 py-3 text-xs text-[#f2ede4] cursor-pointer">
              <input
                type="checkbox"
                checked={usePriority}
                onChange={(e) => setUsePriority(e.target.checked)}
                className="accent-[#e6b88a]"
              />
              <Zap className="h-4 w-4 text-[#e6b88a] shrink-0" />
              <span>
                Use priority matching{" "}
                <span className="text-[#98a3a1]">
                  {entitlements.isPassActive
                    ? "(included in your active pass)"
                    : `(uses 1 of ${entitlements.priorityCredits} credit${
                        entitlements.priorityCredits === 1 ? "" : "s"
                      })`}
                </span>
              </span>
            </label>
          )}

          {/* CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[rgba(232,224,210,0.08)] pt-6">
            <div className="text-xs text-[#98a3a1]">
              Opening a private room for{" "}
              <span className="text-[#e6b88a] font-medium">
                {selectedTopic}
              </span>{" "}
              in{" "}
              <span className="text-[#7fb5a4] font-medium">
                {selectedLanguage}
              </span>
              . No messages are stored — only session metadata.
            </div>
            <button
              type="button"
              onClick={() => handleStartRoom()}
              disabled={starting}
              className="emomate-primary-btn inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-sm shrink-0"
            >
              {starting ? "Opening room…" : "Start Private Conversation"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Favorite Listeners */}
        {favoriteListeners.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Heart className="h-4 w-4 text-[#e6b88a]" />
              <h2 className="font-display text-2xl text-[#f2ede4]">
                Favorite listeners
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoriteListeners.map((fav) => (
                <div
                  key={fav.id}
                  className="sanctuary-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-lg text-[#f2ede4]">
                        {fav.fullname}
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#98a3a1]">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            fav.availability === "online"
                              ? "bg-[#6ee7b7]"
                              : fav.availability === "busy"
                              ? "bg-[#e6b88a]"
                              : "bg-[#64748b]"
                          }`}
                        />
                        {fav.availability === "online"
                          ? "Online now"
                          : fav.availability === "busy"
                          ? "In a session"
                          : "Offline"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={favBusyId === fav.id}
                      onClick={() => handleToggleFavorite(fav.id)}
                      aria-label={`Remove ${fav.fullname} from favorites`}
                      className="text-[#e6b88a] hover:opacity-75"
                    >
                      <Heart className="h-4 w-4 fill-[#e6b88a]" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPreferredListener(fav);
                      handleStartRoom(fav);
                    }}
                    disabled={starting}
                    className="sanctuary-ghost-btn w-full rounded-full py-2 text-xs text-[#f2ede4] hover:border-[#e6b88a]/60"
                  >
                    Request {fav.fullname} again
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Metadata-only Session History */}
        {sessions.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#7fb5a4]" />
                <h2 className="font-display text-2xl text-[#f2ede4]">
                  Recent sessions
                </h2>
              </div>
              <p className="text-xs text-[#98a3a1]">
                Metadata only — no private messages are ever saved.
              </p>
            </div>
            <div className="space-y-2.5">
              {sessions.slice(0, 6).map((s) => {
                const isFav =
                  s.claimedBy &&
                  favoriteListeners.some(
                    (fav) => String(fav.id) === String(s.claimedBy)
                  );
                return (
                  <div
                    key={s.roomId}
                    className="sanctuary-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#e6b88a]/35 bg-[#e6b88a]/12 px-2.5 py-0.5 text-[11px] text-[#e6b88a]">
                          {s.topic || "Just vent"}
                        </span>
                        <span className="rounded-full border border-[#7fb5a4]/30 bg-[#7fb5a4]/10 px-2.5 py-0.5 text-[11px] text-[#7fb5a4]">
                          {s.language || "English"}
                        </span>
                        <span className="font-mono-label text-[11px] text-[#98a3a1]">
                          {new Date(s.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#98a3a1]">
                        <span>
                          Listener:{" "}
                          <span className="text-[#f2ede4]">
                            {s.claimedByName || "Unclaimed"}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDuration(s.durationSec)}
                        </span>
                        {typeof s.timeToListenerJoinSec === "number" && (
                          <span>
                            Joined in {formatDuration(s.timeToListenerJoinSec)}
                          </span>
                        )}
                        {typeof s.rating === "number" && (
                          <span className="inline-flex items-center gap-0.5 text-[#e6b88a]">
                            <Star className="h-3 w-3 fill-[#e6b88a]" />
                            {s.rating}/5
                          </span>
                        )}
                      </div>
                    </div>

                    {s.claimedBy && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={favBusyId === s.claimedBy}
                          onClick={() => handleToggleFavorite(s.claimedBy)}
                          className="sanctuary-ghost-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs"
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              isFav
                                ? "fill-[#e6b88a] text-[#e6b88a]"
                                : "text-[#98a3a1]"
                            }`}
                          />
                          {isFav ? "Saved" : "Favorite"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Quiet guidance cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="sanctuary-card p-6 flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7fb5a4]/15 text-[#7fb5a4]">
              <HeartHandshake className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-display text-lg text-[#f2ede4]">
                What to expect inside
              </h3>
              <p className="mt-1 text-sm text-[#98a3a1]">
                Once your room opens, on-duty listeners see your request live
                and you&apos;ll know right away when someone claims it.
              </p>
            </div>
          </div>

          <div className="sanctuary-card p-6 flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6b88a]/15 text-[#e6b88a]">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-display text-lg text-[#f2ede4]">
                Want to support someone else?
              </h3>
              <p className="mt-1 text-sm text-[#98a3a1]">
                If you have time to listen with empathy, apply to become a
                vetted EmoMate listener.
              </p>
              <button
                type="button"
                onClick={() => navigate("/listener-onboarding")}
                className="mt-2 text-xs font-medium text-[#e6b88a] hover:underline"
              >
                Apply as a listener →
              </button>
            </div>
          </div>
        </div>

        {/* Privacy Controls */}
        <section className="sanctuary-card border-[#f28482]/25 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-mono-label text-[10px] uppercase tracking-wider text-[#f28482]">
              Privacy control
            </p>
            <h3 className="mt-1 font-display text-lg text-[#f2ede4]">
              Delete my anonymous account
            </h3>
            <p className="mt-1 text-xs text-[#98a3a1]">
              Permanently deletes your alias and unlinks any session metadata.
              This cannot be undone.
            </p>
            {deleteError && (
              <p role="alert" className="mt-2 text-xs text-[#f28482]">
                {deleteError}
              </p>
            )}
          </div>

          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="sanctuary-ghost-btn rounded-full px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#f28482] px-4 py-2 text-xs font-semibold text-[#1a0d0d] hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting ? "Deleting…" : "Confirm delete"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#f28482]/45 px-4 py-2 text-xs font-medium text-[#f28482] hover:bg-[#f28482]/12 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete account
            </button>
          )}
        </section>
      </div>
    </div>
  );
};

export default UserDashboard;
