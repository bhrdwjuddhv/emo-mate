import {
  extractBearerToken,
  verifyRoomInviteToken,
  verifyToken,
} from "../utils/auth.js";
import { isNonEmptyString, isPlainObject } from "../utils/validation.js";

const MAX_ROOM_SIZE = 2;
const MAX_ROOMS_PER_SOCKET = 5;
const MAX_ROOM_ID_LENGTH = 128;
const MAX_NAME_LENGTH = 50;
const MAX_MESSAGE_LENGTH = 2000;

const sanitizeDisplayName = (rawName) => {
  if (typeof rawName !== "string") return "Anonymous";
  const trimmed = rawName.trim();
  if (!trimmed) return "Anonymous";
  return trimmed.slice(0, MAX_NAME_LENGTH);
};

const getJoinedRoomId = (socket, rawRoomId) => {
  if (!isNonEmptyString(rawRoomId, MAX_ROOM_ID_LENGTH)) return null;
  const roomId = rawRoomId.trim();
  return socket.rooms.has(roomId) ? roomId : null;
};

const getActiveRoomCount = (socket) => {
  let count = 0;
  for (const roomId of socket.rooms) {
    if (roomId !== socket.id) count += 1;
  }
  return count;
};

const initSocket = (io, { onListenerJoined, onSessionEnded } = {}) => {
  io.use((socket, next) => {
    const authToken = socket.handshake.auth?.token;
    const inviteToken = socket.handshake.auth?.inviteToken;
    const headerToken = extractBearerToken(
      socket.handshake.headers?.authorization
    );
    const hasAuthToken =
      authToken !== undefined && authToken !== null && authToken !== "";
    const token = hasAuthToken ? authToken : headerToken;

    if (token !== null && token !== undefined) {
      if (typeof token !== "string" || !token.trim()) {
        return next(new Error("Invalid or expired token"));
      }
      try {
        socket.data.user = verifyToken(token.trim());
        return next();
      } catch {
        return next(new Error("Invalid or expired token"));
      }
    }

    if (inviteToken !== undefined && inviteToken !== null && inviteToken !== "") {
      if (typeof inviteToken !== "string" || !inviteToken.trim()) {
        return next(new Error("Invalid or expired invite link"));
      }
      try {
        socket.data.invite = verifyRoomInviteToken(inviteToken.trim());
        return next();
      } catch {
        return next(new Error("Invalid or expired invite link"));
      }
    }

    if (process.env.REQUIRE_SOCKET_AUTH === "true") {
      return next(new Error("Authentication required"));
    }

    return next();
  });

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    // Authenticated listeners join the live lobby to receive waiting room requests
    socket.on("join-listeners-lobby", () => {
      if (socket.data.user?.role !== "listener") {
        socket.emit("room-error", { error: "Listener authentication required" });
        return;
      }
      socket.join("listeners-lobby");
    });

    socket.on("leave-listeners-lobby", () => {
      socket.leave("listeners-lobby");
    });

    // Join room
    socket.on("join-room", (payload) => {
      if (!isPlainObject(payload)) return;
      if (!isNonEmptyString(payload.roomId, MAX_ROOM_ID_LENGTH)) return;

      const roomId = payload.roomId.trim();
      const authenticatedUser = socket.data.user;
      const invite = socket.data.invite;

      if (!authenticatedUser && invite && invite.roomId !== roomId) {
        socket.emit("room-error", {
          error: "Invite token is not valid for this room",
        });
        return;
      }

      const displayName = authenticatedUser
        ? sanitizeDisplayName(
            authenticatedUser.username ||
              authenticatedUser.fullname ||
              authenticatedUser.sub
          )
        : invite
        ? "Listener"
        : sanitizeDisplayName(payload.name);

      if (socket.rooms.has(roomId)) {
        socket.data.name = displayName;
        return;
      }

      if (getActiveRoomCount(socket) >= MAX_ROOMS_PER_SOCKET) {
        socket.emit("room-error", { error: "Too many active rooms" });
        return;
      }

      const room = io.sockets.adapter.rooms.get(roomId);
      if (room && room.size >= MAX_ROOM_SIZE) {
        socket.emit("room-full", { roomId });
        return;
      }

      const existingPeers = [];
      if (room) {
        for (const peerId of room) {
          const peerSocket = io.sockets.sockets.get(peerId);
          existingPeers.push({
            socketId: peerId,
            name: peerSocket?.data?.name || "Participant",
          });
        }
      }

      socket.data.name = displayName;
      socket.join(roomId);

      const isListenerJoin =
        authenticatedUser?.role === "listener" || Boolean(invite);
      if (isListenerJoin && typeof onListenerJoined === "function") {
        Promise.resolve(
          onListenerJoined({
            roomId,
            listenerId: authenticatedUser?.sub,
            listenerName: displayName,
          })
        ).catch(() => {});
      }

      if (existingPeers.length > 0) {
        socket.emit("room-peers", { roomId, peers: existingPeers });
      }

      socket.to(roomId).emit("user-joined", {
        name: displayName,
        socketId: socket.id,
      });
    });

    // End call / session for both participants
    socket.on("end-call", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId) return;

      if (typeof onSessionEnded === "function") {
        const endedBy =
          socket.data.user?.role === "listener" || socket.data.invite
            ? "listener"
            : "user";
        Promise.resolve(onSessionEnded({ roomId, endedBy })).catch(() => {});
      }

      socket.to(roomId).emit("call-ended", {
        name: socket.data.name || "Anonymous",
        socketId: socket.id,
      });
    });

    // Leave room
    socket.on("leave-room", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId) return;

      socket.leave(roomId);
      socket.to(roomId).emit("user-left", {
        name: socket.data.name || "Anonymous",
        socketId: socket.id,
      });
    });

    // Chat message (exclude sender so ChatPage does not show duplicates)
    socket.on("send-message", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId) return;
      if (!isNonEmptyString(payload.message, MAX_MESSAGE_LENGTH)) return;

      socket.to(roomId).emit("receive-message", {
        message: payload.message.trim(),
        name: socket.data.name || "Anonymous",
        socketId: socket.id,
      });
    });

    // Typing indicator (membership-checked)
    socket.on("typing", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId) return;

      socket.to(roomId).emit("peer-typing", {
        name: socket.data.name || "Participant",
        isTyping: Boolean(payload.isTyping),
        socketId: socket.id,
      });
    });

    // Call mode / video-to-audio fallback notification
    socket.on("call-mode-change", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId) return;
      if (!["audio", "video"].includes(payload.mode)) return;

      socket.to(roomId).emit("call-mode-change", {
        name: socket.data.name || "Participant",
        mode: payload.mode,
        reason: payload.reason === "weak-network" ? "weak-network" : "user",
        socketId: socket.id,
      });
    });

    // WebRTC signaling (extra socketId argument stays compatible with 1-arg listeners)
    socket.on("offer", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId || !isPlainObject(payload.offer)) return;

      socket.to(roomId).emit("offer", payload.offer, socket.id);
    });

    socket.on("answer", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId || !isPlainObject(payload.answer)) return;

      socket.to(roomId).emit("answer", payload.answer, socket.id);
    });

    socket.on("ice-candidate", (payload) => {
      if (!isPlainObject(payload)) return;
      const roomId = getJoinedRoomId(socket, payload.roomId);
      if (!roomId || !isPlainObject(payload.candidate)) return;

      socket.to(roomId).emit("ice-candidate", payload.candidate, socket.id);
    });

    socket.on("disconnecting", () => {
      for (const roomId of socket.rooms) {
        if (roomId === socket.id) continue;
        const room = io.sockets.adapter.rooms.get(roomId);
        if (room && room.size >= 2 && typeof onSessionEnded === "function") {
          Promise.resolve(onSessionEnded({ roomId, endedBy: "system" })).catch(
            () => {}
          );
        }
        socket.to(roomId).emit("user-left", {
          name: socket.data.name || "Anonymous",
          socketId: socket.id,
        });
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });
};

export default initSocket;
