const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const TOKEN_STORAGE_KEY = "docchat_token";

function buildApiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(buildApiUrl(path), {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error || data.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return data;
}

export function registerUser({ userId, name, password }) {
  return apiRequest("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ userId, name, password }),
  });
}

export function loginUser({ userId, password }) {
  return apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ userId, password }),
  });
}

export function fetchCurrentUser() {
  return apiRequest("/api/auth/me");
}

export function fetchDocuments() {
  return apiRequest("/api/pdf");
}

export function uploadPdf(file) {
  const formData = new FormData();
  formData.append("pdf", file);

  return apiRequest("/api/pdf/upload", {
    method: "POST",
    body: formData,
  });
}

export function deleteDocument(documentId) {
  return apiRequest(`/api/pdf/${documentId}`, {
    method: "DELETE",
  });
}

function buildDocumentQuery(documentId) {
  return documentId !== null && documentId !== undefined
    ? `?documentId=${encodeURIComponent(documentId)}`
    : "";
}

export function fetchChatHistory(documentId = null) {
  return apiRequest(`/api/chat/history${buildDocumentQuery(documentId)}`);
}

export function clearChatHistory(documentId = null) {
  return apiRequest(`/api/chat/history${buildDocumentQuery(documentId)}`, {
    method: "DELETE",
  });
}

/**
 * Streams tokens from POST /api/chat/stream (SSE) and handles JSON fallback when no chunks match.
 */
export async function streamChat(
  { message, documentId = null },
  { onToken, onDone, onError }
) {
  const token = getStoredToken();
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(buildApiUrl("/api/chat/stream"), {
    method: "POST",
    headers,
    body: JSON.stringify({
      message,
      ...(documentId !== null && documentId !== undefined ? { documentId } : {}),
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const error = new Error(errData.error || `Chat failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  const contentType = response.headers.get("content-type") || "";

  // Backend returns plain JSON when no relevant PDF chunks match the question.
  if (contentType.includes("application/json")) {
    const data = await response.json();
    if (data.answer) {
      onToken?.(data.answer);
    }
    onDone?.(data.citations || []);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processEventBlock = (block) => {
    const lines = block.split("\n");
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const jsonText = line.slice(5).trim();
      if (!jsonText) continue;

      const payload = JSON.parse(jsonText);
      if (payload.error) {
        onError?.(new Error(payload.error));
      } else if (payload.token) {
        onToken?.(payload.token);
      } else if (payload.done) {
        onDone?.(payload.citations || []);
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";
    events.forEach(processEventBlock);
  }

  if (buffer.trim()) {
    processEventBlock(buffer);
  }
}
