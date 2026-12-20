import { useCallback, useEffect, useState } from "react";
import {
  clearChatHistory,
  deleteDocument,
  fetchChatHistory,
  fetchCurrentUser,
  fetchDocumentChunks,
  fetchDocuments,
  getStoredToken,
  setStoredToken,
  streamChat,
  uploadPdf,
} from "./api/client";
import AuthPage from "./components/AuthPage";
import ChatPanel from "./components/ChatPanel";
import Sidebar from "./components/Sidebar";

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(() => Boolean(getStoredToken()));

  const [documents, setDocuments] = useState([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState(null);
  const [activeTab, setActiveTab] = useState("chat");
  const [chunks, setChunks] = useState([]);
  const [loadingChunks, setLoadingChunks] = useState(false);
  const [chunksError, setChunksError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [sidebarStatus, setSidebarStatus] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState("");

  const handleLogout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setDocuments([]);
    setSelectedDocumentId(null);
    setActiveTab("chat");
    setChunks([]);
    setChunksError("");
    setMessages([]);
    setSidebarStatus(null);
    setChatError("");
  }, []);

  const handleAuthError = useCallback(
    (err) => {
      if (err?.status === 401) {
        handleLogout();
        return true;
      }
      return false;
    },
    [handleLogout]
  );

  // Restore session if a JWT exists in localStorage
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    fetchCurrentUser()
      .then((data) => {
        setUser(data.user);
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => {
        setCheckingAuth(false);
      });
  }, []);

  // Load the logged-in user's PDFs
  useEffect(() => {
    if (!user) return;

    fetchDocuments()
      .then((data) => {
        const docs = data.documents || [];
        setDocuments(docs);
        setSelectedDocumentId((prev) => {
          if (prev !== null && docs.some((d) => d.documentId === prev)) {
            return prev;
          }
          return docs.length > 0 ? docs[0].documentId : null;
        });
      })
      .catch((err) => {
        if (!handleAuthError(err)) {
          setSidebarStatus({ text: err.message, isError: true });
        }
      });
  }, [user, handleAuthError]);

  // Load chat history whenever the user or selected document changes
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    setLoadingHistory(true);
    setChatError("");

    fetchChatHistory(selectedDocumentId)
      .then((data) => {
        if (!cancelled) {
          setMessages(data.messages || []);
        }
      })
      .catch((err) => {
        if (!cancelled && !handleAuthError(err)) {
          setChatError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingHistory(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, selectedDocumentId, handleAuthError]);

  // Load PDF chunks whenever a specific document is selected
  useEffect(() => {
    if (!user || selectedDocumentId === null) {
      setChunks([]);
      setChunksError("");
      return;
    }

    let cancelled = false;
    setLoadingChunks(true);
    setChunksError("");

    fetchDocumentChunks(selectedDocumentId)
      .then((data) => {
        if (!cancelled) {
          setChunks(data.chunks || []);
        }
      })
      .catch((err) => {
        if (!cancelled && !handleAuthError(err)) {
          setChunksError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingChunks(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, selectedDocumentId, handleAuthError]);

  function handleAuthSuccess({ token, user: loggedInUser }) {
    setStoredToken(token);
    setUser(loggedInUser);
  }

  async function handleUploadPdf(file) {
    setUploading(true);
    setSidebarStatus(null);

    try {
      const result = await uploadPdf(file);
      const uploadedId = Number(result.documentId);

      // Reflect uploaded PDF immediately in the UI, then sync full list from server
      setDocuments((prev) => {
        if (prev.some((d) => d.documentId === uploadedId)) {
          return prev;
        }
        return [
          {
            documentId: uploadedId,
            filename: result.filename,
            userId: user.userId,
            totalChunks: result.totalChunks ?? 0,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
      setSelectedDocumentId(uploadedId);

      const listData = await fetchDocuments();
      setDocuments(listData.documents || []);

      setSidebarStatus({
        text: result.alreadyIndexed
          ? `"${result.filename}" was already indexed.`
          : `Indexed "${result.filename}" (${result.totalChunks} chunks).`,
        isError: false,
      });
    } catch (err) {
      if (!handleAuthError(err)) {
        setSidebarStatus({ text: err.message, isError: true });
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteDocument(documentId, filename) {
    setSidebarStatus(null);
    try {
      await deleteDocument(documentId);
      const remaining = documents.filter((d) => d.documentId !== documentId);
      setDocuments(remaining);

      if (selectedDocumentId === documentId) {
        setSelectedDocumentId(remaining.length > 0 ? remaining[0].documentId : null);
      }

      setSidebarStatus({ text: `Deleted "${filename}".`, isError: false });
    } catch (err) {
      if (!handleAuthError(err)) {
        setSidebarStatus({ text: err.message, isError: true });
      }
    }
  }

  async function handleClearChat() {
    setChatError("");
    try {
      await clearChatHistory(selectedDocumentId);
      setMessages([]);
    } catch (err) {
      if (!handleAuthError(err)) {
        setChatError(err.message);
      }
    }
  }

  async function handleSendMessage(question) {
    setChatError("");
    const now = new Date().toISOString();
    const userMsgId = `user-${Date.now()}`;
    const assistantMsgId = `assistant-${Date.now() + 1}`;

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: question, createdAt: now },
      {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        citations: [],
        streaming: true,
        createdAt: now,
      },
    ]);
    setStreaming(true);

    try {
      await streamChat(
        { message: question, documentId: selectedDocumentId },
        {
          onToken: (token) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId
                  ? { ...msg, content: msg.content + token }
                  : msg
              )
            );
          },
          onDone: (citations) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId
                  ? {
                      ...msg,
                      streaming: false,
                      citations,
                      createdAt: new Date().toISOString(),
                    }
                  : msg
              )
            );
          },
          onError: (streamErr) => {
            setChatError(streamErr.message);
          },
        }
      );
    } catch (err) {
      if (!handleAuthError(err)) {
        setChatError(err.message);
        setMessages((prev) =>
          prev.filter((msg) => !(msg.id === assistantMsgId && !msg.content))
        );
      }
    } finally {
      setStreaming(false);
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId ? { ...msg, streaming: false } : msg
        )
      );
    }
  }

  if (checkingAuth) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <p className="auth-subtitle" style={{ margin: 0 }}>
            Restoring session...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  const activeDocument =
    documents.find((doc) => doc.documentId === selectedDocumentId) || null;

  return (
    <div className="workspace">
      <Sidebar
        user={user}
        documents={documents}
        selectedDocumentId={selectedDocumentId}
        onSelectDocument={setSelectedDocumentId}
        onUploadPdf={handleUploadPdf}
        onDeleteDocument={handleDeleteDocument}
        onLogout={handleLogout}
        uploading={uploading}
        statusMessage={sidebarStatus}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <ChatPanel
        activeDocument={activeDocument}
        hasDocuments={documents.length > 0}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        chunks={chunks}
        loadingChunks={loadingChunks}
        chunksError={chunksError}
        messages={messages}
        loadingHistory={loadingHistory}
        streaming={streaming}
        chatError={chatError}
        onSendMessage={handleSendMessage}
        onClearChat={handleClearChat}
        onOpenSidebar={() => setSidebarOpen(true)}
      />
    </div>
  );
}
