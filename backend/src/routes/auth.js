const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { signToken } = require('../middleware/auth');
const bcrypt = require('bcryptjs');
const { sendOtpMessage, sendSmsRaw, getConfig, smsConfigured, whatsappConfigured } = require('../utils/sms');

const PIN_RE = /^\d{4}$/;
const OTP_RE = /^\d{6}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = 30 * 1000;
const OTP_MAX_PER_HOUR = 6;
const OTP_MAX_ATTEMPTS = 5;

function roleFromBody(role) {
  return role === 'owner' ? 'OWNER' : 'CUSTOMER';
}

function roleLabel(role) {
  return role === 'OWNER' ? 'a service provider' : 'a customer';
}

function safeUser(user) {
  if (!user) return null;
  const { pinHash, pushToken, ...rest } = user;
  return rest;
}

function userPayload(user) {
  return { id: user.id, phone: user.phone, name: user.name, role: user.role };
}

// PINs like 1234, 0000, 1111 or 4321 are not allowed.
function isWeakPin(pin) {
  if (!PIN_RE.test(String(pin || ''))) return true;
  const d = String(pin).split('').map(Number);
  if (d.every((v) => v === d[0])) return true; // 0000, 1111, ...
  const asc = d.every((v, i) => i === 0 || v === (d[i - 1] + 1) % 10);
  const desc = d.every((v, i) => i === 0 || v === (d[i - 1] + 9) % 10);
  if (asc || desc) return true; // 1234, 0123, 4321, ...
  if (d[0] === d[2] && d[1] === d[3]) return true; // 1212, 1010, ...
  return false;
}

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code) + '|' + (process.env.JWT_SECRET || '')).digest('hex');
}

function signOtpToken({ phone, role, purpose }) {
  return jwt.sign({ scope: 'otp', phone, role, purpose }, process.env.JWT_SECRET, { expiresIn: '10m' });
}

function verifyOtpToken(token, { phone, role, purpose }) {
  if (!token) return false;
  try {
    const p = jwt.verify(token, process.env.JWT_SECRET);
    return p.scope === 'otp' && p.phone === phone && p.role === role && p.purpose === purpose;
  } catch (e) {
    return false;
  }
}

// ---------- OTP ----------

// Ask for a 6-digit SMS OTP. Purposes: SIGNUP (first time), RESET (forgot PIN), NEW_DEVICE (new phone).
router.post('/otp/request', async (req, res) => {
  try {
    const phone = String(req.body.phone || '').trim();
    const requestedRole = roleFromBody(req.body.role);
    const purpose = String(req.body.purpose || 'SIGNUP').toUpperCase();
    if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
    if (!['SIGNUP', 'RESET', 'NEW_DEVICE'].includes(purpose)) return res.status(400).json({ error: 'Invalid OTP purpose' });

    const user = await prisma.user.findUnique({ where: { phone } });
    if (purpose === 'SIGNUP') {
      if (user && user.role !== requestedRole) return res.status(400).json({ error: 'This number is already registered as ' + roleLabel(user.role) });
      if (user && user.pinHash) return res.status(400).json({ error: 'PIN is already set for this number. Please login with PIN.' });
    } else {
      if (!user) return res.status(400).json({ error: 'No account found for this number. Please create a PIN.' });
      if (user.role !== requestedRole) return res.status(400).json({ error: 'This number is already registered as ' + roleLabel(user.role) });
      if (!user.pinHash) return res.status(400).json({ error: 'No PIN set for this number yet. Please create a PIN.' });
    }

    const now = Date.now();
    const recent = await prisma.otpCode.findFirst({ where: { phone, purpose }, orderBy: { createdAt: 'desc' } });
    if (recent && now - new Date(recent.createdAt).getTime() < OTP_RESEND_MS) {
      const wait = Math.ceil((OTP_RESEND_MS - (now - new Date(recent.createdAt).getTime())) / 1000);
      return res.status(429).json({ error: `Please wait ${wait} seconds before requesting a new OTP.`, retryAfter: wait });
    }
    const hourAgo = new Date(now - 60 * 60 * 1000);
    const hourCount = await prisma.otpCode.count({ where: { phone, createdAt: { gte: hourAgo } } });
    if (hourCount >= OTP_MAX_PER_HOUR) return res.status(429).json({ error: 'Too many OTP requests. Please try again after some time.' });

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await prisma.otpCode.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: new Date() } });
    await prisma.otpCode.create({
      data: { phone, role: requestedRole, purpose, codeHash: hashCode(code), expiresAt: new Date(now + OTP_TTL_MS) },
    });

    const result = await sendOtpMessage(phone, code);
    if (result.reason === 'not_configured') {
      // SMS provider is not set up yet. Show the code in the app until the owner adds an SMS key in Admin -> Settings.
      return res.json({
        sent: true, fallback: true, devCode: code, channel: result.channel === 'WHATSAPP' ? 'WHATSAPP' : 'SMS',
        expiresIn: OTP_TTL_MS / 1000, resendAfter: OTP_RESEND_MS / 1000,
      });
    }
    if (!result.ok) return res.status(502).json({ error: 'Could not send OTP SMS. Please try again.' });
    res.json({
      sent: true, fallback: false, channel: result.channel,
      expiresIn: OTP_TTL_MS / 1000, resendAfter: OTP_RESEND_MS / 1000,
    });
  } catch (e) {
    console.error('otp request failed', e.message);
    res.status(400).json({ error: 'Could not send OTP. Please try again.' });
  }
});

