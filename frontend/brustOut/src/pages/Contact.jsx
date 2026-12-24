import { Mail, MessageSquareHeart, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";

export default function Contact() {
  return (
    <div className="min-h-screen bg-[#020517] px-4 py-14 text-white">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="text-center">
          <h1 className="text-3xl sm:text-4xl font-bold text-[#91c3fd]">
            Contact EmoMate
          </h1>
          <p className="mt-3 text-sm sm:text-base text-white/70">
            Have a question, safety concern, or suggestion? Reach out anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-[#5048e5]/25 bg-[#0f1729] p-6 space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#5048e5]/20 text-[#91c3fd]">
              <Mail className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold text-white">Email Support</h2>
            <p className="text-sm text-white/70">
              For general questions, feedback, or listener inquiries.
            </p>
            <a
              href="mailto:emomate9@gmail.com"
              className="inline-block text-sm font-medium text-[#91c3fd] hover:text-white underline"
            >
              emomate9@gmail.com
            </a>
          </div>

          <div className="rounded-2xl border border-[#5048e5]/25 bg-[#0f1729] p-6 space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#5048e5]/20 text-[#91c3fd]">
              <MessageSquareHeart className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold text-white">Share Feedback</h2>
            <p className="text-sm text-white/70">
              Let us know how your session felt or how we can improve.
            </p>
            <Link
              to="/feedback"
              className="inline-block text-sm font-medium text-[#91c3fd] hover:text-white underline"
            >
              Open feedback form →
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Need urgent emotional support?
              </h2>
              <p className="text-xs text-white/75 mt-1">
                Email is not monitored for emergencies. Please use a 24/7 crisis
                helpline instead.
              </p>
            </div>
          </div>
          <Link
            to="/crisis-resources"
            className="shrink-0 rounded-xl border border-red-400/50 bg-red-500/20 px-4 py-2 text-sm font-medium text-red-200 hover:bg-red-500/35 hover:text-white transition"
          >
            Crisis Resources
          </Link>
        </div>
      </div>
    </div>
  );
}
