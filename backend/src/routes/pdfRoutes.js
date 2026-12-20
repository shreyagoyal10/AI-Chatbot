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
  getDocumentWithChunks,
} = require("../services/documentService");
const { parseRequiredDocumentId } = require("../utils/requestParams");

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

    const userId = req.user.userId;

    // 1. DEDUPLICATION CHECK: Check if this user already uploaded this PDF
    const existingDoc = await findExistingDocument(userId, req.file.originalname);

    if (existingDoc) {
      // Clean up the newly uploaded temp file right away
      await fs.unlink(filePath).catch(() => { });
      filePath = null;

      // Return existing document immediately without re-embedding!
      return res.json({
        success: true,
        message: "Document already uploaded and indexed for this user.",
        filename: existingDoc.filename,
        documentId: Number(existingDoc.id),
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
      documentId: Number(saved.documentId),
      alreadyIndexed: false,
    });
  } catch (error) {
    console.error("PDF upload error:", error.message);

    res.status(500).json({
      error: "Unable to process this PDF",
    });
  } finally {
    if (filePath) {
      await fs.unlink(filePath).catch(() => { });
    }
  }
});

router.get("/", async (req, res) => {
  try {
    const userId = req.user.userId;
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

router.get("/:id/chunks", async (req, res) => {
  try {
    const documentId = parseRequiredDocumentId(req.params.id);
    const data = await getDocumentWithChunks(documentId, req.user.userId);

    if (!data) {
      return res.status(404).json({
        success: false,
        error: "Document not found for this user",
      });
    }

    res.json({
      success: true,
      document: {
        documentId: Number(data.document.id),
        filename: data.document.filename,
        userId: data.document.user_id,
        createdAt: data.document.created_at,
      },
      totalChunks: data.chunks.length,
      chunks: data.chunks.map((chunk) => ({
        id: Number(chunk.id),
        chunkIndex: chunk.chunk_index,
        content: chunk.content,
        createdAt: chunk.created_at,
      })),
    });
  } catch (error) {
    console.error("Get document chunks error:", error.message);
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    res.status(500).json({
      success: false,
      error: "Unable to fetch document chunks",
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const documentId = parseRequiredDocumentId(req.params.id);
    const userId = req.user.userId;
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
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }

    res.status(500).json({
      success: false,
      error: "Unable to delete document",
    });
  }
});

module.exports = router;