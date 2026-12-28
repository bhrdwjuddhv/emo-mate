import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Check,
  Copy,
  LifeBuoy,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  WifiOff,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

export default function ChatHeader({
  listenerName = "Support Room",
  statusText = "Waiting for listener",
  topic = "",
  language = "",
  isConnected = false,
  isClaimed = false,
  connectionState = "connected",
  inCall = false,
  hasVideo = true,
  isMuted = false,
  isCameraOff = false,
  notifying = false,
  copied = false,
  onReconnect,
  onStartCall,
  onEndCall,
  onEndSession,
  onToggleMute,
  onToggleCamera,
  onNotifyListener,
  onCopyLink,
  onOpenReport,
}) {
  const navigate = useNavigate();

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[rgba(232,224,210,0.08)] bg-[#13191b]">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => navigate("/user-home")}
          aria-label="Back to dashboard"
          className="h-9 w-9 shrink-0 flex items-center justify-center rounded-xl border border-[rgba(232,224,210,0.12)] bg-[#0e1315] text-[#f2ede4] hover:border-[#7fb5a4]/50 transition"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base sm:text-lg text-[#f2ede4] truncate">
              {listenerName}
            </h2>
            {topic && (
              <span className="hidden md:inline-block rounded-full border border-[#e6b88a]/35 bg-[#e6b88a]/12 px-2 py-0.5 font-mono-label text-[10px] text-[#e6b88a]">
                {topic}
              </span>
            )}
            {language && (
              <span className="hidden md:inline-block rounded-full border border-[#7fb5a4]/35 bg-[#7fb5a4]/12 px-2 py-0.5 font-mono-label text-[10px] text-[#7fb5a4]">
                {language}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                connectionState === "disconnected"
                  ? "bg-[#f28482]"
                  : connectionState === "reconnecting"
                  ? "bg-[#e6b88a] animate-pulse"
                  : inCall || isConnected
                  ? "bg-[#6ee7b7]"
                  : isClaimed
                  ? "bg-[#e6b88a] animate-pulse"
                  : "bg-[#98a3a1]"
              }`}
            />
            <span className="text-[#98a3a1] truncate">{statusText}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {connectionState !== "connected" && (
          <button
            type="button"
            onClick={onReconnect}
            title="Reconnect to chat server"
            className="h-9 px-3 flex items-center gap-1.5 rounded-xl border border-[#e6b88a]/40 bg-[#e6b88a]/12 text-xs font-medium text-[#e6b88a] hover:bg-[#e6b88a]/22 transition"
          >
            {connectionState === "reconnecting" ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span>
              {connectionState === "reconnecting" ? "Reconnecting" : "Reconnect"}
            </span>
          </button>
        )}
        <Link
          to="/crisis-resources"
          target="_blank"
          rel="noopener noreferrer"
          title="Crisis helplines"
          aria-label="Crisis helplines"
          className="h-9 w-9 flex items-center justify-center rounded-xl border border-[#f28482]/35 bg-[#f28482]/10 text-[#f28482] hover:bg-[#f28482]/20 transition"
        >
          <LifeBuoy className="h-4 w-4" />
        </Link>

        <button
          type="button"
          onClick={onOpenReport}
          title="Report concern"
          aria-label="Report concern"
          className="h-9 w-9 flex items-center justify-center rounded-xl border border-[rgba(232,224,210,0.12)] bg-[#0e1315] text-[#98a3a1] hover:border-[#f28482]/40 hover:text-[#f28482] transition"
        >
          <AlertCircle className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onCopyLink}
          title="Copy signed room link"
          className="h-9 px-3 flex items-center gap-1.5 rounded-xl border border-[rgba(232,224,210,0.12)] bg-[#0e1315] text-xs font-medium text-[#f2ede4] hover:border-[#7fb5a4]/50 transition"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#6ee7b7]" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-[#7fb5a4]" />
          )}
          <span className="hidden md:inline">
            {copied ? "Copied" : "Copy Link"}
          </span>
        </button>

        <button
          type="button"
          onClick={onNotifyListener}
          disabled={notifying}
          title="Notify listener on Telegram"
          className="h-9 px-3 flex items-center gap-1.5 rounded-xl border border-[#e6b88a]/35 bg-[#e6b88a]/12 text-xs font-medium text-[#e6b88a] hover:bg-[#e6b88a]/22 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          <Bell className="h-3.5 w-3.5" />
          <span className="hidden md:inline">
            {notifying ? "Sending…" : "Notify"}
          </span>
        </button>

        {inCall ? (
          <>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
              className={`h-9 w-9 flex items-center justify-center rounded-xl border transition ${
                isMuted
                  ? "border-[#f28482]/40 bg-[#f28482]/20 text-[#f28482]"
                  : "border-[rgba(232,224,210,0.14)] bg-[#0e1315] text-[#f2ede4]"
              }`}
            >
              {isMuted ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            {hasVideo && (
              <button
                type="button"
                onClick={onToggleCamera}
                aria-label={isCameraOff ? "Turn camera on" : "Turn camera off"}
                className={`h-9 w-9 flex items-center justify-center rounded-xl border transition ${
                  isCameraOff
                    ? "border-[#f28482]/40 bg-[#f28482]/20 text-[#f28482]"
                    : "border-[rgba(232,224,210,0.14)] bg-[#0e1315] text-[#f2ede4]"
                }`}
              >
                {isCameraOff ? (
                  <VideoOff className="h-4 w-4" />
                ) : (
                  <Video className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onEndCall}
              className="h-9 px-3 flex items-center gap-1.5 rounded-xl bg-[#f28482] text-xs font-semibold text-[#1a0d0d] hover:opacity-90 transition"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>End</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onStartCall({ video: false })}
              title="Start voice call"
              className="h-9 px-3 flex items-center gap-1.5 rounded-xl border border-[#7fb5a4]/35 bg-[#0e1315] text-xs font-medium text-[#7fb5a4] hover:bg-[#7fb5a4]/12 transition"
            >
              <Phone className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Voice</span>
            </button>
            <button
              type="button"
              onClick={() => onStartCall({ video: true })}
              title="Start video call"
              className="emomate-primary-btn h-9 px-3 flex items-center gap-1.5 rounded-xl text-xs"
            >
              <Video className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Video</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onEndSession}
          className="inline-flex h-9 items-center rounded-xl border border-[rgba(232,224,210,0.14)] bg-[#0e1315] px-3 text-xs font-medium text-[#f2ede4]/85 hover:border-[#e6b88a]/50 hover:text-[#f2ede4] transition"
        >
          <span className="sm:hidden">Rate</span>
          <span className="hidden sm:inline">End &amp; Rate</span>
        </button>
      </div>
    </header>
  );
}
