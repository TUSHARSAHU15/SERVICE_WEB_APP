const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired } = require('../middleware/auth');

router.get('/', authRequired, async (req, res) => {
  const notifs = await prisma.notification.findMany({ where: { userId: req.user.userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  res.json(notifs);
});

router.post('/:id/read', authRequired, async (req, res) => {
  await prisma.notification.update({ where: { id: req.params.id }, data: { isRead: true } });
  res.json({ ok: true });
});

router.post('/read-all', authRequired, async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user.userId }, data: { isRead: true } });
  res.json({ ok: true });
});

module.exports = router;