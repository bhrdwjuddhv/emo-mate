import { Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";
import {
  clearAuthSession,
  getAuthenticatedUser,
  getStoredRole,
} from "../lib/api";
import socket from "../socket/socket.jsx";

export default function Header() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => getAuthenticatedUser());
  const [role, setRole] = useState(() => getStoredRole());
  const [mobileOpen, setMobileOpen] = useState(false);

  const desktopJoinRef = useRef(null);

  useEffect(() => {
    const syncUser = () => {
      setUser(getAuthenticatedUser());
      setRole(getStoredRole());
    };

    window.addEventListener("storage", syncUser);
    window.addEventListener("auth-change", syncUser);

    return () => {
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("auth-change", syncUser);
    };
  }, []);

  const closeDesktopJoin = () => {
    if (desktopJoinRef.current) {
      desktopJoinRef.current.removeAttribute("open");
    }
  };

  const logout = () => {
    if (socket.connected) {
      socket.disconnect();
    }
    clearAuthSession();
    setMobileOpen(false);
    navigate("/");
  };

  const dashboardPath = role === "listener" ? "/dashboard" : "/user-home";

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-[rgba(232,224,210,0.08)] bg-[#0b0f10]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 text-[#f2ede4] hover:text-[#f2ede4]"
          onClick={() => setMobileOpen(false)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#7fb5a4]/35 bg-[#13191b] overflow-hidden">
            <img
              src="/icon2.png"
              alt="EmoMate"
              className="h-7 w-7 object-contain"
            />
          </span>
          <span className="font-display text-xl font-medium tracking-tight">
            EmoMate
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-7 text-sm">
          <Link
            to="/"
            className="text-[#98a3a1] hover:text-[#f2ede4] transition"
          >
            Home
          </Link>

          <details ref={desktopJoinRef} className="relative">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-[#98a3a1] hover:text-[#f2ede4] transition">
              Join As
              <ChevronDown className="h-3.5 w-3.5" />
            </summary>
            <div className="absolute left-0 mt-3 w-56 rounded-2xl border border-[rgba(232,224,210,0.12)] bg-[#13191b] p-2 shadow-2xl">
              <Link
                to="/user-home"
                onClick={closeDesktopJoin}
                className="block rounded-xl px-3 py-2.5 text-sm text-[#f2ede4] hover:bg-[#1c2427]"
              >
                <span className="block font-medium">I need support</span>
                <span className="text-xs text-[#98a3a1]">
                  Anonymous user space
                </span>
              </Link>
              <Link
                to="/listener-onboarding"
                onClick={closeDesktopJoin}
                className="mt-1 block rounded-xl px-3 py-2.5 text-sm text-[#f2ede4] hover:bg-[#1c2427]"
              >
                <span className="block font-medium">Become a listener</span>
                <span className="text-xs text-[#98a3a1]">
                  Apply to support others
                </span>
              </Link>
              <Link
                to="/listener-login"
                onClick={closeDesktopJoin}
                className="mt-1 block rounded-xl px-3 py-2.5 text-sm text-[#7fb5a4] hover:bg-[#1c2427]"
              >
                Listener sign in →
              </Link>
            </div>
          </details>

          <Link
            to="/about"
            className="text-[#98a3a1] hover:text-[#f2ede4] transition"
          >
            Philosophy
          </Link>
          <Link
            to="/premium"
            className="text-[#98a3a1] hover:text-[#f2ede4] transition"
          >
            Plans
          </Link>
          <Link
            to="/crisis-resources"
            className="text-[#e6b88a] hover:text-[#f2ede4] transition"
          >
            Crisis Help
          </Link>
        </nav>

        {/* Right actions */}
        <div className="hidden lg:flex items-center gap-3">
          {user ? (
            <>
              <Link
                to={dashboardPath}
                className="flex items-center gap-2 rounded-full border border-[rgba(232,224,210,0.14)] bg-[#13191b] px-3.5 py-1.5 text-sm text-[#f2ede4] hover:border-[#7fb5a4]/50 transition"
              >
                <span className="h-2 w-2 rounded-full bg-[#7fb5a4]" />
                <span className="max-w-[140px] truncate">{user}</span>
                {role === "listener" && (
                  <span className="font-mono-label text-[10px] uppercase text-[#e6b88a]">
                    listener
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={logout}
                aria-label="Logout"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(232,224,210,0.12)] text-[#98a3a1] hover:border-[#f28482]/50 hover:text-[#f28482] transition"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-4 py-2 text-sm text-[#f2ede4] hover:text-[#7fb5a4] transition"
              >
                Sign in
              </Link>
              <Link
                to="/signup"
                className="emomate-primary-btn rounded-full px-5 py-2 text-sm"
              >
                Begin anonymously
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle menu"
          className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(232,224,210,0.14)] bg-[#13191b] text-[#f2ede4]"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[rgba(232,224,210,0.08)] bg-[#0e1315] px-4 py-5 space-y-2">
          {[
            { to: "/", label: "Home" },
            { to: "/user-home", label: "I need support" },
            { to: "/listener-onboarding", label: "Become a listener" },
            { to: "/listener-login", label: "Listener sign in" },
            { to: "/about", label: "Philosophy" },
            { to: "/premium", label: "Plans" },
            { to: "/crisis-resources", label: "Crisis Help" },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className="block rounded-xl px-3 py-2.5 text-sm text-[#f2ede4] hover:bg-[#13191b]"
            >
              {item.label}
            </Link>
          ))}

          <div className="pt-3 mt-3 border-t border-[rgba(232,224,210,0.08)] flex flex-col gap-2">
            {user ? (
              <>
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="sanctuary-ghost-btn rounded-xl px-4 py-2.5 text-center text-sm"
                >
                  Open Dashboard ({user})
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-xl border border-[#f28482]/40 py-2.5 text-sm text-[#f28482]"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="sanctuary-ghost-btn rounded-xl px-4 py-2.5 text-center text-sm"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="emomate-primary-btn rounded-xl px-4 py-2.5 text-center text-sm"
                >
                  Begin anonymously
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
