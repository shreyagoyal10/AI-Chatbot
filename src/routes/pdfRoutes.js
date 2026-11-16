const express = require("express");
const multer = require("multer");
const pdfParse = require("pdf-parse");
const fs = require("fs/promises");
const { chunkText } = require("../services/textChunkService");
const { generateEmbeddings } = require("../services/embeddingService");
const { saveDocument, findExistingDocument } = require("../services/documentService");

const router = express.Router();

const upload = multer({
  dest: "uploads/",
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
});

router.post("/upload", upload.single("pdf"), async (req, res) => {
  let filePath;

  try {
    if (!req.file) {
      return res.status(400).json({
        error: "Please upload a PDF file",
      });
    }

    filePath = req.file.path;

    if (req.file.mimetype !== "application/pdf") {
      return res.status(400).json({
        error: "Only PDF files are allowed",
      });
    }

    const userId = req.body.userId ? req.body.userId.trim() : "default_user";

    // 1. DEDUPLICATION CHECK: Check if this user already uploaded this PDF
    const existingDoc = await findExistingDocument(userId, req.file.originalname);

    if (existingDoc) {
      // Clean up the newly uploaded temp file right away
      await fs.unlink(filePath).catch(() => {});
      filePath = null;

      // Return existing document immediately without re-embedding!
      return res.json({
        success: true,
        message: "Document already uploaded and indexed for this user.",
        filename: existingDoc.filename,
        documentId: existingDoc.id,
        alreadyIndexed: true,
      });
    }

    // 2. Fresh upload: Extract text, chunk, and embed
    const fileBuffer = await fs.readFile(filePath);
    const pdfData = await pdfParse(fileBuffer);
    const extractedText = pdfData.text;
    const chunks = chunkText(extractedText);
    const embeddings = await generateEmbeddings(chunks);

    const saved = await saveDocument(
      req.file.originalname,
      chunks,
      embeddings,
      userId
    );

    res.json({
      success: true,
      filename: req.file.originalname,
      totalPages: pdfData.numpages,
      totalChunks: chunks.length,
      totalEmbeddings: embeddings.length,
      embeddingDimensions: embeddings[0]?.length ?? 0,
      documentId: saved.documentId,
      alreadyIndexed: false,
    });
  } catch (error) {
    console.error("PDF upload error:", error.message);

    res.status(500).json({
      error: "Unable to process this PDF",
    });
  } finally {
    if (filePath) {
      await fs.unlink(filePath).catch(() => {});
    }
  }
});

module.exports = router;