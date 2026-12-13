const express = require("express");
const multer = require("multer");
const pdfParse = require("pdf-parse");
const fs = require("fs/promises");
const { chunkText } = require("../services/textChunkService");
const { generateEmbeddings } = require("../services/embeddingService");
const {
  saveDocument,
  findExistingDocument,
  listDocuments,
  deleteDocument,
} = require("../services/documentService");
const { resolveUserId } = require("../utils/requestParams");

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

    const userId = resolveUserId(req.body.userId);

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

router.get("/", async (req, res) => {
  try {
    const userId = resolveUserId(req.query.userId);
    const documents = await listDocuments(userId);

    res.json({
      success: true,
      userId,
      totalDocuments: documents.length,
      documents: documents.map((doc) => ({
        documentId: Number(doc.id),
        filename: doc.filename,
        userId: doc.user_id,
        totalChunks: doc.chunk_count,
        createdAt: doc.created_at,
      })),
    });
  } catch (error) {
    console.error("List documents error:", error.message);

    res.status(500).json({
      success: false,
      error: "Unable to fetch documents",
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const documentId = Number(req.params.id);

    if (!Number.isInteger(documentId) || documentId <= 0) {
      return res.status(400).json({
        success: false,
        error: "Invalid documentId",
      });
    }

    const userId = resolveUserId(req.query.userId ?? req.body?.userId);
    const deleted = await deleteDocument(documentId, userId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: "Document not found for this user",
      });
    }

    res.json({
      success: true,
      message: "Document deleted successfully",
      deletedDocument: {
        documentId: Number(deleted.id),
        filename: deleted.filename,
        userId: deleted.user_id,
      },
    });
  } catch (error) {
    console.error("Delete document error:", error.message);

    res.status(500).json({
      success: false,
      error: "Unable to delete document",
    });
  }
});

module.exports = router;