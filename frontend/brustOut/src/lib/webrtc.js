const DEFAULT_STUN_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export const getIceServers = () => {
  const servers = [...DEFAULT_STUN_SERVERS];
  const turnUrl = import.meta.env.VITE_TURN_URL?.trim();

  if (turnUrl) {
    const turnServer = { urls: turnUrl };
    const username = import.meta.env.VITE_TURN_USERNAME?.trim();
    const credential = import.meta.env.VITE_TURN_CREDENTIAL?.trim();
    if (username) turnServer.username = username;
    if (credential) turnServer.credential = credential;
    servers.push(turnServer);
  }

  return servers;
};

export const createPeerConnection = () =>
  new RTCPeerConnection({ iceServers: getIceServers() });
