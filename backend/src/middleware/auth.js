const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '30d' });
}

async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== 'ADMIN' && payload.userId) {
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { isBlocked: true, role: true },
      });
      if (!user) return res.status(401).json({ error: 'User not found' });
      if (user.isBlocked) return res.status(403).json({ error: 'Account is blocked' });
      payload.role = user.role;
    }
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}

module.exports = { signToken, authRequired, requireRole };
