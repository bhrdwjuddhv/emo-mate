import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Globe, HeartHandshake, Sparkles, Trash2 } from "lucide-react";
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

  const handleStartRoom = async () => {
    if (!username || starting) return;
    setStarting(true);

    const roomId = createRoomId();
    let notified = false;
    try {
      const res = await api.post(
        buildApiUrl("/rooms/request"),
        {
          roomId,
          topic: selectedTopic,
          language: selectedLanguage,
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
              . No messages are stored.
            </div>
            <button
              type="button"
              onClick={handleStartRoom}
              disabled={starting}
              className="emomate-primary-btn inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-sm shrink-0"
            >
              {starting ? "Opening room…" : "Start Private Conversation"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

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
