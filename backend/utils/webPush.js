import crypto from "crypto";

const PUSH_TIMEOUT_MS = 8000;
const RECORD_SIZE = 4096;
const CONTENT_ENCODING_INFO = Buffer.from("WebPush: info\0", "utf8");
const CEK_INFO = Buffer.from("Content-Encoding: aes128gcm\0", "utf8");
const NONCE_INFO = Buffer.from("Content-Encoding: nonce\0", "utf8");

const toBase64Url = (buf) =>
  Buffer.from(buf)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const fromBase64Url = (str) => {
  const padded = String(str)
    .trim()
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const mod = padded.length % 4;
  return Buffer.from(mod ? padded + "=".repeat(4 - mod) : padded, "base64");
};

const hmacSha256 = (key, data) =>
  crypto.createHmac("sha256", key).update(data).digest();

const hkdfExpandOneBlock = (prk, info, length) =>
  hmacSha256(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, length);

export const generateVapidKeys = () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const jwk = privateKey.export({ format: "jwk" });
  const x = fromBase64Url(jwk.x);
  const y = fromBase64Url(jwk.y);
  const rawPublic = Buffer.concat([Buffer.from([0x04]), x, y]);
  return {
    publicKey: toBase64Url(rawPublic),
    privateKey: jwk.d,
    spkiPublicKeyLength: publicKey.export({ type: "spki", format: "der" }).length,
  };
};

export const getVapidConfig = () => {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:support@emomate.app";
  return { publicKey, privateKey, subject };
};

export const isWebPushConfigured = () => {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
};

const createVapidPrivateKeyObject = (publicKeyB64, privateKeyB64) => {
  const rawPub = fromBase64Url(publicKeyB64);
  if (rawPub.length !== 65 || rawPub[0] !== 0x04) {
    throw new Error("Invalid VAPID_PUBLIC_KEY format (expected 65-byte P-256 key)");
  }
  const x = toBase64Url(rawPub.subarray(1, 33));
  const y = toBase64Url(rawPub.subarray(33, 65));
  return crypto.createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x,
      y,
      d: privateKeyB64.trim(),
    },
    format: "jwk",
  });
};

export const buildVapidAuthHeader = (endpoint, vapidConfig = getVapidConfig()) => {
  const parsed = new URL(endpoint);
  const audience = parsed.origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const headerB64 = toBase64Url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const payloadB64 = toBase64Url(
    JSON.stringify({ aud: audience, exp, sub: vapidConfig.subject })
  );
  const unsigned = `${headerB64}.${payloadB64}`;
  const keyObj = createVapidPrivateKeyObject(
    vapidConfig.publicKey,
    vapidConfig.privateKey
  );
  const signature = crypto.sign("sha256", Buffer.from(unsigned, "utf8"), {
    key: keyObj,
    dsaEncoding: "ieee-p1363",
  });
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${vapidConfig.publicKey}`;
};

// RFC 8291 (aes128gcm) Web Push payload encryption
export const encryptWebPushPayload = (
  payload,
  { p256dh, auth },
  { salt = crypto.randomBytes(16), asEcdh = null } = {}
) => {
  const uaPublic = fromBase64Url(p256dh);
  const authSecret = fromBase64Url(auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Invalid subscription p256dh key");
  }
  if (authSecret.length !== 16) {
    throw new Error("Invalid subscription auth secret");
  }

  const ecdh = asEcdh || crypto.createECDH("prime256v1");
  if (!asEcdh) ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(null, "uncompressed");
  const ecdhSecret = ecdh.computeSecret(uaPublic);

  const prkKey = hmacSha256(authSecret, ecdhSecret);
  const keyInfo = Buffer.concat([CONTENT_ENCODING_INFO, uaPublic, asPublic]);
  const ikm = hkdfExpandOneBlock(prkKey, keyInfo, 32);

  const prk = hmacSha256(salt, ikm);
  const cek = hkdfExpandOneBlock(prk, CEK_INFO, 16);
  const nonce = hkdfExpandOneBlock(prk, NONCE_INFO, 12);

  const plaintext = Buffer.concat([
    Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), "utf8"),
    Buffer.from([0x02]),
  ]);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(asPublic.length, 20);

  return Buffer.concat([header, asPublic, ciphertext, authTag]);
};

export const isSafePushEndpoint = (endpoint) => {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host !== "localhost" && host !== "127.0.0.1" && host !== "::1";
  } catch {
    return false;
  }
};

export const sendWebPushNotification = async (
  subscription,
  payloadObj,
  { fetchImpl = fetch, vapid = getVapidConfig() } = {}
) => {
  if (!vapid.publicKey || !vapid.privateKey) {
    return { ok: false, status: 0, gone: false, error: "Web Push not configured" };
  }
  if (!subscription?.endpoint || !isSafePushEndpoint(subscription.endpoint)) {
    return { ok: false, status: 0, gone: true, error: "Invalid push endpoint" };
  }

  const body = encryptWebPushPayload(
    Buffer.from(JSON.stringify(payloadObj), "utf8"),
    subscription.keys
  );
  const authorization = buildVapidAuthHeader(subscription.endpoint, vapid);

  const res = await fetchImpl(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "300",
      Urgency: "high",
    },
    body,
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  });

  return {
    ok: res.ok,
    status: res.status,
    gone: res.status === 404 || res.status === 410,
  };
};
