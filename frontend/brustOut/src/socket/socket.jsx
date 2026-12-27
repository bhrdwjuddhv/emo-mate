import { io } from "socket.io-client";
import { getSocketUrl, getStoredToken } from "../lib/api";

const socket = io(getSocketUrl(), {
  autoConnect: false,
  transports: ["websocket", "polling"],
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  timeout: 15000,
});

export const connectSocket = ({ inviteToken } = {}) => {
  const token = getStoredToken();
  const auth = {};
  if (token) auth.token = token;
  if (typeof inviteToken === "string" && inviteToken.trim()) {
    auth.inviteToken = inviteToken.trim();
  }
  socket.auth = auth;
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
};

export default socket;
