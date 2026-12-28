import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  HeartHandshake,
  Lock,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Volume2,
} from "lucide-react";
import { api, buildApiUrl } from "../lib/api";

const STEPS = [
  {
    num: "01",
    title: "Pick a quiet alias",
    body: "Generate a random anonymous name in one tap. No real name, no phone number, no email.",
  },
  {
    num: "02",
    title: "Choose your mood & language",
    body: "Let listeners know if it’s breakup pain, anxiety, career weight, or just needing to vent.",
  },
  {
    num: "03",
    title: "A vetted listener joins",
    body: "Real humans on duty see your request live (and get alerted instantly on Telegram).",
  },
  {
    num: "04",
    title: "Speak freely, leave lighter",
    body: "Chat privately or switch to voice or video—then close the room whenever you feel ready.",
  },
];

const FAQS = [
  {
    q: "Is EmoMate really anonymous?",
    a: "Yes. Users only create an anonymous alias and password—we never ask for your email, phone number, or real name.",
  },
  {
    q: "Are listeners doctors or therapists?",
    a: "No. EmoMate listeners are vetted, empathetic peers offering a calm ear—not clinical diagnosis, prescriptions, or emergency care.",
  },
  {
    q: "What if no listener is online right now?",
    a: "When you open a room, we notify on-duty listeners instantly. You’ll see live confirmation the moment someone claims your room—or a gentle fallback after 60 seconds.",
  },
  {
    q: "Is it free to talk?",
    a: "Anonymous text support is free. Optional extended voice & priority features will roll out separately later.",
  },
  {
    q: "What should I do in an immediate crisis?",
    a: "Please reach out to a 24/7 crisis helpline right away—such as Tele-MANAS (14416 in India), 988 (US), or 116 123 (UK).",
  },
];

