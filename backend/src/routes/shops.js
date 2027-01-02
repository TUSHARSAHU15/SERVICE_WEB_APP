const express = require('express');
const router = express.Router();
const multer = require('multer');
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');
const { ensureDefaultMistri } = require('../utils/mistri');
const { saveFile } = require('../utils/storage');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// List categories
router.get('/categories', async (req, res) => {
  const cats = await prisma.category.findMany();
  res.json(cats);
});

// Nearby shops
router.get('/', async (req, res) => {
  const { lat, lng, radius, categoryId, q } = req.query;
  const where = { isActive: true, isApproved: true, isBlocked: false };
  if (categoryId) where.categoryId = categoryId;
  if (q) where.name = { contains: q, mode: 'insensitive' };
  let shops = await prisma.shop.findMany({ where, include: { category: true, services: true } });
  if (lat && lng) {
    const la = parseFloat(lat), lo = parseFloat(lng);
    const r = radius ? parseFloat(radius) : null;
    shops = shops.map(s => ({
      ...s,
      distance: (s.latitude != null && s.longitude != null) ? haversine(la, lo, s.latitude, s.longitude) : null,
    }));
    if (r) shops = shops.filter(s => s.distance == null || s.distance <= r);
    shops = shops.sort((a,b) => (a.distance ?? 9999) - (b.distance ?? 9999));
  }
  // Hide phone
  shops = shops.map(({ phone, ...rest }) => rest);
  res.json(shops);
});

// Shop details
router.get('/:id', async (req, res) => {
  const shop = await prisma.shop.findUnique({
    where: { id: req.params.id },
    include: { category: true, services: { where: { isActive: true } }, reviews: { include: { customer: { select: { name: true } } }, take: 20, orderBy: { createdAt: 'desc' } } },
  });
  if (!shop) return res.status(404).json({ error: 'Not found' });
  const { phone, ...rest } = shop;
  res.json(rest);
});

// Create shop (owner). Only safe fields are accepted; approval and rating are set by the platform.
router.post('/', authRequired, requireRole('OWNER'), async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const address = String(b.address || '').trim();
  const phone = String(b.phone || '').trim();
  const openTime = String(b.openTime || '').trim();
  const closeTime = String(b.closeTime || '').trim();
  const categoryId = b.categoryId ? String(b.categoryId).trim() : '';
  const lat = b.latitude != null ? Number(b.latitude) : NaN;
  const lng = b.longitude != null ? Number(b.longitude) : NaN;

  if (!name) return res.status(400).json({ error: 'Shop name is required' });
  if (!categoryId) return res.status(400).json({ error: 'Category is required' });
  if (!address) return res.status(400).json({ error: 'Shop address is required' });
  if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Valid 10-digit shop phone is required' });
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(openTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(closeTime)) {
    return res.status(400).json({ error: 'Valid openTime and closeTime (HH:MM) are required' });
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'Shop GPS location (latitude and longitude) is required' });
  }

  const data = {
    ownerId: req.user.userId,
    name,
    categoryId,
    address,
    phone,
    openTime,
    closeTime,
    latitude: lat,
    longitude: lng,
  };
  const optional = ['ownerName', 'photoUrl', 'notifBookingTemplate', 'notifReminderTemplate', 'notifCompleteTemplate'];
  for (const k of optional) if (Object.prototype.hasOwnProperty.call(b, k)) data[k] = b[k];
  const shop = await prisma.shop.create({ data });
  await ensureDefaultMistri(shop);
  res.status(201).json(shop);
});

// Upload shop photo (owner)
router.post('/:id/photo', authRequired, requireRole('OWNER'), upload.single('photo'), async (req, res) => {
  try {
    const shop = await prisma.shop.findUnique({ where: { id: req.params.id } });
    if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
    if (!req.file) return res.status(400).json({ error: 'Photo file is required' });
    const photoUrl = await saveFile(req.file, 'shop-');
    const updated = await prisma.shop.update({ where: { id: shop.id }, data: { photoUrl } });
    res.json(updated);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Update shop (owner) - includes notification templates
router.put('/:id', authRequired, requireRole('OWNER'), async (req, res) => {
  const shop = await prisma.shop.findUnique({ where: { id: req.params.id } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const allowed = ['name', 'ownerName', 'categoryId', 'address', 'phone', 'latitude', 'longitude', 'openTime', 'closeTime', 'photoUrl', 'notifBookingTemplate', 'notifReminderTemplate', 'notifCompleteTemplate'];
  const data = {};
  for (const k of allowed) if (Object.prototype.hasOwnProperty.call(req.body || {}, k)) data[k] = req.body[k];
  if (data.name != null && !String(data.name).trim()) return res.status(400).json({ error: 'Shop name is required' });
  const updated = await prisma.shop.update({ where: { id: req.params.id }, data });
  res.json(updated);
});

// Owner's shops
router.get('/owner/mine', authRequired, requireRole('OWNER'), async (req, res) => {
  const shops = await prisma.shop.findMany({
    where: { ownerId: req.user.userId },
    include: { services: true, category: { select: { id: true, name: true } } },
  });
  res.json(shops);
});

// Temporarily close
router.post('/:id/close', authRequired, requireRole('OWNER'), async (req, res) => {
  const { closed } = req.body;
  const shop = await prisma.shop.findUnique({ where: { id: req.params.id } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const updated = await prisma.shop.update({ where: { id: req.params.id }, data: { temporarilyClosed: !!closed } });
  res.json(updated);
});

module.exports = router;