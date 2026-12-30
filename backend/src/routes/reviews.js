const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

// Create a review for a completed booking of the logged-in customer.
router.post('/', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  try {
    const { shopId, bookingId, comment } = req.body;
    const rating = Number(req.body.rating);
    if (!bookingId) return res.status(400).json({ error: 'bookingId required' });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be between 1 and 5' });

    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.customerId !== req.user.userId) return res.status(403).json({ error: 'Forbidden' });
    if (shopId && shopId !== booking.shopId) return res.status(400).json({ error: 'Shop does not match the booking' });
    if (booking.status !== 'COMPLETED') return res.status(400).json({ error: 'You can review only after the work is complete' });

    const existing = await prisma.review.findUnique({ where: { bookingId } });
    if (existing) return res.status(400).json({ error: 'You already reviewed this booking' });

    const review = await prisma.review.create({
      data: {
        customerId: req.user.userId,
        shopId: booking.shopId,
        bookingId,
        rating,
        comment: comment ? String(comment).trim().slice(0, 500) : null,
      },
    });
    // update shop rating
    const agg = await prisma.review.aggregate({ where: { shopId: booking.shopId }, _avg: { rating: true }, _count: true });
    await prisma.shop.update({ where: { id: booking.shopId }, data: { rating: agg._avg.rating || 0, reviewCount: agg._count } });
    res.status(201).json(review);
  } catch (e) {
    if (e && e.code === 'P2002') return res.status(400).json({ error: 'You already reviewed this booking' });
    res.status(400).json({ error: e.message });
  }
});

router.get('/shop/:shopId', async (req, res) => {
  const reviews = await prisma.review.findMany({ where: { shopId: req.params.shopId }, include: { customer: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
  res.json(reviews);
});

module.exports = router;
