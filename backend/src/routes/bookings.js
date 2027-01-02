const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');
const { COMMISSION_RATE, computeCommission } = require('../utils/commission');
const { getSlotAvailability, parseDate, dateKey, slotDateTime, toTime, toMin, SLOT_MIN, ACTIVE_STATUSES } = require('../utils/mistri');
const { notifyBookingCreated, notifyWorkComplete, clearReminders, createNotification } = require('../utils/notify');
const { sendBookingConfirmMessage } = require('../utils/sms');
const { reassignStaleBookings, REASSIGN_AFTER_MS } = require('../utils/reassign');

async function evaluateCoupon(db, couponCode, total) {
  const code = String(couponCode || '').trim().toUpperCase();
  if (!code) return { coupon: null, discount: 0 };
  const coupon = await db.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.isActive) throw new Error('Invalid or inactive coupon code');
  const now = new Date();
  if (coupon.validFrom > now || coupon.validTo < now) throw new Error('Coupon has expired');
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) throw new Error('Coupon usage limit reached');
  if (coupon.minAmount && total < coupon.minAmount) throw new Error(`Minimum order ₹${coupon.minAmount} required for this coupon`);
  const discount = coupon.type === 'PERCENT'
    ? Math.min(total * (coupon.value / 100), coupon.maxDiscount || Infinity)
    : Math.min(coupon.value, total);
  return { coupon, discount: Math.round(discount * 100) / 100 };
}

