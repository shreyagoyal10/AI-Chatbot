import { useState } from "react";

function countWords(text) {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export default function ChunksPanel({
  activeDocument,
  chunks,
  loading,
  error,
}) {
  const [filter, setFilter] = useState("");

  if (!activeDocument) {
    return (
      <section className="chunks-panel">
        <div className="empty-state">
          <h3>Select a PDF to inspect its chunks</h3>
          <p>
            Click any uploaded PDF in the left sidebar to see the exact text chunks stored in PostgreSQL.
          </p>
        </div>
      </section>
    );
  }

  const normalizedFilter = filter.trim().toLowerCase();
  const visibleChunks = normalizedFilter
    ? chunks.filter(
        (chunk) =>
          chunk.content.toLowerCase().includes(normalizedFilter) ||
          `chunk ${chunk.chunkIndex}`.includes(normalizedFilter)
      )
    : chunks;

  return (
    <section className="chunks-panel">
      <div className="chunks-toolbar">
        <div className="chunks-summary">
          Showing <strong>{visibleChunks.length}</strong> of <strong>{chunks.length}</strong> chunks
        </div>
        <input
          type="text"
          className="chunks-search"
          placeholder="Filter chunk text..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {error && <div className="alert-banner error">{error}</div>}

      {loading ? (
        <div className="empty-state">
          <p>Loading PDF chunks...</p>
        </div>
      ) : visibleChunks.length === 0 ? (
        <div className="empty-state">
          <p>
            {chunks.length === 0
              ? "No chunks were extracted from this PDF."
              : `No chunks match "${filter}".`}
          </p>
        </div>
      ) : (
        <div className="chunks-grid">
          {visibleChunks.map((chunk) => (
            <article key={chunk.id} className="chunk-card">
              <div className="chunk-card-head">
                <span className="chunk-index-badge">Chunk #{chunk.chunkIndex}</span>
                <span className="chunk-word-count">{countWords(chunk.content)} words</span>
              </div>
              <p className="chunk-card-body">{chunk.content}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
