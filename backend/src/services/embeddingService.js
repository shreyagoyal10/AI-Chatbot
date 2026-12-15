
async function generateEmbeddings(texts) {
  if (!texts || texts.length === 0) {
    return [];
  }

  const response = await fetch(
    `${process.env.OLLAMA_URL || "http://localhost:11434"}/api/embed`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.EMBEDDING_MODEL || "nomic-embed-text",
        input: texts
      }),
      signal: AbortSignal.timeout(120000)
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Embedding failed: ${errorText}`);
  }

  const data = await response.json();

  return data.embeddings;
}

module.exports = { generateEmbeddings };
