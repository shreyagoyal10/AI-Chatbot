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

/**
 * Lists all documents belonging to a specific user along with their chunk counts.
 */
async function listDocuments(userId = "default_user") {
  const result = await pool.query(
    `SELECT
       d.id,
       d.filename,
       d.user_id,
       d.created_at,
       COUNT(dc.id)::int AS chunk_count
     FROM documents d
     LEFT JOIN document_chunks dc ON dc.document_id = d.id
     WHERE d.user_id = $1
     GROUP BY d.id
     ORDER BY d.created_at DESC`,
    [userId]
  );

  return result.rows;
}

/**
 * Deletes a document owned by a specific user (chunks cascade automatically).
 */
async function deleteDocument(documentId, userId = "default_user") {
  const result = await pool.query(
    `DELETE FROM documents
     WHERE id = $1 AND user_id = $2
     RETURNING id, filename, user_id`,
    [documentId, userId]
  );

  return result.rows[0] || null;
}

/**
 * Fetches a user's document and all of its stored text chunks ordered by chunk_index.
 */
async function getDocumentWithChunks(documentId, userId = "default_user") {
  const docResult = await pool.query(
    `SELECT id, filename, user_id, created_at
     FROM documents
     WHERE id = $1 AND user_id = $2
     LIMIT 1`,
    [documentId, userId]
  );

  const document = docResult.rows[0];
  if (!document) {
    return null;
  }

  const chunksResult = await pool.query(
    `SELECT id, chunk_index, content, created_at
     FROM document_chunks
     WHERE document_id = $1
     ORDER BY chunk_index ASC`,
    [documentId]
  );

  return {
    document,
    chunks: chunksResult.rows,
  };
}

module.exports = {
  saveDocument,
  findExistingDocument,
  listDocuments,
  deleteDocument,
  getDocumentWithChunks,
};