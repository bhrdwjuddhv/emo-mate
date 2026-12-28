const TELEGRAM_API_BASE = "https://api.telegram.org";
const TELEGRAM_REQUEST_TIMEOUT_MS = 8000;
const CHAT_ID_PATTERN = /^-?\d+$/;

export const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export const getTelegramChatIds = () => {
  const raw = process.env.TELEGRAM_CHAT_IDS || "";
  const ids = raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => CHAT_ID_PATTERN.test(id));
  return [...new Set(ids)];
};

export const getTelegramBotToken = () =>
  process.env.TELEGRAM_BOT_TOKEN?.trim() || "";

export const isTelegramConfigured = () =>
  Boolean(getTelegramBotToken() && getTelegramChatIds().length > 0);

export const getFrontendBaseUrl = () => {
  const configured = process.env.FRONTEND_URL?.trim().replace(/\/+$/, "");
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  return process.env.NODE_ENV === "production"
    ? "https://emomate.vercel.app"
    : "http://localhost:5173";
};

const isPublicHttpsUrl = (url) => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host !== "localhost" && host !== "127.0.0.1" && host !== "::1";
  } catch {
    return false;
  }
};

export const sendTelegramCallInvite = async ({
  roomId,
  callerName,
  topic,
  language,
  joinUrl,
  fetchImpl = fetch,
}) => {
  const botToken = getTelegramBotToken();
  const chatIds = getTelegramChatIds();

  if (!botToken || chatIds.length === 0) {
    throw new Error("Telegram bot is not configured");
  }

  const timestamp = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
  const lines = [
    "<b>EmoMate Support Request</b>",
    "",
    `<b>User:</b> ${escapeHtml(callerName || "Anonymous")}`,
  ];
  if (topic) lines.push(`<b>Topic:</b> ${escapeHtml(topic)}`);
  if (language) lines.push(`<b>Language:</b> ${escapeHtml(language)}`);
  lines.push(
    `<b>Room:</b> <code>${escapeHtml(roomId)}</code>`,
    `<b>Time:</b> ${escapeHtml(timestamp)}`,
    "",
    `Join link: ${escapeHtml(joinUrl)}`
  );
  const text = lines.join("\n");

  const endpoint = `${TELEGRAM_API_BASE}/bot${botToken}/sendMessage`;
  const includeButton = isPublicHttpsUrl(joinUrl);

  const results = await Promise.allSettled(
    chatIds.map(async (chatId) => {
      const payload = {
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      };

      if (includeButton) {
        payload.reply_markup = {
          inline_keyboard: [[{ text: "Join Conversation", url: joinUrl }]],
        };
      }

      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`Telegram API responded with status ${response.status}`);
      }

      const data = await response.json();
      if (!data?.ok) {
        throw new Error(data?.description || "Telegram API rejected message");
      }
      return chatId;
    })
  );

  const sentCount = results.filter((r) => r.status === "fulfilled").length;
  const failedCount = results.length - sentCount;

  return { sentCount, failedCount, total: results.length };
};

export const sendTelegramReportAlert = async ({
  reason,
  details,
  roomId,
  listenerId,
  fetchImpl = fetch,
}) => {
  const botToken = getTelegramBotToken();
  const chatIds = getTelegramChatIds();
  if (!botToken || chatIds.length === 0) {
    return { sentCount: 0, failedCount: 0, total: 0 };
  }

  const lines = [
    "<b>EmoMate Safety Report</b>",
    "",
    `<b>Reason:</b> ${escapeHtml(reason)}`,
  ];
  if (roomId) lines.push(`<b>Room:</b> <code>${escapeHtml(roomId)}</code>`);
  if (listenerId) lines.push(`<b>Listener:</b> <code>${escapeHtml(listenerId)}</code>`);
  if (details) lines.push(`<b>Details:</b> ${escapeHtml(details.slice(0, 400))}`);
  const text = lines.join("\n");
  const endpoint = `${TELEGRAM_API_BASE}/bot${botToken}/sendMessage`;

  const results = await Promise.allSettled(
    chatIds.map(async (chatId) => {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(TELEGRAM_REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return chatId;
    })
  );

  const sentCount = results.filter((r) => r.status === "fulfilled").length;
  return { sentCount, failedCount: results.length - sentCount, total: results.length };
};
