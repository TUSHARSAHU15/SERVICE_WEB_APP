const store = new Map(); // phone -> { code, expires }

function sendOtp(phone) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  store.set(phone, { code, expires: Date.now() + 5 * 60 * 1000 });
  // In dev, log the code. In prod, send via SMS gateway.
  console.log(`[OTP] ${phone} -> ${code}`);
  return code;
}

function verifyOtp(phone, code) {
  const entry = store.get(phone);
  if (!entry) return false;
  if (Date.now() > entry.expires) { store.delete(phone); return false; }
  if (entry.code !== String(code)) return false;
  store.delete(phone);
  return true;
}

module.exports = { sendOtp, verifyOtp };