const { Pool } = require("pg");

function shouldUseSsl() {
  if (process.env.DB_SSL === "true") return true;
  if (process.env.DB_SSL === "false") return false;
  return Boolean(
    process.env.DATABASE_URL && !process.env.DATABASE_URL.includes("sslmode=disable")
  );
}

/**
 * Creates a PostgreSQL Pool from DATABASE_URL (cloud) or individual DB_* vars (local).
 */
function createPool() {
  const sslConfig = shouldUseSsl() ? { rejectUnauthorized: false } : false;
  const max = Number(process.env.DB_POOL_MAX || 10);

  if (process.env.DATABASE_URL) {
    return new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: sslConfig,
      max,
    });
  }

  return new Pool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || "ai_chatbot",
    user: process.env.DB_USER || process.env.USER,
    password: process.env.DB_PASSWORD || undefined,
    ssl: sslConfig,
    max,
  });
}

const pool = createPool();
pool.createPool = createPool;

module.exports = pool;
