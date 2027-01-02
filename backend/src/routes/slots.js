const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');
const { getSlotAvailability, parseDate } = require('../utils/mistri');

function toMinutes(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }
function toTime(min) { const h = Math.floor(min / 60); const m = min % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }

// Public shop level slots. One slot is FREE if at least one mistri is free,
// otherwise it is FULL. Mistri details are not exposed to customers.
router.get('/', async (req, res) => {
  const { shopId, date, durationMin } = req.query;
  if (!shopId || !date) return res.status(400).json({ error: 'shopId and date required' });
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop) return res.status(404).json({ error: 'Shop not found' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return res.status(400).json({ error: 'Invalid date' });
  const dur = durationMin ? Math.max(30, parseInt(durationMin, 10) || 30) : 30;
  const { slots } = await getSlotAvailability(shop, date, prisma, dur);
  res.json(slots);
});

// Legacy owner route: toggle a single stored slot (kept for compatibility).
router.post('/toggle', authRequired, requireRole('OWNER'), async (req, res) => {
  const { slotId, isAvailable } = req.body;
  const slot = await prisma.timeSlot.findUnique({ where: { id: slotId }, include: { shop: true } });
  if (!slot || slot.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const updated = await prisma.timeSlot.update({ where: { id: slotId }, data: { isAvailable } });
  res.json(updated);
});

// Keep old holiday route working (marks shop closed on that date).
router.post('/holiday', authRequired, requireRole('OWNER'), async (req, res) => {
  const { shopId, date, isHoliday } = req.body;
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const d = parseDate(date);
  const avail = await prisma.shopAvailability.upsert({
    where: { shopId_date: { shopId, date: d } },
    update: { isHoliday },
    create: { shopId, date: d, isHoliday },
  });
  res.json(avail);
});

module.exports = router;
