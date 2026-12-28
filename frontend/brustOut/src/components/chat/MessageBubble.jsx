export default function MessageBubble({ message, isOwn }) {
  const isUser = isOwn !== undefined ? isOwn : message.sender === "user";
  const initial = (message.sender || (isUser ? "Y" : "L"))
    .charAt(0)
    .toUpperCase();

  return (
    <div
      className={`flex items-end gap-2.5 ${
        isUser ? "justify-end" : "justify-start"
      }`}
    >
      {!isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1c2427] border border-[#e6b88a]/30 font-mono-label text-xs text-[#e6b88a]">
          {initial}
        </div>
      )}

      <div
        className={`max-w-[78%] sm:max-w-[68%] px-4 py-2.5 rounded-2xl text-sm ${
          isUser
            ? "bg-[#7fb5a4]/22 border border-[#7fb5a4]/40 text-[#f2ede4] rounded-br-sm"
            : "bg-[#13191b] border border-[rgba(232,224,210,0.1)] text-[#f2ede4] rounded-bl-sm"
        }`}
      >
        {!isUser && message.sender && (
          <div className="mb-0.5 font-mono-label text-[10px] uppercase tracking-wider text-[#e6b88a]">
            {message.sender}
          </div>
        )}
        <p className="whitespace-pre-wrap wrap-break-word leading-relaxed">
          {message.text}
        </p>
        {message.time && (
          <div className="mt-1 font-mono-label text-[10px] text-right text-[#98a3a1]">
            {message.time}
          </div>
        )}
      </div>

      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#7fb5a4]/18 border border-[#7fb5a4]/40 font-mono-label text-xs text-[#7fb5a4]">
          {initial}
        </div>
      )}
    </div>
  );
}
