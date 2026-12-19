const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    cb(null, 'kyc-' + Date.now() + '-' + Math.round(Math.random() * 1e6) + ext);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

const DOC_TYPES = ['PAN', 'AADHAAR', 'VOTER_ID', 'DRIVING_LICENSE', 'PASSPORT'];

function removeFile(url) {
  if (!url) return;
  const file = path.join(uploadDir, path.basename(url));
  if (fs.existsSync(file)) {
    try { fs.unlinkSync(file); } catch (e) { /* ignore */ }
  }
}

// Owners only
router.use(authRequired, requireRole('OWNER'));

// Current user's KYC
router.get('/me', async (req, res) => {
  const kyc = await prisma.kyc.findUnique({ where: { userId: req.user.userId } });
  res.json(kyc || null);
});

// Submit or resubmit KYC
router.post(
  '/submit',
  upload.fields([{ name: 'docPhoto', maxCount: 1 }, { name: 'selfie', maxCount: 1 }]),
  async (req, res) => {
    try {
      const fullName = String(req.body.fullName || '').trim();
      const address = String(req.body.address || '').trim();
      const city = String(req.body.city || '').trim();
      const docType = String(req.body.docType || 'PAN').trim().toUpperCase();
      const docNumber = String(req.body.docNumber || '').trim().toUpperCase();
      const docFile = req.files?.docPhoto?.[0];
      const selfieFile = req.files?.selfie?.[0];

      if (!DOC_TYPES.includes(docType)) {
        removeFile(docFile && '/uploads/' + docFile.filename);
        removeFile(selfieFile && '/uploads/' + selfieFile.filename);
        return res.status(400).json({ error: 'Invalid document type' });
      }
      if (!fullName || !address || !docNumber) {
        removeFile(docFile && '/uploads/' + docFile.filename);
        removeFile(selfieFile && '/uploads/' + selfieFile.filename);
        return res.status(400).json({ error: 'fullName, address and docNumber are required' });
      }

      const existing = await prisma.kyc.findUnique({ where: { userId: req.user.userId } });
      if (existing && existing.status === 'APPROVED') {
        removeFile(docFile && '/uploads/' + docFile.filename);
        removeFile(selfieFile && '/uploads/' + selfieFile.filename);
        return res.status(400).json({ error: 'KYC is already approved' });
      }

      const docPhotoUrl = docFile ? '/uploads/' + docFile.filename : existing?.docPhotoUrl;
      const selfieUrl = selfieFile ? '/uploads/' + selfieFile.filename : existing?.selfieUrl;
      if (!docPhotoUrl || !selfieUrl) {
        removeFile(docFile && '/uploads/' + docFile.filename);
        removeFile(selfieFile && '/uploads/' + selfieFile.filename);
        return res.status(400).json({ error: 'Document photo and selfie are required' });
      }

      const data = {
        fullName,
        address,
        city: city || null,
        docType,
        docNumber,
        docPhotoUrl,
        selfieUrl,
        status: 'PENDING',
        rejectionReason: null,
        reviewedAt: null,
        submittedAt: new Date(),
      };

      let kyc;
      if (existing) {
        kyc = await prisma.kyc.update({ where: { id: existing.id }, data });
        if (docFile && existing.docPhotoUrl && existing.docPhotoUrl !== docPhotoUrl) removeFile(existing.docPhotoUrl);
        if (selfieFile && existing.selfieUrl && existing.selfieUrl !== selfieUrl) removeFile(existing.selfieUrl);
      } else {
        kyc = await prisma.kyc.create({ data: { ...data, userId: req.user.userId } });
      }
      res.status(201).json(kyc);
    } catch (e) {
      const docFile = req.files?.docPhoto?.[0];
      const selfieFile = req.files?.selfie?.[0];
      removeFile(docFile && '/uploads/' + docFile.filename);
      removeFile(selfieFile && '/uploads/' + selfieFile.filename);
      res.status(400).json({ error: e.message || 'Could not submit KYC' });
    }
  }
);

module.exports = router;
