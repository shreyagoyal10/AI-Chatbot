


require("dotenv").config();

const express = require("express");
const cors = require("cors");


const app = express();
const pdfRoutes = require("./src/routes/pdfRoutes");
const requireAuth = require("./src/middleware/authMiddleware");



app.use(cors());
app.use(express.json());
app.use("/api/auth", require("./src/routes/authRoutes"));
app.use("/api/pdf", requireAuth, pdfRoutes);
app.use("/api/search", requireAuth, require("./src/routes/searchRoutes"));
app.use("/api/chat", requireAuth, require("./src/routes/chatRoutes"));

app.get("/", (req, res) => {
  res.json({
    message: "PDF AI Chatbot API is running",
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(
    `Server running at http://localhost:${PORT}`
  );
});
