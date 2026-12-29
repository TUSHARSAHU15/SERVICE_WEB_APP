const crypto = require('crypto');

// Stateless OTP: the code is derived from the phone number, a 5-minute time
// window and the JWT secret, so it works across serverless instances.
const WINDOW_MS = 5 * 60 * 1000;

function secret() {
  return process.env.JWT_SECRET || 'dev-otp-secret';
}

function codeFor(phone, bucket) {
  const hash = crypto
    .createHmac('sha256', secret())
    .update(`${phone}:${bucket}`)
    .digest('hex');
  return String(parseInt(hash.slice(0, 8), 16) % 1000000).padStart(6, '0');
}

function sendOtp(phone) {
  const code = codeFor(phone, Math.floor(Date.now() / WINDOW_MS));
  if (process.env.NODE_ENV !== 'production') console.log(`[OTP] ${phone} -> ${code}`);
  return code;
}

function verifyOtp(phone, code) {
  const now = Math.floor(Date.now() / WINDOW_MS);
  return [now, now - 1].some((bucket) => codeFor(phone, bucket) === String(code));
}

module.exports = { sendOtp, verifyOtp };
