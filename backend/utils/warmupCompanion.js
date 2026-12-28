const GEMINI_TIMEOUT_MS = 8000;

const TOPIC_REFLECTIONS = {
  Breakup: [
    "What part of this feels heaviest right now—the loss itself, the silence, or the memories?",
    "If you could tell your listener just one sentence about what you need today (comfort, perspective, or just quiet listening), what would it be?",
  ],
  Anxiety: [
    "Is the worry about something happening right now, or something your mind is rehearsing for later?",
    "Take one slow breath. What is one small thing around you that feels steady right now?",
  ],
  "Career stress": [
    "Is it the workload, uncertainty about your next step, or expectations from others draining you most?",
    "What would taking even 10% of the pressure off today look like?",
  ],
  Loneliness: [
    "Have you been feeling disconnected even around people, or mostly missing someone specific?",
    "What kind of conversation would make you feel a little more seen tonight?",
  ],
  "Family pressure": [
    "What expectation feels hardest to carry without feeling guilty or misunderstood?",
    "What boundary or bit of breathing room do you wish you had right now?",
  ],
  "Just vent": [
    "No structure needed. What's the one thing bouncing around your head the most right now?",
    "Once your listener joins, do you want them mostly to listen quietly or ask gentle questions?",
  ],
};

const SYSTEM_PROMPT = [
  "You are EmoMate's optional automated warm-up companion while a user waits for a human peer listener.",
  "Always be transparent that you are an automated companion, never a human listener, doctor, or therapist.",
  "Keep replies warm, calm, brief (2-3 sentences max), and ask at most one gentle open question to help the user put their thoughts into words before the listener arrives.",
  "Never diagnose, prescribe, or offer crisis counseling. If the user expresses self-harm or crisis thoughts, kindly point them to Tele-MANAS (14416), Vandrevala (+91 9999 666 555), or 988.",
].join(" ");

export const getWarmupReply = async ({
  topic = "Just vent",
  message = "",
  step = 0,
  fetchImpl = fetch,
}) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const safeTopic = typeof topic === "string" && topic.trim() ? topic.trim() : "Just vent";
  const safeMessage =
    typeof message === "string" ? message.trim().slice(0, 600) : "";

  if (apiKey && safeMessage) {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Topic: ${safeTopic}\nUser note: ${safeMessage}`,
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 140,
            temperature: 0.6,
          },
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });

      if (res.ok) {
        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p?.text || "")
            .join("")
            .trim() || "";
        if (text) {
          return {
            mode: "ai",
            reply: text,
            disclaimer:
              "Automated AI warm-up companion — not a human listener or therapist.",
          };
        }
      }
    } catch {
      // Fall back cleanly to structured reflection prompts below
    }
  }

  const prompts = TOPIC_REFLECTIONS[safeTopic] || TOPIC_REFLECTIONS["Just vent"];
  const idx = Math.max(0, Math.min(prompts.length - 1, Number(step) || 0));
  return {
    mode: "guided",
    reply: prompts[idx],
    disclaimer:
      "Automated reflection guide (stays private in this browser) — not a human listener or therapist.",
  };
};
