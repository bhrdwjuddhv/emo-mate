import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useLocation } from "react-router-dom";
import socket, { connectSocket } from "../socket/socket.jsx";
import { createPeerConnection } from "../lib/webrtc";
import { getStoredUser } from "../lib/api";

export default function Room() {
  const { roomId } = useParams();
  const searchParams = new URLSearchParams(useLocation().search);
  const queryName = searchParams.get("name")?.trim();
  const inviteToken = searchParams.get("invite")?.trim() || "";
  const name = queryName || getStoredUser() || "Anonymous";

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);

  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const cleanupPeer = useCallback(() => {
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
  }, []);

  const createPeerWithMedia = useCallback(async () => {
    cleanupPeer();
    const peer = createPeerConnection();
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

  const startCall = async () => {
    const peer = await createPeerWithMedia();
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    socket.emit("offer", { roomId, offer });
  };

  useEffect(() => {
    const activeSocket = connectSocket({ inviteToken });
    activeSocket.emit("join-room", { roomId, name });

    const handleReceiveMessage = (data) => {
      setMessages((prev) => [...prev, data]);
    };

    const handleOffer = async (offer) => {
      const peer = await createPeerWithMedia();
      await peer.setRemoteDescription(offer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      activeSocket.emit("answer", { roomId, answer });
    };

    const handleAnswer = async (answer) => {
      if (!peerRef.current) return;
      await peerRef.current.setRemoteDescription(answer);
    };

    const handleIceCandidate = async (candidate) => {
      try {
        if (!peerRef.current) return;
        await peerRef.current.addIceCandidate(candidate);
      } catch (err) {
        console.error(err);
      }
    };

    activeSocket.on("receive-message", handleReceiveMessage);
    activeSocket.on("offer", handleOffer);
    activeSocket.on("answer", handleAnswer);
    activeSocket.on("ice-candidate", handleIceCandidate);

    return () => {
      activeSocket.emit("leave-room", { roomId });
      activeSocket.off("receive-message", handleReceiveMessage);
      activeSocket.off("offer", handleOffer);
      activeSocket.off("answer", handleAnswer);
      activeSocket.off("ice-candidate", handleIceCandidate);
      cleanupPeer();
    };
  }, [roomId, name, inviteToken, createPeerWithMedia, cleanupPeer]);

  const sendMessage = () => {
    const trimmed = message.trim();
    if (!trimmed) return;
    socket.emit("send-message", { roomId, message: trimmed, name });
    setMessages((prev) => [...prev, { name, message: trimmed }]);
    setMessage("");
  };

  return (
    <div>
      <h2>Room: {roomId}</h2>

      <video ref={localVideoRef} autoPlay muted playsInline width="200" />
      <video ref={remoteVideoRef} autoPlay playsInline width="200" />

      {messages.map((m, i) => (
        <p key={i}>
          <b>{m.name}</b>: {m.message}
        </p>
      ))}

      <input value={message} onChange={(e) => setMessage(e.target.value)} />
      <button onClick={sendMessage}>Send</button>

      <br />
      <br />
      <button onClick={startCall}>Start Call</button>
    </div>
  );
}
