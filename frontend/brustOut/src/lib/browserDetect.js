const getUserAgent = (uaOverride) => {
  if (typeof uaOverride === "string") return uaOverride;
  if (typeof navigator !== "undefined" && typeof navigator.userAgent === "string") {
    return navigator.userAgent;
  }
  return "";
};

export const isAndroid = (uaOverride) => /Android/i.test(getUserAgent(uaOverride));

export const isIOS = (uaOverride) =>
  /iPhone|iPad|iPod/i.test(getUserAgent(uaOverride));

export const isTelegramWebView = (uaOverride) => {
  const ua = getUserAgent(uaOverride);
  if (/Telegram|TelegramBot/i.test(ua)) return true;
  if (typeof window !== "undefined") {
    if (window.TelegramWebviewProxy || window.Telegram?.WebView) return true;
  }
  return false;
};

export const isInAppBrowser = (uaOverride) => {
  const ua = getUserAgent(uaOverride);
  if (isTelegramWebView(ua)) return true;
  return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|;\s*wv\)/i.test(ua);
};

export const getAndroidChromeIntentUrl = (rawUrl) => {
  try {
    const url = new URL(
      rawUrl || (typeof window !== "undefined" ? window.location.href : "")
    );
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    const scheme = url.protocol.replace(":", "");
    return `intent://${url.host}${url.pathname}${url.search}${url.hash}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return "";
  }
};
