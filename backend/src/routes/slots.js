const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

function toMinutes(t) { const [h,m] = t.split(':').map(Number); return h*60+m; }
function toTime(min) { const h = Math.floor(min/60); const m = min%60; return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`; }

async function ensureSlots(shop, date) {
  const avail = await prisma.shopAvailability.findUnique({ where: { shopId_date: { shopId: shop.id, date } } });
  if (avail && avail.isHoliday) return [];
  const open = avail?.openTime || shop.openTime || '10:00';
  const close = avail?.closeTime || shop.closeTime || '19:00';
  const existing = await prisma.timeSlot.findMany({ where: { shopId: shop.id, date }, orderBy: { startTime: 'asc' } });
  if (existing.length) return existing;
  const slots = [];
  let cur = toMinutes(open);
  const end = toMinutes(close);
  while (cur + 30 <= end) {
    slots.push({ shopId: shop.id, date, startTime: toTime(cur), endTime: toTime(cur+30), isAvailable: true, isBooked: false });
    cur += 30;
  }
  if (slots.length) await prisma.timeSlot.createMany({ data: slots });
  return prisma.timeSlot.findMany({ where: { shopId: shop.id, date }, orderBy: { startTime: 'asc' } });
}

router.get('/', async (req, res) => {
  const { shopId, date } = req.query;
  if (!shopId || !date) return res.status(400).json({ error: 'shopId and date required' });
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop) return res.status(404).json({ error: 'Shop not found' });
  const d = new Date(date);
  const slots = await ensureSlots(shop, d);
  res.json(slots);
});

router.post('/toggle', authRequired, requireRole('OWNER'), async (req, res) => {
  const { slotId, isAvailable } = req.body;
  const slot = await prisma.timeSlot.findUnique({ where: { id: slotId }, include: { shop: true } });
  if (!slot || slot.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const updated = await prisma.timeSlot.update({ where: { id: slotId }, data: { isAvailable } });
  res.json(updated);
});

router.post('/holiday', authRequired, requireRole('OWNER'), async (req, res) => {
  const { shopId, date, isHoliday } = req.body;
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const d = new Date(date);
  const avail = await prisma.shopAvailability.upsert({
    where: { shopId_date: { shopId, date: d } },
    update: { isHoliday },
    create: { shopId, date: d, isHoliday },
  });
  res.json(avail);
});

module.exports = router;