export default function HeroPage() {
  const navigate = useNavigate();
  const [onlineInfo, setOnlineInfo] = useState({
    onlineCount: 0,
    busyCount: 0,
    languages: [],
  });
  const [openFaq, setOpenFaq] = useState(0);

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
        // Keep silent calm fallback on hero load
      }
    };
    loadSummary();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="w-full overflow-x-hidden">
      {/* Editorial Asymmetric Hero */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-20 lg:pt-20 lg:pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-7">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[rgba(232,224,210,0.14)] bg-[#13191b] px-4 py-1.5 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  onlineInfo.onlineCount > 0
                    ? "bg-[#6ee7b7] animate-pulse"
                    : "bg-[#e6b88a]"
                }`}
              />
              <span className="font-mono-label text-[#f2ede4]">
                {onlineInfo.onlineCount > 0
                  ? `${onlineInfo.onlineCount} listener${onlineInfo.onlineCount === 1 ? "" : "s"} awake & listening`
                  : "Safe peer support • Instant listener alerts"}
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[4.25rem] font-normal leading-[1.06] tracking-tight text-[#f2ede4]">
              A quiet room for the thoughts you{" "}
              <span className="italic text-[#e6b88a]">can&apos;t say</span> out
              loud.
            </h1>

            <p className="max-w-xl text-base sm:text-lg text-[#98a3a1] leading-relaxed">
              No profiles. No lectures. Just real, vetted peers who sit with you
              through breakup ache, anxiety, loneliness, or heavy late nights.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => navigate("/signup")}
                className="emomate-primary-btn inline-flex items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm sm:text-base"
              >
                Enter anonymously
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                to="/listener-onboarding"
                className="sanctuary-ghost-btn inline-flex items-center justify-center rounded-full px-7 py-3.5 text-sm sm:text-base"
              >
                Volunteer as a listener
              </Link>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-3 text-xs text-[#98a3a1]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#7fb5a4]" />
                No email or real name
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-[#7fb5a4]" />
                Chat, voice &amp; video
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Moon className="h-3.5 w-3.5 text-[#e6b88a]" />
                Hindi • Hinglish • English
              </span>
            </div>
          </div>

          {/* Sanctuary Live Room Preview Card */}
          <div className="lg:col-span-5">
            <div className="sanctuary-card relative overflow-hidden p-6 sm:p-7">
              <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[#e6b88a]/10 blur-3xl" />
              <div className="flex items-center justify-between border-b border-[rgba(232,224,210,0.08)] pb-4">
                <div>
                  <p className="sanctuary-eyebrow">Live sanctuary preview</p>
                  <p className="mt-1 font-display text-lg text-[#f2ede4]">
                    QuietRiver421
                  </p>
                </div>
                <span className="rounded-full border border-[#7fb5a4]/35 bg-[#7fb5a4]/12 px-3 py-1 font-mono-label text-[11px] text-[#7fb5a4]">
                  Hinglish
                </span>
              </div>

              <div className="space-y-3.5 py-6 text-sm">
                <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-[rgba(232,224,210,0.08)] bg-[#0e1315] px-4 py-3 text-[#f2ede4]/90">
                  Everyone around me expects me to be okay, and honestly I’m
                  exhausted pretending.
                </div>
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#7fb5a4]/18 border border-[#7fb5a4]/30 px-4 py-3 text-[#f2ede4]">
                  You don’t have to pretend here. Take your time—I’m listening.
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[rgba(232,224,210,0.08)] pt-4 text-xs text-[#98a3a1]">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#6ee7b7]" />
                  No messages saved
                </span>
                <span className="font-mono-label text-[#e6b88a]">
                  Topic: Just vent
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Divider Steps */}
      <section
        id="how-it-works"
        className="border-t border-[rgba(232,224,210,0.08)] py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl mb-14">
            <p className="sanctuary-eyebrow mb-3">How it unfolds</p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-normal text-[#f2ede4]">
              Four unhurried steps to feel less alone.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-t border-[rgba(232,224,210,0.1)]">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="py-8 pr-6 border-b md:border-b-0 md:border-r last:border-r-0 border-[rgba(232,224,210,0.08)] md:px-6 first:md:pl-0"
              >
                <span className="font-mono-label text-xs text-[#e6b88a]">
                  {step.num}
                </span>
                <h3 className="mt-4 font-display text-xl text-[#f2ede4]">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm text-[#98a3a1] leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Asymmetric Safety & Values Bento */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 sanctuary-card p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="sanctuary-eyebrow mb-3">Designed for quiet trust</p>
              <h2 className="font-display text-3xl sm:text-4xl text-[#f2ede4] leading-tight">
                “You don&apos;t always need answers. Sometimes you just need to
                be heard.”
              </h2>
            </div>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6 pt-8 border-t border-[rgba(232,224,210,0.08)]">
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#7fb5a4] mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#f2ede4]">
                    Vetted human listeners
                  </p>
                  <p className="text-xs text-[#98a3a1] mt-1">
                    Every applicant completes empathy screening and accepts our
                    ethics guidelines before approval.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MessageCircle className="h-5 w-5 shrink-0 text-[#e6b88a] mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#f2ede4]">
                    Private signed rooms
                  </p>
                  <p className="text-xs text-[#98a3a1] mt-1">
                    Two-person room caps, expiring invite tokens, and zero
                    chat-log storage.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 gap-5">
            <div className="sanctuary-card p-7 flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7fb5a4]/15 text-[#7fb5a4]">
                <HeartHandshake className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl text-[#f2ede4]">
                  No forced advice
                </h3>
                <p className="mt-1.5 text-sm text-[#98a3a1]">
                  Listeners reflect and stay present—no unsolicited fixing,
                  diagnosis, or labels.
                </p>
              </div>
            </div>

            <div className="sanctuary-card p-7 flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e6b88a]/15 text-[#e6b88a]">
                <UserCheck className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl text-[#f2ede4]">
                  Live availability
                </h3>
                <p className="mt-1.5 text-sm text-[#98a3a1]">
                  See whether listeners are awake, receive instant claim
                  updates, and get gentle fallbacks when busy.
                </p>
              </div>
            </div>

            <div className="sanctuary-card p-7 flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f28482]/15 text-[#f28482]">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl text-[#f2ede4]">
                  Always-visible crisis care
                </h3>
                <p className="mt-1.5 text-sm text-[#98a3a1]">
                  One tap to verified 24/7 helplines whenever peer support isn’t
                  enough.
                </p>
                <Link
                  to="/crisis-resources"
                  className="mt-2 inline-block text-xs font-medium text-[#f28482] hover:underline"
                >
                  View helplines →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 sm:px-6 py-20">
        <div className="text-center mb-12">
          <p className="sanctuary-eyebrow mb-3">Questions</p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#f2ede4]">
            Before you step inside
          </h2>
        </div>

        <div className="divide-y divide-[rgba(232,224,210,0.1)] border-y border-[rgba(232,224,210,0.1)]">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left"
                >
                  <span className="font-display text-lg sm:text-xl text-[#f2ede4]">
                    {item.q}
                  </span>
                  <span className="font-mono-label text-lg text-[#7fb5a4] shrink-0">
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen && (
                  <p className="mt-3 text-sm text-[#98a3a1] leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-14 text-center space-y-4">
          <p className="font-display text-2xl text-[#f2ede4]">
            Whenever tonight feels heavy, a quiet room is open.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/signup")}
              className="emomate-primary-btn rounded-full px-8 py-3 text-sm"
            >
              Start anonymously
            </button>
            <Link
              to="/contact"
              className="sanctuary-ghost-btn rounded-full px-8 py-3 text-sm"
            >
              Contact us
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
