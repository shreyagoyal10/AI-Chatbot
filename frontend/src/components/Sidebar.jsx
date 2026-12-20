import { useRef, useState } from "react";

export default function Sidebar({
  user,
  documents,
  selectedDocumentId,
  onSelectDocument,
  onUploadPdf,
  onDeleteDocument,
  onLogout,
  uploading,
  statusMessage,
  isOpen,
  onClose,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const fileInputRef = useRef(null);

  const filteredDocs = documents.filter((doc) =>
    doc.filename.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const totalAllChunks = documents.reduce((sum, doc) => sum + (doc.totalChunks || 0), 0);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      setSearchQuery("");
      onUploadPdf(file);
    }
  }

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? "open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`sidebar ${isOpen ? "open" : ""}`}>
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <span className="brand-mark">AI</span>
            <span>DOCCHAT</span>
          </div>
        </div>

        <input
          type="text"
          className="sidebar-search"
          placeholder="Search PDFs..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          hidden
          onChange={handleFileChange}
        />

        <button
          type="button"
          className="upload-btn"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? "Uploading & Indexing..." : "+ Upload New PDF"}
        </button>

        {statusMessage?.text && (
          <div className={`sidebar-status ${statusMessage.isError ? "error" : ""}`}>
            {statusMessage.text}
          </div>
        )}

        <div className="doc-section-label">
          <span>Documents</span>
          <span>{documents.length} PDF</span>
        </div>

        <div className="doc-list">
          <button
            type="button"
            className={`doc-item ${selectedDocumentId === null ? "active" : ""}`}
            onClick={() => {
              onSelectDocument(null);
              onClose?.();
            }}
          >
            <div className="doc-info">
              <div className="doc-name">All Documents</div>
              <div className="doc-meta">{totalAllChunks} total chunks</div>
            </div>
          </button>

          {filteredDocs.map((doc) => (
            <div
              key={doc.documentId}
              className={`doc-item ${selectedDocumentId === doc.documentId ? "active" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => {
                onSelectDocument(doc.documentId);
                onClose?.();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectDocument(doc.documentId);
                  onClose?.();
                }
              }}
            >
              <div className="doc-info">
                <div className="doc-name" title={doc.filename}>
                  {doc.filename}
                </div>
                <div className="doc-meta">{doc.totalChunks} chunks</div>
              </div>
              <button
                type="button"
                className="doc-delete"
                title={`Delete ${doc.filename}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteDocument(doc.documentId, doc.filename);
                }}
              >
                ✕
              </button>
            </div>
          ))}

          {filteredDocs.length === 0 && documents.length > 0 && (
            <div className="doc-meta" style={{ padding: "10px 6px" }}>
              No PDF matches "{searchQuery}"
            </div>
          )}
        </div>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-chip-name">{user.name || user.userId}</div>
            <div className="user-chip-id">@{user.userId}</div>
          </div>
          <button type="button" className="logout-btn" onClick={onLogout}>
            Logout
          </button>
        </div>
      </aside>
    </>
  );
}
