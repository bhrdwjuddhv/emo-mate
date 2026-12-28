import { useState } from "react";
import {
  Star,
  MessageCircle,
  Phone,
  Info,
  Lock,
  AlertCircle,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import ReportModal from "@/components/ReportModal";

export default function UserToListener() {
  const [reportOpen, setReportOpen] = useState(false);

  const listener = {
    id: "L-001",
    name: "Listener L-001",
    tagline: "Here to listen without judgment",
    rating: 5,
    about: `This listener provides a safe and calm space for you to express your thoughts freely.
They focus on listening with empathy and patience, without giving advice or judgment.

You can talk about stress, loneliness, overthinking, or anything that feels heavy.
Your feelings are valid, and you are not alone here.`,
  };

  const similarListeners = [
    "Calm listener • Night support",
    "Empathetic • Relationship talks",
    "Soft-spoken • Anxiety support",
  ];

  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 py-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <Card className="sanctuary-card p-6 border-[rgba(232,224,210,0.1)]">
          <div className="flex flex-col md:flex-row gap-6">
            <Avatar className="w-24 h-24 border-2 border-[#7fb5a4]">
              <AvatarImage src="/avatar.webp" alt={listener.name} />
              <AvatarFallback className="bg-[#1c2427] text-[#e6b88a]">
                LI
              </AvatarFallback>
            </Avatar>

            <div className="flex-1">
              <h1 className="font-display text-3xl text-[#f2ede4]">
                {listener.name}
              </h1>

              <div className="flex items-center gap-1 mt-2">
                {[...Array(listener.rating)].map((_, i) => (
                  <Star
                    key={i}
                    className="w-4 h-4 fill-[#e6b88a] text-[#e6b88a]"
                  />
                ))}
              </div>

              <p className="mt-3 text-[#98a3a1] text-sm">{listener.tagline}</p>

              <div className="flex gap-2.5 mt-4">
                {[
                  {
                    icon: <MessageCircle className="h-4 w-4" />,
                    label: "Message listener",
                  },
                  {
                    icon: <Phone className="h-4 w-4" />,
                    label: "Call listener",
                  },
                  {
                    icon: <Info className="h-4 w-4" />,
                    label: "Listener info",
                  },
                ].map((action) => (
                  <Button
                    key={action.label}
                    size="icon"
                    variant="outline"
                    aria-label={action.label}
                    className="border-[rgba(232,224,210,0.16)] bg-[#0e1315] text-[#7fb5a4] hover:border-[#7fb5a4] hover:bg-[#7fb5a4]/15"
                  >
                    {action.icon}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card className="sanctuary-card p-6 border-[rgba(232,224,210,0.1)]">
          <h2 className="font-display text-2xl text-[#f2ede4] mb-3">
            About this listener
          </h2>
          <p className="text-[#98a3a1] text-sm leading-relaxed whitespace-pre-line">
            {listener.about}
          </p>
        </Card>

        <Card className="sanctuary-card p-6 border-[rgba(232,224,210,0.1)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl text-[#f2ede4]">
                Extended Call Sessions
              </h2>
              <p className="text-sm text-[#98a3a1] mt-1">
                Priority voice &amp; video sessions are coming with Premium.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#e6b88a]/40 bg-[#e6b88a]/12 px-3 py-1 font-mono-label text-[11px] text-[#e6b88a]">
              <Lock className="h-3.5 w-3.5" />
              Premium
            </span>
          </div>
        </Card>

        <Card className="sanctuary-card p-6 border-[rgba(232,224,210,0.1)]">
          <h2 className="font-display text-2xl text-[#f2ede4] mb-4">
            Similar Listeners
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {similarListeners.map((text) => (
              <div
                key={text}
                className="flex flex-col justify-between p-4 rounded-2xl bg-[#0e1315] border border-[rgba(232,224,210,0.1)]"
              >
                <p className="text-[#f2ede4]/90 text-sm">{text}</p>
                <Button
                  disabled
                  className="mt-4 w-full bg-[#1c2427] text-[#98a3a1]"
                >
                  Coming soon
                </Button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="sanctuary-card p-6 border-[rgba(232,224,210,0.1)]">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
            <h2 className="font-display text-xl text-[#f2ede4]">
              Safety &amp; Trust
            </h2>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-2 border border-[#f28482]/60 bg-transparent text-[#f28482] hover:bg-[#f28482] hover:text-[#1a0d0d] rounded-full px-4 py-2 text-xs font-medium transition-colors"
            >
              <AlertCircle className="w-4 h-4" />
              Report
            </button>
          </div>

          <p className="text-[#98a3a1] text-sm">
            Listeners are vetted peers, not licensed clinicians. This platform is
            for emotional support only.
          </p>
        </Card>
      </div>

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        listenerId={listener.id}
        title={`Report ${listener.name}`}
      />
    </div>
  );
}
