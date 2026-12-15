import { useEffect, useRef, useState } from "react";
import MessageBubble from "./MessageBubble";

export default function ChatPanel({
  activeDocument,
  hasDocuments,
  messages,
  loadingHistory,
  streaming,
  chatError,
  onSendMessage,
  onClearChat,
  onOpenSidebar,
}) {
  const [input, setInput] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || streaming) return;
    setInput("");
    onSendMessage(trimmed);
  }

  const headerTitle = activeDocument ? activeDocument.filename : "All Uploaded Documents";
  const headerSubtitle = activeDocument
    ? `documentId: ${activeDocument.documentId} · ${activeDocument.totalChunks} chunks`
    : "Searching across all your PDFs";

  return (
    <main className="chat-panel">
      <header className="chat-header">
        <div className="chat-header-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onOpenSidebar}
            aria-label="Open documents menu"
          >
            ☰ PDFs
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="chat-doc-title" title={headerTitle}>
              {headerTitle}
            </div>
            <div className="chat-doc-subtitle">{headerSubtitle}</div>
          </div>
        </div>

        <button
          type="button"
          className="secondary-btn"
          disabled={streaming || messages.length === 0}
          onClick={onClearChat}
        >
          Clear Chat
        </button>
      </header>

      <section className="chat-messages">
        {chatError && <div className="alert-banner error">{chatError}</div>}

        {loadingHistory ? (
          <div className="empty-state">
            <p>Loading conversation history...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="empty-state">
            <h3>
              {hasDocuments
                ? "Ask anything about your PDFs"
                : "Say hello or upload a PDF"}
            </h3>
            <p>
              {hasDocuments
                ? "Answers are grounded in your uploaded documents and stream live with source citations."
                : "You can say hi right here, or use '+ Upload New PDF' in the sidebar to ask questions about a document."}
            </p>
          </div>
        ) : (
          messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
        )}
        <div ref={bottomRef} />
      </section>

      <div className="chat-composer-wrap">
        <form className="chat-composer" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder={
              hasDocuments
                ? `Ask a question about ${activeDocument ? activeDocument.filename : "your PDFs"}...`
                : "Say hi, or upload a PDF to ask document questions..."
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={streaming}
          />
          <button type="submit" disabled={streaming || !input.trim()}>
            {streaming ? "Thinking..." : "Send"}
          </button>
        </form>
      </div>
    </main>
  );
}
