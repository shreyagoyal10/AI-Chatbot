/**
 * Normalizes an optional userId value, defaulting to "default_user" when omitted or blank.
 */
function resolveUserId(rawUserId) {
  return typeof rawUserId === "string" && rawUserId.trim()
    ? rawUserId.trim()
    : "default_user";
}

/**
 * Parses a positive integer documentId when provided, or returns null when omitted.
 * Throws an Error with statusCode 400 if a non-empty value is invalid.
 */
function parseOptionalDocumentId(rawDocumentId) {
  if (rawDocumentId === undefined || rawDocumentId === null || rawDocumentId === "") {
    return null;
  }

  const documentId = Number(rawDocumentId);
  if (!Number.isInteger(documentId) || documentId <= 0) {
    const error = new Error("Invalid documentId");
    error.statusCode = 400;
    throw error;
  }

  return documentId;
}

module.exports = { resolveUserId, parseOptionalDocumentId };
