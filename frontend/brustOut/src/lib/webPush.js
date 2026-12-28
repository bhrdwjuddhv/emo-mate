import { api, buildApiUrl, getAuthHeaders } from "./api";

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
};

export const isWebPushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export const getCurrentPushSubscription = async () => {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
};

export const fetchVapidPublicKey = async () => {
  const res = await api.get(buildApiUrl("/api/push/public-key"));
  return {
    configured: Boolean(res?.data?.configured),
    publicKey: res?.data?.publicKey || "",
  };
};

export const subscribeListenerToPush = async () => {
  if (!isWebPushSupported()) {
    throw new Error("Push notifications are not supported on this browser.");
  }

  const { configured, publicKey } = await fetchVapidPublicKey();
  if (!configured || !publicKey) {
    throw new Error(
      "Web Push keys (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) are not configured on the backend yet."
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was denied.");
  }

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const json = sub.toJSON();
  await api.post(
    buildApiUrl("/listener/push-subscribe"),
    { endpoint: json.endpoint, keys: json.keys },
    { headers: getAuthHeaders() }
  );
  return sub;
};

export const unsubscribeListenerFromPush = async () => {
  const sub = await getCurrentPushSubscription();
  if (!sub) return false;

  const endpoint = sub.endpoint;
  try {
    await api.delete(buildApiUrl("/listener/push-unsubscribe"), {
      headers: getAuthHeaders(),
      data: { endpoint },
    });
  } catch {
    // Still unsubscribe locally
  }
  await sub.unsubscribe().catch(() => {});
  return true;
};
