import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useLocation, useNavigate, Link } from "react-router-dom";
import {
  Bell,
  Copy,
  ExternalLink,
  LifeBuoy,
  Mic,
  Phone,
  Smartphone,
  Video,
  X,
} from "lucide-react";
import socket, { connectSocket } from "../socket/socket.jsx";
import { createPeerConnection, fetchIceServers } from "../lib/webrtc";
import {
  getAndroidChromeIntentUrl,
  isAndroid,
  isInAppBrowser,
} from "../lib/browserDetect";
import { containsCrisisLanguage } from "../lib/crisisDetection";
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
import WaitRoomSanctuary from "../components/chat/WaitRoomSanctuary";
import ReportModal from "../components/ReportModal";

const WAIT_FALLBACK_SECONDS = 60;
const STATS_POLL_INTERVAL_MS = 4000;
const WEAK_PACKET_LOSS_THRESHOLD = 0.15;
const WEAK_RTT_THRESHOLD_SECONDS = 0.5;
const WEAK_SAMPLES_BEFORE_FALLBACK = 2;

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
  const [showWebViewTip, setShowWebViewTip] = useState(() => isInAppBrowser());
  const [connectionState, setConnectionState] = useState(() =>
    socket.connected ? "connected" : "reconnecting"
  );
  const [peerTypingName, setPeerTypingName] = useState("");
  const [peerVideoPaused, setPeerVideoPaused] = useState(false);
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
  const statsTimerRef = useRef(null);
  const weakSamplesRef = useRef(0);
  const prevStatsRef = useRef(null);
  const callGenerationRef = useRef(0);
  const peerTypingTimerRef = useRef(null);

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

  const stopStatsMonitor = useCallback(() => {
    if (statsTimerRef.current) {
      clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
    weakSamplesRef.current = 0;
    prevStatsRef.current = null;
  }, []);

  const clearPeerTyping = useCallback(() => {
    if (peerTypingTimerRef.current) {
      clearTimeout(peerTypingTimerRef.current);
      peerTypingTimerRef.current = null;
    }
    setPeerTypingName("");
  }, []);

  const startStatsMonitor = useCallback(
    (peer) => {
      stopStatsMonitor();
      if (!peer || typeof peer.getStats !== "function") return;

      statsTimerRef.current = setInterval(async () => {
        if (
          isEndingRef.current ||
          peerRef.current !== peer ||
          !localStreamRef.current
        ) {
          stopStatsMonitor();
          return;
        }

        const videoTracks = localStreamRef.current.getVideoTracks();
        const hasEnabledVideo = videoTracks.some((track) => track.enabled);
        if (!hasEnabledVideo) {
          stopStatsMonitor();
          return;
        }

        try {
          const stats = await peer.getStats();
          let packetsSent = null;
          let packetsLost = null;
          let fractionLost = null;
          let rtt = 0;

          stats.forEach((report) => {
            if (report.type === "outbound-rtp" && report.kind === "video") {
              if (typeof report.packetsSent === "number") {
                packetsSent = report.packetsSent;
              }
            } else if (
              report.type === "remote-inbound-rtp" &&
              report.kind === "video"
            ) {
              if (typeof report.packetsLost === "number") {
                packetsLost = report.packetsLost;
              }
              if (typeof report.fractionLost === "number") {
                fractionLost = report.fractionLost;
              }
              if (typeof report.roundTripTime === "number") {
                rtt = Math.max(rtt, report.roundTripTime);
              }
            } else if (
              report.type === "candidate-pair" &&
              (report.state === "succeeded" || report.nominated) &&
              typeof report.currentRoundTripTime === "number"
            ) {
              rtt = Math.max(rtt, report.currentRoundTripTime);
            }
          });

          let lossRatio = 0;
          if (typeof fractionLost === "number" && fractionLost >= 0) {
            lossRatio = fractionLost;
          } else if (
            prevStatsRef.current &&
            packetsSent !== null &&
            packetsLost !== null &&
            prevStatsRef.current.packetsSent !== null &&
            prevStatsRef.current.packetsLost !== null
          ) {
            const sentDelta = packetsSent - prevStatsRef.current.packetsSent;
            const lostDelta = packetsLost - prevStatsRef.current.packetsLost;
            const totalDelta = sentDelta + lostDelta;
            if (totalDelta > 0 && lostDelta >= 0) {
              lossRatio = lostDelta / totalDelta;
            }
          }

          prevStatsRef.current = { packetsSent, packetsLost };

          const isWeak =
            lossRatio > WEAK_PACKET_LOSS_THRESHOLD ||
            rtt > WEAK_RTT_THRESHOLD_SECONDS;
          weakSamplesRef.current = isWeak ? weakSamplesRef.current + 1 : 0;

          if (weakSamplesRef.current >= WEAK_SAMPLES_BEFORE_FALLBACK) {
            videoTracks.forEach((track) => {
              track.enabled = false;
            });
            setIsCameraOff(true);
            stopStatsMonitor();
            if (socket.connected) {
              socket.emit("call-mode-change", {
                roomId,
                mode: "audio",
                reason: "weak-network",
              });
            }
            showNotice(
              "Weak network detected — paused your video to keep audio clear. You can turn it back on anytime.",
              "warning"
            );
          }
        } catch {
          // Ignore transient stats errors on older WebViews
        }
      }, STATS_POLL_INTERVAL_MS);
    },
    [roomId, showNotice, stopStatsMonitor]
  );

  const cleanupPeer = useCallback(() => {
    callGenerationRef.current += 1;
    clearDisconnectTimer();
    stopStatsMonitor();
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
    setPeerVideoPaused(false);
    setIsMuted(false);
    setIsCameraOff(false);
  }, [clearDisconnectTimer, stopStatsMonitor]);

  const endSessionAndRate = useCallback(
    ({ notifyPeer = true } = {}) => {
      if (isEndingRef.current) return;
      isEndingRef.current = true;
      if (notifyPeer && socket.connected) {
        socket.emit("end-call", { roomId });
      }
      if (getStoredToken() || inviteToken) {
        const headers = {
          ...getAuthHeaders(),
          ...(inviteToken ? { "x-invite-token": inviteToken } : {}),
        };
        api
          .post(buildApiUrl(`/rooms/${encodeURIComponent(roomId)}/end`), {}, { headers })
          .catch(() => {});
      }
      if (socket.connected) {
        socket.emit("leave-room", { roomId });
      }
      cleanupPeer();
      navigate(`/feedback?room=${encodeURIComponent(roomId)}&ended=1`, {
        replace: true,
      });
    },
    [cleanupPeer, inviteToken, navigate, roomId]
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
      const myGen = callGenerationRef.current;

      const iceServers = await fetchIceServers({ inviteToken });
      if (isEndingRef.current || myGen !== callGenerationRef.current) {
        return null;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setShowWebViewTip(true);
        throw new Error("Media devices unavailable in this browser.");
      }

      let actualVideo = video;
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video,
          audio: true,
        });
      } catch (mediaErr) {
        if (video) {
          // Automatic fallback to audio-only when camera is unavailable or denied
          stream = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: true,
          });
          actualVideo = false;
          showNotice(
            "Camera unavailable — continuing on voice only so you can still connect.",
            "warning"
          );
          if (socket.connected) {
            socket.emit("call-mode-change", {
              roomId,
              mode: "audio",
              reason: "user",
            });
          }
        } else {
          setShowWebViewTip(true);
          throw mediaErr;
        }
      }

      if (isEndingRef.current || myGen !== callGenerationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return null;
      }

      const peer = createPeerConnection(iceServers);
      peerRef.current = peer;
      localStreamRef.current = stream;
      setHasVideo(actualVideo);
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
          if (actualVideo && localStreamRef.current?.getVideoTracks().some((t) => t.enabled)) {
            startStatsMonitor(peer);
          }
          return;
        }

        if (
          peer.connectionState === "failed" ||
          peer.connectionState === "disconnected"
        ) {
          stopStatsMonitor();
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
    [
      cleanupPeer,
      clearDisconnectTimer,
      inviteToken,
      roomId,
      showNotice,
      startStatsMonitor,
      stopStatsMonitor,
    ]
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
      setConnectionState("connected");
      joinCurrentRoom();
      setStatusNotice((current) =>
        current.includes("Reconnecting") || current.includes("Connection lost")
          ? ""
          : current
      );
    };

    const handleDisconnect = () => {
      if (isEndingRef.current) return;
      clearPeerTyping();
      setConnectionState("reconnecting");
    };

    const handleReconnectAttempt = () => {
      if (isEndingRef.current) return;
      setConnectionState("reconnecting");
    };

    const handleReconnectFailed = () => {
      if (isEndingRef.current) return;
      setConnectionState("disconnected");
      showNotice(
        "Connection lost. Tap Reconnect above to rejoin the room.",
        "warning"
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
      clearPeerTyping();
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

    const handlePeerTyping = (data) => {
      if (peerTypingTimerRef.current) {
        clearTimeout(peerTypingTimerRef.current);
        peerTypingTimerRef.current = null;
      }
      if (data?.isTyping) {
        setPeerTypingName(data?.name || "Listener");
        peerTypingTimerRef.current = setTimeout(() => {
          peerTypingTimerRef.current = null;
          setPeerTypingName("");
        }, 3500);
      } else {
        setPeerTypingName("");
      }
    };

    const handleCallModeChange = (data) => {
      const sender = data?.name || "The other person";
      if (data?.mode === "audio") {
        setPeerVideoPaused(true);
        if (data?.reason === "weak-network") {
          showNotice(
            `${sender} switched to audio-only to keep the call clear.`,
            "warning"
          );
        }
      } else if (data?.mode === "video") {
        setPeerVideoPaused(false);
      }
    };

    const handleOffer = async (offer) => {
      try {
        const wantsVideo =
          typeof offer?.sdp === "string" && offer.sdp.includes("m=video");
        const peer = await createPeerWithMedia({ video: wantsVideo });
        if (!peer) return;
        await peer.setRemoteDescription(offer);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        activeSocket.emit("answer", { roomId, answer });
      } catch {
        cleanupPeer();
        setShowWebViewTip(true);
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
      clearPeerTyping();
      endSessionAndRate({ notifyPeer: false });
    };

    const handleUserLeft = (data) => {
      const wasActiveSession =
        hadPeerJoinedRef.current || Boolean(peerRef.current || localStreamRef.current);
      clearPeerTyping();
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
      setConnectionState(isAuthError ? "disconnected" : "reconnecting");
      showNotice(
        isAuthError ? msg : "Connection interrupted. Reconnecting…",
        "warning"
      );
    };

    activeSocket.on("connect", handleConnect);
    activeSocket.on("disconnect", handleDisconnect);
    activeSocket.on("room-peers", handleRoomPeers);
    activeSocket.on("room-claimed", handleRoomClaimed);
    activeSocket.on("user-joined", handleUserJoined);
    activeSocket.on("receive-message", handleReceiveMessage);
    activeSocket.on("peer-typing", handlePeerTyping);
    activeSocket.on("call-mode-change", handleCallModeChange);
    activeSocket.on("offer", handleOffer);
    activeSocket.on("answer", handleAnswer);
    activeSocket.on("ice-candidate", handleIceCandidate);
    activeSocket.on("room-full", handleRoomFull);
    activeSocket.on("room-error", handleRoomError);
    activeSocket.on("call-ended", handleCallEnded);
    activeSocket.on("user-left", handleUserLeft);
    activeSocket.on("connect_error", handleConnectError);
    activeSocket.io?.on("reconnect_attempt", handleReconnectAttempt);
    activeSocket.io?.on("reconnect_failed", handleReconnectFailed);

    return () => {
      if (!isEndingRef.current && activeSocket.connected) {
        activeSocket.emit("leave-room", { roomId });
      }
      activeSocket.off("connect", handleConnect);
      activeSocket.off("disconnect", handleDisconnect);
      activeSocket.off("room-peers", handleRoomPeers);
      activeSocket.off("room-claimed", handleRoomClaimed);
      activeSocket.off("user-joined", handleUserJoined);
      activeSocket.off("receive-message", handleReceiveMessage);
      activeSocket.off("peer-typing", handlePeerTyping);
      activeSocket.off("call-mode-change", handleCallModeChange);
      activeSocket.off("offer", handleOffer);
      activeSocket.off("answer", handleAnswer);
      activeSocket.off("ice-candidate", handleIceCandidate);
      activeSocket.off("room-full", handleRoomFull);
      activeSocket.off("room-error", handleRoomError);
      activeSocket.off("call-ended", handleCallEnded);
      activeSocket.off("user-left", handleUserLeft);
      activeSocket.off("connect_error", handleConnectError);
      activeSocket.io?.off("reconnect_attempt", handleReconnectAttempt);
      activeSocket.io?.off("reconnect_failed", handleReconnectFailed);
      clearPeerTyping();
      cleanupPeer();
    };
  }, [
    roomId,
    name,
    inviteToken,
    createPeerWithMedia,
    cleanupPeer,
    clearPeerTyping,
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

  const handleTypingChange = useCallback(
    (isTyping) => {
      if (socket.connected) {
        socket.emit("typing", { roomId, isTyping });
      }
    },
    [roomId]
  );

  const handleManualReconnect = () => {
    setConnectionState("reconnecting");
    showNotice("Reconnecting to the room…", "info");
    connectSocket({ inviteToken });
  };

  const handleCopyCurrentRoomUrl = async () => {
    const currentUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(currentUrl);
      showNotice("Room link copied — paste it into Chrome or Safari.", "success");
    } catch {
      showNotice(`Open this URL in Chrome/Safari: ${currentUrl}`, "info");
    }
  };

  const startCall = async ({ video = true } = {}) => {
    try {
      const peer = await createPeerWithMedia({ video });
      if (!peer) return;
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit("offer", { roomId, offer });
      notifyListener();
    } catch {
      cleanupPeer();
      setShowWebViewTip(true);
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
    if (socket.connected) {
      socket.emit("call-mode-change", {
        roomId,
        mode: nextOff ? "audio" : "video",
        reason: "user",
      });
    }
    if (nextOff) {
      stopStatsMonitor();
    } else if (peerRef.current) {
      startStatsMonitor(peerRef.current);
    }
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
  const androidChromeUrl = isAndroid()
    ? getAndroidChromeIntentUrl(window.location.href)
    : "";

  const statusText = inCall
    ? hasRemoteStream
      ? hasVideo
        ? "Video call connected"
        : "Voice call connected"
      : "Calling — waiting for listener"
    : connectionState === "disconnected"
    ? "Connection lost"
    : connectionState === "reconnecting"
    ? "Reconnecting to room…"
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
        connectionState={connectionState}
        inCall={inCall}
        hasVideo={hasVideo}
        isMuted={isMuted}
        isCameraOff={isCameraOff}
        notifying={notifying}
        copied={copied}
        onReconnect={handleManualReconnect}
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

      {/* Dismissible Telegram / in-app WebView browser tip */}
      {showWebViewTip && (
        <div
          role="region"
          aria-label="Browser compatibility tip"
          className="border-b border-[#7fb5a4]/30 bg-[#11191b] px-4 py-2.5"
        >
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#d7e2df] min-w-0">
              <Smartphone className="h-4 w-4 shrink-0 text-[#7fb5a4]" />
              <span>
                Having mic/camera issues? In-app browsers (like Telegram) can
                block call permissions — open in Chrome or Safari.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {androidChromeUrl && (
                <a
                  href={androidChromeUrl}
                  className="inline-flex items-center gap-1 rounded-full border border-[#7fb5a4]/45 bg-[#7fb5a4]/15 px-3 py-1 font-medium text-[#f2ede4] hover:bg-[#7fb5a4]/25 transition"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open in Chrome
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyCurrentRoomUrl}
                className="inline-flex items-center gap-1 rounded-full border border-[rgba(232,224,210,0.18)] bg-[#0e1315] px-3 py-1 text-[#f2ede4] hover:border-[#7fb5a4]/50 transition"
              >
                <Copy className="h-3 w-3 text-[#7fb5a4]" />
                Copy link
              </button>
              <button
                type="button"
                onClick={() => setShowWebViewTip(false)}
                aria-label="Dismiss browser tip"
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#98a3a1] hover:bg-white/10 hover:text-[#f2ede4]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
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
                  hasRemoteStream && hasVideo && !peerVideoPaused
                    ? "block"
                    : "hidden"
                }`}
              />
              {(!hasRemoteStream || !hasVideo || peerVideoPaused) && (
                <div className="flex flex-col items-center gap-2 text-center px-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e6b88a]/18 text-[#e6b88a]">
                    {hasVideo && !peerVideoPaused ? (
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
              {hasRemoteStream && hasVideo && !peerVideoPaused && (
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

              {!peerName && (
                <WaitRoomSanctuary
                  topic={topic || "Just vent"}
                  onUseDraft={(draft) => setMessage(draft)}
                  onCrisisDetected={() => setShowCrisisCard(true)}
                />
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

      {peerTypingName && (
        <div className="bg-[#0b0f10] px-4 pb-1.5">
          <div className="mx-auto flex max-w-4xl items-center gap-2 text-xs text-[#7fb5a4]">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7fb5a4] animate-bounce [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#7fb5a4] animate-bounce [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#7fb5a4] animate-bounce" />
            </span>
            <span>{peerTypingName} is typing…</span>
          </div>
        </div>
      )}

      <ChatInput
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onSend={handleSendMessage}
        onTypingChange={handleTypingChange}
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
