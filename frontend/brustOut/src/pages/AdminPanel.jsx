import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  KeyRound,
  LogOut,
  RefreshCw,
  Shield,
  Star,
  X,
} from "lucide-react";
import {
  api,
  buildApiUrl,
  clearAdminKey,
  getAdminHeaders,
  getAdminKey,
  getApiErrorMessage,
  setAdminKey,
} from "../lib/api";

const formatDuration = (seconds) => {
  if (typeof seconds !== "number" || seconds <= 0) return "—";
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
};

export default function AdminPanel() {
  const [authorized, setAuthorized] = useState(() => Boolean(getAdminKey()));
  const [keyInput, setKeyInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [tab, setTab] = useState("listeners");
  const [statusFilter, setStatusFilter] = useState("all");

  const [overview, setOverview] = useState(null);
  const [listeners, setListeners] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [reports, setReports] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    const headers = getAdminHeaders();

    try {
      const [ovRes, lRes, rRes, fRes, sRes] = await Promise.all([
        api.get(buildApiUrl("/admin/overview"), { headers }),
        api.get(
          buildApiUrl(
            statusFilter === "all"
              ? "/admin/listeners"
              : `/admin/listeners?status=${encodeURIComponent(statusFilter)}`
          ),
          { headers }
        ),
        api.get(buildApiUrl("/admin/reports"), { headers }),
        api.get(buildApiUrl("/admin/feedbacks"), { headers }),
        api.get(buildApiUrl("/admin/sessions"), { headers }),
      ]);

      setOverview(ovRes?.data || null);
      setListeners(lRes?.data?.listeners || []);
      setReports(rRes?.data?.reports || []);
      setFeedbacks(fRes?.data?.feedbacks || []);
      setSessions(sRes?.data?.sessions || []);
    } catch (err) {
      if (err?.response?.status === 401) {
        clearAdminKey();
        setAuthorized(false);
        setAuthError("Admin key was rejected or changed.");
      } else {
        setError(getApiErrorMessage(err, "Failed to load admin data."));
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (authorized) {
      loadAll();
    }
  }, [authorized, loadAll]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!keyInput.trim()) {
      setAuthError("Enter the ADMIN_KEY configured on your backend.");
      return;
    }
    setAuthError("");
    setAdminKey(keyInput.trim());

    try {
      await api.post(
        buildApiUrl("/admin/verify"),
        {},
        { headers: getAdminHeaders() }
      );
      setKeyInput("");
      setAuthorized(true);
    } catch (err) {
      clearAdminKey();
      setAuthError(getApiErrorMessage(err, "Invalid admin key."));
    }
  };

  const updateListener = async (id, payload) => {
    try {
      await api.patch(buildApiUrl(`/admin/listeners/${id}`), payload, {
        headers: getAdminHeaders(),
      });
      loadAll();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not update listener."));
    }
  };

  const updateReportStatus = async (id, status) => {
    try {
      await api.patch(
        buildApiUrl(`/admin/reports/${id}`),
        { status },
        { headers: getAdminHeaders() }
      );
      loadAll();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not update report status."));
    }
  };

  if (!authorized) {
    return (
      <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
        <form
          onSubmit={handleUnlock}
          className="sanctuary-card w-full max-w-md p-8 space-y-5"
        >
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e6b88a]/30 bg-[#e6b88a]/12 text-[#e6b88a]">
              <Shield className="h-5 w-5" />
            </div>
            <p className="sanctuary-eyebrow">Protected console</p>
            <h1 className="font-display text-3xl text-[#f2ede4]">
              Admin Console
            </h1>
            <p className="text-xs text-[#98a3a1]">
              Enter your server <code className="font-mono-label">ADMIN_KEY</code>{" "}
              to review listener applications, reports, and feedback.
            </p>
          </div>

          <div className="relative">
            <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98a3a1]" />
            <input
              type="password"
              value={keyInput}
              onChange={(e) => {
                setAuthError("");
                setKeyInput(e.target.value);
              }}
              placeholder="Paste ADMIN_KEY"
              className="sanctuary-input h-11 w-full pl-10 pr-4 text-sm font-mono-label"
            />
          </div>

          {authError && (
            <p
              role="alert"
              className="rounded-xl border border-[#f28482]/40 bg-[#f28482]/10 px-3 py-2 text-xs text-[#f28482]"
            >
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="emomate-primary-btn h-11 w-full rounded-full text-sm"
          >
            Unlock console
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 sm:px-6 py-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="sanctuary-eyebrow mb-1">Operations</p>
            <h1 className="font-display text-3xl sm:text-4xl text-[#f2ede4]">
              EmoMate Admin Console
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadAll}
              className="sanctuary-ghost-btn flex items-center gap-1.5 rounded-full px-4 py-2 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                clearAdminKey();
                setAuthorized(false);
              }}
              className="sanctuary-ghost-btn flex items-center gap-1.5 rounded-full px-4 py-2 text-xs text-[#f28482]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>

        {/* Overview KPIs */}
        {overview && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-3">
            {[
              { label: "Avg Time to Join (KPI)", value: formatDuration(overview.avgTimeToJoinSec), tone: "text-[#6ee7b7]" },
              { label: "Completed Sessions", value: overview.totalCompletedSessions ?? 0, tone: "text-[#f2ede4]" },
              { label: "Avg Duration", value: formatDuration(overview.avgDurationSec), tone: "text-[#7fb5a4]" },
              { label: "Avg Rating", value: overview.avgRating ? `${overview.avgRating}/5` : "—", tone: "text-[#e6b88a]" },
              { label: "Pending Listeners", value: overview.pendingListeners, tone: "text-[#e6b88a]" },
              { label: "Online Now", value: overview.onlineListeners, tone: "text-[#6ee7b7]" },
              { label: "Waiting Rooms", value: overview.waitingRooms, tone: "text-[#e6b88a]" },
              { label: "Open Reports", value: overview.openReports, tone: "text-[#f28482]" },
            ].map((kpi) => (
              <div key={kpi.label} className="sanctuary-card p-4">
                <p className="font-mono-label text-[10px] uppercase text-[#98a3a1]">
                  {kpi.label}
                </p>
                <p className={`mt-1 font-display text-2xl ${kpi.tone}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-[#f28482]/40 bg-[#f28482]/10 px-4 py-3 text-sm text-[#f28482]">
            {error}
          </p>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(232,224,210,0.1)] pb-3">
          <div className="flex gap-2">
            {[
              { key: "listeners", label: `Listeners (${listeners.length})` },
              { key: "sessions", label: `Sessions (${sessions.length})` },
              { key: "reports", label: `Reports (${reports.length})` },
              { key: "feedbacks", label: `Feedback (${feedbacks.length})` },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                  tab === item.key
                    ? "bg-[#7fb5a4] text-[#081110]"
                    : "border border-[rgba(232,224,210,0.12)] text-[#98a3a1] hover:text-[#f2ede4]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === "listeners" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="sanctuary-input h-9 px-3 text-xs"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending only</option>
              <option value="approved">Approved only</option>
              <option value="rejected">Rejected only</option>
            </select>
          )}
        </div>

        {/* Listeners Tab */}
        {tab === "listeners" && (
          <div className="space-y-4">
            {listeners.length === 0 ? (
              <p className="sanctuary-card p-8 text-center text-sm text-[#98a3a1]">
                No listeners found for this filter.
              </p>
            ) : (
              listeners.map((l) => (
                <div key={l.id} className="sanctuary-card p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xl text-[#f2ede4]">
                          {l.fullname}
                        </h3>
                        <span className="rounded-full border border-[rgba(232,224,210,0.14)] px-2.5 py-0.5 font-mono-label text-[10px] uppercase text-[#e6b88a]">
                          {l.status}
                        </span>
                        {!l.isActive && (
                          <span className="rounded-full border border-[#f28482]/40 bg-[#f28482]/10 px-2.5 py-0.5 font-mono-label text-[10px] uppercase text-[#f28482]">
                            suspended
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#98a3a1] mt-1">
                        {l.email} {l.age ? `• Age ${l.age}` : ""}{" "}
                        {l.hours ? `• ${l.hours}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {l.status !== "approved" && (
                        <button
                          type="button"
                          onClick={() =>
                            updateListener(l.id, { status: "approved", isActive: true })
                          }
                          className="emomate-primary-btn inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      )}
                      {l.status !== "rejected" && (
                        <button
                          type="button"
                          onClick={() => updateListener(l.id, { status: "rejected" })}
                          className="inline-flex items-center gap-1 rounded-full border border-[#f28482]/45 px-4 py-1.5 text-xs text-[#f28482] hover:bg-[#f28482]/10"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updateListener(l.id, { isActive: !l.isActive })
                        }
                        className="sanctuary-ghost-btn rounded-full px-4 py-1.5 text-xs"
                      >
                        {l.isActive ? "Suspend" : "Reactivate"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateListener(l.id, {
                            trainingCompleted: !l.trainingCompleted,
                          })
                        }
                        className="sanctuary-ghost-btn rounded-full px-4 py-1.5 text-xs"
                      >
                        {l.trainingCompleted ? "Trained ✓" : "Mark trained"}
                      </button>
                    </div>
                  </div>

                  {(l.languages?.length > 0 || l.comfortAreas?.length > 0) && (
                    <div className="flex flex-wrap gap-2 text-xs">
                      {(l.languages || []).map((lang) => (
                        <span
                          key={lang}
                          className="rounded-full bg-[#7fb5a4]/12 px-2.5 py-0.5 text-[#7fb5a4]"
                        >
                          {lang}
                        </span>
                      ))}
                      {(l.comfortAreas || []).map((area) => (
                        <span
                          key={area}
                          className="rounded-full bg-[#e6b88a]/12 px-2.5 py-0.5 text-[#e6b88a]"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  )}

                  {(l.whyListener || l.responseStyle || l.bio) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[rgba(232,224,210,0.08)] pt-4 text-xs text-[#98a3a1]">
                      {l.whyListener && (
                        <div>
                          <p className="font-mono-label uppercase text-[#f2ede4]/70 mb-1">
                            Why listener
                          </p>
                          <p className="leading-relaxed">{l.whyListener}</p>
                        </div>
                      )}
                      {l.responseStyle && (
                        <div>
                          <p className="font-mono-label uppercase text-[#f2ede4]/70 mb-1">
                            Response style
                          </p>
                          <p className="leading-relaxed">{l.responseStyle}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Sessions Tab (Metadata Only) */}
        {tab === "sessions" && (
          <div className="space-y-3">
            <p className="text-xs text-[#98a3a1]">
              Metadata only — tracks time-to-listener-join, duration, topic,
              language, and rating. No private messages are ever stored.
            </p>
            {sessions.length === 0 ? (
              <p className="sanctuary-card p-8 text-center text-sm text-[#98a3a1]">
                No sessions recorded yet.
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.roomId}
                  className="sanctuary-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-label text-[#f2ede4]">
                        {s.callerName}
                      </span>
                      <span className="rounded-full bg-[#e6b88a]/12 px-2 py-0.5 text-[#e6b88a]">
                        {s.topic || "Just vent"}
                      </span>
                      <span className="rounded-full bg-[#7fb5a4]/12 px-2 py-0.5 text-[#7fb5a4]">
                        {s.language || "English"}
                      </span>
                      <span className="rounded-full border border-[rgba(232,224,210,0.14)] px-2 py-0.5 font-mono-label text-[10px] uppercase text-[#98a3a1]">
                        {s.status}
                      </span>
                    </div>
                    <p className="text-[#98a3a1]">
                      Listener: {s.claimedByName || "Unclaimed"}
                      {s.preferredListenerName
                        ? ` (requested ${s.preferredListenerName})`
                        : ""}{" "}
                      · Join: {formatDuration(s.timeToListenerJoinSec)} · Duration:{" "}
                      {formatDuration(s.durationSec)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {typeof s.rating === "number" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e6b88a]/15 px-2.5 py-0.5 text-[#e6b88a]">
                        <Star className="h-3 w-3 fill-[#e6b88a]" />
                        {s.rating}/5
                      </span>
                    )}
                    <span className="font-mono-label text-[10px] text-[#98a3a1]">
                      {new Date(s.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Reports Tab */}
        {tab === "reports" && (
          <div className="space-y-4">
            {reports.length === 0 ? (
              <p className="sanctuary-card p-8 text-center text-sm text-[#98a3a1]">
                No safety reports submitted yet.
              </p>
            ) : (
              reports.map((r) => (
                <div
                  key={r._id}
                  className="sanctuary-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 text-[#f28482]" />
                      <span className="font-medium text-[#f2ede4]">
                        {r.reason}
                      </span>
                      <span className="font-mono-label text-[10px] text-[#98a3a1]">
                        {new Date(r.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {r.details && (
                      <p className="text-sm text-[#98a3a1]">{r.details}</p>
                    )}
                    <p className="font-mono-label text-[11px] text-[#98a3a1]">
                      {r.roomId ? `Room: ${r.roomId}` : ""}
                      {r.roomId && r.listenerId ? " • " : ""}
                      {r.listenerId ? `Listener: ${r.listenerId}` : ""}
                    </p>
                  </div>

                  <select
                    value={r.status}
                    onChange={(e) => updateReportStatus(r._id, e.target.value)}
                    className="sanctuary-input h-9 px-3 text-xs"
                  >
                    <option value="open">Open</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              ))
            )}
          </div>
        )}

        {/* Feedback Tab */}
        {tab === "feedbacks" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {feedbacks.length === 0 ? (
              <p className="sanctuary-card md:col-span-2 p-8 text-center text-sm text-[#98a3a1]">
                No feedback submissions yet.
              </p>
            ) : (
              feedbacks.map((fb) => (
                <div key={fb._id} className="sanctuary-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            s <= fb.rating
                              ? "fill-[#e6b88a] text-[#e6b88a]"
                              : "text-[#334043]"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-mono-label text-[10px] text-[#98a3a1]">
                      {new Date(fb.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    {fb.experience && (
                      <span className="rounded-full bg-[#7fb5a4]/12 px-2.5 py-0.5 text-[#7fb5a4]">
                        {fb.experience}
                      </span>
                    )}
                    {fb.feeling && (
                      <span className="rounded-full bg-[#e6b88a]/12 px-2.5 py-0.5 text-[#e6b88a]">
                        {fb.feeling}
                      </span>
                    )}
                    {(fb.likedMost || []).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[rgba(232,224,210,0.12)] px-2.5 py-0.5 text-[#f2ede4]/80"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {fb.thoughts && (
                    <p className="text-sm text-[#98a3a1] leading-relaxed">
                      “{fb.thoughts}”
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
