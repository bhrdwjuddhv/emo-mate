import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { Bell, LifeBuoy, Mic, Phone, Video, X } from "lucide-react";
import socket, { connectSocket } from "../socket/socket.jsx";
import { createPeerConnection } from "../lib/webrtc";
import { containsCrisisLanguage } from "../lib/crisisDetection";
import { Link } from "react-router-dom";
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

const WAIT_FALLBACK_SECONDS = 60;

const formatTime = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function ChatRoomPage() {
  const { roomId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const queryName = searchParams.get("name")?.trim();
  const inviteToken = searchParams.get("invite")?.trim() || "";
  const queryTopic = searchParams.get("topic")?.trim() || "";
  const queryLang = searchParams.get("lang")?.trim() || "";
  const autoNotified = searchParams.get("notified") === "1";
  const name = queryName || getStoredUser() || "Anonymous";

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [statusNotice, setStatusNotice] = useState(
    autoNotified ? "Listeners were automatically alerted on Telegram." : ""
  );
  const [noticeTone, setNoticeTone] = useState(autoNotified ? "success" : "info");
  const [showCrisisCard, setShowCrisisCard] = useState(false);
  const [peerName, setPeerName] = useState("");
  const [claimedByName, setClaimedByName] = useState("");
  const [topic, setTopic] = useState(queryTopic);
  const [language, setLanguage] = useState(queryLang);
  const [waitSeconds, setWaitSeconds] = useState(0);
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
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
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

  // Load room metadata (topic, language, claimed state) on mount
  useEffect(() => {
    let active = true;
    const loadRoomStatus = async () => {
      try {
        const res = await api.get(
          buildApiUrl(`/rooms/${encodeURIComponent(roomId)}/status`)
        );
        if (!active || !res?.data) return;
        if (res.data.topic) setTopic((prev) => prev || res.data.topic);
        if (res.data.language) setLanguage((prev) => prev || res.data.language);
        if (res.data.status === "claimed" && res.data.claimedByName) {
          setClaimedByName(res.data.claimedByName);
        }
      } catch {
        // Non-blocking
      }
    };
    loadRoomStatus();
    return () => {
      active = false;
    };
  }, [roomId]);

  // 60-second waiting timer while no peer has joined and room is unclaimed
  useEffect(() => {
    if (peerName || claimedByName) return undefined;
    const timer = setInterval(() => {
      setWaitSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [peerName, claimedByName]);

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
              showNotice("Call connection weakened. Checking network…", "warning");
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
      await api.post(
        url,
        { roomId, topic, language },
        { headers: getAuthHeaders() }
      );
      showNotice("Listener alerted on Telegram with a signed join link.", "success");
    } catch (err) {
      showNotice(
        getApiErrorMessage(err, "Could not send Telegram notification right now."),
        "warning"
      );
    } finally {
      setNotifying(false);
    }
  }, [notifying, roomId, topic, language, showNotice]);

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

    const handleRoomClaimed = (data) => {
      const listener = data?.listenerName || "A listener";
      setClaimedByName(listener);
      showNotice(`A listener is on the way — ${listener} claimed your room.`, "success");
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
      const incomingText = data?.message || "";
      if (containsCrisisLanguage(incomingText)) {
        setShowCrisisCard(true);
      }
      messageCounterRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          sender: data?.name || "Listener",
          text: incomingText,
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
      showNotice("This room is already full (maximum 2 participants).", "warning");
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
    activeSocket.on("room-claimed", handleRoomClaimed);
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
      activeSocket.off("room-claimed", handleRoomClaimed);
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

    if (containsCrisisLanguage(text)) {
      setShowCrisisCard(true);
    }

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
        // Fallback to plain URL
      }
    }

    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      showNotice("Signed invite link copied to clipboard.", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice(`Share this link: ${inviteUrl}`, "info");
    }
  };

  const noticeClasses =
    noticeTone === "success"
      ? "bg-[#6ee7b7]/10 border-[#6ee7b7]/30 text-[#6ee7b7]"
      : noticeTone === "warning"
      ? "bg-[#e6b88a]/10 border-[#e6b88a]/30 text-[#e6b88a]"
      : "bg-[#7fb5a4]/10 border-[#7fb5a4]/30 text-[#7fb5a4]";

  const isTimedOut = !peerName && !claimedByName && waitSeconds >= WAIT_FALLBACK_SECONDS;

  const statusText = inCall
    ? hasRemoteStream
      ? hasVideo
        ? "Video call connected"
        : "Voice call connected"
      : "Calling — waiting for listener"
    : peerName
    ? `${peerName} is here`
    : claimedByName
    ? `A listener is on the way (${claimedByName})`
    : "Waiting for a listener";

  return (
    <div className="h-[100dvh] flex flex-col bg-[#0b0f10] overflow-hidden">
      <ChatHeader
        listenerName={peerName || claimedByName || "Private Room"}
        statusText={statusText}
        topic={topic}
        language={language}
        isConnected={Boolean(peerName)}
        isClaimed={Boolean(claimedByName)}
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

      {/* Gentle dismissible in-chat crisis support card */}
      {showCrisisCard && (
        <div
          role="region"
          aria-label="Crisis support helplines"
          className="border-b border-[#f28482]/35 bg-[#1b1212] px-4 py-3"
        >
          <div className="mx-auto flex max-w-4xl items-start justify-between gap-3">
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-[#f28482] font-semibold">
                <LifeBuoy className="h-4 w-4 shrink-0" />
                <span>You don&apos;t have to carry this alone — free 24/7 help is available right now.</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href="tel:14416"
                  className="inline-flex items-center gap-1 rounded-full border border-[#f28482]/45 bg-[#f28482]/15 px-3 py-1 text-[#f2ede4] hover:bg-[#f28482]/25"
                >
                  <Phone className="h-3 w-3" />
                  Tele-MANAS: 14416
                </a>
                <a
                  href="tel:+919999666555"
                  className="inline-flex items-center gap-1 rounded-full border border-[#f28482]/45 bg-[#f28482]/15 px-3 py-1 text-[#f2ede4] hover:bg-[#f28482]/25"
                >
                  <Phone className="h-3 w-3" />
                  Vandrevala: +91 9999 666 555
                </a>
                <a
                  href="tel:02225521111"
                  className="inline-flex items-center gap-1 rounded-full border border-[#f28482]/45 bg-[#f28482]/15 px-3 py-1 text-[#f2ede4] hover:bg-[#f28482]/25"
                >
                  iCALL: 022-25521111
                </a>
                <a
                  href="tel:988"
                  className="inline-flex items-center gap-1 rounded-full border border-[#f28482]/45 bg-[#f28482]/15 px-3 py-1 text-[#f2ede4] hover:bg-[#f28482]/25"
                >
                  US: 988
                </a>
                <Link
                  to="/crisis-resources"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-full border border-[rgba(232,224,210,0.2)] px-3 py-1 text-[#98a3a1] hover:text-[#f2ede4]"
                >
                  All helplines →
                </Link>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCrisisCard(false)}
              aria-label="Dismiss crisis support card"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#98a3a1] hover:bg-white/10 hover:text-[#f2ede4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Call stage (only visible while a call is active) */}
      {inCall && (
        <div className="border-b border-[rgba(232,224,210,0.08)] bg-[#0e1315] px-4 py-3">
          <div className="mx-auto grid max-w-4xl grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-[rgba(232,224,210,0.12)] bg-[#13191b] flex items-center justify-center">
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
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#7fb5a4]/18 text-[#7fb5a4]">
                    <Mic className="h-5 w-5" />
                  </div>
                  <p className="text-xs text-[#98a3a1]">
                    {hasVideo ? "Camera turned off" : "Voice-only call active"}
                  </p>
                </div>
              )}
              <span className="absolute bottom-2 left-2 rounded-lg bg-black/60 px-2 py-0.5 font-mono-label text-[11px] text-[#f2ede4]">
                You ({name})
              </span>
            </div>

            <div className="relative aspect-video overflow-hidden rounded-2xl border border-[rgba(232,224,210,0.12)] bg-[#13191b] flex items-center justify-center">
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
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e6b88a]/18 text-[#e6b88a]">
                    {hasVideo ? (
                      <Video className="h-5 w-5" />
                    ) : (
                      <Mic className="h-5 w-5" />
                    )}
                  </div>
                  <p className="text-xs text-[#98a3a1]">
                    {hasRemoteStream
                      ? `${peerName || "Listener"} is on audio`
                      : claimedByName
                      ? `${claimedByName} is joining the call…`
                      : "Waiting for listener to join the call…"}
                  </p>
                </div>
              )}
              {hasRemoteStream && hasVideo && (
                <span className="absolute bottom-2 left-2 rounded-lg bg-black/60 px-2 py-0.5 font-mono-label text-[11px] text-[#f2ede4]">
                  {peerName || "Listener"}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Messages / Calm Waiting Sanctuary */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto max-w-4xl space-y-3">
          {messages.length === 0 ? (
            <div className="my-12 flex flex-col items-center text-center px-4">
              {!peerName && (
                <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
                  <span
                    className={`breathing-ring absolute inset-0 rounded-full ${
                      claimedByName
                        ? "bg-[#6ee7b7]/20 border border-[#6ee7b7]/40"
                        : "bg-[#7fb5a4]/15 border border-[#7fb5a4]/35"
                    }`}
                  />
                  <span className="font-mono-label text-xs text-[#f2ede4]">
                    {claimedByName ? "Claimed" : `${waitSeconds}s`}
                  </span>
                </div>
              )}

              {claimedByName && !peerName ? (
                <>
                  <p className="font-display text-2xl text-[#6ee7b7]">
                    A listener is on the way
                  </p>
                  <p className="mt-2 max-w-md text-sm text-[#98a3a1]">
                    {claimedByName} accepted your room and should appear in just
                    a moment. Feel free to start writing what’s on your mind.
                  </p>
                </>
              ) : isTimedOut ? (
                <>
                  <p className="font-display text-2xl text-[#e6b88a]">
                    Listeners are busy right now
                  </p>
                  <p className="mt-2 max-w-md text-sm text-[#98a3a1]">
                    No one has claimed your room yet—leave an anonymous message
                    or send another gentle alert to on-duty listeners.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={notifyListener}
                      disabled={notifying}
                      className="emomate-primary-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs"
                    >
                      <Bell className="h-3.5 w-3.5" />
                      {notifying ? "Alerting…" : "Notify listeners again"}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/user-home")}
                      className="sanctuary-ghost-btn rounded-full px-5 py-2.5 text-xs"
                    >
                      Back to dashboard
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-display text-2xl text-[#f2ede4]">
                    This is a safe, private space.
                  </p>
                  <p className="mt-2 max-w-md text-sm text-[#98a3a1]">
                    Take a slow breath. Start typing whenever you&apos;re ready,
                    or tap <strong className="text-[#f2ede4]">Voice</strong> /{" "}
                    <strong className="text-[#f2ede4]">Video</strong> to alert a
                    listener right away.
                  </p>
                </>
              )}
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
