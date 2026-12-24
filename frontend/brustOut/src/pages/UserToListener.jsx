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

  const stats = [
    { label: "Felt lighter after sharing", value: 82 },
    { label: "Felt understood", value: 91 },
    { label: "Would listen again", value: 76 },
  ];

  const similarListeners = [
    "Calm listener • Night support",
    "Empathetic • Relationship talks",
    "Soft-spoken • Anxiety support",
  ];

  return (
    <div className="min-h-screen bg-[#020517] px-4 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <Card className="p-6 bg-[#0f1729] border border-[#5048e5]/20">
          <div className="flex flex-col md:flex-row gap-6">
            <Avatar className="w-28 h-28 border-2 border-[#91c3fd]">
              <AvatarImage src="/avatar.webp" alt={listener.name} />
              <AvatarFallback className="bg-[#5048e5] text-[#91c3fd]">
                LI
              </AvatarFallback>
            </Avatar>

            <div className="flex-1">
              <h1 className="text-2xl font-bold text-white">{listener.name}</h1>

              <div className="flex items-center gap-1 mt-2">
                {[...Array(listener.rating)].map((_, i) => (
                  <Star
                    key={i}
                    className="w-5 h-5 fill-current text-[#91c3fd]"
                  />
                ))}
              </div>

              <p className="mt-3 text-slate-300">{listener.tagline}</p>

              <div className="flex gap-3 mt-4">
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
                    className="border-[#91c3fd]/60 bg-transparent text-[#91c3fd] hover:bg-[#5048e5] hover:border-[#5048e5] hover:text-white"
                  >
                    {action.icon}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* DESCRIPTION */}
        <Card className="p-6 bg-[#0f1729] border border-[#5048e5]/20">
          <h2 className="text-xl font-semibold text-[#91c3fd] mb-3">
            Listener Description
          </h2>
          <p className="text-slate-200 leading-relaxed whitespace-pre-line">
            {listener.about}
          </p>
        </Card>

        {/* PREMIUM LOCKED */}
        <Card className="p-6 relative overflow-hidden bg-[#0f1729] border border-[#5048e5]/20">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[#91c3fd] font-semibold">
                Extended Call Sessions
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Priority voice &amp; video sessions are available with Premium.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#5048e5]/40 bg-[#5048e5]/20 px-3 py-1 text-xs font-medium text-[#91c3fd]">
              <Lock className="h-3.5 w-3.5" />
              Premium
            </span>
          </div>
        </Card>

        {/* STATS */}
        <Card className="p-6 bg-[#0f1729] border border-[#5048e5]/20">
          <h2 className="text-[#91c3fd] font-semibold mb-4">
            Emotional Impact
          </h2>

          {stats.map((item) => (
            <div key={item.label} className="mb-4 last:mb-0">
              <div className="flex justify-between text-sm text-white mb-1">
                <span>{item.label}</span>
                <span>{item.value}%</span>
              </div>
              <div className="w-full h-2 bg-[#020517] rounded-full overflow-hidden">
                <div
                  className="h-2 rounded-full bg-linear-to-r from-[#5048e5] to-[#91c3fd]"
                  style={{ width: `${item.value}%` }}
                />
              </div>
            </div>
          ))}
        </Card>

        {/* SIMILAR */}
        <Card className="p-6 bg-[#0f1729] border border-[#5048e5]/20">
          <h2 className="text-[#91c3fd] font-semibold mb-4">
            Similar Listeners
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {similarListeners.map((text) => (
              <div
                key={text}
                className="flex flex-col justify-between p-4 rounded-xl bg-[#020517] border border-[#5048e5]/20"
              >
                <p className="text-slate-200 text-sm">{text}</p>
                <Button
                  disabled
                  className="mt-4 w-full bg-[#5048e5]/15 text-[#91c3fd]/70"
                >
                  Coming soon
                </Button>
              </div>
            ))}
          </div>
        </Card>

        {/* SAFETY */}
        <Card className="p-6 bg-[#0f1729] border border-[#5048e5]/20">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
            <h2 className="text-[#91c3fd] font-semibold">Safety &amp; Trust</h2>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-2 border border-red-500/70 bg-transparent text-red-400 hover:bg-red-500 hover:text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
            >
              <AlertCircle className="w-4 h-4" />
              Report
            </button>
          </div>

          <p className="text-slate-400 text-sm">
            Listeners are not professionals. This platform is for emotional
            support only.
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
