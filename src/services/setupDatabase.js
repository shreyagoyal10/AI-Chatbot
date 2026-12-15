
require("dotenv").config();

const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "ai_chatbot",
  user: process.env.DB_USER || process.env.USER,
  password: process.env.DB_PASSWORD || undefined
});

async function setupDatabase() {
  try {
    // Check the database connection
    await pool.query("SELECT 1");
    console.log("PostgreSQL connected!");

    // Enable vector support
    await pool.query(
      "CREATE EXTENSION IF NOT EXISTS vector"
    );

    // Store uploaded PDF details
    await pool.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id BIGSERIAL PRIMARY KEY,
        filename TEXT NOT NULL,
        user_id TEXT DEFAULT 'default_user',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Ensure user_id column exists if table was created in an earlier migration
    await pool.query(`
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS user_id TEXT DEFAULT 'default_user';
    `);

    // Store text chunks and their embeddings
    await pool.query(`
      CREATE TABLE IF NOT EXISTS document_chunks (
        id BIGSERIAL PRIMARY KEY,
        document_id BIGINT NOT NULL
          REFERENCES documents(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL,
        content TEXT NOT NULL,
        embedding VECTOR(768) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (document_id, chunk_index)
      )
    `);

    // Speed up cosine similarity search on embeddings
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
      ON document_chunks
      USING hnsw (embedding vector_cosine_ops)
    `);

    // Store conversation history per user (and optionally per document)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'default_user',
        document_id BIGINT
          REFERENCES documents(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_messages_user_doc_created
      ON chat_messages (user_id, document_id, created_at DESC, id DESC)
    `);

    // Store registered users for authentication
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT UNIQUE NOT NULL,
        name TEXT,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    console.log("Database tables created successfully!");
  } catch (error) {
    console.error("Database setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

setupDatabase();
