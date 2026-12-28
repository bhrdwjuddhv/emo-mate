import { Link } from "react-router-dom";

const TEAM = [
  {
    name: "Uddhav Bhardwaj",
    role: "Frontend Developer",
    avatar: "https://avatars.githubusercontent.com/u/237316139?v=4",
    links: [
      { label: "LinkedIn", href: "https://www.linkedin.com/in/uddhavbhardwajhere/" },
      { label: "GitHub", href: "https://github.com/bhrdwjuddhv" },
      { label: "X", href: "https://x.com/uddhavbhard" },
    ],
  },
  {
    name: "Sushmita Singh",
    role: "Frontend Developer",
    avatar: "https://avatars.githubusercontent.com/u/193432954?v=4",
    links: [
      {
        label: "LinkedIn",
        href: "https://www.linkedin.com/in/sushmita-singh-003011319",
      },
      { label: "GitHub", href: "https://github.com/sushmita-rgb" },
    ],
  },
  {
    name: "Harish Sehlangia",
    role: "Backend Developer",
    avatar: "https://avatars.githubusercontent.com/u/187415267?v=4",
    links: [
      { label: "LinkedIn", href: "https://www.linkedin.com/in/harishsehlangia/" },
      { label: "GitHub", href: "https://github.com/harishsehlangia" },
      { label: "X", href: "https://x.com/harishsehlangia" },
    ],
  },
  {
    name: "Kanishk",
    role: "Backend Developer",
    avatar: "https://avatars.githubusercontent.com/u/129086096?v=4",
    links: [
      { label: "Instagram", href: "https://www.instagram.com/kanishk_shakya/" },
      { label: "GitHub", href: "https://github.com/Kanishkweb" },
    ],
  },
];

export default function AboutUs() {
  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 sm:px-6 py-16">
      <div className="mx-auto max-w-5xl space-y-20">
        {/* Philosophy / Story */}
        <section className="mx-auto max-w-3xl text-center space-y-6">
          <p className="sanctuary-eyebrow">Our philosophy</p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-normal text-[#f2ede4] leading-tight">
            You don&apos;t always need answers.{" "}
            <span className="italic text-[#e6b88a]">
              Sometimes you just need to be heard.
            </span>
          </h1>
          <p className="text-base sm:text-lg text-[#98a3a1] leading-relaxed">
            At EmoMate, we believe no one should have to carry heavy moments
            alone. Whether it&apos;s stress, burnout, loneliness, heartbreak, or
            quiet overwhelm, EmoMate offers an anonymous, judgment-free space to
            talk with empathetic peer listeners—with no pressure, no labels, and
            no forced advice.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link
              to="/signup"
              className="emomate-primary-btn rounded-full px-7 py-3 text-sm"
            >
              Enter anonymously
            </Link>
            <Link
              to="/listener-onboarding"
              className="sanctuary-ghost-btn rounded-full px-7 py-3 text-sm"
            >
              Become a listener
            </Link>
          </div>
        </section>

        {/* Principles strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 border-y border-[rgba(232,224,210,0.1)]">
          {[
            {
              num: "01",
              title: "Privacy first",
              body: "No public profiles, no real names required, and no chat-log storage.",
            },
            {
              num: "02",
              title: "Listening over fixing",
              body: "Peer listeners stay present and empathetic without unsolicited lectures.",
            },
            {
              num: "03",
              title: "Honest boundaries",
              body: "We are peer emotional support—never a substitute for licensed care or emergencies.",
            },
          ].map((item) => (
            <div
              key={item.num}
              className="py-8 md:px-6 first:md:pl-0 last:md:pr-0 border-b md:border-b-0 md:border-r last:border-r-0 border-[rgba(232,224,210,0.08)]"
            >
              <span className="font-mono-label text-xs text-[#e6b88a]">
                {item.num}
              </span>
              <h2 className="mt-3 font-display text-2xl text-[#f2ede4]">
                {item.title}
              </h2>
              <p className="mt-2 text-sm text-[#98a3a1] leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </section>

        {/* Team */}
        <section className="space-y-10">
          <div className="text-center space-y-2">
            <p className="sanctuary-eyebrow">The builders</p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#f2ede4]">
              People behind EmoMate
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {TEAM.map((member) => (
              <div
                key={member.name}
                className="sanctuary-card p-6 flex flex-col items-center text-center transition hover:border-[#7fb5a4]/45"
              >
                <img
                  src={member.avatar}
                  alt={member.name}
                  className="h-24 w-24 rounded-full object-cover border-2 border-[#7fb5a4]/50"
                />
                <h3 className="mt-4 font-display text-xl text-[#f2ede4]">
                  {member.name}
                </h3>
                <p className="mt-1 font-mono-label text-[11px] uppercase tracking-wider text-[#e6b88a]">
                  {member.role}
                </p>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {member.links.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-full border border-[rgba(232,224,210,0.14)] bg-[#0e1315] px-3 py-1 text-xs text-[#98a3a1] hover:border-[#7fb5a4]/50 hover:text-[#f2ede4] transition"
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
