const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired } = require('../middleware/auth');

function dueFilter() {
  return { OR: [{ sendAt: null }, { sendAt: { lte: new Date() } }] };
}

router.get('/', authRequired, async (req, res) => {
  const notifs = await prisma.notification.findMany({
    where: { userId: req.user.userId, AND: [dueFilter()] },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  // Sort by send time for scheduled reminders, newest first.
  notifs.sort((a, b) => new Date(b.sendAt || b.createdAt) - new Date(a.sendAt || a.createdAt));
  res.json(notifs);
});

router.get('/unread-count', authRequired, async (req, res) => {
  const count = await prisma.notification.count({
    where: { userId: req.user.userId, isRead: false, AND: [dueFilter()] },
  });
  res.json({ count });
});

router.post('/register-token', authRequired, async (req, res) => {
  const pushToken = req.body?.pushToken ? String(req.body.pushToken).trim() : null;
  await prisma.user.update({ where: { id: req.user.userId }, data: { pushToken } });
  res.json({ ok: true });
});

router.post('/read-all', authRequired, async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user.userId, AND: [dueFilter()] },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

router.post('/:id/read', authRequired, async (req, res) => {
  await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.user.userId },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

module.exports = router;
