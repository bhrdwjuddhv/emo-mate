import { api, buildApiUrl, getAuthHeaders, getStoredToken } from "./api";

const DEFAULT_STUN_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

const ICE_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedIceEntry = null;

const parseTurnUrls = (raw) => {
  if (typeof raw !== "string" || !raw.trim()) return [];
  return raw
    .split(",")
    .map((u) => u.trim())
    .filter((u) => /^turns?:/i.test(u));
};

export const getIceServers = () => {
  const servers = [...DEFAULT_STUN_SERVERS];
  const turnUrls = parseTurnUrls(import.meta.env.VITE_TURN_URL);

  if (turnUrls.length > 0) {
    const turnServer = {
      urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
    };
    const username = import.meta.env.VITE_TURN_USERNAME?.trim();
    const credential = import.meta.env.VITE_TURN_CREDENTIAL?.trim();
    if (username) turnServer.username = username;
    if (credential) turnServer.credential = credential;
    servers.push(turnServer);
  }

  return servers;
};

export const fetchIceServers = async ({ inviteToken = "" } = {}) => {
  const token = getStoredToken();
  const cleanInvite = typeof inviteToken === "string" ? inviteToken.trim() : "";

  // Skip network round-trip if we have no credential for /api/ice-servers
  if (!token && !cleanInvite) {
    return getIceServers();
  }

  const cacheKey = token ? "auth" : `invite:${cleanInvite.slice(-16)}`;
  if (
    cachedIceEntry &&
    cachedIceEntry.cacheKey === cacheKey &&
    Date.now() < cachedIceEntry.expiresAt
  ) {
    return cachedIceEntry.servers;
  }

  try {
    const headers = {
      ...getAuthHeaders(),
      ...(cleanInvite ? { "x-invite-token": cleanInvite } : {}),
    };
    const res = await api.get(buildApiUrl("/api/ice-servers"), {
      headers,
      timeout: 8000,
    });
    const remoteServers = res?.data?.iceServers;
    const remoteTurnConfigured = Boolean(res?.data?.turnConfigured);
    const localServers = getIceServers();
    const hasLocalTurn = localServers.length > DEFAULT_STUN_SERVERS.length;

    if (Array.isArray(remoteServers) && remoteServers.length > 0) {
      // Do not shadow a frontend-configured TURN server with STUN-only backend config
      const servers =
        !remoteTurnConfigured && hasLocalTurn ? localServers : remoteServers;
      cachedIceEntry = {
        cacheKey,
        servers,
        expiresAt: Date.now() + ICE_CACHE_TTL_MS,
      };
      return servers;
    }
  } catch {
    // Non-fatal fallback to local STUN/TURN env config
  }

  return getIceServers();
};

export const createPeerConnection = (iceServers = getIceServers()) =>
  new RTCPeerConnection({
    iceServers:
      Array.isArray(iceServers) && iceServers.length > 0
        ? iceServers
        : getIceServers(),
    iceCandidatePoolSize: 2,
    bundlePolicy: "max-bundle",
  });
