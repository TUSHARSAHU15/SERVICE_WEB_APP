const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

// Record payment: only the shop owner (e.g. cash/UPI collected) or an admin can mark PAID.
router.post('/', authRequired, requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const { bookingId, method, transactionId } = req.body;
  const allowedMethods = ['CASH', 'UPI', 'ONLINE'];
  if (!allowedMethods.includes(String(method || '').toUpperCase())) return res.status(400).json({ error: 'Invalid payment method' });
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { shop: { select: { ownerId: true } } } });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const isOwner = req.user.role === 'OWNER' && booking.shop && booking.shop.ownerId === req.user.userId;
  if (req.user.role !== 'ADMIN' && !isOwner) return res.status(403).json({ error: 'Forbidden' });
  if (['REJECTED', 'CANCELLED'].includes(booking.status)) {
    return res.status(400).json({ error: 'Cannot record payment for a cancelled or rejected booking' });
  }
  const payment = await prisma.payment.upsert({
    where: { bookingId },
    update: { method: String(method).toUpperCase(), status: 'PAID', transactionId, amount: booking.totalAmount },
    create: { bookingId, method: String(method).toUpperCase(), status: 'PAID', transactionId, amount: booking.totalAmount },
  });
  res.json(payment);
});

// Owner earnings (counts only completed bookings, and deducts platform commission for net earnings)
router.get('/earnings', authRequired, requireRole('OWNER'), async (req, res) => {
  const shops = await prisma.shop.findMany({ where: { ownerId: req.user.userId }, select: { id: true } });
  const shopIds = shops.map(s => s.id);
  const bookings = await prisma.booking.findMany({
    where: { shopId: { in: shopIds }, status: 'COMPLETED' },
    include: { payment: true },
  });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayBookings = bookings.filter(b => new Date(b.createdAt) >= today);
  const grossEarnings = bookings.reduce((s, b) => s + (b.payment?.amount ?? b.totalAmount), 0);
  const totalCommission = bookings.reduce((s, b) => s + (b.commission || 0), 0);
  const totalEarnings = Math.round((grossEarnings - totalCommission) * 100) / 100;
  const todayGross = todayBookings.reduce((s, b) => s + (b.payment?.amount ?? b.totalAmount), 0);
  const todayCommission = todayBookings.reduce((s, b) => s + (b.commission || 0), 0);
  const todayEarnings = Math.round((todayGross - todayCommission) * 100) / 100;
  res.json({
    totalBookings: bookings.length,
    todayBookings: todayBookings.length,
    grossEarnings,
    totalCommission,
    totalEarnings,
    todayEarnings,
    bookingWise: bookings.map(b => ({
      id: b.id,
      date: b.createdAt,
      amount: Math.round(((b.payment?.amount ?? b.totalAmount) - (b.commission || 0)) * 100) / 100,
      grossAmount: b.payment?.amount ?? b.totalAmount,
      commission: b.commission || 0,
      status: b.status,
      paymentStatus: b.payment?.status || 'PENDING',
    })),
  });
});

module.exports = router;
