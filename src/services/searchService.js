const pool = require("./db");
const { generateEmbeddings } = require("./embeddingService");

async function searchChunks(question, limit = 3, documentId = null, userId = null) {
  const embeddings = await generateEmbeddings([question]);
  const queryEmbedding = embeddings[0];

  if (!queryEmbedding || !Array.isArray(queryEmbedding) || queryEmbedding.length === 0) {
    throw new Error("Failed to generate embedding for the question");
  }

  const vector = `[${queryEmbedding.join(",")}]`;

  // Filter by documentId (if provided) AND by userId (if provided)
  const result = await pool.query(
    `SELECT
       dc.id,
       dc.document_id,
       d.filename,
       dc.chunk_index,
       dc.content,
       dc.embedding <=> $1::vector AS distance
     FROM document_chunks dc
     JOIN documents d ON d.id = dc.document_id
     WHERE ($2::int IS NULL OR dc.document_id = $2::int)
       AND ($3::text IS NULL OR d.user_id = $3::text)
     ORDER BY dc.embedding <=> $1::vector ASC
     LIMIT $4`,
    [vector, documentId, userId, limit]
  );

  return result.rows;
}

module.exports = { searchChunks };