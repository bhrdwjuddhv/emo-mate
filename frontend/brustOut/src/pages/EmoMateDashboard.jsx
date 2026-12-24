import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  ChevronDown,
  Clock,
  PlayCircle,
  PieChart as PieIcon,
} from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

const PIE_DATA = [
  { name: "Resolved", value: 52, color: "#5048e5" },
  { name: "Ongoing", value: 18, color: "#91c3fd" },
  { name: "Pending", value: 12, color: "#475569" },
];

const RECENT_USERS = [1042, 2042, 3042, 4042];

const EmoMateDashboard = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");

  const query = searchQuery.trim().toLowerCase();
  const filteredUsers = query
    ? RECENT_USERS.filter((id) => `user #${id}`.includes(query))
    : RECENT_USERS;

  return (
    <div className="min-h-screen bg-[#020517] text-slate-200 px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-6xl">
        <nav className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0f1729] border border-[#5048e5]/20 p-4 rounded-2xl mb-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/")}
              aria-label="Go to home"
              className="w-9 h-9 shrink-0 rounded-lg overflow-hidden border border-[#5048e5]/40 p-0 bg-transparent"
            >
              <img
                src="/icon2.png"
                alt="EmoMate"
                className="w-full h-full object-cover"
              />
            </button>
            <span className="text-lg sm:text-xl font-bold text-white">
              Listeners
            </span>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#020517] border border-[#5048e5]/25 rounded-xl py-2 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#5048e5]/40"
              placeholder="Search users or sessions…"
            />
          </div>

          <div className="hidden sm:flex items-center gap-3 bg-[#020517] border border-[#5048e5]/25 px-3 py-1.5 rounded-full">
            <div className="relative">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-700">
                <img
                  src="/avatar.webp"
                  alt="Listener"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 border-2 border-[#0f1729] rounded-full" />
            </div>
            <span className="text-sm text-white">Listener</span>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </div>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            <section className="bg-[#0f1729] border border-[#5048e5]/20 rounded-3xl p-5 sm:p-6">
              <h3 className="flex items-center gap-2 mb-4 text-lg font-semibold text-white">
                <Clock className="w-5 h-5 text-[#91c3fd]" />
                People you helped recently
              </h3>

              {filteredUsers.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  No users match &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {filteredUsers.map((id) => (
                    <div
                      key={id}
                      className="bg-[#020517] border border-[#5048e5]/20 p-4 rounded-2xl hover:border-[#5048e5]/60 transition"
                    >
                      <div className="w-11 h-11 bg-[#5048e5]/20 border border-[#5048e5]/40 text-[#91c3fd] rounded-full mb-3 flex items-center justify-center text-xs font-semibold">
                        #{String(id).slice(-2)}
                      </div>

                      <p className="text-sm font-medium text-white">
                        User #{id}
                      </p>

                      <p className="text-xs text-slate-400 mb-3">
                        Session completed
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/room/session-${id}?name=Listener`)
                        }
                        className="emomate-primary-btn w-full px-3 py-2 rounded-xl text-xs font-medium"
                      >
                        Open room →
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-linear-to-r from-[#0f1729] to-[#2e2982] border border-[#5048e5]/30 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[#91c3fd] font-bold uppercase tracking-wide text-sm">
                  Upcoming Sessions
                </p>
                <p className="text-sm text-white/70 mt-1">
                  People waiting to connect with you
                </p>
              </div>

              <div className="flex items-center gap-5">
                <span className="text-4xl font-black text-white">7</span>
                <button
                  type="button"
                  onClick={() => navigate("/room/queue-next?name=Listener")}
                  className="emomate-primary-btn flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold"
                >
                  <PlayCircle className="w-4 h-4" />
                  Join next
                </button>
              </div>
            </section>

            <p className="text-xs text-white/45">
              Preview metrics shown above are sample placeholders until live
              session tracking is connected.
            </p>
          </div>

          <aside className="lg:col-span-4">
            <div className="bg-[#0f1729] border border-[#5048e5]/20 rounded-3xl p-6">
              <h3 className="flex items-center gap-2 mb-6 text-lg font-semibold text-white">
                <PieIcon className="w-5 h-5 text-[#91c3fd]" />
                Your Session Analytics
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

              <div className="flex justify-center gap-4 mt-4 text-xs text-white/75">
                {PIE_DATA.map((item) => (
                  <div key={item.name} className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 mt-6">
                <Stat label="Helped today" value="12" />
                <Stat label="Total chats" value="52" />
                <Stat label="Listening now" value="18" />
                <Stat label="Avg rating" value="4.8" />
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

const Stat = ({ label, value }) => (
  <div className="bg-[#020517] border border-[#5048e5]/20 p-4 rounded-2xl">
    <p className="text-[10px] uppercase text-slate-400 font-bold tracking-wide">
      {label}
    </p>
    <p className="text-xl font-bold text-white mt-1">{value}</p>
  </div>
);

export default EmoMateDashboard;
