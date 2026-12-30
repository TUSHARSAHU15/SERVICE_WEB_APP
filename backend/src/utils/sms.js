// Messaging layer: SMS now, WhatsApp ready but OFF until the owner turns it on.
// Channel and provider keys are read from PlatformSetting (admin panel),
// with environment variables as fallback.
const prisma = require('../config/prisma');
const { renderTemplate } = require('./notify');

const SETTING_KEYS = [
  'messageChannel', 'smsProvider', 'fast2smsKey', 'msg91Key', 'msg91SenderId', 'msg91TemplateId',
  'whatsappProvider', 'whatsappKey', 'whatsappPhoneId', 'whatsappCampaign',
];

async function getAllSettings() {
  const rows = await prisma.platformSetting.findMany();
  const map = {};
  rows.forEach((r) => { map[r.key] = r.value || ''; });
  return map;
}

async function getConfig() {
  const s = await getAllSettings();
  const pick = (key, env) => s[key] || process.env[env] || '';
  const channel = (s.messageChannel || process.env.MESSAGE_CHANNEL || 'SMS').toUpperCase() === 'WHATSAPP' ? 'WHATSAPP' : 'SMS';
  return {
    channel,
    smsProvider: (s.smsProvider || process.env.SMS_PROVIDER || '').toLowerCase(),
    fast2smsKey: pick('fast2smsKey', 'FAST2SMS_API_KEY'),
    msg91Key: pick('msg91Key', 'MSG91_AUTH_KEY'),
    msg91SenderId: pick('msg91SenderId', 'MSG91_SENDER_ID'),
    msg91TemplateId: pick('msg91TemplateId', 'MSG91_TEMPLATE_ID'),
    whatsappProvider: (s.whatsappProvider || process.env.WHATSAPP_PROVIDER || '').toLowerCase(),
    whatsappKey: pick('whatsappKey', 'WHATSAPP_API_KEY'),
    whatsappPhoneId: pick('whatsappPhoneId', 'WHATSAPP_PHONE_ID'),
    whatsappCampaign: pick('whatsappCampaign', 'WHATSAPP_CAMPAIGN'),
  };
}

function smsConfigured(cfg) {
  if (cfg.smsProvider === 'fast2sms') return !!cfg.fast2smsKey;
  if (cfg.smsProvider === 'msg91') return !!(cfg.msg91Key && cfg.msg91TemplateId);
  return false;
}

function whatsappConfigured(cfg) {
  return !!(cfg.whatsappProvider && cfg.whatsappKey);
}

async function sendViaFast2Sms(cfg, phone, message) {
  const base = (process.env.FAST2SMS_BASE_URL || 'https://www.fast2sms.com').replace(/\/$/, '');
  const res = await fetch(`${base}/dev/bulkV2`, {
    method: 'POST',
    headers: { authorization: cfg.fast2smsKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ route: 'q', message, numbers: String(phone), flash: 0 }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.return === false) throw new Error(data.message || 'Fast2SMS request failed');
}

// MSG91 Flow API. The template must contain a variable named "message" (or "otp" for codes).
async function sendViaMsg91(cfg, phone, message, kind = 'message') {
  const recipient = { mobiles: '91' + String(phone) };
  recipient[kind] = message;
  const res = await fetch('https://control.msg91.com/api/v5/flow/', {
    method: 'POST',
    headers: { authkey: cfg.msg91Key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ template_id: cfg.msg91TemplateId, short_url: '0', recipients: [recipient] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data.type && data.type !== 'success')) throw new Error(data.message || 'MSG91 request failed');
}

async function sendSmsRaw(cfg, phone, message, kind = 'message') {
  if (!smsConfigured(cfg)) return { ok: false, reason: 'not_configured', channel: 'SMS' };
  try {
    if (cfg.smsProvider === 'fast2sms') await sendViaFast2Sms(cfg, phone, message);
    else await sendViaMsg91(cfg, phone, message, kind);
    return { ok: true, channel: 'SMS' };
  } catch (e) {
    console.error('SMS send failed:', e.message);
    return { ok: false, reason: 'error', error: e.message, channel: 'SMS' };
  }
}

// WhatsApp adapters. Ready to switch ON from Admin -> Settings.
async function sendWhatsAppRaw(cfg, phone, message) {
  if (!whatsappConfigured(cfg)) return { ok: false, reason: 'not_configured', channel: 'WHATSAPP' };
  try {
    const dest = '91' + String(phone);
    if (cfg.whatsappProvider === 'wati') {
      const base = (process.env.WATI_API_URL || 'https://live-server.wati.io').replace(/\/$/, '');
      const res = await fetch(`${base}/api/v1/sendSessionMessage/${dest}?messageText=${encodeURIComponent(message)}`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + cfg.whatsappKey },
      });
      if (!res.ok) throw new Error('WATI request failed');
    } else {
      // AiSensy campaign API (default)
      const res = await fetch('https://backend.aisensy.com/campaign/t1/api/v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: cfg.whatsappKey,
          campaignName: cfg.whatsappCampaign || 'booking_confirm',
          destination: dest,
          userName: 'Customer',
          templateParams: [message],
        }),
      });
      if (!res.ok) throw new Error('AiSensy request failed');
    }
    return { ok: true, channel: 'WHATSAPP' };
  } catch (e) {
    console.error('WhatsApp send failed:', e.message);
    return { ok: false, reason: 'error', error: e.message, channel: 'WHATSAPP' };
  }
}

