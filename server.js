


require("dotenv").config();

const express = require("express");
const cors = require("cors");


const app = express();
const pdfRoutes = require("./src/routes/pdfRoutes");
const { searchChunks } = require("./src/services/searchService");


app.use(cors());
app.use(express.json());
app.use("/api/pdf", pdfRoutes);
app.use("/api/search", require("./src/routes/searchRoutes"));

app.get("/", (req, res) => {
  res.json({
    message: "PDF AI Chatbot API is running",
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message, documentId, userId } = req.body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please provide a valid message",
      });
    }

    const question = message.trim();

    // 1. Retrieve top matching chunks from pgvector
    const results = await searchChunks(question, 3, documentId ? Number(documentId) : null, userId ? String(userId).trim() : null);

    if (results.length === 0) {
      return res.json({
        success: true,
        answer: "I couldn't find any relevant information in the uploaded document(s) to answer your question.",
        citations: [],
      });
    }

    // 2. Format citations with percentage confidence scores
    const citations = results.map((item) => {
      // Cosine distance ranges from 0 (identical) to 2 (opposite)
      // Cosine similarity = 1 - distance
      const similarity = Math.max(0, (1 - Number(item.distance)) * 100);

      return {
        documentId: item.document_id,
        filename: item.filename,
        chunkIndex: item.chunk_index,
        relevanceScore: `${similarity.toFixed(1)}%`,
        snippet: item.content.length > 120 
          ? item.content.slice(0, 120) + "..." 
          : item.content,
      };
    });

    // 3. Format context with source labels for the LLM prompt
    const context = results
      .map((item, index) => `[Source ${index + 1} - ${item.filename} (Chunk ${item.chunk_index})]:\n${item.content}`)
      .join("\n\n");

    // 4. Send question + context to Ollama
    const response = await fetch(
      `${process.env.OLLAMA_URL}/api/chat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.CHAT_MODEL,
          messages: [
            {
              role: "system",
              content:
                "You are an assistant answering questions strictly based on the provided PDF sources. Always base your response on the context. If the answer is not present in the context, say that you cannot find it in the uploaded PDF.",
            },
            {
              role: "user",
              content: `Context:\n${context}\n\nQuestion: ${question}`,
            },
          ],
          stream: false,
        }),
        signal: AbortSignal.timeout(120000),
      }
    );

    if (!response.ok) {
      throw new Error(`Ollama returned HTTP ${response.status}`);
    }

    const data = await response.json();

    // 5. Return the answer alongside the citations
    res.json({
      success: true,
      answer: data.message.content,
      citations,
    });
  } catch (error) {
    console.error("Chat error:", error.message);

    res.status(502).json({
      error:
        "Unable to generate a response. Check Ollama and the selected model.",
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(
    `Server running at http://localhost:${PORT}`
  );
});
