import { useState } from "react";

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
    <div className="p-4 border-t border-gray-700 bg-[#020517]">
      <div className="flex gap-2">
        <input
          value={text}
          onChange={handleChange}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Type your message..."
          className="flex-1 px-4 py-2 rounded-lg bg-[#1f2933] text-white outline-none"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={!text.trim()}
          className="px-4 py-2 rounded-lg bg-primary text-white disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Send
        </button>
      </div>
    </div>
  );
}
