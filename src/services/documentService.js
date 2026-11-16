const pool = require("./db");

// Check if a user has already uploaded this file
async function findExistingDocument(userId, filename) {
  const result = await pool.query(
    `SELECT id, filename, user_id
     FROM documents
     WHERE user_id = $1 AND filename = $2
     LIMIT 1`,
    [userId, filename]
  );

  return result.rows[0] || null;
}

async function saveDocument(filename, chunks, embeddings, userId = "default_user") {
  if (chunks.length !== embeddings.length) {
    throw new Error("Chunks and embeddings count do not match");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Save document with user_id
    const documentResult = await client.query(
      `INSERT INTO documents (filename, user_id)
       VALUES ($1, $2)
       RETURNING id`,
      [filename, userId]
    );

    const documentId = documentResult.rows[0].id;

    // 2. Perform a single batch multi-row insert for all chunks
    if (chunks.length > 0) {
      const valuePlaceholders = [];
      const queryValues = [];
      let paramIndex = 1;

      for (let i = 0; i < chunks.length; i++) {
        valuePlaceholders.push(
          `($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}::vector)`
        );

        queryValues.push(
          documentId,
          i,
          chunks[i],
          JSON.stringify(embeddings[i])
        );

        paramIndex += 4;
      }

      const insertChunksQuery = `
        INSERT INTO document_chunks (document_id, chunk_index, content, embedding)
        VALUES ${valuePlaceholders.join(", ")}
      `;

      await client.query(insertChunksQuery, queryValues);
    }

    await client.query("COMMIT");

    return {
      documentId,
      savedChunks: chunks.length,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { saveDocument, findExistingDocument };