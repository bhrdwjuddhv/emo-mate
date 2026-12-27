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
  Video,
  VideoOff,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

export default function ChatHeader({
  listenerName = "Support Room",
  statusText = "Waiting for listener",
  isConnected = false,
  inCall = false,
  hasVideo = true,
  isMuted = false,
  isCameraOff = false,
  notifying = false,
  copied = false,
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
    <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[#5048e5]/20 bg-[#0f1729]">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => navigate("/user-home")}
          aria-label="Back to dashboard"
          className="h-9 w-9 shrink-0 flex items-center justify-center rounded-lg border border-white/10 bg-[#020517] text-[#91c3fd] hover:bg-white/5 transition"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-semibold text-white truncate">
            {listenerName}
          </h2>
          <div className="flex items-center gap-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                inCall || isConnected ? "bg-emerald-400" : "bg-[#91c3fd]/70"
              }`}
            />
            <span className="text-white/65 truncate">{statusText}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/crisis-resources"
          target="_blank"
          rel="noopener noreferrer"
          title="Crisis helplines"
          aria-label="Crisis helplines"
          className="h-9 w-9 flex items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 transition"
        >
          <LifeBuoy className="h-4 w-4" />
        </Link>

        <button
          type="button"
          onClick={onOpenReport}
          title="Report concern"
          aria-label="Report concern"
          className="h-9 w-9 flex items-center justify-center rounded-lg border border-white/10 bg-[#020517] text-slate-300 hover:border-red-500/40 hover:text-red-300 transition"
        >
          <AlertCircle className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onCopyLink}
          title="Copy signed room link"
          className="h-9 px-3 flex items-center gap-1.5 rounded-lg border border-[#5048e5]/30 bg-[#020517] text-xs font-medium text-[#91c3fd] hover:bg-[#5048e5]/15 transition"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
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
          className="h-9 px-3 flex items-center gap-1.5 rounded-lg border border-[#5048e5]/30 bg-[#5048e5]/15 text-xs font-medium text-[#91c3fd] hover:bg-[#5048e5]/25 disabled:opacity-50 disabled:cursor-not-allowed transition"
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
              className={`h-9 w-9 flex items-center justify-center rounded-lg border transition ${
                isMuted
                  ? "border-red-500/40 bg-red-500/20 text-red-300"
                  : "border-white/15 bg-[#020517] text-white hover:bg-white/10"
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
                className={`h-9 w-9 flex items-center justify-center rounded-lg border transition ${
                  isCameraOff
                    ? "border-red-500/40 bg-red-500/20 text-red-300"
                    : "border-white/15 bg-[#020517] text-white hover:bg-white/10"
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
              className="h-9 px-3 flex items-center gap-1.5 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-500 transition"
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
              className="h-9 px-3 flex items-center gap-1.5 rounded-lg border border-[#5048e5]/40 bg-[#020517] text-xs font-medium text-[#91c3fd] hover:bg-[#5048e5]/20 transition"
            >
              <Phone className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Voice</span>
            </button>
            <button
              type="button"
              onClick={() => onStartCall({ video: true })}
              title="Start video call"
              className="emomate-primary-btn h-9 px-3 flex items-center gap-1.5 rounded-lg text-xs font-semibold"
            >
              <Video className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Start Call</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onEndSession}
          className="inline-flex h-9 items-center rounded-lg border border-white/10 bg-[#020517] px-3 text-xs font-medium text-white/75 hover:border-[#91c3fd]/40 hover:text-white transition"
        >
          <span className="sm:hidden">Rate</span>
          <span className="hidden sm:inline">End &amp; Rate</span>
        </button>
      </div>
    </header>
  );
}
