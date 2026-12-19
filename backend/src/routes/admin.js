const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');
const bcrypt = require('bcryptjs');

// All admin routes require ADMIN
router.use(authRequired, requireRole('ADMIN'));

// Dashboard
router.get('/dashboard', async (req, res) => {
  const today = new Date(); today.setHours(0,0,0,0);
  const [shops, customers, owners, bookings, commissions, payments, pendingShops, blockedShops, blockedUsers, pendingBookings, confirmedBookings, completedBookings, todayBookings, ratingAgg] = await Promise.all([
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
  });
});

// Shops
router.get('/shops', async (req, res) => {
  const shops = await prisma.shop.findMany({ include: { owner: { select: { name: true, phone: true } }, category: true } });
  res.json(shops);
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
  const bookings = await prisma.booking.findMany({ include: { customer: { select: { name: true, phone: true } }, shop: true }, orderBy: { createdAt: 'desc' }, take: 200 });
  res.json(bookings);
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