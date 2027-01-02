const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');
const bcrypt = require('bcryptjs');
const mistriOps = require('../utils/mistriOps');
const smsUtils = require('../utils/sms');
const { sendExpoPush } = require('../utils/notify');
const { ensureDefaultMistri, getSlotAvailability } = require('../utils/mistri');

// All admin routes require ADMIN
router.use(authRequired, requireRole('ADMIN'));

// Dashboard
router.get('/dashboard', async (req, res) => {
  const today = new Date(); today.setHours(0,0,0,0);
  const [shops, customers, owners, bookings, commissions, payments, pendingShops, blockedShops, blockedUsers, pendingBookings, confirmedBookings, completedBookings, todayBookings, ratingAgg, mistris, blockedMistris] = await Promise.all([
    prisma.shop.count(),
    prisma.user.count({ where: { role: 'CUSTOMER' } }),
    prisma.user.count({ where: { role: 'OWNER' } }),
    prisma.booking.count(),
    prisma.commission.aggregate({ _sum: { amount: true } }),
    prisma.payment.aggregate({ _sum: { amount: true } }),
    prisma.shop.count({ where: { isApproved: false, isBlocked: false } }),
    prisma.shop.count({ where: { isBlocked: true } }),
    prisma.user.count({ where: { isBlocked: true } }),
    prisma.booking.count({ where: { status: 'PENDING' } }),
    prisma.booking.count({ where: { status: 'CONFIRMED' } }),
    prisma.booking.count({ where: { status: 'COMPLETED' } }),
    prisma.booking.count({ where: { createdAt: { gte: today } } }),
    prisma.shop.aggregate({ _avg: { rating: true } }),
    prisma.mistri.count({ where: { isActive: true } }),
    prisma.mistri.count({ where: { isActive: true, isBlocked: true } }),
  ]);
  res.json({
    totalShops: shops,
    totalCustomers: customers,
    totalOwners: owners,
    totalBookings: bookings,
    totalCommission: commissions._sum.amount || 0,
    totalRevenue: payments._sum.amount || 0,
    pendingShops,
    blockedShops,
    blockedUsers,
    pendingBookings,
    confirmedBookings,
    completedBookings,
    todayBookings,
    avgRating: ratingAgg._avg.rating || 0,
    totalMistris: mistris,
    blockedMistris,
  });
});

