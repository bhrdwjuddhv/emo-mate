import { io } from "socket.io-client";
import { getSocketUrl, getStoredToken } from "../lib/api";

const socket = io(getSocketUrl(), {
  autoConnect: false,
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
