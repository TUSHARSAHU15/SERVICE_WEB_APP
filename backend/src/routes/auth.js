const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { signToken } = require('../middleware/auth');
const bcrypt = require('bcryptjs');

const PIN_RE = /^\d{4}$/;

function roleFromBody(role) {
  return role === 'owner' ? 'OWNER' : 'CUSTOMER';
}

function roleLabel(role) {
  return role === 'OWNER' ? 'a service provider' : 'a customer';
}

function userPayload(user) {
  return { id: user.id, phone: user.phone, name: user.name, role: user.role };
}

// Check if a number has an account and a PIN, so the app knows which step to show.
router.post('/pin-status', async (req, res) => {
  const { phone, role } = req.body;
  if (!phone) return res.status(400).json({ error: 'phone required' });
  const cleanPhone = String(phone).trim();
  const requestedRole = roleFromBody(role);
  const user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
  if (!user) return res.json({ exists: false, hasPin: false });
  res.json({
    exists: true,
    hasPin: !!user.pinHash,
    roleMismatch: user.role !== requestedRole,
    name: user.name || '',
  });
});

// First-time login: create a 4-digit PIN (creates the account if new).
router.post('/create-pin', async (req, res) => {
  const { phone, pin, role, name } = req.body;
  if (!phone) return res.status(400).json({ error: 'phone required' });
  const cleanPin = String(pin ?? '');
  if (!PIN_RE.test(cleanPin)) return res.status(400).json({ error: 'PIN must be 4 digits' });
  const cleanPhone = String(phone).trim();
  const cleanName = String(name || '').trim();
  const requestedRole = roleFromBody(role);
  const pinHash = await bcrypt.hash(cleanPin, 10);

  let user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
  if (!user) {
    if (!cleanName) return res.status(400).json({ error: 'Name is required' });
    user = await prisma.user.create({
      data: { phone: cleanPhone, name: cleanName, role: requestedRole, pinHash },
    });
  } else {
    if (user.role !== requestedRole) {
      return res.status(400).json({ error: 'This number is already registered as ' + roleLabel(user.role) });
    }
    if (user.pinHash) {
      return res.status(400).json({ error: 'PIN is already set for this number. Please login or use Forgot PIN.' });
    }
    if (!user.name && !cleanName) return res.status(400).json({ error: 'Name is required' });
    const data = { pinHash };
    if (!user.name && cleanName) data.name = cleanName;
    user = await prisma.user.update({ where: { id: user.id }, data });
  }
  const token = signToken({ userId: user.id, role: user.role });
  res.json({ token, user: userPayload(user) });
});

// Login with phone + PIN.
router.post('/login-pin', async (req, res) => {
  const { phone, pin, role } = req.body;
  if (!phone || !pin) return res.status(400).json({ error: 'phone and PIN required' });
  const cleanPhone = String(phone).trim();
  const cleanPin = String(pin).trim();
  const requestedRole = roleFromBody(role);
  const user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
  if (!user) return res.status(400).json({ error: 'No account found for this number. Please create a PIN.' });
  if (user.role !== requestedRole) {
    return res.status(400).json({ error: 'This number is already registered as ' + roleLabel(user.role) });
  }
  if (!user.pinHash) return res.status(400).json({ error: 'No PIN set for this number yet. Please create a PIN.' });
  const ok = await bcrypt.compare(cleanPin, user.pinHash);
  if (!ok) return res.status(400).json({ error: 'Incorrect PIN' });
  const token = signToken({ userId: user.id, role: user.role });
  res.json({ token, user: userPayload(user) });
});

// Forgot PIN: verify the registered name, then set a new PIN.
router.post('/reset-pin', async (req, res) => {
  const { phone, pin, role, name } = req.body;
  if (!phone) return res.status(400).json({ error: 'phone required' });
  const cleanPin = String(pin ?? '');
  if (!PIN_RE.test(cleanPin)) return res.status(400).json({ error: 'PIN must be 4 digits' });
  const cleanPhone = String(phone).trim();
  const requestedRole = roleFromBody(role);
  const user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
  if (!user) return res.status(400).json({ error: 'No account found for this number.' });
  if (user.role !== requestedRole) {
    return res.status(400).json({ error: 'This number is already registered as ' + roleLabel(user.role) });
  }
  if (user.name) {
    const given = String(name || '').trim().toLowerCase();
    if (!given || given !== String(user.name).trim().toLowerCase()) {
      return res.status(400).json({ error: 'Name does not match our records' });
    }
  }
  const pinHash = await bcrypt.hash(cleanPin, 10);
  const updated = await prisma.user.update({ where: { id: user.id }, data: { pinHash } });
  const token = signToken({ userId: updated.id, role: updated.role });
  res.json({ token, user: userPayload(updated) });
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
