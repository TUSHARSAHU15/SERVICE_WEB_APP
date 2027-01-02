// Notification helpers: categories, shop templates and 15-minute reminders.
const { dateKey, parseDate, slotDateTime, toTime, toMin } = require('./mistri');

const DEFAULT_TEMPLATES = {
  BOOKING_CONFIRM: 'Your booking at {shop} is confirmed for {date} at {time}.',
  REMINDER: 'Reminder: your work at {shop} starts at {time}, 15 minutes from now.',
  WORK_COMPLETE: 'Your work at {shop} is complete. Thank you for choosing us.',
};

function renderTemplate(template, vars) {
  const tpl = String(template || '').trim();
  if (!tpl) return '';
  return tpl.replace(/\{(\w+)\}/g, (match, key) => (vars[key] != null && vars[key] !== '' ? String(vars[key]) : match));
}

function formatDateLabel(dateVal) {
  const d = parseDate(dateKey(dateVal));
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function templateFor(shop, category) {
  if (!shop) return DEFAULT_TEMPLATES[category] || '';
  const custom = category === 'BOOKING_CONFIRM'
    ? shop.notifBookingTemplate
    : category === 'REMINDER'
      ? shop.notifReminderTemplate
      : category === 'WORK_COMPLETE'
        ? shop.notifCompleteTemplate
        : '';
  return String(custom || '').trim() || DEFAULT_TEMPLATES[category] || '';
}

async function sendExpoPush(db, userId, { title, body, data }, { force = false } = {}) {
  try {
    const [user, settings] = await Promise.all([
      db.user.findUnique({ where: { id: userId }, select: { pushToken: true } }),
      db.platformSetting.findMany({ where: { key: { in: ['pushEnabled', 'expoAccessToken'] } } }),
    ]);
    const cfg = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    if (!force && cfg.pushEnabled === 'false') return { ok: false, reason: 'disabled' };
    const token = user?.pushToken;
    if (!token || !/^(ExponentPushToken|ExpoPushToken)\[/.test(token)) {
      return { ok: false, reason: 'no_token' };
    }
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (cfg.expoAccessToken) headers.Authorization = `Bearer ${cfg.expoAccessToken}`;
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: token,
        sound: 'default',
        title: title || 'MR. MISTRI',
        body,
        data: data || {},
      }),
    });
    return { ok: res.ok };
  } catch (e) {
    console.error('expo push failed:', e.message);
    return { ok: false, reason: e.message };
  }
}

async function createNotification(db, userId, { title, body, type = 'BOOKING', category, data, sendAt, dedupeKey }) {
  if (!userId || !body) return null;
  try {
    const notif = await db.notification.create({
      data: {
        userId,
        title: title || category || 'Notification',
        body,
        type,
        category: category || type,
        data: data || undefined,
        sendAt: sendAt || null,
        dedupeKey: dedupeKey || null,
      },
    });
    if (!sendAt) {
      sendExpoPush(db, userId, { title: notif.title, body: notif.body, data: data || {} }).catch(() => {});
    }
    return notif;
  } catch (e) {
    // Duplicate scheduled notification: ignore.
    if (e && e.code === 'P2002') return null;
    throw e;
  }
}

function bookingVars(booking, shop, mistri) {
  return {
    shop: shop?.name || '',
    customer: booking.customerName || '',
    mistri: mistri?.name || '',
    date: formatDateLabel(booking.date),
    time: booking.startTime || '',
    services: booking.serviceNames || '',
    shop_name: shop?.name || '',
  };
}

// Booking confirmed: notify customer and shop owner (mistri side).
async function notifyBookingCreated(db, { booking, shop, customer, mistri, serviceNames }) {
  const vars = bookingVars({ ...booking, customerName: customer?.name || 'Customer', serviceNames }, shop, mistri);
  const bodyC = renderTemplate(templateFor(shop, 'BOOKING_CONFIRM'), vars);
  await createNotification(db, booking.customerId, {
    title: shop?.name || 'Booking confirmed',
    body: bodyC,
    type: 'BOOKING',
    category: 'BOOKING_CONFIRM',
    data: { bookingId: booking.id, shopId: booking.shopId },
  });
  await createNotification(db, shop.ownerId, {
    title: shop?.name || 'New booking',
    body: `New booking for ${booking.startTime} (${vars.date})${mistri ? ' assigned to ' + mistri.name : ''}.`,
    type: 'BOOKING',
    category: 'BOOKING_CONFIRM',
    data: { bookingId: booking.id, shopId: booking.shopId },
  });

  // Schedule a reminder 15 minutes before the slot for customer and provider.
  const start = slotDateTime(dateKey(booking.date), booking.startTime);
  const sendAt = new Date(start.getTime() - 15 * 60 * 1000);
  if (start.getTime() > Date.now()) {
    const dueAt = sendAt.getTime() < Date.now() ? new Date() : sendAt;
    const bodyR = renderTemplate(templateFor(shop, 'REMINDER'), vars);
    for (const uid of [booking.customerId, shop.ownerId]) {
      await createNotification(db, uid, {
        title: shop?.name || 'Reminder',
        body: bodyR,
        type: 'REMINDER',
        category: 'REMINDER',
        data: { bookingId: booking.id, shopId: booking.shopId, startTime: booking.startTime },
        sendAt: dueAt,
        dedupeKey: `remind:${booking.id}:${uid}`,
      });
    }
  }
}

async function notifyWorkComplete(db, { booking, shop, customer, mistri, serviceNames }) {
  const vars = bookingVars({ ...booking, customerName: customer?.name || 'Customer', serviceNames }, shop, mistri);
  const body = renderTemplate(templateFor(shop, 'WORK_COMPLETE'), vars);
  await createNotification(db, booking.customerId, {
    title: shop?.name || 'Work complete',
    body,
    type: 'BOOKING',
    category: 'WORK_COMPLETE',
    data: { bookingId: booking.id, shopId: booking.shopId },
  });
  await db.notification.deleteMany({ where: { dedupeKey: { startsWith: `remind:${booking.id}:` }, sendAt: { gt: new Date() } } });
}

async function clearReminders(db, bookingId) {
  await db.notification.deleteMany({ where: { dedupeKey: { startsWith: `remind:${bookingId}:` } } });
}

module.exports = {
  DEFAULT_TEMPLATES,
  renderTemplate,
  formatDateLabel,
  templateFor,
  sendExpoPush,
  createNotification,
  notifyBookingCreated,
  notifyWorkComplete,
  clearReminders,
};