// Shops
router.get('/shops', async (req, res) => {
  const shops = await prisma.shop.findMany({
    include: {
      owner: { select: { name: true, phone: true } },
      category: true,
      mistris: { select: { id: true, name: true, isActive: true, isBlocked: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(shops);
});

// Admin: add a shop for an owner account
router.post('/shops', async (req, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const ownerId = String(b.ownerId || '').trim();
    if (!name) return res.status(400).json({ error: 'Shop name is required' });
    if (!ownerId) return res.status(400).json({ error: 'Owner is required' });
    const owner = await prisma.user.findUnique({ where: { id: ownerId } });
    if (!owner || owner.role !== 'OWNER') return res.status(400).json({ error: 'Owner not found' });
    const shop = await prisma.shop.create({
      data: {
        ownerId,
        name,
        ownerName: b.ownerName || owner.name || null,
        categoryId: b.categoryId || null,
        address: b.address || null,
        phone: b.phone || owner.phone || null,
        latitude: b.latitude != null && b.latitude !== '' ? Number(b.latitude) : null,
        longitude: b.longitude != null && b.longitude !== '' ? Number(b.longitude) : null,
        openTime: b.openTime || '10:00',
        closeTime: b.closeTime || '19:00',
        isApproved: true,
        isActive: true,
      },
    });
    await ensureDefaultMistri(shop);
    res.status(201).json(shop);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Admin: update shop details and notification templates
router.put('/shops/:id', async (req, res) => {
  try {
    const allowed = ['name', 'ownerName', 'categoryId', 'address', 'phone', 'latitude', 'longitude', 'openTime', 'closeTime', 'notifBookingTemplate', 'notifReminderTemplate', 'notifCompleteTemplate', 'isActive', 'isApproved', 'isBlocked', 'temporarilyClosed', 'planActive', 'smsMonthlyLimit'];
    const data = {};
    for (const k of allowed) if (Object.prototype.hasOwnProperty.call(req.body || {}, k)) data[k] = req.body[k];
    if (data.name != null && !String(data.name).trim()) return res.status(400).json({ error: 'Shop name is required' });
    const shop = await prisma.shop.update({ where: { id: req.params.id }, data });
    res.json(shop);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Admin: remove a shop with its bookings, chats, reviews, services and mistris
router.delete('/shops/:id', async (req, res) => {
  try {
    const shop = await prisma.shop.findUnique({ where: { id: req.params.id } });
    if (!shop) return res.status(404).json({ error: 'Shop not found' });
    await prisma.$transaction(async (tx) => {
      const chats = await tx.chat.findMany({ where: { shopId: shop.id }, select: { id: true } });
      const chatIds = chats.map((c) => c.id);
      if (chatIds.length) {
        await tx.message.deleteMany({ where: { chatId: { in: chatIds } } });
        await tx.chat.deleteMany({ where: { id: { in: chatIds } } });
      }
      await tx.booking.deleteMany({ where: { shopId: shop.id } });
      await tx.review.deleteMany({ where: { shopId: shop.id } });
      await tx.shop.delete({ where: { id: shop.id } });
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
router.post('/shops/:id/approve', async (req, res) => {
  const shop = await prisma.shop.update({ where: { id: req.params.id }, data: { isApproved: true } });
  res.json(shop);
});
router.post('/shops/:id/reject', async (req, res) => {
  const shop = await prisma.shop.update({ where: { id: req.params.id }, data: { isApproved: false, isBlocked: true } });
  res.json(shop);
});
router.post('/shops/:id/block', async (req, res) => {
  const { blocked } = req.body;
  const shop = await prisma.shop.update({ where: { id: req.params.id }, data: { isBlocked: !!blocked } });
  res.json(shop);
});

// Users
router.get('/users', async (req, res) => {
  const { role } = req.query;
  const where = role ? { role } : {};
  const users = await prisma.user.findMany({ where, select: { id: true, phone: true, name: true, email: true, role: true, isBlocked: true, createdAt: true } });
  res.json(users);
});
router.post('/users/:id/block', async (req, res) => {
  const { blocked } = req.body;
  const user = await prisma.user.update({ where: { id: req.params.id }, data: { isBlocked: !!blocked } });
  res.json(user);
});

// Commissions report
router.get('/commissions', async (req, res) => {
  const records = await prisma.commission.findMany({ include: { booking: { include: { shop: true } } }, orderBy: { createdAt: 'desc' } });
  const total = records.reduce((s,r) => s + r.amount, 0);
  res.json({ total, records });
});

// Bookings list
router.get('/bookings', async (req, res) => {
  const bookings = await prisma.booking.findMany({
    include: {
      customer: { select: { name: true, phone: true } },
      shop: { select: { id: true, name: true } },
      mistri: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  res.json(bookings);
});

// ---------- Mistris (admin full control) ----------
router.get('/mistris', async (req, res) => {
  const where = req.query.shopId ? { shopId: req.query.shopId } : {};
  const mistris = await prisma.mistri.findMany({
    where,
    include: {
      shop: { select: { id: true, name: true, address: true, owner: { select: { name: true, phone: true } } } },
      holidays: { orderBy: { date: 'asc' } },
      _count: { select: { bookings: true } },
    },
    orderBy: [{ shopId: 'asc' }, { createdAt: 'asc' }],
  });
  res.json(mistris);
});

router.post('/shops/:shopId/mistris', async (req, res) => {
  try {
    const mistri = await mistriOps.createMistri(req.params.shopId, req.body);
    res.status(201).json(mistri);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.put('/mistris/:id', async (req, res) => {
  try {
    const mistri = await mistriOps.updateMistri(req.params.id, req.body);
    res.json(mistri);
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

router.delete('/mistris/:id', async (req, res) => {
  try {
    await mistriOps.removeMistri(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

router.post('/mistris/:id/block', async (req, res) => {
  try {
    const mistri = await mistriOps.updateMistri(req.params.id, { isBlocked: !!req.body.blocked });
    res.json(mistri);
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

router.post('/mistris/:id/holiday', async (req, res) => {
  try {
    const holiday = await mistriOps.addHoliday(req.params.id, req.body.date, req.body.reason);
    res.status(201).json(holiday);
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

router.delete('/mistris/:id/holiday', async (req, res) => {
  try {
    await mistriOps.deleteHoliday(req.params.id, req.query.date);
    res.json({ ok: true });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

// Preview shop level slots for a date (free count per time)
router.get('/shops/:shopId/slots', async (req, res) => {
  try {
    const shop = await prisma.shop.findUnique({ where: { id: req.params.shopId } });
    if (!shop) return res.status(404).json({ error: 'Shop not found' });
    if (!req.query.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date))) return res.status(400).json({ error: 'Invalid date' });
    const avail = await getSlotAvailability(shop, req.query.date);
    res.json(avail.slots);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Coupons
router.get('/coupons', async (req, res) => {
  const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
  res.json(coupons);
});
router.post('/coupons', async (req, res) => {
  const { code, type, value, minAmount, maxDiscount, validFrom, validTo, usageLimit } = req.body;
  const coupon = await prisma.coupon.create({
    data: { code, type, value, minAmount, maxDiscount, validFrom: new Date(validFrom), validTo: new Date(validTo), usageLimit },
  });
  res.status(201).json(coupon);
});
router.put('/coupons/:id', async (req, res) => {
  const coupon = await prisma.coupon.update({ where: { id: req.params.id }, data: req.body });
  res.json(coupon);
});
router.delete('/coupons/:id', async (req, res) => {
  await prisma.coupon.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

// Financial reports
router.get('/reports/revenue', async (req, res) => {
  const { period } = req.query; // daily/weekly/monthly
  const bookings = await prisma.booking.findMany({ where: { status: { in: ['CONFIRMED','COMPLETED'] } }, include: { payment: true } });
  const map = {};
  bookings.forEach(b => {
    const d = new Date(b.createdAt);
    let key;
    if (period === 'weekly') {
      const week = Math.ceil(d.getDate()/7);
      key = `${d.getFullYear()}-W${week}`;
    } else if (period === 'monthly') {
      key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    } else {
      key = d.toISOString().slice(0,10);
    }
    const amt = b.payment?.amount || b.totalAmount;
    map[key] = (map[key] || 0) + amt;
  });
  res.json(map);
});

// KYC requests (service providers)
router.get('/kyc', async (req, res) => {
  const list = await prisma.kyc.findMany({
    include: { user: { select: { id: true, name: true, phone: true, role: true, isBlocked: true } } },
    orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }],
    take: 300,
  });
  res.json(list);
});
router.post('/kyc/:id/approve', async (req, res) => {
  const existing = await prisma.kyc.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const kyc = await prisma.kyc.update({
    where: { id: req.params.id },
    data: { status: 'APPROVED', rejectionReason: null, reviewedAt: new Date() },
  });
  res.json(kyc);
});
router.post('/kyc/:id/reject', async (req, res) => {
  const existing = await prisma.kyc.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const reason = String(req.body?.reason || '').trim() || 'Details not clear. Please submit again.';
  const kyc = await prisma.kyc.update({
    where: { id: req.params.id },
    data: { status: 'REJECTED', rejectionReason: reason, reviewedAt: new Date() },
  });
  res.json(kyc);
});

// Chat moderation: list all chats
router.get('/chats', async (req, res) => {
  const chats = await prisma.chat.findMany({ include: { customer: { select: { name: true } }, shop: { select: { name: true } }, messages: { take: 5, orderBy: { createdAt: 'desc' } } }, orderBy: { updatedAt: 'desc' }, take: 100 });
  res.json(chats);
});

// ---------- Messaging settings (SMS ON / WhatsApp ON / Push Notifications) ----------
router.get('/settings', async (req, res) => {
  const [cfg, pushRows, pushRegisteredUsers] = await Promise.all([
    smsUtils.getConfig(),
    prisma.platformSetting.findMany({ where: { key: { in: ['pushEnabled', 'expoAccessToken'] } } }),
    prisma.user.count({ where: { pushToken: { not: null } } }),
  ]);
  const pushMap = Object.fromEntries(pushRows.map((r) => [r.key, r.value]));
  res.json({
    channel: cfg.channel,
    smsProvider: cfg.smsProvider,
    msg91SenderId: cfg.msg91SenderId,
    msg91TemplateId: cfg.msg91TemplateId,
    whatsappProvider: cfg.whatsappProvider,
    whatsappPhoneId: cfg.whatsappPhoneId,
    whatsappCampaign: cfg.whatsappCampaign,
    hasFast2smsKey: !!cfg.fast2smsKey,
    hasMsg91Key: !!cfg.msg91Key,
    hasWhatsappKey: !!cfg.whatsappKey,
    smsConfigured: smsUtils.smsConfigured(cfg),
    whatsappConfigured: smsUtils.whatsappConfigured(cfg),
    pushEnabled: pushMap.pushEnabled !== 'false',
    hasExpoAccessToken: !!pushMap.expoAccessToken,
    pushRegisteredUsers,
  });
});

router.put('/settings', async (req, res) => {
  try {
    const b = req.body || {};
    const updates = {};
    if (b.channel !== undefined) updates.messageChannel = String(b.channel).toUpperCase() === 'WHATSAPP' ? 'WHATSAPP' : 'SMS';
    if (b.pushEnabled !== undefined) updates.pushEnabled = b.pushEnabled ? 'true' : 'false';
    if (b.smsProvider !== undefined) {
      const p = String(b.smsProvider).toLowerCase();
      if (!['', 'fast2sms', 'msg91'].includes(p)) return res.status(400).json({ error: 'Invalid SMS provider' });
      updates.smsProvider = p;
    }
    if (b.whatsappProvider !== undefined) {
      const p = String(b.whatsappProvider).toLowerCase();
      if (!['', 'aisensy', 'wati'].includes(p)) return res.status(400).json({ error: 'Invalid WhatsApp provider' });
      updates.whatsappProvider = p;
    }
    for (const k of ['msg91SenderId', 'msg91TemplateId', 'whatsappPhoneId', 'whatsappCampaign']) {
      if (b[k] !== undefined) updates[k] = String(b[k] || '').trim();
    }
    // API keys: a non-empty value replaces the stored key.
    for (const k of ['fast2smsKey', 'msg91Key', 'whatsappKey', 'expoAccessToken']) {
      if (typeof b[k] === 'string' && b[k].trim()) updates[k] = b[k].trim();
    }
    for (const [key, value] of Object.entries(updates)) {
      await prisma.platformSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
    const cfg = await smsUtils.getConfig();
    res.json({
      ok: true,
      channel: cfg.channel,
      smsProvider: cfg.smsProvider,
      smsConfigured: smsUtils.smsConfigured(cfg),
      whatsappConfigured: smsUtils.whatsappConfigured(cfg),
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/test-push', async (req, res) => {
  const phone = String(req.body?.phone || '').trim();
  if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  const user = await prisma.user.findUnique({ where: { phone }, select: { id: true, name: true, pushToken: true } });
  if (!user) return res.status(404).json({ error: 'No user found for this number' });
  if (!user.pushToken) return res.status(400).json({ error: 'This user has no registered mobile push token yet (must log in on an APK build)' });
  const result = await sendExpoPush(prisma, user.id, {
    title: 'MR. MISTRI Test Push',
    body: `Hello ${user.name || phone}, push notifications are working!`,
  }, { force: true });
  if (!result.ok) return res.status(502).json({ error: result.reason || 'Failed to send push notification' });
  res.json({ ok: true });
});

// Admin support: get phone numbers
router.get('/users/:id/phone', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { phone: true } });
  res.json(user);
});

// Seed admin helper (dev)
router.post('/seed-admin', async (req, res) => {
  const { email, password, name } = req.body;
  const hash = await bcrypt.hash(password, 10);
  const admin = await prisma.admin.create({ data: { email, password: hash, name } });
  res.json({ id: admin.id, email: admin.email });
});

// Payments list (admin)
router.get('/payments', async (req, res) => {
  const payments = await prisma.payment.findMany({
    include: { booking: { include: { shop: { select: { id: true, name: true } }, customer: { select: { id: true, name: true, phone: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  res.json(payments);
});

// Reviews list (admin)
router.get('/reviews', async (req, res) => {
  const reviews = await prisma.review.findMany({
    include: { customer: { select: { id: true, name: true, phone: true } }, shop: { select: { id: true, name: true } }, booking: { select: { id: true, status: true } } },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  res.json(reviews);
});

// Chat messages for moderation (admin)
router.get('/chats/:id/messages', async (req, res) => {
  const chat = await prisma.chat.findUnique({ where: { id: req.params.id } });
  if (!chat) return res.status(404).json({ error: 'Not found' });
  const messages = await prisma.message.findMany({
    where: { chatId: req.params.id },
    include: { media: true, sender: { select: { id: true, name: true, role: true, phone: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json(messages);
});

// Categories CRUD (admin)
router.get('/categories', async (req, res) => {
  const cats = await prisma.category.findMany({ orderBy: { name: 'asc' } });
  res.json(cats);
});
router.post('/categories', async (req, res) => {
  const { name, nameHi, slug, icon } = req.body;
  const cat = await prisma.category.create({ data: { name, nameHi, slug, icon } });
  res.status(201).json(cat);
});
router.put('/categories/:id', async (req, res) => {
  const cat = await prisma.category.update({ where: { id: req.params.id }, data: req.body });
  res.json(cat);
});
router.delete('/categories/:id', async (req, res) => {
  await prisma.shop.updateMany({ where: { categoryId: req.params.id }, data: { categoryId: null } });
  await prisma.category.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

module.exports = router;