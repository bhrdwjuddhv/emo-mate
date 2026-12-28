import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";

const TYPING_IDLE_MS = 1800;

export default function ChatInput({ value, onChange, onSend, onTypingChange }) {
  const [internalText, setInternalText] = useState("");
  const isControlled = value !== undefined && typeof onChange === "function";
  const text = isControlled ? value : internalText;
  const typingTimerRef = useRef(null);
  const isTypingRef = useRef(false);

  const emitTypingStop = () => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
  };

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingChange?.(false);
      }
    };
  }, [onTypingChange]);

  const handleChange = (e) => {
    const nextVal = e.target.value;
    if (isControlled) {
      onChange(e);
    } else {
      setInternalText(nextVal);
    }

    if (onTypingChange) {
      if (!nextVal.trim()) {
        emitTypingStop();
      } else {
        if (!isTypingRef.current) {
          isTypingRef.current = true;
          onTypingChange(true);
        }
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => {
          isTypingRef.current = false;
          typingTimerRef.current = null;
          onTypingChange(false);
        }, TYPING_IDLE_MS);
      }
    }
  };

  const handleSend = () => {
    if (!text.trim()) return;
    emitTypingStop();
    onSend?.(text);
    if (!isControlled) {
      setInternalText("");
    }
  };

  return (
    <div className="border-t border-[rgba(232,224,210,0.08)] bg-[#13191b] px-4 py-3">
      <div className="mx-auto flex max-w-4xl items-center gap-2.5">
        <input
          value={text}
          onChange={handleChange}
          onBlur={emitTypingStop}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Say whatever is on your mind…"
          className="sanctuary-input flex-1 h-11 px-4 text-sm"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={!text.trim()}
          aria-label="Send message"
          className="emomate-primary-btn h-11 px-5 rounded-full flex items-center gap-1.5 text-sm"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </div>
    </div>
  );
}
