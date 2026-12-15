import { useState } from "react";

function formatTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function MessageBubble({ message }) {
  const [showCitations, setShowCitations] = useState(false);
  const isUser = message.role === "user";
  const citations = message.citations || [];

  return (
    <div className={`message-row ${isUser ? "user" : "assistant"}`}>
      <div className={`message-bubble ${isUser ? "user" : "assistant"}`}>
        <div className="message-text">
          {message.content}
          {message.streaming && <span className="typing-dot" aria-label="typing" />}
        </div>

        {!isUser && citations.length > 0 && (
          <div>
            <button
              type="button"
              className="citations-toggle"
              onClick={() => setShowCitations((prev) => !prev)}
            >
              {showCitations ? "Hide" : "Show"} {citations.length} source citation
              {citations.length > 1 ? "s" : ""}
            </button>

            {showCitations && (
              <div className="citations-list">
                {citations.map((c, idx) => (
                  <div key={`${c.documentId}-${c.chunkIndex}-${idx}`} className="citation-card">
                    <div className="citation-top">
                      <span className="citation-source" title={c.filename}>
                        {c.filename} · Chunk {c.chunkIndex}
                      </span>
                      <span className="citation-badge">{c.relevanceScore} match</span>
                    </div>
                    <p className="citation-snippet">{c.snippet}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {message.createdAt && <div className="message-meta">{formatTime(message.createdAt)}</div>}
      </div>
    </div>
  );
}
