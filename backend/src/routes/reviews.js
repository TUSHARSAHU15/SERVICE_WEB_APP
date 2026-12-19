const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { authRequired, requireRole } = require('../middleware/auth');

router.post('/', authRequired, requireRole('CUSTOMER'), async (req, res) => {
  const { shopId, bookingId, rating, comment } = req.body;
  const review = await prisma.review.create({
    data: { customerId: req.user.userId, shopId, bookingId, rating, comment },
  });
  // update shop rating
  const agg = await prisma.review.aggregate({ where: { shopId }, _avg: { rating: true }, _count: true });
  await prisma.shop.update({ where: { id: shopId }, data: { rating: agg._avg.rating || 0, reviewCount: agg._count } });
  res.status(201).json(review);
});

router.get('/shop/:shopId', async (req, res) => {
  const reviews = await prisma.review.findMany({ where: { shopId: req.params.shopId }, include: { customer: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
  res.json(reviews);
});

module.exports = router;