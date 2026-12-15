const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("./db");

function getJwtSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured in .env");
  }
  return process.env.JWT_SECRET;
}

function createHttpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function formatUser(row) {
  return {
    id: Number(row.id),
    userId: row.user_id,
    name: row.name,
    createdAt: row.created_at,
  };
}

function signToken(row) {
  return jwt.sign(
    {
      id: Number(row.id),
      userId: row.user_id,
      name: row.name,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

async function registerUser({ userId, name, password }) {
  if (typeof userId !== "string" || userId.trim().length < 3) {
    throw createHttpError("userId must be at least 3 characters", 400);
  }
  if (typeof password !== "string" || password.length < 6) {
    throw createHttpError("Password must be at least 6 characters", 400);
  }

  const trimmedUserId = userId.trim();
  const trimmedName =
    typeof name === "string" && name.trim() ? name.trim() : trimmedUserId;
  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const result = await pool.query(
      `INSERT INTO users (user_id, name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, user_id, name, created_at`,
      [trimmedUserId, trimmedName, passwordHash]
    );

    const row = result.rows[0];
    return {
      user: formatUser(row),
      token: signToken(row),
    };
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError("userId already exists", 409);
    }
    throw error;
  }
}

async function loginUser({ userId, password }) {
  if (
    typeof userId !== "string" ||
    !userId.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    throw createHttpError("Please provide userId and password", 400);
  }

  const result = await pool.query(
    `SELECT id, user_id, name, password_hash, created_at
     FROM users
     WHERE user_id = $1
     LIMIT 1`,
    [userId.trim()]
  );

  const row = result.rows[0];
  if (!row) {
    throw createHttpError("Invalid userId or password", 401);
  }

  const isValid = await bcrypt.compare(password, row.password_hash);
  if (!isValid) {
    throw createHttpError("Invalid userId or password", 401);
  }

  return {
    user: formatUser(row),
    token: signToken(row),
  };
}

async function getUserProfile(userId) {
  const result = await pool.query(
    `SELECT id, user_id, name, created_at
     FROM users
     WHERE user_id = $1
     LIMIT 1`,
    [userId]
  );

  return result.rows[0] ? formatUser(result.rows[0]) : null;
}

module.exports = {
  registerUser,
  loginUser,
  getUserProfile,
};