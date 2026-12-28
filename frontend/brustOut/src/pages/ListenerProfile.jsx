import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, Clock, Globe, MessageSquare, Phone } from "lucide-react";
import { Link } from "react-router-dom";

const listenerSample = {
  name: "Verified Listener",
  avatar: "https://avatars.githubusercontent.com/u/193432954?v=4",
  role: "Peer Listener",
  tagline: "Sample profile — live listener directory connects to approved MongoDB accounts.",
  languages: ["English", "Hindi", "Hinglish"],
  availability: {
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    timeSlots: "Evenings & late nights",
  },
  modes: ["Chat", "Voice"],
  areasOfComfort: [
    "Anxiety",
    "Career stress",
    "Loneliness",
    "Breakup",
    "Family pressure",
    "Just vent",
  ],
  about:
    "I create a safe, non-judgmental space where you can openly share your thoughts and feelings. My approach is based on empathy, patience, and active listening.",
};

export default function ListenerProfile() {
  return (
    <div className="min-h-[calc(100vh-5rem)] px-4 py-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <Card className="sanctuary-card border-[rgba(232,224,210,0.1)] p-8">
          <div className="flex flex-col items-center gap-6 md:flex-row">
            <Avatar className="h-24 w-24 border-2 border-[#7fb5a4]">
              <AvatarImage src={listenerSample.avatar} alt={listenerSample.name} />
              <AvatarFallback className="bg-[#1c2427] text-[#e6b88a] text-xl">
                VL
              </AvatarFallback>
            </Avatar>

            <div className="flex-1 text-center md:text-left">
              <div className="mb-2 flex flex-col gap-2 md:items-start items-center">
                <h1 className="font-display text-3xl text-[#f2ede4]">
                  {listenerSample.name}
                </h1>
                <Badge className="flex w-fit items-center gap-1 bg-[#7fb5a4]/18 border border-[#7fb5a4]/40 text-[#7fb5a4] px-3 py-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {listenerSample.role}
                </Badge>
              </div>
              <p className="text-sm text-[#98a3a1]">{listenerSample.tagline}</p>
            </div>
          </div>
        </Card>

        <div className="grid gap-5 md:grid-cols-2">
          <Card className="sanctuary-card border-[rgba(232,224,210,0.1)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-display text-xl text-[#f2ede4]">
                <Globe className="h-5 w-5 text-[#7fb5a4]" />
                Details
              </CardTitle>
              <CardDescription className="text-[#98a3a1]">
                Languages &amp; availability
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 text-sm text-[#98a3a1]">
              <div>
                <h4 className="font-medium text-[#f2ede4] mb-2">Languages</h4>
                <div className="flex flex-wrap gap-2">
                  {listenerSample.languages.map((lang) => (
                    <Badge
                      key={lang}
                      className="border border-[#7fb5a4]/35 bg-[#7fb5a4]/12 text-[#7fb5a4]"
                    >
                      {lang}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="flex items-center gap-2 font-medium text-[#f2ede4] mb-1">
                  <Clock className="h-4 w-4 text-[#e6b88a]" />
                  Availability
                </h4>
                <p>{listenerSample.availability.days.join(", ")}</p>
                <p className="text-[#f2ede4]/85">{listenerSample.availability.timeSlots}</p>
              </div>

              <div>
                <h4 className="font-medium text-[#f2ede4] mb-2">Modes</h4>
                <div className="flex gap-2">
                  {listenerSample.modes.map((mode) => (
                    <Badge
                      key={mode}
                      className="flex gap-1 bg-[#1c2427] border border-[rgba(232,224,210,0.14)] text-[#f2ede4]"
                    >
                      {mode === "Chat" ? (
                        <MessageSquare size={14} />
                      ) : (
                        <Phone size={14} />
                      )}
                      {mode}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="sanctuary-card border-[rgba(232,224,210,0.1)]">
            <CardHeader>
              <CardTitle className="font-display text-xl text-[#f2ede4]">
                Comfort Topics
              </CardTitle>
              <CardDescription className="text-[#98a3a1]">
                Areas supported
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-wrap gap-2">
              {listenerSample.areasOfComfort.map((area) => (
                <Badge
                  key={area}
                  className="border border-[#e6b88a]/35 bg-[#e6b88a]/12 text-[#e6b88a]"
                >
                  {area}
                </Badge>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card className="sanctuary-card border-[rgba(232,224,210,0.1)]">
          <CardHeader>
            <CardTitle className="font-display text-xl text-[#f2ede4]">
              Approach
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="leading-relaxed text-sm text-[#98a3a1]">
              {listenerSample.about}
            </p>
          </CardContent>
        </Card>

        <div className="sanctuary-card p-8 text-center space-y-3">
          <h3 className="font-display text-2xl text-[#f2ede4]">Ready to talk?</h3>
          <p className="text-sm text-[#98a3a1]">
            Pick your mood and language to open a private room.
          </p>
          <Link
            to="/user-home"
            className="emomate-primary-btn mt-2 inline-block rounded-full px-7 py-3 text-sm"
          >
            Start Private Room
          </Link>
        </div>
      </div>
    </div>
  );
}
