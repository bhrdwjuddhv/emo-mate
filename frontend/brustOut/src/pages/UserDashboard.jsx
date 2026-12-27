import {
  Search,
  ChevronDown,
  HeartHandshake,
  MessageCircle,
  Clock,
} from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  clearAuthSession,
  getAuthenticatedUser,
  getStoredToken,
  getStoredUser,
} from "../lib/api";

const createRoomId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `room-${Date.now()}`;

const PIE_DATA = [
  { name: "Completed", value: 6, color: "#5048e5" },
  { name: "Ongoing", value: 2, color: "#91c3fd" },
  { name: "Cancelled", value: 1, color: "#475569" },
];

const LISTENERS = [
  { name: "Aarav", avatar: "https://i.pravatar.cc/150?img=12" },
  { name: "Meera", avatar: "https://i.pravatar.cc/150?img=32" },
  { name: "Kabir", avatar: "https://i.pravatar.cc/150?img=45" },
];

const UserDashboard = () => {
  const navigate = useNavigate();

  const [username, setUsername] = useState(() => getAuthenticatedUser());
  const [searchQuery, setSearchQuery] = useState("");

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

  const startChatRoom = (roomId) => {
    if (!username) {
      navigate("/login", { replace: true });
      return;
    }
    const targetRoom = roomId || createRoomId();
    navigate(
      `/room/${encodeURIComponent(targetRoom)}?name=${encodeURIComponent(
        username
      )}`
    );
  };

  if (!username) {
    return null;
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredListeners = normalizedQuery
    ? LISTENERS.filter((l) => l.name.toLowerCase().includes(normalizedQuery))
    : LISTENERS;

  return (
    <div className="min-h-screen bg-[#020517] text-slate-200 px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-6xl">
        {/* NAV */}
        <nav className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0f1729] border border-[#5048e5]/20 p-4 rounded-2xl mb-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="w-9 h-9 shrink-0 rounded-lg overflow-hidden border border-[#5048e5]/40 p-0 bg-transparent"
              aria-label="Go to home"
            >
              <img
                src="/icon2.png"
                alt="EmoMate"
                className="w-full h-full object-cover"
              />
            </button>
            <span className="text-lg sm:text-xl font-bold text-white">
              My Dashboard
            </span>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#020517] border border-[#5048e5]/25 rounded-xl py-2 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#5048e5]/40"
              placeholder="Search listeners…"
            />
          </div>

          <div className="hidden sm:flex items-center gap-3 bg-[#020517] border border-[#5048e5]/25 px-3 py-1.5 rounded-full">
            <div className="w-8 h-8 rounded-full bg-[#5048e5] flex items-center justify-center text-white text-sm font-semibold">
              {username.charAt(0).toUpperCase()}
            </div>
            <span className="text-sm text-white">{username}</span>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </div>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT */}
          <div className="lg:col-span-8 space-y-6">
            {/* RECENT LISTENERS */}
            <section className="bg-[#0f1729] border border-[#5048e5]/20 rounded-3xl p-5 sm:p-6">
              <h3 className="flex items-center gap-2 mb-4 text-lg font-semibold text-white">
                <HeartHandshake className="w-5 h-5 text-[#91c3fd]" />
                People who listened to you
              </h3>

              {filteredListeners.length === 0 ? (
                <p className="text-sm text-slate-400 py-6 text-center">
                  No listeners match &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {filteredListeners.map((l) => (
                    <div
                      key={l.name}
                      className="bg-[#020517] border border-[#5048e5]/20 p-5 rounded-2xl text-center hover:border-[#5048e5]/60 transition"
                    >
                      <div className="w-14 h-14 mx-auto mb-3 rounded-full overflow-hidden ring-2 ring-[#5048e5]/50">
                        <img
                          src={l.avatar}
                          alt={l.name}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <p className="text-sm font-semibold text-white">
                        {l.name}
                      </p>
                      <p className="text-xs text-slate-400 mb-4">
                        Session completed
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          startChatRoom(`session-${l.name.toLowerCase()}`)
                        }
                        className="emomate-primary-btn w-full px-4 py-2 rounded-xl text-xs font-semibold"
                      >
                        View session
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* CTA */}
            <section className="bg-linear-to-r from-[#0f1729] to-[#2e2982] border border-[#5048e5]/30 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[#91c3fd] font-bold uppercase tracking-wide text-sm">
                  Need to talk?
                </p>
                <p className="text-sm text-white/70 mt-1">
                  Start a private room and notify a listener on Telegram
                </p>
              </div>

              <button
                type="button"
                onClick={() => startChatRoom()}
                className="emomate-primary-btn flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                Start new chat
              </button>
            </section>
          </div>

          {/* RIGHT */}
          <aside className="lg:col-span-4">
            <div className="bg-[#0f1729] border border-[#5048e5]/20 rounded-3xl p-6">
              <h3 className="flex items-center gap-2 mb-6 text-lg font-semibold text-white">
                <Clock className="w-5 h-5 text-[#91c3fd]" />
                Your Listening Stats
              </h3>

              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={PIE_DATA}
                      innerRadius={55}
                      outerRadius={80}
                      dataKey="value"
                    >
                      {PIE_DATA.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f1729",
                        border: "1px solid rgba(80, 72, 229, 0.35)",
                        borderRadius: "10px",
                        color: "#fff",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 flex flex-wrap justify-center gap-4 text-xs text-white/70">
                {PIE_DATA.map((item) => (
                  <div key={item.name} className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default UserDashboard;
