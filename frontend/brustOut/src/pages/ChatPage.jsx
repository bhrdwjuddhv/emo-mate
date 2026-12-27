import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { Mic, Video } from "lucide-react";
import socket, { connectSocket } from "../socket/socket.jsx";
import { createPeerConnection } from "../lib/webrtc";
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
import ReportModal from "../components/ReportModal";

const formatTime = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function ChatRoomPage() {
  const { roomId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const queryName = searchParams.get("name")?.trim();
  const inviteToken = searchParams.get("invite")?.trim() || "";
  const name = queryName || getStoredUser() || "Anonymous";

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [statusNotice, setStatusNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState("info"); // "info" | "success" | "warning"
  const [peerName, setPeerName] = useState("");
  const [inCall, setInCall] = useState(false);
  const [hasVideo, setHasVideo] = useState(true);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const bottomRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const messageCounterRef = useRef(0);
  const isEndingRef = useRef(false);
  const hadPeerJoinedRef = useRef(false);
  const disconnectTimerRef = useRef(null);

  const showNotice = useCallback((text, tone = "info") => {
    setStatusNotice(text);
    setNoticeTone(tone);
  }, []);

  const clearDisconnectTimer = useCallback(() => {
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
  }, []);

  const cleanupPeer = useCallback(() => {
    clearDisconnectTimer();
    if (peerRef.current) {
      peerRef.current.onconnectionstatechange = null;
      peerRef.current.onicecandidate = null;
      peerRef.current.ontrack = null;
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
    setHasVideo(true);
    setHasRemoteStream(false);
    setIsMuted(false);
    setIsCameraOff(false);
  }, [clearDisconnectTimer]);

  const endSessionAndRate = useCallback(
    ({ notifyPeer = true } = {}) => {
      if (isEndingRef.current) return;
      isEndingRef.current = true;
      if (notifyPeer && socket.connected) {
        socket.emit("end-call", { roomId });
      }
      if (socket.connected) {
        socket.emit("leave-room", { roomId });
      }
      cleanupPeer();
      navigate(`/feedback?room=${encodeURIComponent(roomId)}&ended=1`, {
        replace: true,
      });
    },
    [cleanupPeer, navigate, roomId]
  );

  const createPeerWithMedia = useCallback(
    async ({ video = true } = {}) => {
      cleanupPeer();
      const peer = createPeerConnection();
      peerRef.current = peer;

      const stream = await navigator.mediaDevices.getUserMedia({
        video,
        audio: true,
      });
      localStreamRef.current = stream;
      setHasVideo(video);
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

      peer.onconnectionstatechange = () => {
        if (isEndingRef.current) return;

        if (peer.connectionState === "connected") {
          clearDisconnectTimer();
          setStatusNotice("");
          return;
        }

        if (
          peer.connectionState === "failed" ||
          peer.connectionState === "disconnected"
        ) {
          clearDisconnectTimer();
          disconnectTimerRef.current = setTimeout(() => {
            if (isEndingRef.current || !peerRef.current) return;
            if (
              peerRef.current.connectionState === "failed" ||
              peerRef.current.connectionState === "disconnected"
            ) {
              showNotice(
                "Call connection weakened. Checking network…",
                "warning"
              );
            }
          }, 2500);
        }
      };

      return peer;
    },
    [cleanupPeer, clearDisconnectTimer, roomId, showNotice]
  );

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
        "Session token missing. Please sign in again to send a Telegram alert.",
        "warning"
      );
      return;
    }

    setNotifying(true);
    showNotice("Notifying listener on Telegram…", "info");

    try {
      const url = buildApiUrl("/notifications/call-invite");
      await api.post(url, { roomId }, { headers: getAuthHeaders() });
      showNotice("Listener notified on Telegram with a signed join link.", "success");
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
    isEndingRef.current = false;
    hadPeerJoinedRef.current = false;
    const activeSocket = connectSocket({ inviteToken });

    const joinCurrentRoom = () => {
      if (isEndingRef.current) return;
      activeSocket.emit("join-room", { roomId, name });
    };

    const handleConnect = () => {
      joinCurrentRoom();
      setStatusNotice((current) =>
        current.includes("Reconnecting") ? "" : current
      );
    };

    const handleRoomPeers = (data) => {
      const firstPeer = Array.isArray(data?.peers) ? data.peers[0] : null;
      if (firstPeer?.name) {
        hadPeerJoinedRef.current = true;
        setPeerName(firstPeer.name);
      }
    };

    if (activeSocket.connected) {
      joinCurrentRoom();
    }

    const handleUserJoined = async (data) => {
      const joinedName = data?.name || "Listener";
      hadPeerJoinedRef.current = true;
      setPeerName(joinedName);
      showNotice(`${joinedName} joined the conversation.`, "success");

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
        const wantsVideo =
          typeof offer?.sdp === "string" && offer.sdp.includes("m=video");
        const peer = await createPeerWithMedia({ video: wantsVideo });
        await peer.setRemoteDescription(offer);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        activeSocket.emit("answer", { roomId, answer });
      } catch {
        cleanupPeer();
        showNotice(
          "Could not answer call. Check camera/microphone permissions.",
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

    const handleRoomError = (data) => {
      showNotice(data?.error || "Unable to join this room.", "warning");
    };

    const handleCallEnded = () => {
      endSessionAndRate({ notifyPeer: false });
    };

    const handleUserLeft = (data) => {
      const wasActiveSession =
        hadPeerJoinedRef.current || Boolean(peerRef.current || localStreamRef.current);
      setPeerName("");
      if (wasActiveSession) {
        endSessionAndRate({ notifyPeer: false });
        return;
      }
      showNotice(
        `${data?.name || "The other participant"} left the room.`,
        "info"
      );
    };

    const handleConnectError = (err) => {
      if (isEndingRef.current) return;
      const msg = typeof err?.message === "string" ? err.message : "";
      const isAuthError = /auth|token|invite/i.test(msg);
      showNotice(
        isAuthError ? msg : "Connection interrupted. Reconnecting…",
        "warning"
      );
    };

    activeSocket.on("connect", handleConnect);
    activeSocket.on("room-peers", handleRoomPeers);
    activeSocket.on("user-joined", handleUserJoined);
    activeSocket.on("receive-message", handleReceiveMessage);
    activeSocket.on("offer", handleOffer);
    activeSocket.on("answer", handleAnswer);
    activeSocket.on("ice-candidate", handleIceCandidate);
    activeSocket.on("room-full", handleRoomFull);
    activeSocket.on("room-error", handleRoomError);
    activeSocket.on("call-ended", handleCallEnded);
    activeSocket.on("user-left", handleUserLeft);
    activeSocket.on("connect_error", handleConnectError);

    return () => {
      if (!isEndingRef.current && activeSocket.connected) {
        activeSocket.emit("leave-room", { roomId });
      }
      activeSocket.off("connect", handleConnect);
      activeSocket.off("room-peers", handleRoomPeers);
      activeSocket.off("user-joined", handleUserJoined);
      activeSocket.off("receive-message", handleReceiveMessage);
      activeSocket.off("offer", handleOffer);
      activeSocket.off("answer", handleAnswer);
      activeSocket.off("ice-candidate", handleIceCandidate);
      activeSocket.off("room-full", handleRoomFull);
      activeSocket.off("room-error", handleRoomError);
      activeSocket.off("call-ended", handleCallEnded);
      activeSocket.off("user-left", handleUserLeft);
      activeSocket.off("connect_error", handleConnectError);
      cleanupPeer();
    };
  }, [
    roomId,
    name,
    inviteToken,
    createPeerWithMedia,
    cleanupPeer,
    endSessionAndRate,
    showNotice,
  ]);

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

  const startCall = async ({ video = true } = {}) => {
    try {
      const peer = await createPeerWithMedia({ video });
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit("offer", { roomId, offer });
      notifyListener();
    } catch {
      cleanupPeer();
      showNotice(
        video
          ? "Could not start video call. Check camera/mic permissions."
          : "Could not start voice call. Check microphone permissions.",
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
    let inviteUrl = `${window.location.origin}/room/${encodeURIComponent(
      roomId
    )}?name=Listener`;

    if (getStoredToken()) {
      try {
        const res = await api.post(
          buildApiUrl("/rooms/invite"),
          { roomId },
          { headers: getAuthHeaders() }
        );
        if (typeof res?.data?.joinUrl === "string" && res.data.joinUrl.trim()) {
          inviteUrl = res.data.joinUrl.trim();
        }
      } catch {
        // Fallback to plain URL if backend invite route is unreachable
      }
    }

    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      showNotice("Invite link copied to clipboard.", "success");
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
      ? hasVideo
        ? "Video call connected"
        : "Voice call connected"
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
        hasVideo={hasVideo}
        isMuted={isMuted}
        isCameraOff={isCameraOff}
        notifying={notifying}
        copied={copied}
        onStartCall={startCall}
        onEndCall={() => endSessionAndRate({ notifyPeer: true })}
        onEndSession={() => endSessionAndRate({ notifyPeer: true })}
        onToggleMute={handleToggleMute}
        onToggleCamera={handleToggleCamera}
        onNotifyListener={notifyListener}
        onCopyLink={handleCopyLink}
        onOpenReport={() => setReportOpen(true)}
      />

      {statusNotice && (
        <div
          role="status"
          className={`border-b px-4 py-2 text-center text-xs ${noticeClasses}`}
        >
          {statusNotice}
        </div>
      )}

      {/* Call stage (only visible while a call is active) */}
      {inCall && (
        <div className="border-b border-[#5048e5]/20 bg-[#070c1f] px-4 py-3">
          <div className="mx-auto grid max-w-4xl grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative aspect-video overflow-hidden rounded-xl border border-[#5048e5]/30 bg-[#0f1729] flex items-center justify-center">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full object-cover -scale-x-100 ${
                  hasVideo && !isCameraOff ? "block" : "hidden"
                }`}
              />
              {(!hasVideo || isCameraOff) && (
                <div className="flex flex-col items-center gap-2 text-center px-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#5048e5]/20 text-[#91c3fd]">
                    <Mic className="h-5 w-5" />
                  </div>
                  <p className="text-xs text-white/70">
                    {hasVideo ? "Camera turned off" : "Voice-only call active"}
                  </p>
                </div>
              )}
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
                  hasRemoteStream && hasVideo ? "block" : "hidden"
                }`}
              />
              {(!hasRemoteStream || !hasVideo) && (
                <div className="flex flex-col items-center gap-2 text-center px-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#5048e5]/20 text-[#91c3fd]">
                    {hasVideo ? (
                      <Video className="h-5 w-5" />
                    ) : (
                      <Mic className="h-5 w-5" />
                    )}
                  </div>
                  <p className="text-xs text-white/70">
                    {hasRemoteStream
                      ? `${peerName || "Listener"} is on audio`
                      : "Waiting for listener to join the call…"}
                  </p>
                </div>
              )}
              {hasRemoteStream && hasVideo && (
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
                Start typing below, or click{" "}
                <strong className="text-white/80">Voice</strong> /{" "}
                <strong className="text-white/80">Start Call</strong> to alert a
                listener on Telegram.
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

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        roomId={roomId}
        title="Report an issue in this room"
      />
    </div>
  );
}
