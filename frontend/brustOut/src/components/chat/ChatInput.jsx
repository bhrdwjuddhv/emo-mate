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
    <div className="border-t border-[rgba(232,224,210,0.08)] bg-[#13191b] px-4 py-3">
      <div className="mx-auto flex max-w-4xl items-center gap-2.5">
        <input
          value={text}
          onChange={handleChange}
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
