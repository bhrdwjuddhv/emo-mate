import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Send, Sparkles, Wind } from "lucide-react";
import { api, buildApiUrl, getAuthHeaders, getStoredToken } from "../../lib/api";
import { containsCrisisLanguage } from "../../lib/crisisDetection";

const TOTAL_BREATH_SECONDS = 60;
const PHASE_LENGTH = 4;
const BREATH_PHASES = [
  { label: "Breathe in slowly", scale: "scale-110", ring: "border-[#7fb5a4] bg-[#7fb5a4]/22" },
  { label: "Hold gently", scale: "scale-110", ring: "border-[#e6b88a] bg-[#e6b88a]/16" },
  { label: "Exhale softly", scale: "scale-90", ring: "border-[#7fb5a4]/60 bg-[#7fb5a4]/10" },
  { label: "Rest", scale: "scale-90", ring: "border-[rgba(232,224,210,0.28)] bg-[#0e1315]" },
];

const LOCAL_PROMPTS = {
  Breakup: [
    "What part feels heaviest right now — the silence, the memories, or what went unsaid?",
    "When your listener joins, would you prefer quiet comfort or gentle perspective?",
  ],
  Anxiety: [
    "Is this worry about right now, or something your mind is preparing for later?",
    "What is one small thing nearby that feels steady and safe?",
  ],
  "Career stress": [
    "What is draining you most today — workload, uncertainty, or expectations?",
    "What would taking even 10% of the pressure off tonight look like?",
  ],
  Loneliness: [
    "Are you feeling unseen around people, or missing someone specific?",
    "What kind of conversation would help you feel a bit lighter right now?",
  ],
  "Family pressure": [
    "What expectation feels hardest to carry without feeling guilty?",
    "What bit of breathing room do you wish you had today?",
  ],
  "Just vent": [
    "No structure needed. What's bouncing around your mind most right now?",
    "Once your listener arrives, what do you most want to be heard on?",
  ],
};

