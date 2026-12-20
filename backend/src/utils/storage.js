const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../../uploads');

function useBlob() {
  // Vercel Blob via static token or OIDC (BLOB_STORE_ID on Vercel).
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

// Save an uploaded file. Uses Vercel Blob when a token is configured,
// otherwise writes to the local uploads/ folder for development.
async function saveFile(file, prefix = '') {
  if (!file) return null;
  const ext = path.extname(file.originalname || '') || '.jpg';
  const name = `${prefix}${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

  if (useBlob()) {
    const { put } = require('@vercel/blob');
    const blob = await put(name, file.buffer, {
      access: 'public',
      contentType: file.mimetype || 'application/octet-stream',
      addRandomSuffix: false,
    });
    return blob.url;
  }

  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
  fs.writeFileSync(path.join(uploadDir, name), file.buffer);
  return `/uploads/${name}`;
}

// Remove a file saved by saveFile. Accepts absolute URLs and /uploads paths.
async function deleteFile(url) {
  if (!url) return;
  if (/^https?:/.test(url)) {
    if (useBlob()) {
      try {
        const { del } = require('@vercel/blob');
        await del(url);
      } catch (e) {
        // ignore missing files
      }
    }
    return;
  }
  try {
    const file = path.join(uploadDir, path.basename(url));
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch (e) {
    // ignore
  }
}

module.exports = { saveFile, deleteFile };
