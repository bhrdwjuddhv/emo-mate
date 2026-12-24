import { Check } from "lucide-react";
import { Link } from "react-router-dom";

export default function Premium() {
  const TickIcon = () => (
    <Check className="mr-2 h-4 w-4 shrink-0 text-[#91c3fd]" />
  );

  return (
    <div className="min-h-screen w-full bg-[#020517] flex items-center justify-center px-4 py-16">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 w-full max-w-4xl">
        {/* Card 1 – Basic */}
        <div className="card w-full bg-[#0f1729] text-white border border-[#5048e5]/25 shadow-xl transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#5048e5]/50">
          <div className="card-body">
            <span className="inline-flex w-fit items-center rounded-full bg-[#5048e5]/20 border border-[#5048e5]/40 px-3 py-1 text-xs font-semibold text-[#91c3fd]">
              Basic
            </span>

            <div className="mt-2 flex justify-between items-center">
              <h2 className="text-3xl font-bold text-white">Basic</h2>
              <span className="text-xl font-semibold text-[#91c3fd]">Free</span>
            </div>

            <ul className="mt-6 flex flex-col gap-3 text-sm text-white/80">
              {[
                "Anonymous chat support",
                "Listener access via chat",
                "Standard community support",
              ].map((feature) => (
                <li key={feature} className="flex items-center">
                  <TickIcon />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6">
              <Link
                to="/signup"
                className="flex h-11 w-full items-center justify-center rounded-xl bg-white/10 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                Get Started
              </Link>
            </div>
            <p className="mt-3 text-center text-xs text-white/50 italic">
              Core anonymous chat &amp; call alerts are available now.
            </p>
          </div>
        </div>

        {/* Card 2 – Premium */}
        <div className="card w-full bg-[#0f1729] text-white border border-[#5048e5]/50 shadow-[0_0_40px_rgba(80,72,229,0.28)] transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_0_60px_rgba(80,72,229,0.42)]">
          <div className="card-body">
            <span className="inline-flex w-fit items-center rounded-full bg-[#5048e5] px-3 py-1 text-xs font-semibold text-white">
              Most Popular
            </span>

            <div className="mt-2 flex justify-between items-center">
              <h2 className="text-3xl font-bold text-white">Premium</h2>
              <span className="text-xl font-semibold text-[#91c3fd]">
                ₹ 29/mo
              </span>
            </div>

            <ul className="mt-6 flex flex-col gap-3 text-sm text-white/80">
              {[
                "Chat support anytime, day or night",
                "Instant voice & video calls",
                "Priority listener matching",
              ].map((feature) => (
                <li key={feature} className="flex items-center">
                  <TickIcon />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6">
              <button
                type="button"
                disabled
                className="emomate-primary-btn h-11 w-full rounded-xl text-sm font-semibold"
              >
                Coming Soon
              </button>
            </div>
            <p className="mt-3 text-center text-xs text-white/50 italic">
              Payments &amp; subscriptions are rolling out soon.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
