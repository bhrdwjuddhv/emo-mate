import { io } from "socket.io-client";
import { getSocketUrl, getStoredToken } from "../lib/api";

const socket = io(getSocketUrl(), {
  autoConnect: false,
});

export const connectSocket = () => {
  const token = getStoredToken();
  socket.auth = token ? { token } : {};
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
};

export default socket;
