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
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1e293b] border border-[#91c3fd]/25 text-xs font-semibold text-[#91c3fd]">
          {initial}
        </div>
      )}

      <div
        className={`max-w-[78%] sm:max-w-[68%] px-4 py-2.5 rounded-2xl text-sm shadow-sm ${
          isUser
            ? "bg-[#5048e5] text-white rounded-br-sm"
            : "bg-[#0f1729] border border-[#5048e5]/25 text-slate-100 rounded-bl-sm"
        }`}
      >
        {!isUser && message.sender && (
          <div className="mb-0.5 text-[11px] font-medium text-[#91c3fd]">
            {message.sender}
          </div>
        )}
        <p className="whitespace-pre-wrap wrap-break-word leading-relaxed">
          {message.text}
        </p>
        {message.time && (
          <div
            className={`mt-1 text-[10px] text-right ${
              isUser ? "text-white/70" : "text-slate-400"
            }`}
          >
            {message.time}
          </div>
        )}
      </div>

      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5048e5]/25 border border-[#5048e5]/50 text-xs font-semibold text-[#91c3fd]">
          {initial}
        </div>
      )}
    </div>
  );
}
