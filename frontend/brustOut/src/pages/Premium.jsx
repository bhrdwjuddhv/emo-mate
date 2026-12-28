import { Check } from "lucide-react";
import { Link } from "react-router-dom";

export default function Premium() {
  const TickIcon = () => (
    <Check className="mr-2.5 h-4 w-4 shrink-0 text-[#7fb5a4]" />
  );

  return (
    <div className="min-h-[calc(100vh-5rem)] flex flex-col items-center justify-center px-4 py-16">
      <div className="text-center max-w-xl mb-12">
        <p className="sanctuary-eyebrow mb-3">Simple plans</p>
        <h1 className="font-display text-3xl sm:text-5xl text-[#f2ede4]">
          Support shouldn&apos;t feel out of reach.
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full max-w-4xl">
        <div className="sanctuary-card p-8 flex flex-col justify-between">
          <div>
            <span className="inline-flex w-fit items-center rounded-full border border-[rgba(232,224,210,0.16)] bg-[#0e1315] px-3 py-1 font-mono-label text-[10px] uppercase text-[#98a3a1]">
              Basic
            </span>
            <div className="mt-4 flex justify-between items-baseline">
              <h2 className="font-display text-3xl text-[#f2ede4]">Free</h2>
              <span className="font-mono-label text-sm text-[#7fb5a4]">₹0 / mo</span>
            </div>
            <ul className="mt-7 space-y-3.5 text-sm text-[#f2ede4]/85">
              {[
                "Anonymous text support",
                "Topic & language selection",
                "Instant Telegram listener alerts",
              ].map((feature) => (
                <li key={feature} className="flex items-center">
                  <TickIcon />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 space-y-3">
            <Link
              to="/signup"
              className="sanctuary-ghost-btn flex h-11 w-full items-center justify-center rounded-full text-sm font-medium"
            >
              Get Started
            </Link>
            <p className="text-center text-xs text-[#98a3a1]">
              Available right now.
            </p>
          </div>
        </div>

        <div className="sanctuary-card border-[#e6b88a]/40 p-8 flex flex-col justify-between relative overflow-hidden">
          <div className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-[#e6b88a]/10 blur-3xl" />
          <div>
            <span className="inline-flex w-fit items-center rounded-full border border-[#e6b88a]/40 bg-[#e6b88a]/15 px-3 py-1 font-mono-label text-[10px] uppercase text-[#e6b88a]">
              Coming soon
            </span>
            <div className="mt-4 flex justify-between items-baseline">
              <h2 className="font-display text-3xl text-[#f2ede4]">Premium</h2>
              <span className="font-mono-label text-sm text-[#e6b88a]">
                ₹29 / mo
              </span>
            </div>
            <ul className="mt-7 space-y-3.5 text-sm text-[#f2ede4]/85">
              {[
                "Extended voice & video sessions",
                "Priority listener matching",
                "Reconnect with favorite listeners",
              ].map((feature) => (
                <li key={feature} className="flex items-center">
                  <TickIcon />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 space-y-3">
            <button
              type="button"
              disabled
              className="emomate-primary-btn h-11 w-full rounded-full text-sm"
            >
              Rolling out soon
            </button>
            <p className="text-center text-xs text-[#98a3a1]">
              Core peer support stays free while payments roll out.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
