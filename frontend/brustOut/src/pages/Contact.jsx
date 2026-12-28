import { Mail, MessageSquareHeart, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";

export default function Contact() {
  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 py-14">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="text-center">
          <p className="sanctuary-eyebrow mb-3">Reach us</p>
          <h1 className="font-display text-4xl sm:text-5xl text-[#f2ede4]">
            Contact EmoMate
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#98a3a1]">
            Questions, listener inquiries, or safety suggestions—write to us
            anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sanctuary-card p-6 space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7fb5a4]/15 text-[#7fb5a4]">
              <Mail className="h-5 w-5" />
            </div>
            <h2 className="font-display text-xl text-[#f2ede4]">Email Support</h2>
            <p className="text-sm text-[#98a3a1]">
              For general questions, feedback, or listener applications.
            </p>
            <a
              href="mailto:emomate9@gmail.com"
              className="inline-block text-sm font-medium text-[#7fb5a4] underline"
            >
              emomate9@gmail.com
            </a>
          </div>

          <div className="sanctuary-card p-6 space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e6b88a]/15 text-[#e6b88a]">
              <MessageSquareHeart className="h-5 w-5" />
            </div>
            <h2 className="font-display text-xl text-[#f2ede4]">Share Feedback</h2>
            <p className="text-sm text-[#98a3a1]">
              Tell us how a session felt or how we can improve the space.
            </p>
            <Link
              to="/feedback"
              className="inline-block text-sm font-medium text-[#e6b88a] underline"
            >
              Open feedback form →
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-[#f28482]/35 bg-[#f28482]/10 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#f28482]" />
            <div>
              <h2 className="text-sm font-semibold text-[#f2ede4]">
                Need urgent emotional support?
              </h2>
              <p className="text-xs text-[#f2ede4]/75 mt-1">
                Email is not monitored for emergencies. Please reach out to a
                24/7 crisis helpline.
              </p>
            </div>
          </div>
          <Link
            to="/crisis-resources"
            className="shrink-0 rounded-full border border-[#f28482]/50 bg-[#f28482]/18 px-4 py-2 text-xs font-medium text-[#f2ede4] hover:bg-[#f28482]/30 transition"
          >
            Crisis Resources
          </Link>
        </div>
      </div>
    </div>
  );
}
