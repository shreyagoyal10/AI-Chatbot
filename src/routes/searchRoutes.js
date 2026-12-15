
const express = require("express");
const router = express.Router();

const { searchChunks } = require("../services/searchService");

router.post("/", async (req, res) => {
  try {
    const { question } = req.body;

    if (!question || typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a question"
      });
    }
    const userId = req.user.userId;

    const results = await searchChunks(question.trim(), userId);

    res.json({
      success: true,
      question: question.trim(),
      totalResults: results.length,
      results: results.map((item) => ({
        documentId: item.document_id,
        filename: item.filename,
        chunkIndex: item.chunk_index,
        content: item.content,
        cosineDistance: Number(item.distance)
      }))
    });
  } catch (error) {
    console.error("Search error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to search document chunks"
    });
  }
});

module.exports = router;
