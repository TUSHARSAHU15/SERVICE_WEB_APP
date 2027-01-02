const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');
const ops = require('../utils/mistriOps');
const { getSlotAvailability } = require('../utils/mistri');

async function ownedMistri(req, res) {
  const mistri = await prisma.mistri.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!mistri || mistri.shop.ownerId !== req.user.userId) {
    res.status(403).json({ error: 'Forbidden' });
    return null;
  }
  return mistri;
}

// List mistris of a shop (shop owner only)
router.get('/shop/:shopId', authRequired, requireRole('OWNER'), async (req, res) => {
  const shop = await prisma.shop.findUnique({ where: { id: req.params.shopId } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const mistris = await prisma.mistri.findMany({
    where: { shopId: shop.id, isActive: true },
    include: { holidays: { orderBy: { date: 'asc' } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json(mistris);
});

// Add mistri (shop owner)
router.post('/shop/:shopId', authRequired, requireRole('OWNER'), async (req, res) => {
  try {
    const shop = await prisma.shop.findUnique({ where: { id: req.params.shopId } });
    if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
    const mistri = await ops.createMistri(shop.id, req.body);
    res.status(201).json(mistri);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Update schedule, break, buffer, name, phone
router.put('/:id', authRequired, requireRole('OWNER'), async (req, res) => {
  if (!(await ownedMistri(req, res))) return;
  try {
    const mistri = await ops.updateMistri(req.params.id, req.body);
    res.json(mistri);
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

// Remove mistri (soft remove)
router.delete('/:id', authRequired, requireRole('OWNER'), async (req, res) => {
  if (!(await ownedMistri(req, res))) return;
  try {
    await ops.removeMistri(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Block / unblock
router.post('/:id/block', authRequired, requireRole('OWNER'), async (req, res) => {
  if (!(await ownedMistri(req, res))) return;
  try {
    const mistri = await ops.updateMistri(req.params.id, { isBlocked: !!req.body.blocked });
    res.json(mistri);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Holidays
router.post('/:id/holiday', authRequired, requireRole('OWNER'), async (req, res) => {
  if (!(await ownedMistri(req, res))) return;
  try {
    const holiday = await ops.addHoliday(req.params.id, req.body.date, req.body.reason);
    res.status(201).json(holiday);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.delete('/:id/holiday', authRequired, requireRole('OWNER'), async (req, res) => {
  if (!(await ownedMistri(req, res))) return;
  try {
    await ops.deleteHoliday(req.params.id, req.query.date);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Shop level slot preview (owner only, includes free count per slot)
router.get('/shop/:shopId/slots', authRequired, requireRole('OWNER'), async (req, res) => {
  const shop = await prisma.shop.findUnique({ where: { id: req.params.shopId } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  if (!req.query.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date))) return res.status(400).json({ error: 'Invalid date' });
  const avail = await getSlotAvailability(shop, req.query.date);
  res.json(avail.slots);
});

module.exports = router;