// Verify the OTP and get a short-lived otpToken for the next step.
router.post('/otp/verify', async (req, res) => {
  try {
    const phone = String(req.body.phone || '').trim();
    const requestedRole = roleFromBody(req.body.role);
    const purpose = String(req.body.purpose || 'SIGNUP').toUpperCase();
    const code = String(req.body.code || '').trim();
    if (!OTP_RE.test(code)) return res.status(400).json({ error: 'Enter the 6-digit OTP' });

    const otp = await prisma.otpCode.findFirst({
      where: { phone, role: requestedRole, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) return res.status(400).json({ error: 'OTP not found. Please request a new OTP.' });
    if (new Date(otp.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({ error: 'Too many wrong attempts. Please request a new OTP.' });
    }
    const a = Buffer.from(hashCode(code), 'hex');
    const b = Buffer.from(otp.codeHash, 'hex');
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!match) {
      await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      return res.status(400).json({ error: 'Incorrect OTP' });
    }
    await prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
    res.json({ otpToken: signOtpToken({ phone, role: requestedRole, purpose }), verified: true });
  } catch (e) {
    res.status(400).json({ error: 'Could not verify OTP. Please try again.' });
  }
});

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

// First-time login: after OTP verification, create a 4-digit PIN (creates the account if new).
router.post('/create-pin', async (req, res) => {
  try {
    const { phone, pin, role, name, otpToken, deviceId } = req.body;
    if (!phone) return res.status(400).json({ error: 'phone required' });
    const cleanPin = String(pin ?? '');
    if (!PIN_RE.test(cleanPin)) return res.status(400).json({ error: 'PIN must be 4 digits' });
    if (isWeakPin(cleanPin)) return res.status(400).json({ error: 'This PIN is too easy to guess. Choose another PIN.', code: 'WEAK_PIN' });
    const cleanPhone = String(phone).trim();
    const cleanName = String(name || '').trim();
    const requestedRole = roleFromBody(role);
    if (!verifyOtpToken(otpToken, { phone: cleanPhone, role: requestedRole, purpose: 'SIGNUP' })) {
      return res.status(400).json({ error: 'OTP verification is required. Please verify the OTP first.', code: 'OTP_REQUIRED' });
    }
    const pinHash = await bcrypt.hash(cleanPin, 10);

    let user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
    if (!user) {
      if (!cleanName) return res.status(400).json({ error: 'Name is required' });
      user = await prisma.user.create({
        data: { phone: cleanPhone, name: cleanName, role: requestedRole, pinHash, deviceId: deviceId || null },
      });
    } else {
      if (user.role !== requestedRole) {
        return res.status(400).json({ error: 'This number is already registered as ' + roleLabel(user.role) });
      }
      if (user.pinHash) {
        return res.status(400).json({ error: 'PIN is already set for this number. Please login or use Forgot PIN.' });
      }
      if (!user.name && !cleanName) return res.status(400).json({ error: 'Name is required' });
      const data = { pinHash, deviceId: deviceId || user.deviceId || null };
      if (!user.name && cleanName) data.name = cleanName;
      user = await prisma.user.update({ where: { id: user.id }, data });
    }
    const token = signToken({ userId: user.id, role: user.role });
    res.json({ token, user: userPayload(user) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Login with phone + PIN. A different device needs one OTP for safety.
router.post('/login-pin', async (req, res) => {
  try {
    const { phone, pin, role, deviceId, otpToken } = req.body;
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

    // New phone / browser check.
    if (deviceId && user.deviceId && user.deviceId !== deviceId) {
      if (!verifyOtpToken(otpToken, { phone: cleanPhone, role: requestedRole, purpose: 'NEW_DEVICE' })) {
        return res.status(400).json({ error: 'Verify with OTP to login on this phone.', code: 'NEW_DEVICE', needsOtp: true });
      }
      await prisma.user.update({ where: { id: user.id }, data: { deviceId } });
    } else if (deviceId && !user.deviceId) {
      // Existing account on its first device-bound login.
      await prisma.user.update({ where: { id: user.id }, data: { deviceId } });
    }

    const token = signToken({ userId: user.id, role: user.role });
    res.json({ token, user: userPayload(user) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Forgot PIN: after OTP verification, set a new PIN.
router.post('/reset-pin', async (req, res) => {
  try {
    const { phone, pin, role, otpToken, deviceId } = req.body;
    if (!phone) return res.status(400).json({ error: 'phone required' });
    const cleanPin = String(pin ?? '');
    if (!PIN_RE.test(cleanPin)) return res.status(400).json({ error: 'PIN must be 4 digits' });
    if (isWeakPin(cleanPin)) return res.status(400).json({ error: 'This PIN is too easy to guess. Choose another PIN.', code: 'WEAK_PIN' });
    const cleanPhone = String(phone).trim();
    const requestedRole = roleFromBody(role);
    const user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
    if (!user) return res.status(400).json({ error: 'No account found for this number.' });
    if (user.role !== requestedRole) {
      return res.status(400).json({ error: 'This number is already registered as ' + roleLabel(user.role) });
    }
    if (!verifyOtpToken(otpToken, { phone: cleanPhone, role: requestedRole, purpose: 'RESET' })) {
      return res.status(400).json({ error: 'OTP verification is required. Please verify the OTP first.', code: 'OTP_REQUIRED' });
    }
    const pinHash = await bcrypt.hash(cleanPin, 10);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { pinHash, ...(deviceId ? { deviceId } : {}) },
    });
    const token = signToken({ userId: updated.id, role: updated.role });
    res.json({ token, user: userPayload(updated) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Update profile
router.put('/profile', require('../middleware/auth').authRequired, async (req, res) => {
  const { name, email, language, avatarUrl, locationLabel, latitude, longitude, radiusKm } = req.body;
  const data = {};
  if (name !== undefined) data.name = name ? String(name).trim() : null;
  if (email !== undefined) {
    const cleanEmail = email ? String(email).trim() : null;
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    data.email = cleanEmail;
  }
  if (language !== undefined) {
    if (!['en', 'hi'].includes(language)) return res.status(400).json({ error: 'Invalid language' });
    data.language = language;
  }
  if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;
  if (locationLabel !== undefined) data.locationLabel = locationLabel;
  if (latitude !== undefined) {
    const la = latitude === null ? null : Number(latitude);
    if (la !== null && (!Number.isFinite(la) || la < -90 || la > 90)) return res.status(400).json({ error: 'Invalid latitude' });
    data.latitude = la;
  }
  if (longitude !== undefined) {
    const lo = longitude === null ? null : Number(longitude);
    if (lo !== null && (!Number.isFinite(lo) || lo < -180 || lo > 180)) return res.status(400).json({ error: 'Invalid longitude' });
    data.longitude = lo;
  }
  if (radiusKm !== undefined) {
    const r = radiusKm === null ? 20 : Number(radiusKm);
    if (!Number.isFinite(r) || r <= 0 || r > 200) return res.status(400).json({ error: 'Radius must be between 1 and 200 km' });
    data.radiusKm = r;
  }
  const user = await prisma.user.update({ where: { id: req.user.userId }, data, include: { kyc: true } });
  res.json(safeUser(user));
});

// Get current user
router.get('/me', require('../middleware/auth').authRequired, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.userId }, include: { kyc: true } });
  res.json(safeUser(user));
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

// Send a test SMS from the admin panel
router.post('/admin/test-sms', require('../middleware/auth').authRequired, require('../middleware/auth').requireRole('ADMIN'), async (req, res) => {
  try {
    const phone = String(req.body.phone || '').trim();
    if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
    const cfg = await getConfig();
    if (!smsConfigured(cfg)) return res.status(400).json({ error: 'SMS provider is not configured' });
    const r = await sendSmsRaw(cfg, phone, 'MR. MISTRI test message. SMS is working.', 'message');
    if (!r.ok) return res.status(502).json({ error: r.error || 'SMS send failed' });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
module.exports.isWeakPin = isWeakPin;
