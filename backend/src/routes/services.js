const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

router.get('/shop/:shopId', async (req, res) => {
  const services = await prisma.service.findMany({ where: { shopId: req.params.shopId, isActive: true } });
  res.json(services);
});

router.post('/', authRequired, requireRole('OWNER'), async (req, res) => {
  const { shopId, name, nameHi, description, durationMin } = req.body;
  const price = Number(req.body.price);
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Service name is required' });
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Price must be 0 or more' });
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const svc = await prisma.service.create({
    data: {
      shopId, name: String(name).trim(), nameHi: nameHi || null, description: description || null, price,
      durationMin: Number(durationMin) > 0 ? Math.round(Number(durationMin)) : 30,
    },
  });
  res.status(201).json(svc);
});

router.put('/:id', authRequired, requireRole('OWNER'), async (req, res) => {
  const svc = await prisma.service.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!svc || svc.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const b = req.body || {};
  const data = {};
  if (b.name !== undefined) {
    if (!String(b.name).trim()) return res.status(400).json({ error: 'Service name is required' });
    data.name = String(b.name).trim();
  }
  if (b.nameHi !== undefined) data.nameHi = b.nameHi || null;
  if (b.description !== undefined) data.description = b.description || null;
  if (b.price !== undefined) {
    const price = Number(b.price);
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Price must be 0 or more' });
    data.price = price;
  }
  if (b.durationMin !== undefined) {
    const d = Number(b.durationMin);
    if (!Number.isFinite(d) || d <= 0) return res.status(400).json({ error: 'Duration must be more than 0' });
    data.durationMin = Math.round(d);
  }
  if (b.isActive !== undefined) data.isActive = !!b.isActive;
  const updated = await prisma.service.update({ where: { id: req.params.id }, data });
  res.json(updated);
});

router.delete('/:id', authRequired, requireRole('OWNER'), async (req, res) => {
  const svc = await prisma.service.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!svc || svc.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  await prisma.service.update({ where: { id: req.params.id }, data: { isActive: false } });
  res.json({ ok: true });
});

module.exports = router;