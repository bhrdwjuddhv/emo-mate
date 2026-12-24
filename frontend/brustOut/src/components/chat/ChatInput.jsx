import { useState } from "react";
import { Send } from "lucide-react";

export default function ChatInput({ value, onChange, onSend }) {
  const [internalText, setInternalText] = useState("");
  const isControlled = value !== undefined && typeof onChange === "function";
  const text = isControlled ? value : internalText;

  const handleChange = (e) => {
    if (isControlled) {
      onChange(e);
    } else {
      setInternalText(e.target.value);
    }
  };

  const handleSend = () => {
    if (!text.trim()) return;
    onSend?.(text);
    if (!isControlled) {
      setInternalText("");
    }
  };

  return (
    <div className="border-t border-[#5048e5]/20 bg-[#0f1729] px-4 py-3">
      <div className="mx-auto flex max-w-4xl items-center gap-2">
        <input
          value={text}
          onChange={handleChange}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Type your message…"
          className="flex-1 h-11 px-4 rounded-xl bg-[#020517] border border-[#5048e5]/30 text-sm text-white placeholder:text-[#91c3fd]/45 focus:outline-none focus:border-[#91c3fd] focus:ring-2 focus:ring-[#5048e5]/30"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={!text.trim()}
          aria-label="Send message"
          className="emomate-primary-btn h-11 px-4 rounded-xl flex items-center gap-1.5 text-sm font-medium disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </div>
    </div>
  );
}
