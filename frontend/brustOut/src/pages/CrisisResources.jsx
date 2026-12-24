import { HeartHandshake, Mail, Phone, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";

const HELPLINES = [
  {
    region: "India — National Mental Health Helpline",
    name: "Tele-MANAS (Government of India)",
    contacts: [
      { label: "14416", href: "tel:14416", type: "phone" },
      { label: "1800-891-4416", href: "tel:18008914416", type: "phone" },
    ],
    hours: "24/7 • Toll-free • Multiple regional languages",
  },
  {
    region: "India — 24/7 Crisis Support",
    name: "Vandrevala Foundation",
    contacts: [
      { label: "+91 9999 666 555", href: "tel:+919999666555", type: "phone" },
    ],
    hours: "24/7 • Call & WhatsApp support",
  },
  {
    region: "India — Counseling Helpline",
    name: "iCALL (TISS)",
    contacts: [
      { label: "022-25521111", href: "tel:02225521111", type: "phone" },
      { label: "icall@tiss.edu", href: "mailto:icall@tiss.edu", type: "email" },
    ],
    hours: "Monday – Saturday • Standard daytime hours",
  },
  {
    region: "United States",
    name: "988 Suicide & Crisis Lifeline",
    contacts: [{ label: "Call or Text 988", href: "tel:988", type: "phone" }],
    hours: "24/7 • Free & confidential",
  },
  {
    region: "United Kingdom",
    name: "Samaritans",
    contacts: [{ label: "116 123", href: "tel:116123", type: "phone" }],
    hours: "24/7 • Free & confidential",
  },
];

export default function CrisisResources() {
  return (
    <div className="min-h-screen bg-[#020517] px-4 py-12 text-white">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-400" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">
                Immediate Crisis Resources
              </h1>
              <p className="mt-2 text-sm sm:text-base text-white/80">
                EmoMate is for peer emotional support—it is not emergency care
                or medical treatment. If you or someone around you is in
                immediate danger, please call your local emergency number or a
                24/7 helpline below right away.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {HELPLINES.map((line) => (
            <div
              key={line.name}
              className="rounded-2xl border border-[#5048e5]/25 bg-[#0f1729] p-6"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-[#91c3fd]/80">
                {line.region}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-white">
                {line.name}
              </h2>
              <p className="mt-1 text-xs text-white/60">{line.hours}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {line.contacts.map((contact) => (
                  <a
                    key={contact.label}
                    href={contact.href}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#5048e5]/40 bg-[#5048e5]/15 px-3.5 py-2 text-sm font-medium text-[#91c3fd] hover:bg-[#5048e5]/30 hover:text-white transition"
                  >
                    {contact.type === "phone" ? (
                      <Phone className="h-4 w-4" />
                    ) : (
                      <Mail className="h-4 w-4" />
                    )}
                    {contact.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[#5048e5]/20 bg-[#0f1729] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-[#91c3fd]" />
            <div>
              <p className="text-sm font-semibold text-white">
                Not in an emergency, just need someone to listen?
              </p>
              <p className="text-xs text-white/65">
                Start an anonymous, judgment-free conversation on EmoMate.
              </p>
            </div>
          </div>
          <Link
            to="/signup"
            className="emomate-primary-btn shrink-0 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
          >
            Talk Anonymously
          </Link>
        </div>
      </div>
    </div>
  );
}
