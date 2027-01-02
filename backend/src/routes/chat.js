const express = require('express');
const router = express.Router();
const multer = require('multer');
const prisma = require('../config/prisma');
const { authRequired } = require('../middleware/auth');
const { createNotification } = require('../utils/notify');
const { saveFile } = require('../utils/storage');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

function maskPhones(text) {
  if (!text) return text;
  return String(text).replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\b\d{10}\b/g, '**********');
}

// Check that the logged-in user takes part in this chat.
async function canAccessChat(user, chat) {
  if (user.role === 'CUSTOMER') return chat.customerId === user.userId;
  if (user.role === 'OWNER') {
    const shop = await prisma.shop.findUnique({ where: { id: chat.shopId }, select: { ownerId: true } });
    return !!shop && shop.ownerId === user.userId;
  }
  return false;
}

async function getRecipientId(chat, senderRole) {
  if (senderRole === 'CUSTOMER') {
    const shop = await prisma.shop.findUnique({ where: { id: chat.shopId }, select: { ownerId: true } });
    return shop ? shop.ownerId : null;
  }
  return chat.customerId;
}

// Get or create chat
router.post('/start', authRequired, async (req, res) => {
  const { shopId, bookingId } = req.body;
  let customerId;
  let chatShopId = shopId;
  if (req.user.role === 'CUSTOMER') {
    const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { id: true } });
    if (!shop) return res.status(404).json({ error: 'Shop not found' });
    customerId = req.user.userId;
  } else if (req.user.role === 'OWNER') {
    // Owner starting chat - the customer comes from the booking.
    if (!bookingId) return res.status(400).json({ error: 'bookingId required for owner' });
    const b = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { shop: { select: { id: true, ownerId: true } } },
    });
    if (!b) return res.status(404).json({ error: 'Booking not found' });
    if (!b.shop || b.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
    customerId = b.customerId;
    chatShopId = b.shop.id;
  } else {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // A booking chat is only allowed for the customer's own booking at this shop.
  if (bookingId) {
    const bk = await prisma.booking.findUnique({ where: { id: bookingId }, select: { customerId: true, shopId: true } });
    if (!bk) return res.status(404).json({ error: 'Booking not found' });
    if (bk.customerId !== customerId || bk.shopId !== chatShopId) return res.status(403).json({ error: 'Forbidden' });
  }

  // check existing (shop chat for customers, booking chat when bookingId given)
  let chat = await prisma.chat.findFirst({ where: { customerId, shopId: chatShopId, bookingId: bookingId || null } });
  if (!chat) {
    chat = await prisma.chat.create({ data: { customerId, shopId: chatShopId, bookingId: bookingId || null } });
  }
  res.json(chat);
});

// List chats for current user
router.get('/', authRequired, async (req, res) => {
  let where = {};
  if (req.user.role === 'CUSTOMER') where.customerId = req.user.userId;
  else if (req.user.role === 'OWNER') {
    const shops = await prisma.shop.findMany({ where: { ownerId: req.user.userId }, select: { id: true } });
    where.shopId = { in: shops.map(s => s.id) };
  } else {
    return res.json([]);
  }
  const chats = await prisma.chat.findMany({
    where,
    include: {
      shop: { select: { id: true, name: true, photoUrl: true } },
      customer: { select: { id: true, name: true } },
      messages: { take: 1, orderBy: { createdAt: 'desc' } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  res.json(chats);
});

// Get messages
router.get('/:chatId/messages', authRequired, async (req, res) => {
  const chat = await prisma.chat.findUnique({ where: { id: req.params.chatId } });
  if (!chat) return res.status(404).json({ error: 'Not found' });
  if (!(await canAccessChat(req.user, chat))) return res.status(403).json({ error: 'Forbidden' });
  const messages = await prisma.message.findMany({
    where: { chatId: req.params.chatId },
    include: { media: true, sender: { select: { id: true, name: true, role: true } } },
    orderBy: { createdAt: 'asc' },
  });
  // mark read
  await prisma.message.updateMany({ where: { chatId: req.params.chatId, senderId: { not: req.user.userId }, isRead: false }, data: { isRead: true } });
  res.json(messages);
});

// Send text message
router.post('/:chatId/messages', authRequired, async (req, res) => {
  const { content } = req.body;
  if (!content || !String(content).trim()) return res.status(400).json({ error: 'content required' });
  const chat = await prisma.chat.findUnique({ where: { id: req.params.chatId } });
  if (!chat) return res.status(404).json({ error: 'Not found' });
  if (!(await canAccessChat(req.user, chat))) return res.status(403).json({ error: 'Forbidden' });
  const safeContent = maskPhones(String(content).trim());
  const msg = await prisma.message.create({
    data: { chatId: chat.id, senderId: req.user.userId, type: 'TEXT', content: safeContent },
    include: { sender: { select: { id: true, name: true, role: true } } },
  });
  await prisma.chat.update({ where: { id: chat.id }, data: { updatedAt: new Date() } });
  // notify recipient
  const recipientId = await getRecipientId(chat, req.user.role);
  if (recipientId) {
    await createNotification(prisma, recipientId, { title: 'New message', body: safeContent.slice(0, 80), type: 'CHAT', data: { chatId: chat.id } });
  }
  res.status(201).json(msg);
});

// Send photo
router.post('/:chatId/photo', authRequired, upload.single('photo'), async (req, res) => {
  const chat = await prisma.chat.findUnique({ where: { id: req.params.chatId } });
  if (!chat) return res.status(404).json({ error: 'Not found' });
  if (!(await canAccessChat(req.user, chat))) return res.status(403).json({ error: 'Forbidden' });
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'photo required' });
  const url = await saveFile(file, 'chat-');
  const media = await prisma.media.create({
    data: { url, mimeType: file.mimetype, size: file.size, shopId: chat.shopId, uploaderId: req.user.userId },
  });
  const caption = maskPhones(req.body.caption);
  const msg = await prisma.message.create({
    data: { chatId: chat.id, senderId: req.user.userId, type: 'PHOTO', content: caption, mediaId: media.id },
    include: { media: true, sender: { select: { id: true, name: true, role: true } } },
  });
  await prisma.chat.update({ where: { id: chat.id }, data: { updatedAt: new Date() } });
  const recipientId = await getRecipientId(chat, req.user.role);
  if (recipientId) {
    await createNotification(prisma, recipientId, { title: 'New photo', body: 'You received a photo', type: 'CHAT', data: { chatId: chat.id } });
  }
  res.status(201).json(msg);
});

module.exports = router;
