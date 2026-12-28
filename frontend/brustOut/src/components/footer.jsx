import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="border-t border-[rgba(232,224,210,0.08)] bg-[#0e1315] text-[#f2ede4]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/android-chrome-512.png"
              alt="EmoMate logo"
              className="h-10 w-10 rounded-xl object-contain border border-[#7fb5a4]/30"
            />
            <span className="font-display text-xl font-medium">EmoMate</span>
          </div>
          <p className="text-sm text-[#98a3a1] leading-relaxed">
            A quiet, anonymous space where you don&apos;t need answers—just
            someone willing to listen without judgment.
          </p>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="sanctuary-eyebrow mb-3">Support</p>
          <Link to="/signup" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Start Anonymous Chat
          </Link>
          <Link to="/user-home" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            User Space
          </Link>
          <Link to="/feedback" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Share Feedback
          </Link>
          <Link
            to="/crisis-resources"
            className="block text-[#f28482] hover:text-[#f2ede4]"
          >
            Crisis Helplines
          </Link>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="sanctuary-eyebrow mb-3">Listeners</p>
          <Link
            to="/listener-onboarding"
            className="block text-[#98a3a1] hover:text-[#f2ede4]"
          >
            Apply as a Listener
          </Link>
          <Link
            to="/listener-login"
            className="block text-[#98a3a1] hover:text-[#f2ede4]"
          >
            Listener Sign In
          </Link>
          <Link to="/dashboard" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Listener Desk
          </Link>
          <Link to="/admin" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Admin Console
          </Link>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="sanctuary-eyebrow mb-3">Company</p>
          <Link to="/about" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Our Philosophy
          </Link>
          <Link to="/contact" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Contact
          </Link>
          <Link to="/terms" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Terms &amp; Conditions
          </Link>
          <Link to="/privacy" className="block text-[#98a3a1] hover:text-[#f2ede4]">
            Privacy Policy
          </Link>
        </div>
      </div>

      <div className="border-t border-[rgba(232,224,210,0.06)] py-5 px-4 text-center text-xs text-[#98a3a1]">
        EmoMate offers peer emotional support and is not a substitute for
        professional medical or psychiatric care.
      </div>
    </footer>
  );
}