// Validate a coupon code before booking
router.post('/validate-coupon', authRequired, async (req, res) => {
  try {
    const { couponCode, total } = req.body || {};
    const subtotal = Number(total);
    if (!Number.isFinite(subtotal) || subtotal < 0) return res.status(400).json({ error: 'Invalid subtotal' });
    const { coupon, discount } = await evaluateCoupon(prisma, couponCode, subtotal);
    res.json({ valid: !!coupon, code: coupon?.code || null, discount, finalAmount: Math.max(0, subtotal - discount) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Create booking. The slot is shop level; the server auto-assigns a free mistri.
router.post('/', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  const { shopId, serviceIds, couponCode, notes, paymentMethod } = req.body;
  let { date, startTime, timeSlotId } = req.body;
  try {
    // Backward compatibility: old clients send timeSlotId only.
    if (timeSlotId && (!date || !startTime)) {
      if (String(timeSlotId).includes('|')) {
        const [d, t] = String(timeSlotId).split('|');
        date = date || d;
        startTime = startTime || t;
      } else {
        const legacy = await prisma.timeSlot.findUnique({ where: { id: timeSlotId } });
        if (legacy) {
          date = date || dateKey(legacy.date);
          startTime = startTime || legacy.startTime;
        }
      }
    }
    if (!date || !startTime) return res.status(400).json({ error: 'date and startTime required' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return res.status(400).json({ error: 'Invalid date' });
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(startTime))) return res.status(400).json({ error: 'Invalid startTime' });
    if (!Array.isArray(serviceIds) || !serviceIds.length) return res.status(400).json({ error: 'Select at least one service' });
    if (slotDateTime(date, startTime) <= new Date()) return res.status(400).json({ error: 'Cannot book a past time slot' });

    const day = parseDate(date);

    const result = await prisma.$transaction(async (tx) => {
      const shop = await tx.shop.findUnique({ where: { id: shopId } });
      if (!shop) throw new Error('Shop not found');
      if (!shop.isApproved) throw new Error('Shop is not approved yet');
      if (shop.isBlocked || !shop.isActive) throw new Error('Shop closed');
      if (shop.temporarilyClosed) throw new Error('Shop closed');

      const services = await tx.service.findMany({ where: { id: { in: serviceIds }, shopId, isActive: true } });
      if (services.length !== serviceIds.length) throw new Error('Selected service not found or inactive');
      const total = services.reduce((s, x) => s + x.price, 0);
      const totalDuration = Math.max(SLOT_MIN, services.reduce((s, x) => s + (x.durationMin || SLOT_MIN), 0));
      const extraDuration = Math.max(0, totalDuration - SLOT_MIN);
      const endTime = toTime(toMin(startTime) + totalDuration);

      // Shop level capacity check: pick the first free mistri for the full service duration.
      const { eligibleByTime } = await getSlotAvailability(shop, date, tx, totalDuration);
      const eligible = eligibleByTime[startTime] || [];
      if (!eligible.length) throw new Error('Slot is full or not enough time before closing. Please choose another time.');
      const assigned = eligible[0];

      // Reserve one mistri seat for this shop, date and time.
      const existingSlot = await tx.timeSlot.findUnique({
        where: { mistriId_date_startTime: { mistriId: assigned.id, date: day, startTime } },
      });
      if (existingSlot && existingSlot.isBooked) throw new Error('Slot is full. Please choose another time.');
      const slot = existingSlot
        ? await tx.timeSlot.update({ where: { id: existingSlot.id }, data: { isBooked: true, isAvailable: true, endTime } })
        : await tx.timeSlot.create({ data: { shopId, mistriId: assigned.id, date: day, startTime, endTime, isAvailable: true, isBooked: true } });

      let coupon = null;
      let discount = 0;
      if (couponCode && String(couponCode).trim()) {
        const evalRes = await evaluateCoupon(tx, couponCode, total);
        coupon = evalRes.coupon;
        discount = evalRes.discount;
        if (coupon && discount > 0) {
          coupon = await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
        }
      }
      const finalAmount = Math.max(0, total - discount);
      const commission = computeCommission(finalAmount);

      const booking = await tx.booking.create({
        data: {
          customerId: req.user.userId,
          shopId,
          mistriId: assigned.id,
          timeSlotId: slot.id,
          date: day,
          startTime,
          status: 'PENDING',
          notes,
          couponId: coupon?.id || null,
          reassignAt: new Date(Date.now() + REASSIGN_AFTER_MS),
          triedShopIds: [shopId],
          extendedMin: extraDuration,
          discount,
          totalAmount: finalAmount,
          commission,
          services: { create: services.map((s) => ({ serviceId: s.id, price: s.price })) },
        },
        include: { services: { include: { service: true } }, shop: true, mistri: { select: { id: true, name: true } } },
      });

      await tx.commission.create({ data: { bookingId: booking.id, amount: commission, rate: COMMISSION_RATE } });

      const cleanMethod = String(paymentMethod || '').toUpperCase();
      if (['CASH', 'UPI', 'ONLINE'].includes(cleanMethod)) {
        await tx.payment.create({
          data: { bookingId: booking.id, method: cleanMethod, status: 'PENDING', amount: finalAmount },
        });
      }
      return booking;
    }, { timeout: 25000, maxWait: 10000 });

    // Notifications: booking confirmed + 15 minute reminder schedule.
    try {
      const customer = await prisma.user.findUnique({ where: { id: result.customerId }, select: { id: true, name: true, phone: true } });
      await notifyBookingCreated(prisma, {
        booking: result,
        shop: result.shop,
        customer,
        mistri: result.mistri,
        serviceNames: (result.services || []).map((x) => x.service?.name).filter(Boolean).join(', '),
      });
    } catch (e) { console.error('notify booking failed', e.message); }

    res.status(201).json(result);
  } catch (e) {
    if (e && e.code === 'P2002') return res.status(400).json({ error: 'Slot is full. Please choose another time.' });
    res.status(400).json({ error: e.message });
  }
});

// List customer bookings
router.get('/me', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  await reassignStaleBookings();
  const bookings = await prisma.booking.findMany({
    where: { customerId: req.user.userId },
    include: {
      shop: { select: { id: true, name: true, address: true, photoUrl: true, rating: true, category: true } },
      mistri: { select: { id: true, name: true } },
      services: { include: { service: true } },
      payment: true,
      timeSlot: true,
      review: { select: { id: true, rating: true, comment: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(bookings);
});

// Owner bookings
router.get('/owner', authRequired, requireRole('OWNER'), async (req, res) => {
  await reassignStaleBookings();
  const shops = await prisma.shop.findMany({ where: { ownerId: req.user.userId }, select: { id: true } });
  const shopIds = shops.map((s) => s.id);
  const { status, date } = req.query;
  const where = { shopId: { in: shopIds } };
  if (status) where.status = status;
  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return res.status(400).json({ error: 'Invalid date' });
    where.date = parseDate(date);
  }
  const bookings = await prisma.booking.findMany({
    where,
    include: {
      shop: { select: { id: true, name: true, address: true } },
      customer: { select: { id: true, name: true } },
      mistri: { select: { id: true, name: true } },
      services: { include: { service: true } },
      payment: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(bookings);
});

// Booking details (only the booking customer, the shop owner or an admin)
router.get('/:id', authRequired, async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: { shop: true, customer: { select: { id: true, name: true } }, mistri: { select: { id: true, name: true } }, services: { include: { service: true } }, payment: true, timeSlot: true },
  });
  if (!booking) return res.status(404).json({ error: 'Not found' });
  const isCustomer = req.user.role === 'CUSTOMER' && booking.customerId === req.user.userId;
  const isOwner = req.user.role === 'OWNER' && booking.shop && booking.shop.ownerId === req.user.userId;
  const isAdmin = req.user.role === 'ADMIN';
  if (!isCustomer && !isOwner && !isAdmin) return res.status(403).json({ error: 'Forbidden' });
  res.json(booking);
});

// Accept (shop confirms the time). Sends exactly one confirm SMS to the customer.
router.post('/:id/accept', authRequired, requireRole('OWNER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: { shop: true, mistri: true, customer: { select: { id: true, name: true, phone: true } }, services: { include: { service: true } } },
  });
  if (!booking || booking.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  if (['REJECTED', 'CANCELLED', 'COMPLETED'].includes(booking.status)) return res.status(400).json({ error: 'Booking is not active' });
  const updated = await prisma.booking.update({ where: { id: req.params.id }, data: { status: 'ACCEPTED', reassignAt: null } });
  await createNotification(prisma, booking.customerId, {
    title: booking.shop.name,
    body: `Your booking was accepted${booking.mistri ? ' and assigned to ' + booking.mistri.name : ''}.`,
    type: 'BOOKING',
    category: 'BOOKING',
    data: { bookingId: booking.id },
  });
  let sms = null;
  try {
    const serviceNames = (booking.services || []).map((x) => x.service?.name).filter(Boolean).join(', ');
    sms = await sendBookingConfirmMessage(booking, booking.shop, booking.customer, booking.mistri, serviceNames);
  } catch (e) { console.error('confirm sms failed', e.message); }
  res.json({ ...updated, sms: sms ? { sent: !!sms.ok, skipped: !!sms.skipped, reason: sms.reason || null, channel: sms.channel || null } : null });
});

// Reject
router.post('/:id/reject', authRequired, requireRole('OWNER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { shop: true, timeSlot: true } });
  if (!booking || booking.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  await prisma.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: req.params.id }, data: { status: 'REJECTED', timeSlotId: null, reassignAt: null } });
    if (booking.timeSlotId) await tx.timeSlot.update({ where: { id: booking.timeSlotId }, data: { isBooked: false } });
    await clearReminders(tx, booking.id);
  });
  await createNotification(prisma, booking.customerId, { title: 'Booking rejected', body: 'Your booking was rejected', type: 'BOOKING', category: 'BOOKING', data: { bookingId: booking.id } });
  res.json({ ok: true });
});

// Cancel (customer)
router.post('/:id/cancel', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
  if (!booking || booking.customerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  if (['COMPLETED', 'CANCELLED'].includes(booking.status)) return res.status(400).json({ error: 'Cannot cancel' });
  await prisma.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: req.params.id }, data: { status: 'CANCELLED', timeSlotId: null, reassignAt: null } });
    if (booking.timeSlotId) await tx.timeSlot.update({ where: { id: booking.timeSlotId }, data: { isBooked: false } });
    await clearReminders(tx, booking.id);
  });
  const shop = await prisma.shop.findUnique({ where: { id: booking.shopId } });
  if (shop) await createNotification(prisma, shop.ownerId, { title: 'Booking cancelled', body: 'A booking was cancelled', type: 'BOOKING', category: 'BOOKING', data: { bookingId: booking.id } });
  res.json({ ok: true });
});

