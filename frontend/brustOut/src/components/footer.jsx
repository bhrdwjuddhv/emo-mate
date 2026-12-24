import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="footer sm:footer-horizontal bg-[#0f1729] border-t border-[#5048e5]/15 text-white p-10">
      <aside>
        <img
          src="/android-chrome-512.png"
          alt="EmoMate logo"
          className="h-16 w-16 rounded-xl object-contain"
        />

        <p className="text-white/70">
          <span className="text-[#91c3fd] font-semibold">EmoMate</span>
          <br />A safe space to talk, heal, and grow together.
        </p>
      </aside>

      <nav>
        <h6 className="footer-title text-[#91c3fd]">Services</h6>
        <Link
          to="/signup"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          Anonymous Chat
        </Link>

        <Link
          to="/listener/L-001"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          Listener Profile
        </Link>

        <Link
          to="/dashboard"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          Dashboard
        </Link>
      </nav>

      <nav>
        <h6 className="footer-title text-[#91c3fd]">Company</h6>
        <Link
          to="/about"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          About Us
        </Link>
        <Link
          to="/contact"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          Contact
        </Link>
        <Link
          to="/feedback"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          Feedback
        </Link>
        <Link
          to="/crisis-resources"
          className="link link-hover text-red-300 hover:text-red-200"
        >
          Crisis Help
        </Link>
      </nav>

      <nav>
        <h6 className="footer-title text-[#91c3fd]">Legal</h6>
        <Link
          to="/terms"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          Terms &amp; Conditions
        </Link>
        <Link
          to="/privacy"
          className="link link-hover text-white/70 hover:text-[#91c3fd]"
        >
          Privacy Policy
        </Link>
      </nav>
    </footer>
  );
}
