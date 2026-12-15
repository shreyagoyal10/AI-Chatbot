const express = require("express");
const { searchChunks } = require("../services/searchService");
const { listDocuments } = require("../services/documentService");
const {
  getChatHistory,
  saveChatTurn,
  clearChatHistory,
} = require("../services/chatHistoryService");
const { parseOptionalDocumentId } = require("../utils/requestParams");

const router = express.Router();

const HISTORY_CONTEXT_LIMIT = 6;
const SYSTEM_PROMPT =
  "You are an assistant answering questions strictly based on the provided PDF sources and conversation history. Always base your response on the context. If the answer is not present in the context, say that you cannot find it in the uploaded PDF.";
const GREETING_SYSTEM_PROMPT =
  "You are DocChat, a friendly PDF AI assistant. Reply warmly and concisely (1-2 sentences) to the user's greeting or introduction, and let them know they can upload or select a PDF whenever they want to ask questions about a document.";

function isBasicGreetingOrIntro(text) {
  const normalized = text.trim().toLowerCase().replace(/[!.,?]+$/g, "");
  const greetingOnly =
    /^(hi|hii+|hello|hey|heyy+|good\s+(morning|afternoon|evening|night)|how\s+are\s+you|whats\s+up|what's\s+up|thanks|thank\s+you|bye|goodbye)(\s+(there|assistant|bot|ai))?$/.test(
      normalized
    );
  const introWithGreeting =
    /^(hi|hello|hey|good\s+(morning|afternoon|evening))[\s,]+(i\s+am|i'm|my\s+name\s+is|this\s+is)\b/.test(
      normalized
    ) && !text.includes("?");
  const pureIntro = /^(i\s+am|i'm|my\s+name\s+is)\s+[a-z\s]{2,30}$/.test(normalized);
  return greetingOnly || introWithGreeting || pureIntro;
}

function formatCitations(results) {
  return results.map((item) => {
    const similarity = Math.max(0, (1 - Number(item.distance)) * 100);
    return {
      documentId: item.document_id,
      filename: item.filename,
      chunkIndex: item.chunk_index,
      relevanceScore: `${similarity.toFixed(1)}%`,
      snippet:
        item.content.length > 120
          ? item.content.slice(0, 120) + "..."
          : item.content,
    };
  });
}

async function fetchOllamaChat(messages, stream = false) {
  let response;
  try {
    response = await fetch(`${process.env.OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.CHAT_MODEL,
        messages,
        stream,
      }),
      signal: AbortSignal.timeout(120000),
    });
  } catch (networkError) {
    const error = new Error(networkError.message);
    error.statusCode = 502;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(`Ollama returned HTTP ${response.status}`);
    error.statusCode = 502;
    throw error;
  }

  return response;
}

async function prepareChatContext(body, userId) {
  const { message, documentId } = body || {};

  if (!message || typeof message !== "string" || !message.trim()) {
    const error = new Error("Please provide a valid message");
    error.statusCode = 400;
    throw error;
  }

  const question = message.trim();
  const parsedDocumentId = parseOptionalDocumentId(documentId);
  const historyUserId = userId;
  const searchUserId = userId;

  // 1. Load recent conversation history first so short follow-ups & greetings keep context
  const recentHistory = await getChatHistory(
    historyUserId,
    parsedDocumentId,
    HISTORY_CONTEXT_LIMIT
  );
  const historyMessages = recentHistory.map((item) => ({
    role: item.role,
    content: item.content,
  }));

  // Allow basic greetings / introductions even before a PDF is uploaded
  if (isBasicGreetingOrIntro(question)) {
    return {
      empty: false,
      question,
      parsedDocumentId,
      historyUserId,
      citations: [],
      messages: [
        { role: "system", content: GREETING_SYSTEM_PROMPT },
        ...historyMessages,
        { role: "user", content: question },
      ],
    };
  }

  // Ensure the user has uploaded at least one PDF before running document search
  const userDocs = await listDocuments(historyUserId);
  if (userDocs.length === 0) {
    return {
      empty: true,
      emptyMessage:
        "Please upload a PDF first so I can search your document and answer your question.",
    };
  }

  const lastUserMessage = [...recentHistory]
    .reverse()
    .find((item) => item.role === "user");
  const isShortFollowUp = question.split(/\s+/).length <= 8;
  const retrievalQuery =
    isShortFollowUp && lastUserMessage
      ? `${lastUserMessage.content}\n${question}`
      : question;

  // 2. Retrieve top matching chunks from pgvector
  let results;
  try {
    results = await searchChunks(
      retrievalQuery,
      3,
      parsedDocumentId,
      searchUserId
    );
  } catch (searchError) {
    if (searchError.message?.startsWith("Embedding failed") || searchError.cause) {
      searchError.statusCode = 502;
    }
    throw searchError;
  }

  if (results.length === 0) {
    return {
      empty: true,
      emptyMessage:
        "I couldn't find any relevant information in the uploaded document(s) to answer your question.",
    };
  }

  // 3. Build grounded messages array for Ollama
  const citations = formatCitations(results);
  const context = results
    .map(
      (item, index) =>
        `[Source ${index + 1} - ${item.filename} (Chunk ${item.chunk_index})]:\n${item.content}`
    )
    .join("\n\n");

  return {
    empty: false,
    question,
    parsedDocumentId,
    historyUserId,
    citations,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      ...historyMessages,
      {
        role: "user",
        content: `Context:\n${context}\n\nQuestion: ${question}`,
      },
    ],
  };
}

function sendChatError(res, error) {
  console.error("Chat error:", error.message);

  if (error.statusCode === 400) {
    return res.status(400).json({ error: error.message });
  }
  if (error.statusCode === 502) {
    return res.status(502).json({
      error: "Unable to generate a response. Check Ollama and the selected model.",
    });
  }

  return res.status(500).json({
    error: "Failed to process chat request",
  });
}

router.post("/", async (req, res) => {
  try {
    const ctx = await prepareChatContext(req.body, req.user.userId);

    if (ctx.empty) {
      return res.json({
        success: true,
        answer: ctx.emptyMessage,
        citations: [],
      });
    }

    const response = await fetchOllamaChat(ctx.messages, false);
    const data = await response.json();
    const answer = data?.message?.content;
    if (typeof answer !== "string") {
      const error = new Error("Ollama returned an empty response");
      error.statusCode = 502;
      throw error;
    }

    await saveChatTurn(ctx.historyUserId, ctx.parsedDocumentId, ctx.question, answer);

    res.json({
      success: true,
      answer,
      citations: ctx.citations,
    });
  } catch (error) {
    sendChatError(res, error);
  }
});

router.post("/stream", async (req, res) => {
  try {
    const ctx = await prepareChatContext(req.body, req.user.userId);

    if (ctx.empty) {
      return res.json({
        success: true,
        answer: ctx.emptyMessage,
        citations: [],
      });
    }

    const ollamaResponse = await fetchOllamaChat(ctx.messages, true);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const reader = ollamaResponse.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullAnswer = "";

    const handleLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const parsed = JSON.parse(trimmed);
      const token = parsed?.message?.content;
      if (token) {
        fullAnswer += token;
        res.write(`data: ${JSON.stringify({ token })}\n\n`);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      lines.forEach(handleLine);
    }

    if (buffer.trim()) {
      handleLine(buffer);
    }

    if (fullAnswer) {
      await saveChatTurn(
        ctx.historyUserId,
        ctx.parsedDocumentId,
        ctx.question,
        fullAnswer
      );
    }

    res.write(`data: ${JSON.stringify({ done: true, citations: ctx.citations })}\n\n`);
    res.end();
  } catch (error) {
    if (res.headersSent) {
      console.error("Stream chat error:", error.message);
      res.write(`data: ${JSON.stringify({ error: "Stream interrupted" })}\n\n`);
      return res.end();
    }
    sendChatError(res, error);
  }
});

router.get("/history", async (req, res) => {
  try {
    const userId = req.user.userId;
    const documentId = parseOptionalDocumentId(req.query.documentId);
    const messages = await getChatHistory(userId, documentId);

    res.json({
      success: true,
      userId,
      documentId,
      totalMessages: messages.length,
      messages: messages.map((msg) => ({
        id: Number(msg.id),
        role: msg.role,
        content: msg.content,
        documentId: msg.document_id ? Number(msg.document_id) : null,
        createdAt: msg.created_at,
      })),
    });
  } catch (error) {
    console.error("Get chat history error:", error.message);
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    res.status(500).json({
      success: false,
      error: "Unable to fetch chat history",
    });
  }
});

router.delete("/history", async (req, res) => {
  try {
    const userId = req.user.userId;
    const documentId = parseOptionalDocumentId(
      req.query.documentId ?? req.body?.documentId
    );
    const deletedCount = await clearChatHistory(userId, documentId);

    res.json({
      success: true,
      message: "Chat history cleared",
      userId,
      documentId,
      deletedCount,
    });
  } catch (error) {
    console.error("Clear chat history error:", error.message);
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    res.status(500).json({
      success: false,
      error: "Unable to clear chat history",
    });
  }
});

module.exports = router;