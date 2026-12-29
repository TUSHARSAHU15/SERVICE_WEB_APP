const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { sendOtp, verifyOtp } = require('../utils/otp');
const { signToken } = require('../middleware/auth');
const bcrypt = require('bcryptjs');

// Demo numbers that get the OTP code in the API response (no SMS gateway).
function demoPhones() {
  return String(process.env.DEMO_PHONES || '').split(',').map(p => p.trim()).filter(Boolean);
}

// Send OTP
router.post('/send-otp', async (req, res) => {
  const { phone, role } = req.body;
  if (!phone) return res.status(400).json({ error: 'phone required' });
  const cleanPhone = String(phone).trim();
  const code = sendOtp(cleanPhone);
  // Return the code only in local development or for listed demo numbers.
  const showCode = process.env.NODE_ENV === 'development' || demoPhones().includes(cleanPhone);
  res.json({ message: 'OTP sent', devCode: showCode ? code : undefined });
});

// Verify OTP and login/register
router.post('/verify-otp', async (req, res) => {
  const { phone, code, role, name } = req.body;
  if (!phone || !code) return res.status(400).json({ error: 'phone and code required' });
  const cleanPhone = String(phone).trim();
  if (!verifyOtp(cleanPhone, code)) return res.status(400).json({ error: 'Invalid or expired OTP' });

  const requestedRole = role === 'owner' ? 'OWNER' : 'CUSTOMER';
  let user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
  if (!user) {
    user = await prisma.user.create({
      data: { phone: cleanPhone, name: name || null, role: requestedRole },
    });
  } else if (user.role !== requestedRole) {
    return res.status(400).json({ error: 'This number is already registered as ' + (user.role === 'OWNER' ? 'a service provider' : 'a customer') });
  }
  const token = signToken({ userId: user.id, role: user.role });
  res.json({ token, user: { id: user.id, phone: user.phone, name: user.name, role: user.role } });
});

// Update profile
router.put('/profile', require('../middleware/auth').authRequired, async (req, res) => {
  const { name, email, language, avatarUrl, locationLabel, latitude, longitude, radiusKm } = req.body;
  const data = {};
  if (name !== undefined) data.name = name;
  if (email !== undefined) data.email = email;
  if (language !== undefined) data.language = language;
  if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;
  if (locationLabel !== undefined) data.locationLabel = locationLabel;
  if (latitude !== undefined) data.latitude = latitude === null ? null : Number(latitude);
  if (longitude !== undefined) data.longitude = longitude === null ? null : Number(longitude);
  if (radiusKm !== undefined) data.radiusKm = radiusKm === null ? 20 : Number(radiusKm);
  const user = await prisma.user.update({ where: { id: req.user.userId }, data });
  res.json(user);
});

// Get current user
router.get('/me', require('../middleware/auth').authRequired, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.userId }, include: { kyc: true } });
  res.json(user);
});

// Admin login (email+password)
router.post('/admin/login', async (req, res) => {
  const { email, password } = req.body;
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (!admin) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, admin.password);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const token = signToken({ adminId: admin.id, role: 'ADMIN' });
  res.json({ token, admin: { id: admin.id, email: admin.email, name: admin.name } });
});

module.exports = router;