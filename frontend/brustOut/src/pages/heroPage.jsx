import { useNavigate } from "react-router-dom";

export default function HeroPage() {
  const navigate = useNavigate();

  const scrollToHowItWorks = () => {
    document
      .getElementById("how-it-works")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="w-full overflow-x-hidden">
      <div className="flex flex-col gap-16">
        <div className="flex flex-col items-center justify-center w-full gap-8 px-4 py-14 sm:px-6 lg:px-10">
          <h1 className="text-center text-3xl sm:text-5xl lg:text-6xl px-2 sm:px-6 text-[#91c3fd] font-bold leading-tight max-w-4xl">
            You don&apos;t have to face it alone
          </h1>
          <p className="text-center text-white/70 max-w-xl text-sm sm:text-base px-2">
            Connect with empathetic listeners anonymously. Share your feelings
            in a safe, judgment-free space whenever you need support.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center w-full gap-4">
            <button
              type="button"
              onClick={() => navigate("/signup")}
              className="emomate-primary-btn px-7 py-3 rounded-xl font-semibold"
            >
              Start Talking Now
            </button>
            <button
              type="button"
              onClick={scrollToHowItWorks}
              className="bg-transparent border border-[#5048e5]/60 text-[#91c3fd] px-7 py-3 rounded-xl font-semibold hover:bg-[#5048e5]/15 transition"
            >
              Learn More
            </button>
          </div>
        </div>

        <section
          id="how-it-works"
          className="flex flex-col items-center justify-center w-full gap-4 px-4"
        >
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[#91c3fd] text-center">
            How it works?
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 w-full max-w-6xl py-10">
            {[
              {
                step: "Step 1",
                title: "Sign up anonymously",
                body: "No personal information required. Your privacy is our priority from the start.",
              },
              {
                step: "Step 2",
                title: "Share your feelings",
                body: "Express what you're going through in a safe, judgment-free environment.",
              },
              {
                step: "Step 3",
                title: "Connect with a listener",
                body: "Get matched with an empathetic listener who understands and cares.",
              },
              {
                step: "Step 4",
                title: "Feel supported",
                body: "Receive the emotional support you need, whenever you need it.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="card w-full min-h-[220px] bg-[#0f1729] border border-[#5048e5]/20 hover:border-[#5048e5]/50 shadow-md hover:shadow-xl transition duration-300"
              >
                <div className="card-body items-center text-center">
                  <span className="inline-flex items-center rounded-full bg-[#5048e5]/20 border border-[#5048e5]/40 px-3 py-1 text-xs font-semibold text-[#91c3fd]">
                    {item.step}
                  </span>
                  <h3 className="card-title text-lg text-white font-bold mt-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-white/70">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="flex flex-col items-center justify-center w-full gap-4 px-4 py-12">
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[#91c3fd] text-center">
          Why choose Us?
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-6xl py-10">
          {[
            {
              title: "Completely Anonymous",
              body: "Your identity is always protected. Share freely without fear of judgment.",
              icon: (
                <>
                  <rect x="3" y="11" width="18" height="10" rx="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" />
                </>
              ),
            },
            {
              title: "24/7 Availability",
              body: "Support is available whenever you need it, day or night.",
              icon: (
                <>
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 3" />
                </>
              ),
            },
            {
              title: "Empathetic Listeners",
              body: "Connect with trained listeners who truly care about your wellbeing.",
              icon: (
                <>
                  <circle cx="9" cy="7" r="4" />
                  <circle cx="17" cy="7" r="3" />
                  <path d="M3 21v-2a6 6 0 0112 0v2" />
                  <path d="M14 21v-2a5 5 0 015-5" />
                </>
              ),
            },
            {
              title: "Instant Matching",
              body: "Get connected with the right listener quickly and seamlessly.",
              icon: <path d="M12 2l2.5 6L21 10l-6.5 2L12 18l-2.5-6L3 10l6.5-2z" />,
            },
            {
              title: "Safe Conversations",
              body: "Every conversation is private, secure, and moderated for safety.",
              icon: <path d="M21 15a4 4 0 01-4 4H7l-4 3V7a4 4 0 014-4h10a4 4 0 014 4z" />,
            },
            {
              title: "Judgment-Free Zone",
              body: "A welcoming space where you can be yourself and feel understood.",
              icon: (
                <path d="M12 21s-7-4.35-9-8.5C1.5 8 4.5 5 8 6.5 10 7.5 12 10 12 10s2-2.5 4-3.5C19.5 5 22.5 8 21 12.5 19 16.65 12 21 12 21z" />
              ),
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="card w-full bg-[#0f1729] border border-[#5048e5]/20 shadow-md rounded-2xl hover:border-[#5048e5]/50 hover:shadow-xl transition duration-300"
            >
              <div className="card-body gap-4">
                <div className="w-12 h-12 flex items-center justify-center rounded-xl bg-[#5048e5]/20 text-[#91c3fd]">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    {feature.icon}
                  </svg>
                </div>
                <h3 className="card-title text-white">{feature.title}</h3>
                <p className="text-sm text-white/70">{feature.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="px-4 sm:px-6 py-16">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold text-[#91c3fd] mb-4">
            Built with safety in mind
          </h2>
          <p className="text-white/70 text-base sm:text-lg">
            We&apos;ve implemented multiple layers of protection to ensure you
            feel safe and secure at all times.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-6xl mx-auto">
          {[
            {
              title: "Private peer-to-peer calls",
              body: "Voice and video calls connect directly between participants, keeping conversations private.",
              icon: <path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-4z" />,
            },
            {
              title: "No data tracking",
              body: "We don't track or sell your personal information. Your privacy is guaranteed.",
              icon: (
                <>
                  <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              ),
            },
            {
              title: "Verified listeners",
              body: "All listeners are carefully screened, trained, and verified before joining our community.",
              icon: (
                <>
                  <circle cx="9" cy="7" r="4" />
                  <path d="M3 21v-2a6 6 0 0112 0v2" />
                  <path d="M16 11l2 2 4-4" />
                </>
              ),
            },
            {
              title: "Crisis resources",
              body: "Immediate access to crisis helplines and professional resources when you need them most.",
              icon: (
                <>
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v4" />
                  <path d="M12 16h.01" />
                </>
              ),
            },
          ].map((item) => (
            <div
              key={item.title}
              className="card bg-[#0f1729] border border-[#5048e5]/20 shadow-md rounded-2xl hover:border-[#5048e5]/45 transition duration-300"
            >
              <div className="card-body flex-row gap-5 items-start">
                <div className="w-12 h-12 shrink-0 flex items-center justify-center rounded-xl bg-[#5048e5]/20 text-[#91c3fd]">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    {item.icon}
                  </svg>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white mb-1">
                    {item.title}
                  </h3>
                  <p className="text-sm text-white/70">{item.body}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="px-4 sm:px-6 py-20 bg-[#020517] text-white">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[#91c3fd] mb-4">
            Frequently Asked Questions
          </h2>
          <p className="text-white/70 text-base sm:text-lg">
            Everything you need to know before getting started with EmoMate.
          </p>
        </div>

        <div className="max-w-3xl mx-auto space-y-4">
          {[
            {
              q: "What is EmoMate and who is it for?",
              a: "EmoMate is a safe and anonymous emotional support platform. It's for anyone who feels overwhelmed, lonely, or simply needs someone to talk to without fear of judgment.",
            },
            {
              q: "Is EmoMate free to use?",
              a: "Yes, EmoMate offers free emotional support through trained listeners. We also offer a Premium plan with extended sessions and mentor access.",
            },
            {
              q: "Are my conversations private?",
              a: "Absolutely. All conversations are confidential and protected. We do not track, record, or share your personal data.",
            },
            {
              q: "Who are the listeners on EmoMate?",
              a: "Listeners are trained and verified individuals who provide empathetic guidance and emotional support in a safe, respectful manner.",
            },
            {
              q: "What if I need urgent help?",
              a: "If you are in immediate danger or crisis, please contact local emergency services or a crisis helpline. EmoMate is for emotional support, not emergency care.",
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="w-full bg-[#0f1729] border border-[#5048e5]/20 rounded-xl p-5"
            >
              <button
                type="button"
                className="w-full text-left font-semibold text-base sm:text-lg text-white"
                onClick={(e) => {
                  const el = e.currentTarget.nextSibling;
                  el.classList.toggle("hidden");
                }}
              >
                {item.q}
              </button>

              <p className="mt-3 text-sm sm:text-base text-white/70 leading-relaxed hidden">
                {item.a}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-16 text-center">
          <p className="text-white/70 mb-4">Still have questions?</p>
          <a
            href="mailto:emomate9@gmail.com"
            className="emomate-primary-btn inline-block px-8 py-3 rounded-xl font-semibold text-white"
          >
            Contact Support
          </a>
        </div>
      </section>
    </div>
  );
}
