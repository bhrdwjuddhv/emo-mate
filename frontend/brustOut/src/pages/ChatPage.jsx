import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useLocation } from "react-router-dom";
import { Video } from "lucide-react";
import socket, { connectSocket } from "../socket/socket.jsx";
import {
  api,
  buildApiUrl,
  getApiErrorMessage,
  getAuthHeaders,
  getStoredToken,
  getStoredUser,
} from "../lib/api";

import ChatHeader from "../components/chat/ChatHeader";
import MessageBubble from "../components/chat/MessageBubble";
import ChatInput from "../components/chat/ChatInput";

const formatTime = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function ChatRoomPage() {
  const { roomId } = useParams();
  const location = useLocation();
  const queryName = new URLSearchParams(location.search).get("name")?.trim();
  const name = queryName || getStoredUser() || "Anonymous";

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [statusNotice, setStatusNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState("info"); // "info" | "success" | "warning"
  const [peerName, setPeerName] = useState("");
  const [inCall, setInCall] = useState(false);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [copied, setCopied] = useState(false);

  const bottomRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const messageCounterRef = useRef(0);

  const showNotice = useCallback((text, tone = "info") => {
    setStatusNotice(text);
    setNoticeTone(tone);
  }, []);

  const cleanupPeer = useCallback(() => {
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setInCall(false);
    setHasRemoteStream(false);
    setIsMuted(false);
    setIsCameraOff(false);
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
    setInCall(true);

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));

    peer.ontrack = (event) => {
      if (event.streams[0]) {
        remoteStreamRef.current = event.streams[0];
        setHasRemoteStream(true);
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      }
    };

    peer.onicecandidate = (e) => {
      if (e.candidate) {
        socket.emit("ice-candidate", { roomId, candidate: e.candidate });
      }
    };

    return peer;
  }, [cleanupPeer, roomId]);

  useEffect(() => {
    if (inCall && localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (inCall && remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, [inCall, hasRemoteStream]);

  const notifyListener = useCallback(async () => {
    if (notifying) return;
    if (!getStoredToken()) {
      showNotice(
        "Please sign in first to send a Telegram alert to listeners.",
        "warning"
      );
      return;
    }

    setNotifying(true);
    showNotice("Notifying listener on Telegram…", "info");

    try {
      const url = buildApiUrl("/notifications/call-invite");
      await api.post(
        url,
        { roomId },
        { headers: getAuthHeaders() }
      );
      showNotice("Listener notified on Telegram with the join link.", "success");
    } catch (err) {
      showNotice(
        getApiErrorMessage(
          err,
          "Could not send Telegram notification right now."
        ),
        "warning"
      );
    } finally {
      setNotifying(false);
    }
  }, [notifying, roomId, showNotice]);

  // Socket.IO + WebRTC
  useEffect(() => {
    const activeSocket = connectSocket();
    activeSocket.emit("join-room", { roomId, name });

    const handleUserJoined = async (data) => {
      const joinedName = data?.name || "Listener";
      setPeerName(joinedName);
      showNotice(`${joinedName} joined the conversation.`, "success");

      // If caller started the call before the listener arrived, send the offer now
      if (
        peerRef.current &&
        localStreamRef.current &&
        peerRef.current.connectionState !== "connected"
      ) {
        try {
          const offer = await peerRef.current.createOffer();
          await peerRef.current.setLocalDescription(offer);
          activeSocket.emit("offer", { roomId, offer });
        } catch {
          showNotice("Could not reconnect call automatically.", "warning");
        }
      }
    };

    const handleReceiveMessage = (data) => {
      messageCounterRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          sender: data?.name || "Listener",
          text: data?.message || "",
          time: formatTime(),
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
        cleanupPeer();
        showNotice(
          "Could not answer video call. Check camera/mic permissions.",
          "warning"
        );
      }
    };

    const handleAnswer = async (answer) => {
      try {
        if (!peerRef.current) return;
        await peerRef.current.setRemoteDescription(answer);
      } catch {
        showNotice("Failed to complete call connection.", "warning");
      }
    };

    const handleIceCandidate = async (candidate) => {
      try {
        if (!peerRef.current) return;
        await peerRef.current.addIceCandidate(candidate);
      } catch {
        showNotice("Network issue while connecting call.", "warning");
      }
    };

    const handleRoomFull = () => {
      showNotice(
        "This room is already full (maximum 2 participants).",
        "warning"
      );
    };

    const handleUserLeft = (data) => {
      setPeerName("");
      showNotice(
        `${data?.name || "The other participant"} left the room.`,
        "info"
      );
    };

    const handleConnectError = (err) => {
      showNotice(
        err?.message || "Unable to connect to chat server.",
        "warning"
      );
    };

    activeSocket.on("user-joined", handleUserJoined);
    activeSocket.on("receive-message", handleReceiveMessage);
    activeSocket.on("offer", handleOffer);
    activeSocket.on("answer", handleAnswer);
    activeSocket.on("ice-candidate", handleIceCandidate);
    activeSocket.on("room-full", handleRoomFull);
    activeSocket.on("user-left", handleUserLeft);
    activeSocket.on("connect_error", handleConnectError);

    return () => {
      activeSocket.emit("leave-room", { roomId });
      activeSocket.off("user-joined", handleUserJoined);
      activeSocket.off("receive-message", handleReceiveMessage);
      activeSocket.off("offer", handleOffer);
      activeSocket.off("answer", handleAnswer);
      activeSocket.off("ice-candidate", handleIceCandidate);
      activeSocket.off("room-full", handleRoomFull);
      activeSocket.off("user-left", handleUserLeft);
      activeSocket.off("connect_error", handleConnectError);
      cleanupPeer();
    };
  }, [roomId, name, createPeerWithMedia, cleanupPeer, showNotice]);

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
        time: formatTime(),
        isOwn: true,
        id: `${Date.now()}-${messageCounterRef.current}`,
      },
    ]);

    setMessage("");
  };

  const startCall = async () => {
    try {
      const peer = await createPeerWithMedia();
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit("offer", { roomId, offer });
      notifyListener();
    } catch {
      cleanupPeer();
      showNotice(
        "Could not start video call. Check camera/mic permissions.",
        "warning"
      );
    }
  };

  const handleToggleMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };

  const handleToggleCamera = () => {
    if (!localStreamRef.current) return;
    const nextOff = !isCameraOff;
    localStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
  };

  const handleCopyLink = async () => {
    const inviteUrl = `${window.location.origin}/room/${encodeURIComponent(
      roomId
    )}?name=Listener`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      showNotice("Join link copied to clipboard.", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice(`Share this link: ${inviteUrl}`, "info");
    }
  };

  const noticeClasses =
    noticeTone === "success"
      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
      : noticeTone === "warning"
      ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-300"
      : "bg-[#5048e5]/10 border-[#5048e5]/30 text-[#91c3fd]";

  const statusText = inCall
    ? hasRemoteStream
      ? "Call connected"
      : "Calling — waiting for listener"
    : peerName
    ? `${peerName} is here`
    : "Waiting for listener";

  return (
    <div className="h-screen flex flex-col bg-[#020517] overflow-hidden">
      <ChatHeader
        listenerName={peerName || `Room: ${roomId}`}
        statusText={statusText}
        isConnected={Boolean(peerName)}
        inCall={inCall}
        isMuted={isMuted}
        isCameraOff={isCameraOff}
        notifying={notifying}
        copied={copied}
        onStartCall={startCall}
        onEndCall={cleanupPeer}
        onToggleMute={handleToggleMute}
        onToggleCamera={handleToggleCamera}
        onNotifyListener={notifyListener}
        onCopyLink={handleCopyLink}
      />

      {statusNotice && (
        <div
          role="status"
          className={`border-b px-4 py-2 text-center text-xs ${noticeClasses}`}
        >
          {statusNotice}
        </div>
      )}

      {/* Video call stage (only visible while a call is active) */}
      {inCall && (
        <div className="border-b border-[#5048e5]/20 bg-[#070c1f] px-4 py-3">
          <div className="mx-auto grid max-w-4xl grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative aspect-video overflow-hidden rounded-xl border border-[#5048e5]/30 bg-[#0f1729]">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover -scale-x-100"
              />
              <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-[11px] text-white">
                You ({name})
              </span>
            </div>

            <div className="relative aspect-video overflow-hidden rounded-xl border border-[#5048e5]/30 bg-[#0f1729] flex items-center justify-center">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`h-full w-full object-cover ${
                  hasRemoteStream ? "block" : "hidden"
                }`}
              />
              {!hasRemoteStream && (
                <div className="flex flex-col items-center gap-2 text-center px-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#5048e5]/20 text-[#91c3fd]">
                    <Video className="h-5 w-5" />
                  </div>
                  <p className="text-xs text-white/70">
                    Waiting for listener to join the call…
                  </p>
                </div>
              )}
              {hasRemoteStream && (
                <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-[11px] text-white">
                  {peerName || "Listener"}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-4xl space-y-3">
          {messages.length === 0 ? (
            <div className="my-16 text-center">
              <p className="text-sm font-medium text-[#91c3fd]">
                This is a safe, private space to share.
              </p>
              <p className="mt-1 text-xs text-white/55">
                Start typing below, or click <strong className="text-white/80">Start Call</strong> to alert a listener on Telegram.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                isOwn={msg.isOwn}
                message={{ text: msg.text, sender: msg.sender, time: msg.time }}
              />
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <ChatInput
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onSend={handleSendMessage}
      />
    </div>
  );
}
