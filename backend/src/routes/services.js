const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

router.get('/shop/:shopId', async (req, res) => {
  const services = await prisma.service.findMany({ where: { shopId: req.params.shopId, isActive: true } });
  res.json(services);
});

router.post('/', authRequired, requireRole('OWNER'), async (req, res) => {
  const { shopId, name, nameHi, description, price, durationMin } = req.body;
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop || shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const svc = await prisma.service.create({ data: { shopId, name, nameHi, description, price, durationMin } });
  res.status(201).json(svc);
});

router.put('/:id', authRequired, requireRole('OWNER'), async (req, res) => {
  const svc = await prisma.service.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!svc || svc.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const updated = await prisma.service.update({ where: { id: req.params.id }, data: req.body });
  res.json(updated);
});

router.delete('/:id', authRequired, requireRole('OWNER'), async (req, res) => {
  const svc = await prisma.service.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!svc || svc.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  await prisma.service.update({ where: { id: req.params.id }, data: { isActive: false } });
  res.json({ ok: true });
});

module.exports = router;