// Extend time (owner): add 30 minutes when the work is running late.
router.post('/:id/extend', authRequired, requireRole('OWNER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { shop: true } });
  if (!booking || booking.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  if (!['PENDING', 'ACCEPTED', 'CONFIRMED'].includes(booking.status)) {
    return res.status(400).json({ error: 'Only active bookings can be extended' });
  }
  const addMin = 30;
  if ((booking.extendedMin || 0) + addMin > 180) return res.status(400).json({ error: 'Maximum extension reached' });
  const extendedMin = (booking.extendedMin || 0) + addMin;
  const updated = await prisma.booking.update({ where: { id: booking.id }, data: { extendedMin, reassignAt: null } });
  if (booking.timeSlotId) {
    const slot = await prisma.timeSlot.findUnique({ where: { id: booking.timeSlotId } });
    if (slot) {
      await prisma.timeSlot.update({
        where: { id: slot.id },
        data: { endTime: toTime(toMin(slot.startTime) + SLOT_MIN + extendedMin) },
      });
    }
  }
  res.json(updated);
});

// Complete (owner) - mistri becomes free after the buffer time.
router.post('/:id/complete', authRequired, requireRole('OWNER'), async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: { shop: true, customer: { select: { id: true, name: true } }, mistri: true, services: { include: { service: true } } },
  });
  if (!booking || booking.shop.ownerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
  if (booking.status === 'COMPLETED') return res.status(400).json({ error: 'Booking is already completed' });
  if (['REJECTED', 'CANCELLED'].includes(booking.status)) return res.status(400).json({ error: 'Booking is not active' });

  const updated = await prisma.$transaction(async (tx) => {
    const b = await tx.booking.update({ where: { id: booking.id }, data: { status: 'COMPLETED', reassignAt: null } });
    if (booking.timeSlotId) {
      await tx.timeSlot.update({ where: { id: booking.timeSlotId }, data: { isBooked: false } });
    }
    if (booking.mistriId) {
      const bufferMin = booking.mistri?.bufferMin ?? 30;
      await tx.mistri.update({
        where: { id: booking.mistriId },
        data: { bufferUntil: new Date(Date.now() + bufferMin * 60 * 1000) },
      });
    }
    return b;
  });

  try {
    await notifyWorkComplete(prisma, {
      booking,
      shop: booking.shop,
      customer: booking.customer,
      mistri: booking.mistri,
      serviceNames: (booking.services || []).map((x) => x.service?.name).filter(Boolean).join(', '),
    });
  } catch (e) { console.error('notify complete failed', e.message); }

  res.json(updated);
});

// Run the 10-minute auto-reassign check now (used by the app and by cron).
router.post('/sweep', authRequired, async (req, res) => {
  const moved = await reassignStaleBookings();
  res.json({ moved });
});

module.exports = router;
module.exports.ACTIVE_STATUSES = ACTIVE_STATUSES;
