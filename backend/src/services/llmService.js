const DEFAULT_GEMINI_CHAT_MODEL = "gemini-3.5-flash-lite";

function createProviderError(message, statusCode = 502) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getAiProvider() {
  return (process.env.AI_PROVIDER || "ollama").toLowerCase();
}

function buildGeminiPayload(messages) {
  const systemMessage = messages.find((m) => m.role === "system");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  return {
    ...(systemMessage
      ? { systemInstruction: { parts: [{ text: systemMessage.content }] } }
      : {}),
    contents,
  };
}

async function postJsonWithTimeout(url, body) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
  } catch (networkError) {
    throw createProviderError(networkError.message, 502);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw createProviderError(
      `AI provider returned HTTP ${response.status}: ${errText}`,
      502
    );
  }

  return response;
}

async function readLineStream(body, onLine) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    lines.forEach(onLine);
  }

  if (buffer.trim()) {
    onLine(buffer);
  }
}

/**
 * Generates a single complete chat answer using Ollama (local) or Gemini (cloud).
 */
async function generateChatAnswer(messages) {
  if (getAiProvider() === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw createProviderError("GEMINI_API_KEY is not configured", 502);
    }

    const model = process.env.GEMINI_CHAT_MODEL || DEFAULT_GEMINI_CHAT_MODEL;
    const response = await postJsonWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      buildGeminiPayload(messages)
    );
    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p.text || "").join("");
    if (!text) {
      throw createProviderError("Gemini returned an empty response", 502);
    }
    return text;
  }

  const response = await postJsonWithTimeout(
    `${process.env.OLLAMA_URL || "http://localhost:11434"}/api/chat`,
    {
      model: process.env.CHAT_MODEL || "qwen2.5:3b",
      messages,
      stream: false,
    }
  );
  const data = await response.json();
  const content = data?.message?.content;
  if (typeof content !== "string") {
    throw createProviderError("Ollama returned an empty response", 502);
  }
  return content;
}

/**
 * Streams chat tokens incrementally via onToken(token) and returns the full answer.
 */
async function streamChatAnswer(messages, onToken) {
  let fullAnswer = "";

  if (getAiProvider() === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw createProviderError("GEMINI_API_KEY is not configured", 502);
    }

    const model = process.env.GEMINI_CHAT_MODEL || DEFAULT_GEMINI_CHAT_MODEL;
    const response = await postJsonWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
      buildGeminiPayload(messages)
    );

    await readLineStream(response.body, (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) return;
      const jsonText = trimmed.slice(5).trim();
      if (!jsonText || jsonText === "[DONE]") return;

      const parsed = JSON.parse(jsonText);
      const parts = parsed?.candidates?.[0]?.content?.parts || [];
      const token = parts.map((p) => p.text || "").join("");
      if (token) {
        fullAnswer += token;
        onToken(token);
      }
    });

    return fullAnswer;
  }

  const response = await postJsonWithTimeout(
    `${process.env.OLLAMA_URL || "http://localhost:11434"}/api/chat`,
    {
      model: process.env.CHAT_MODEL || "qwen2.5:3b",
      messages,
      stream: true,
    }
  );

  await readLineStream(response.body, (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const parsed = JSON.parse(trimmed);
    const token = parsed?.message?.content;
    if (token) {
      fullAnswer += token;
      onToken(token);
    }
  });

  return fullAnswer;
}

module.exports = { generateChatAnswer, streamChatAnswer };
