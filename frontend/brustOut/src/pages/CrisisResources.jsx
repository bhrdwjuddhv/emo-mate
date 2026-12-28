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
    <div className="min-h-[calc(100vh-5rem)] px-4 py-12">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="rounded-3xl border border-[#f28482]/35 bg-[#f28482]/10 p-7">
          <div className="flex items-start gap-3.5">
            <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-[#f28482]" />
            <div>
              <p className="sanctuary-eyebrow text-[#f28482] mb-1">
                24/7 emergency care
              </p>
              <h1 className="font-display text-3xl sm:text-4xl text-[#f2ede4]">
                Immediate Crisis Resources
              </h1>
              <p className="mt-2 text-sm sm:text-base text-[#f2ede4]/80 leading-relaxed">
                EmoMate is peer emotional support—not emergency care or medical
                treatment. If you or someone nearby is in immediate danger,
                please call a 24/7 helpline below right away.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {HELPLINES.map((line) => (
            <div key={line.name} className="sanctuary-card p-6">
              <p className="font-mono-label text-[10px] uppercase tracking-wider text-[#e6b88a]">
                {line.region}
              </p>
              <h2 className="mt-1.5 font-display text-xl text-[#f2ede4]">
                {line.name}
              </h2>
              <p className="mt-1 text-xs text-[#98a3a1]">{line.hours}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {line.contacts.map((contact) => (
                  <a
                    key={contact.label}
                    href={contact.href}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#7fb5a4]/40 bg-[#7fb5a4]/12 px-4 py-2 text-sm font-medium text-[#7fb5a4] hover:bg-[#7fb5a4]/25 hover:text-[#f2ede4] transition"
                  >
                    {contact.type === "phone" ? (
                      <Phone className="h-3.5 w-3.5" />
                    ) : (
                      <Mail className="h-3.5 w-3.5" />
                    )}
                    {contact.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="sanctuary-card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-[#7fb5a4]" />
            <div>
              <p className="text-sm font-semibold text-[#f2ede4]">
                Not in an emergency, just need someone to listen?
              </p>
              <p className="text-xs text-[#98a3a1]">
                Start an anonymous, judgment-free conversation on EmoMate.
              </p>
            </div>
          </div>
          <Link
            to="/signup"
            className="emomate-primary-btn shrink-0 rounded-full px-5 py-2.5 text-sm"
          >
            Talk Anonymously
          </Link>
        </div>
      </div>
    </div>
  );
}