// Send one message on the active channel. When WhatsApp is selected but not
// ready, the message falls back to SMS (WhatsApp is OFF by default).
async function sendMessage(phone, message) {
  const cfg = await getConfig();
  if (cfg.channel === 'WHATSAPP' && whatsappConfigured(cfg)) {
    const r = await sendWhatsAppRaw(cfg, phone, message);
    if (r.ok) return r;
    if (r.reason === 'error') return r;
  }
  return sendSmsRaw(cfg, phone, message);
}

async function sendOtpMessage(phone, code) {
  const cfg = await getConfig();
  const text = `${code} is your MR. MISTRI verification code. It is valid for 5 minutes. Do not share it with anyone.`;
  if (cfg.channel === 'WHATSAPP' && whatsappConfigured(cfg)) {
    const r = await sendWhatsAppRaw(cfg, phone, text);
    if (r.ok) return r;
    if (r.reason === 'error') return r;
  }
  return sendSmsRaw(cfg, phone, text, 'otp');
}

// One confirm SMS per booking. Respects the shop SMS plan:
// - planActive false: no SMS
// - monthly limit (default 150 bookings per month): above it, App only
async function sendBookingConfirmMessage(booking, shop, customer, mistri, serviceNames) {
  if (!shop || !customer || !customer.phone) return { skipped: true, reason: 'missing' };
  if (booking.smsSent) return { skipped: true, reason: 'already_sent' };
  if (shop.planActive === false) return { skipped: true, reason: 'plan_off' };

  const limit = shop.smsMonthlyLimit ?? 150;
  if (limit > 0) {
    const now = new Date(Date.now() + 5.5 * 3600 * 1000);
    const monthStartUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 5.5 * 3600 * 1000);
    const used = await prisma.booking.count({
      where: { shopId: shop.id, smsSent: true, createdAt: { gte: monthStartUtc } },
    });
    if (used >= limit) return { skipped: true, reason: 'limit' };
  }

  const vars = {
    shop: shop.name || '',
    customer: customer.name || 'Customer',
    mistri: mistri?.name || '',
    date: new Date(booking.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
    time: booking.startTime || '',
    services: serviceNames || '',
  };
  const tpl = String(shop.notifBookingTemplate || '').trim()
    || 'Your booking at {shop} is confirmed for {date} at {time}.';
  const body = renderTemplate(tpl, vars);
  const text = /MR\. MISTRI/i.test(body) ? body : `${body} - MR. MISTRI`;
  const r = await sendMessage(customer.phone, text);
  if (r.ok) {
    await prisma.booking.update({ where: { id: booking.id }, data: { smsSent: true } });
  }
  return r;
}

module.exports = {
  SETTING_KEYS,
  getAllSettings,
  getConfig,
  smsConfigured,
  whatsappConfigured,
  sendMessage,
  sendSmsRaw,
  sendWhatsAppRaw,
  sendOtpMessage,
  sendBookingConfirmMessage,
};
