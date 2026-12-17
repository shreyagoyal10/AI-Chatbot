require("dotenv").config();

const express = require("express");
const cors = require("cors");

const pdfRoutes = require("./src/routes/pdfRoutes");
const requireAuth = require("./src/middleware/authMiddleware");
const { createRateLimiter } = require("./src/middleware/rateLimitMiddleware");

const app = express();
app.set("trust proxy", 1);

const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
  })
);

app.use(express.json());

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  message: "Too many login or signup attempts. Please wait a few minutes.",
});

const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 60,
  message: "Too many requests. Please slow down and try again.",
});

app.use("/api/auth", authLimiter, require("./src/routes/authRoutes"));
app.use("/api/pdf", requireAuth, apiLimiter, pdfRoutes);
app.use("/api/search", requireAuth, apiLimiter, require("./src/routes/searchRoutes"));
app.use("/api/chat", requireAuth, apiLimiter, require("./src/routes/chatRoutes"));

app.get("/", (req, res) => {
  res.json({
    message: "PDF AI Chatbot API is running",
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
