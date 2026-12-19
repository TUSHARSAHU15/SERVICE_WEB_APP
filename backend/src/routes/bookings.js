const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');
const { computeCommission } = require('../utils/commission');

// Create booking
router.post('/', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  const { shopId, timeSlotId, serviceIds, couponCode, notes } = req.body;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const slot = await tx.timeSlot.findUnique({ where: { id: timeSlotId } });
      if (!slot || slot.shopId !== shopId) throw new Error('Slot not found');
      if (slot.isBooked || !slot.isAvailable) throw new Error('Slot not available');

      const shop = await tx.shop.findUnique({ where: { id: shopId } });
      if (!shop || shop.temporarilyClosed) throw new Error('Shop closed');

      // services
      const services = serviceIds?.length
        ? await tx.service.findMany({ where: { id: { in: serviceIds } } })
        : [];
      let total = services.reduce((s, x) => s + x.price, 0);

      // coupon
      let coupon = null;
      let discount = 0;
      if (couponCode) {
        coupon = await tx.coupon.findUnique({ where: { code: couponCode } });
        const now = new Date();
        if (coupon && coupon.isActive && coupon.validFrom <= now && coupon.validTo >= now) {
          if (coupon.type === 'PERCENT') discount = Math.min(total * (coupon.value/100), coupon.maxDiscount || Infinity);
          else discount = coupon.value;
          if (coupon.minAmount && total < coupon.minAmount) discount = 0;
          coupon = await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
        } else {
          coupon = null;
        }
      }
      const finalAmount = Math.max(0, total - discount);
      const commission = computeCommission(finalAmount);

      // mark slot booked
      await tx.timeSlot.update({ where: { id: timeSlotId }, data: { isBooked: true } });

      const booking = await tx.booking.create({
        data: {
          customerId: req.user.userId,
          shopId,
          timeSlotId,
          date: slot.date,
          startTime: slot.startTime,
          status: 'PENDING',
          notes,
          couponId: coupon?.id || null,
          discount,
          totalAmount: finalAmount,
          commission,
          services: { create: services.map(s => ({ serviceId: s.id, price: s.price })) },
        },
        include: { services: true, shop: true },
      });

      await tx.commission.create({ data: { bookingId: booking.id, amount: commission, rate: 0.10 } });

      // notification to owner
      const owner = await tx.user.findUnique({ where: { id: shop.ownerId } });
      // find owner user
      await tx.notification.create({
        data: { userId: shop.ownerId, title: 'New booking', body: `New booking for ${slot.startTime}`, type: 'BOOKING', data: { bookingId: booking.id } },
      });

      return booking;
    });
    res.status(201).json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// List customer bookings
router.get('/me', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  const bookings = await prisma.booking.findMany({
    where: { customerId: req.user.userId },
    include: { shop: true, services: { include: { service: true } }, payment: true, timeSlot: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(bookings);
});

// Owner bookings
router.get('/owner', authRequired, requireRole('OWNER'), async (req, res) => {
  const shops = await prisma.shop.findMany({ where: { ownerId: req.user.userId }, select: { id: true } });
  const shopIds = shops.map(s => s.id);
  const { status, date } = req.query;
  const where = { shopId: { in: shopIds } };
  if (status) where.status = status;
  if (date) where.date = new Date(date);
  const bookings = await prisma.booking.findMany({
    where,
    include: { shop: { select: { id: true, name: true, address: true } }, customer: { select: { id: true, name: true } }, services: { include: { service: true } }, payment: true },
    orderBy: { createdAt: 'desc' },
  });
  // hide customer phone
  res.json(bookings);
});

// Booking details
router.get('/:id', authRequired, async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: { shop: true, customer: { select: { id: true, name: true } }, services: { include: { service: true } }, payment: true, timeSlot: true },
  });
  if (!booking) return res.status(404).json({ error: 'Not found' });
  res.json(booking);
});

// Accept
router.post('/:id/accept', authRequired, requireRole('OWNER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!booking || booking.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const updated = await prisma.booking.update({ where: { id: req.params.id }, data: { status: 'ACCEPTED' } });
  await prisma.notification.create({ data: { userId: booking.customerId, title: 'Booking accepted', body: 'Your booking was accepted', type: 'BOOKING', data: { bookingId: booking.id } } });
  res.json(updated);
});

// Reject
router.post('/:id/reject', authRequired, requireRole('OWNER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { shop: true, timeSlot: true } });
  if (!booking || booking.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  await prisma.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: req.params.id }, data: { status: 'REJECTED', timeSlotId: null } });
    if (booking.timeSlotId) await tx.timeSlot.update({ where: { id: booking.timeSlotId }, data: { isBooked: false } });
  });
  await prisma.notification.create({ data: { userId: booking.customerId, title: 'Booking rejected', body: 'Your booking was rejected', type: 'BOOKING', data: { bookingId: booking.id } } });
  res.json({ ok: true });
});

// Cancel (customer)
router.post('/:id/cancel', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
  if (!booking || booking.customerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  if (['COMPLETED','CANCELLED'].includes(booking.status)) return res.status(400).json({ error: 'Cannot cancel' });
  await prisma.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: req.params.id }, data: { status: 'CANCELLED', timeSlotId: null } });
    if (booking.timeSlotId) await tx.timeSlot.update({ where: { id: booking.timeSlotId }, data: { isBooked: false } });
  });
  // notify owner
  const shop = await prisma.shop.findUnique({ where: { id: booking.shopId } });
  if (shop) await prisma.notification.create({ data: { userId: shop.ownerId, title: 'Booking cancelled', body: 'A booking was cancelled', type: 'BOOKING', data: { bookingId: booking.id } } });
  res.json({ ok: true });
});

// Complete (owner) - mark completed
router.post('/:id/complete', authRequired, requireRole('OWNER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!booking || booking.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  const updated = await prisma.booking.update({ where: { id: req.params.id }, data: { status: 'COMPLETED' } });
  res.json(updated);
});

module.exports = router;