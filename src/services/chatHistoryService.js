const pool = require("./db");

/**
 * Fetches recent chat messages for a user (and optional documentId) in chronological order.
 */
async function getChatHistory(userId = "default_user", documentId = null, limit = 50) {
  const result = await pool.query(
    `SELECT id, user_id, document_id, role, content, created_at
     FROM chat_messages
     WHERE user_id = $1
       AND document_id IS NOT DISTINCT FROM $2::bigint
     ORDER BY created_at DESC, id DESC
     LIMIT $3`,
    [userId, documentId, limit]
  );

  // Reverse so messages are ordered oldest -> newest for LLM prompt context and UI display.
  return result.rows.reverse();
}

/**
 * Persists a user question and assistant reply pair in a single insert.
 */
async function saveChatTurn(userId = "default_user", documentId = null, userMessage, assistantMessage) {
  await pool.query(
    `INSERT INTO chat_messages (user_id, document_id, role, content)
     VALUES ($1, $2::bigint, 'user', $3),
            ($1, $2::bigint, 'assistant', $4)`,
    [userId, documentId, userMessage, assistantMessage]
  );
}

/**
 * Deletes all stored chat messages for a user (and optional documentId).
 */
async function clearChatHistory(userId = "default_user", documentId = null) {
  const result = await pool.query(
    `DELETE FROM chat_messages
     WHERE user_id = $1
       AND document_id IS NOT DISTINCT FROM $2::bigint`,
    [userId, documentId]
  );

  return result.rowCount;
}

module.exports = {
  getChatHistory,
  saveChatTurn,
  clearChatHistory,
};
