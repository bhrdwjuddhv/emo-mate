import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Clock,
  Globe,
  LogOut,
  MessageCircle,
  RefreshCw,
} from "lucide-react";
import {
  api,
  buildApiUrl,
  clearAuthSession,
  getApiErrorMessage,
  getAuthenticatedListener,
  getAuthHeaders,
  setAuthSession,
  getStoredToken,
} from "../lib/api";
import socket, { connectSocket } from "../socket/socket.jsx";

const AVAILABILITY_OPTIONS = [
  { key: "online", label: "Online", dot: "bg-[#6ee7b7]" },
  { key: "busy", label: "Busy", dot: "bg-[#e6b88a]" },
  { key: "offline", label: "Offline", dot: "bg-[#64748b]" },
];

const formatWait = (createdAt) => {
  if (!createdAt) return "just now";
  const mins = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000));
  if (mins < 1) return "just now";
  return `${mins}m ago`;
};

export default function EmoMateDashboard() {
  const navigate = useNavigate();
  const [listener, setListener] = useState(() => getAuthenticatedListener());
  const [availability, setAvailability] = useState(
    () => getAuthenticatedListener()?.availability || "offline"
  );
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [claimingId, setClaimingId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!listener) {
      navigate("/listener-login", { replace: true });
    }
  }, [listener, navigate]);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [meRes, reqRes] = await Promise.all([
        api.get(buildApiUrl("/listener/me"), { headers: getAuthHeaders() }),
        api.get(buildApiUrl("/rooms/requests"), { headers: getAuthHeaders() }),
      ]);

      const freshListener = meRes?.data?.listener;
      if (freshListener) {
        setListener(freshListener);
        setAvailability(freshListener.availability || "offline");
        const token = getStoredToken();
        if (token) {
          setAuthSession({
            username: freshListener.fullname,
            token,
            role: "listener",
            listener: freshListener,
          });
        }
      }

      setRequests(Array.isArray(reqRes?.data?.requests) ? reqRes.data.requests : []);
      setError("");
    } catch (err) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        clearAuthSession();
        navigate("/listener-login", { replace: true });
        return;
      }
      setError(getApiErrorMessage(err, "Could not load waiting requests."));
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (!listener) return;
    fetchDashboardData();

    const activeSocket = connectSocket();
    const joinLobby = () => activeSocket.emit("join-listeners-lobby");
    if (activeSocket.connected) joinLobby();

    const handleUpdated = () => {
      fetchDashboardData();
    };

    activeSocket.on("connect", joinLobby);
    activeSocket.on("room-request-updated", handleUpdated);

    const poll = setInterval(fetchDashboardData, 15000);

    return () => {
      clearInterval(poll);
      activeSocket.emit("leave-listeners-lobby");
      activeSocket.off("connect", joinLobby);
      activeSocket.off("room-request-updated", handleUpdated);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(listener), fetchDashboardData]);

  const handleAvailabilityChange = async (nextStatus) => {
    if (updatingStatus || nextStatus === availability) return;
    setUpdatingStatus(true);
    setError("");

    try {
      const res = await api.patch(
        buildApiUrl("/listener/availability"),
        { availability: nextStatus },
        { headers: getAuthHeaders() }
      );
      setAvailability(res?.data?.availability || nextStatus);
      if (res?.data?.listener) setListener(res.data.listener);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not update availability."));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleClaimRoom = async (roomId) => {
    if (claimingId) return;
    setClaimingId(roomId);
    setError("");

    try {
      const res = await api.post(
        buildApiUrl(`/rooms/${encodeURIComponent(roomId)}/claim`),
        {},
        { headers: getAuthHeaders() }
      );
      const inviteToken = res?.data?.inviteToken || "";
      const req = res?.data?.request;
      const params = new URLSearchParams({
        name: listener?.fullname || "Listener",
      });
      if (inviteToken) params.set("invite", inviteToken);
      if (req?.topic) params.set("topic", req.topic);
      if (req?.language) params.set("lang", req.language);
      navigate(`/room/${encodeURIComponent(roomId)}?${params.toString()}`);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not claim this room."));
      fetchDashboardData();
    } finally {
      setClaimingId("");
    }
  };

  const handleLogout = () => {
    if (socket.connected) socket.disconnect();
    clearAuthSession();
    navigate("/");
  };

  if (!listener) return null;

  const waitingRequests = requests.filter((r) => r.status === "waiting");
  const claimedByMe = requests.filter((r) => r.status === "claimed");

  return (
    <div className="min-h-screen px-4 sm:px-6 py-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Top bar */}
        <header className="sanctuary-card flex flex-col md:flex-row md:items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#7fb5a4]/35 bg-[#0e1315] overflow-hidden"
            >
              <img src="/icon2.png" alt="EmoMate" className="h-7 w-7 object-contain" />
            </button>
            <div>
              <p className="sanctuary-eyebrow">Listener Desk</p>
              <h1 className="font-display text-2xl text-[#f2ede4]">
                Welcome, {listener.fullname}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Availability toggle */}
            <div className="inline-flex rounded-full border border-[rgba(232,224,210,0.14)] bg-[#0e1315] p-1">
              {AVAILABILITY_OPTIONS.map((opt) => {
                const active = availability === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleAvailabilityChange(opt.key)}
                    className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-[#1c2427] text-[#f2ede4] border border-[#7fb5a4]/40"
                        : "text-[#98a3a1] hover:text-[#f2ede4]"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="sanctuary-ghost-btn flex items-center gap-1.5 rounded-full px-4 py-2 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-[#f28482]/40 bg-[#f28482]/10 px-4 py-3 text-sm text-[#f28482]"
          >
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Waiting requests */}
          <section className="lg:col-span-8 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl text-[#f2ede4]">
                  Waiting rooms ({waitingRequests.length})
                </h2>
                <p className="text-xs text-[#98a3a1]">
                  Updates live when someone picks a topic and opens a room
                </p>
              </div>
              <button
                type="button"
                onClick={fetchDashboardData}
                className="sanctuary-ghost-btn flex items-center gap-1.5 rounded-full px-4 py-2 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            {waitingRequests.length === 0 ? (
              <div className="sanctuary-card p-10 text-center space-y-2">
                <MessageCircle className="mx-auto h-6 w-6 text-[#7fb5a4]" />
                <p className="font-display text-xl text-[#f2ede4]">
                  All quiet right now
                </p>
                <p className="text-sm text-[#98a3a1]">
                  {availability === "online"
                    ? "You're online—new requests will appear here immediately."
                    : "Switch your status to Online so users know you're available."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {waitingRequests.map((req) => (
                  <div key={req.roomId} className="sanctuary-card p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono-label text-sm text-[#f2ede4]">
                            {req.callerName}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#98a3a1]">
                            <Clock className="h-3 w-3" />
                            Waiting {formatWait(req.createdAt)}
                          </p>
                        </div>
                        <span className="h-2.5 w-2.5 rounded-full bg-[#e6b88a] animate-pulse" />
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full border border-[#e6b88a]/40 bg-[#e6b88a]/12 px-2.5 py-0.5 text-[#e6b88a]">
                          {req.topic || "Just vent"}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#7fb5a4]/35 bg-[#7fb5a4]/12 px-2.5 py-0.5 text-[#7fb5a4]">
                          <Globe className="h-3 w-3" />
                          {req.language || "English"}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={claimingId === req.roomId}
                      onClick={() => handleClaimRoom(req.roomId)}
                      className="emomate-primary-btn w-full rounded-full py-2.5 text-sm"
                    >
                      {claimingId === req.roomId ? "Claiming…" : "Accept & Join"}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {claimedByMe.length > 0 && (
              <div className="space-y-3 pt-4">
                <h3 className="font-display text-lg text-[#f2ede4]">
                  Your claimed rooms
                </h3>
                <div className="space-y-2.5">
                  {claimedByMe.map((req) => (
                    <div
                      key={req.roomId}
                      className="sanctuary-card flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="text-sm">
                        <span className="font-mono-label text-[#f2ede4]">
                          {req.callerName}
                        </span>
                        <span className="ml-2 text-xs text-[#98a3a1]">
                          {req.topic} • {req.language}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleClaimRoom(req.roomId)}
                        className="sanctuary-ghost-btn rounded-full px-4 py-1.5 text-xs"
                      >
                        Rejoin room →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Listener Profile Summary */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="sanctuary-card p-6 space-y-5">
              <div>
                <p className="sanctuary-eyebrow mb-1">Your profile</p>
                <p className="font-display text-xl text-[#f2ede4]">
                  {listener.fullname}
                </p>
                <p className="text-xs text-[#98a3a1] mt-0.5">{listener.email}</p>
              </div>

              <div className="border-t border-[rgba(232,224,210,0.08)] pt-4 space-y-3 text-xs">
                <div>
                  <span className="font-mono-label uppercase text-[#98a3a1]">
                    Languages
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {(listener.languages?.length ? listener.languages : ["Not set"]).map(
                      (lang) => (
                        <span
                          key={lang}
                          className="rounded-full border border-[#7fb5a4]/30 bg-[#7fb5a4]/10 px-2.5 py-0.5 text-[#7fb5a4]"
                        >
                          {lang}
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <span className="font-mono-label uppercase text-[#98a3a1]">
                    Comfort topics
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {(listener.comfortAreas?.length
                      ? listener.comfortAreas
                      : ["General listening"]
                    ).map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full border border-[rgba(232,224,210,0.14)] bg-[#0e1315] px-2.5 py-0.5 text-[#f2ede4]/85"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
