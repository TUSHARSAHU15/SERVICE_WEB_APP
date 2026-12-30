const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

// Create/record payment
router.post('/', authRequired, async (req, res) => {
  const { bookingId, method, transactionId, amount } = req.body;
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const payment = await prisma.payment.upsert({
    where: { bookingId },
    update: { method, status: 'PAID', transactionId, amount: amount || booking.totalAmount },
    create: { bookingId, method, status: 'PAID', transactionId, amount: amount || booking.totalAmount },
  });
  // Payment is recorded here. The shop confirms the booking from its app (Accept),
  // so the booking status is not changed by payment.
  res.json(payment);
});

// Owner earnings
router.get('/earnings', authRequired, requireRole('OWNER'), async (req, res) => {
  const shops = await prisma.shop.findMany({ where: { ownerId: req.user.userId }, select: { id: true } });
  const shopIds = shops.map(s => s.id);
  const bookings = await prisma.booking.findMany({
    where: { shopId: { in: shopIds }, status: { in: ['ACCEPTED','CONFIRMED','COMPLETED'] } },
    include: { payment: true },
  });
  const today = new Date(); today.setHours(0,0,0,0);
  const todayBookings = bookings.filter(b => new Date(b.createdAt) >= today);
  const totalEarnings = bookings.reduce((s,b) => s + (b.payment?.amount || b.totalAmount), 0);
  const todayEarnings = todayBookings.reduce((s,b) => s + (b.payment?.amount || b.totalAmount), 0);
  res.json({
    totalBookings: bookings.length,
    todayBookings: todayBookings.length,
    totalEarnings,
    todayEarnings,
    bookingWise: bookings.map(b => ({ id: b.id, date: b.createdAt, amount: b.payment?.amount || b.totalAmount, status: b.status })),
  });
});

module.exports = router;