export default function WaitRoomSanctuary({
  topic = "Just vent",
  onUseDraft,
  onCrisisDetected,
}) {
  const [mode, setMode] = useState("breathe"); // "breathe" | "warmup"
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_BREATH_SECONDS);

  const [note, setNote] = useState("");
  const [lastUserNote, setLastUserNote] = useState("");
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [companionReply, setCompanionReply] = useState(() => {
    const list = LOCAL_PROMPTS[topic] || LOCAL_PROMPTS["Just vent"];
    return {
      mode: "guided",
      reply: list[0],
      disclaimer:
        "Automated reflection guide (private to this browser) — not a human listener or therapist.",
    };
  });

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  const elapsed = TOTAL_BREATH_SECONDS - secondsLeft;
  const phaseIndex = Math.floor(elapsed / PHASE_LENGTH) % BREATH_PHASES.length;
  const phaseSecondsLeft = PHASE_LENGTH - (elapsed % PHASE_LENGTH);
  const phase = BREATH_PHASES[phaseIndex];

  const handleToggleBreath = () => {
    if (secondsLeft === 0) {
      setSecondsLeft(TOTAL_BREATH_SECONDS);
      setRunning(true);
      return;
    }
    setRunning((prev) => !prev);
  };

  const handleResetBreath = () => {
    setRunning(false);
    setSecondsLeft(TOTAL_BREATH_SECONDS);
  };

  const handleWarmupSubmit = async (e) => {
    e.preventDefault();
    const cleaned = note.trim();
    if (!cleaned || loading) return;
    if (containsCrisisLanguage(cleaned)) {
      onCrisisDetected?.();
    }
    setLastUserNote(cleaned);
    setNote("");
    const nextStep = step + 1;
    setStep(nextStep);

    if (!getStoredToken()) {
      const list = LOCAL_PROMPTS[topic] || LOCAL_PROMPTS["Just vent"];
      setCompanionReply({
        mode: "guided",
        reply: list[nextStep % list.length],
        disclaimer:
          "Automated reflection guide (private to this browser) — not a human listener or therapist.",
      });
      return;
    }

    setLoading(true);
    try {
      const res = await api.post(
        buildApiUrl("/api/warmup-companion"),
        { topic, message: cleaned, step: nextStep },
        { headers: getAuthHeaders() }
      );
      if (res?.data?.reply) {
        setCompanionReply({
          mode: res.data.mode || "guided",
          reply: res.data.reply,
          disclaimer:
            res.data.disclaimer ||
            "Automated warm-up companion — not a human listener or therapist.",
        });
      }
    } catch {
      const list = LOCAL_PROMPTS[topic] || LOCAL_PROMPTS["Just vent"];
      setCompanionReply({
        mode: "guided",
        reply: list[nextStep % list.length],
        disclaimer:
          "Automated reflection guide (private to this browser) — not a human listener or therapist.",
      });
    } finally {
      setLoading(false);
    }
  };

  const formattedClock = `0:${String(secondsLeft).padStart(2, "0")}`;

  return (
    <div className="mt-7 w-full max-w-md rounded-2xl border border-[rgba(232,224,210,0.12)] bg-[#13191b]/90 p-5 text-left space-y-4">
      <div className="flex gap-1.5 rounded-full border border-[rgba(232,224,210,0.1)] bg-[#0e1315] p-1">
        <button
          type="button"
          onClick={() => setMode("breathe")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
            mode === "breathe"
              ? "bg-[#7fb5a4]/20 text-[#f2ede4] border border-[#7fb5a4]/40"
              : "text-[#98a3a1] hover:text-[#f2ede4]"
          }`}
        >
          <Wind className="h-3.5 w-3.5 text-[#7fb5a4]" />
          1-min breathing
        </button>
        <button
          type="button"
          onClick={() => setMode("warmup")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
            mode === "warmup"
              ? "bg-[#e6b88a]/18 text-[#f2ede4] border border-[#e6b88a]/40"
              : "text-[#98a3a1] hover:text-[#f2ede4]"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#e6b88a]" />
          Warm-up guide
        </button>
      </div>

      {mode === "breathe" ? (
        <div className="flex flex-col items-center py-3 text-center space-y-4">
          <div className="relative flex h-28 w-28 items-center justify-center">
            <div
              className={`absolute inset-0 rounded-full border-2 transition-all duration-[3500ms] ease-in-out ${
                running ? `${phase.scale} ${phase.ring}` : "scale-100 border-[#7fb5a4]/40 bg-[#7fb5a4]/10"
              }`}
            />
            <span className="relative font-mono-label text-lg text-[#f2ede4]">
              {formattedClock}
            </span>
          </div>

          <div>
            <p className="font-display text-base text-[#f2ede4]">
              {secondsLeft === 0
                ? "One calm minute complete."
                : running
                ? `${phase.label} · ${phaseSecondsLeft}s`
                : "4-4-4-4 box breathing"}
            </p>
            <p className="mt-1 text-xs text-[#98a3a1]">
              Steady your shoulders while we alert a listener for you.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleBreath}
              className="emomate-primary-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs"
            >
              {running ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  {secondsLeft === 0 ? "Restart" : "Start"}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleResetBreath}
              aria-label="Reset breathing timer"
              className="sanctuary-ghost-btn flex h-8 w-8 items-center justify-center rounded-full"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e6b88a]/35 bg-[#e6b88a]/12 px-2.5 py-0.5 font-mono-label text-[10px] text-[#e6b88a]">
            {companionReply.mode === "ai"
              ? "AI warm-up companion · Not human · Not therapy"
              : "Automated guide · Not human · Not therapy"}
          </div>

          <p className="text-sm leading-relaxed text-[#f2ede4]">
            {companionReply.reply}
          </p>

          <form onSubmit={handleWarmupSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write a quick thought to organize it…"
              className="sanctuary-input h-9 flex-1 px-3 text-xs"
            />
            <button
              type="submit"
              disabled={!note.trim() || loading}
              aria-label="Send warm-up reflection"
              className="emomate-primary-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>

          {lastUserNote && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[rgba(232,224,210,0.08)] bg-[#0e1315] px-3 py-2 text-[11px]">
              <span className="text-[#98a3a1] truncate">
                Saved draft: “{lastUserNote}”
              </span>
              <button
                type="button"
                onClick={() => onUseDraft?.(lastUserNote)}
                className="shrink-0 font-medium text-[#7fb5a4] hover:underline"
              >
                Load in chat
              </button>
            </div>
          )}

          <p className="text-[10px] text-[#98a3a1] leading-snug">
            {companionReply.disclaimer}
          </p>
        </div>
      )}
    </div>
  );
}
