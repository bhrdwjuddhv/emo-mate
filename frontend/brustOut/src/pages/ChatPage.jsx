import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useLocation } from "react-router-dom";
import socket, { connectSocket } from "../socket/socket.jsx";
import { getStoredUser } from "../lib/api";

import ChatHeader from "../components/chat/ChatHeader";
import MessageBubble from "../components/chat/MessageBubble";
import ChatInput from "../components/chat/ChatInput";
import { listener } from "../data/dummyChat";

export default function ChatRoomPage() {
  const { roomId } = useParams();
  const location = useLocation();
  const queryName = new URLSearchParams(location.search).get("name")?.trim();
  const name = queryName || getStoredUser() || "Anonymous";

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [statusNotice, setStatusNotice] = useState("");

  const bottomRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const messageCounterRef = useRef(0);

  const cleanupPeer = useCallback(() => {
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const createPeerWithMedia = useCallback(async () => {
    cleanupPeer();
    const peer = new RTCPeerConnection();
    peerRef.current = peer;

    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    localStreamRef.current = stream;

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));

    peer.ontrack = (event) => {
      if (remoteVideoRef.current && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    peer.onicecandidate = (e) => {
      if (e.candidate) {
        socket.emit("ice-candidate", { roomId, candidate: e.candidate });
      }
    };

    return peer;
  }, [cleanupPeer, roomId]);

  // Socket.IO + WebRTC
  useEffect(() => {
    const activeSocket = connectSocket();
    activeSocket.emit("join-room", { roomId, name });

    const handleReceiveMessage = (data) => {
      messageCounterRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          sender: data?.name || "Listener",
          text: data?.message || "",
          isOwn: false,
          id: `${Date.now()}-${messageCounterRef.current}`,
        },
      ]);
    };

    const handleOffer = async (offer) => {
      try {
        const peer = await createPeerWithMedia();
        await peer.setRemoteDescription(offer);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        activeSocket.emit("answer", { roomId, answer });
      } catch {
        setStatusNotice("Could not start video call. Check camera/mic permissions.");
      }
    };

    const handleAnswer = async (answer) => {
      try {
        if (!peerRef.current) return;
        await peerRef.current.setRemoteDescription(answer);
      } catch {
        setStatusNotice("Failed to complete call connection.");
      }
    };

    const handleIceCandidate = async (candidate) => {
      try {
        if (!peerRef.current) return;
        await peerRef.current.addIceCandidate(candidate);
      } catch {
        setStatusNotice("Network issue while connecting call.");
      }
    };

    const handleRoomFull = () => {
      setStatusNotice("This room is already full (maximum 2 participants).");
    };

    const handleUserLeft = (data) => {
      setStatusNotice(`${data?.name || "The other participant"} left the room.`);
    };

    const handleConnectError = (err) => {
      setStatusNotice(err?.message || "Unable to connect to chat server.");
    };

    activeSocket.on("receive-message", handleReceiveMessage);
    activeSocket.on("offer", handleOffer);
    activeSocket.on("answer", handleAnswer);
    activeSocket.on("ice-candidate", handleIceCandidate);
    activeSocket.on("room-full", handleRoomFull);
    activeSocket.on("user-left", handleUserLeft);
    activeSocket.on("connect_error", handleConnectError);

    return () => {
      activeSocket.emit("leave-room", { roomId });
      activeSocket.off("receive-message", handleReceiveMessage);
      activeSocket.off("offer", handleOffer);
      activeSocket.off("answer", handleAnswer);
      activeSocket.off("ice-candidate", handleIceCandidate);
      activeSocket.off("room-full", handleRoomFull);
      activeSocket.off("user-left", handleUserLeft);
      activeSocket.off("connect_error", handleConnectError);
      cleanupPeer();
    };
  }, [roomId, name, createPeerWithMedia, cleanupPeer]);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = (textArg) => {
    const text = (typeof textArg === "string" ? textArg : message).trim();
    if (!text) return;

    socket.emit("send-message", { roomId, message: text, name });

    messageCounterRef.current += 1;
    setMessages((prev) => [
      ...prev,
      {
        sender: name,
        text,
        isOwn: true,
        id: `${Date.now()}-${messageCounterRef.current}`,
      },
    ]);

    setMessage("");
  };

  const startCall = async () => {
    setStatusNotice("");
    try {
      const peer = await createPeerWithMedia();
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit("offer", { roomId, offer });
    } catch {
      setStatusNotice("Could not start video call. Check camera/mic permissions.");
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#020517] overflow-hidden">
      <ChatHeader listener={listener} />

      {statusNotice && (
        <div
          role="status"
          className="bg-yellow-500/10 border-b border-yellow-500/30 px-4 py-2 text-center text-xs text-yellow-300"
        >
          {statusNotice}
        </div>
      )}

      {/* Video call area */}
      <div className="flex gap-4 p-2 justify-center">
        <video
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          className="w-48 h-32 rounded-md border border-gray-700"
        />
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="w-48 h-32 rounded-md border border-gray-700"
        />
      </div>

      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            isOwn={msg.isOwn}
            message={{ text: msg.text, sender: msg.sender }}
          />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="px-4 py-3">
        <ChatInput
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onSend={handleSendMessage}
        />
        <button
          type="button"
          className="mt-2 px-4 py-2 bg-pink-600 text-white rounded-md hover:bg-pink-700"
          onClick={startCall}
        >
          Start Call
        </button>
      </div>
    </div>
  );
}
