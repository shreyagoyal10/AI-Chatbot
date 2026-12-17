const GEMINI_BATCH_LIMIT = 100;

async function generateOllamaEmbeddings(texts) {
  const response = await fetch(
    `${process.env.OLLAMA_URL || "http://localhost:11434"}/api/embed`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.EMBEDDING_MODEL || "nomic-embed-text",
        input: texts,
      }),
      signal: AbortSignal.timeout(120000),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Embedding failed: ${errorText}`);
  }

  const data = await response.json();
  return data.embeddings;
}

async function generateGeminiEmbeddings(texts) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Embedding failed: GEMINI_API_KEY is not configured");
  }

  const model = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
  const allEmbeddings = [];

  for (let i = 0; i < texts.length; i += GEMINI_BATCH_LIMIT) {
    const batch = texts.slice(i, i + GEMINI_BATCH_LIMIT);
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          requests: batch.map((text) => ({
            model: `models/${model}`,
            content: { parts: [{ text }] },
            outputDimensionality: 768,
          })),
        }),
        signal: AbortSignal.timeout(120000),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Embedding failed: ${errorText}`);
    }

    const data = await response.json();
    const vectors = (data.embeddings || []).map((item) => item.values);
    allEmbeddings.push(...vectors);
  }

  return allEmbeddings;
}

async function generateEmbeddings(texts) {
  if (!texts || texts.length === 0) {
    return [];
  }

  const provider = (process.env.AI_PROVIDER || "ollama").toLowerCase();
  if (provider === "gemini") {
    return generateGeminiEmbeddings(texts);
  }

  return generateOllamaEmbeddings(texts);
}

module.exports = { generateEmbeddings };
