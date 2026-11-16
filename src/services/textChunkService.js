
function chunkText(text, chunkSize = 100, overlap = 20) {
  if (!text || !text.trim()) {
    return [];
  }

  if (overlap >= chunkSize) {
    throw new Error("Overlap must be smaller than chunk size");
  }

  const words = text.trim().split(/\s+/);
  const chunks = [];

  for (let i = 0; i < words.length; i += chunkSize - overlap) {
    const chunk = words.slice(i, i + chunkSize).join(" ");

    chunks.push(chunk);

    if (i + chunkSize >= words.length) {
      break;
    }
  }

  return chunks;
}

module.exports = { chunkText };
