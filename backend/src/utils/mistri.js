// Mistri (technician) slot engine.
// Each shop has one or more mistris. Each mistri has a separate working time,
// break, holiday list, 30-minute post-work buffer and busy bookings.
// Customers only see shop level slots: FREE (at least one mistri) or FULL.

const prisma = require('../config/prisma');

const SLOT_MIN = 30;
const ACTIVE_STATUSES = ['PENDING', 'ACCEPTED', 'CONFIRMED'];

function toMin(t) {
  const parts = String(t || '00:00').split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

function toTime(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function dateKey(input) {
  if (typeof input === 'string') return input.slice(0, 10);
  return new Date(input).toISOString().slice(0, 10);
}

function parseDate(dateStr) {
  return new Date(`${dateKey(dateStr)}T00:00:00.000Z`);
}

// Slot time is stored as an India local time (IST). Convert to a real Date.
function slotDateTime(dateStr, time) {
  return new Date(`${dateKey(dateStr)}T${time}:00+05:30`);
}

function isValidTime(t) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
}

// Every shop needs at least one mistri. If none exist, create a default one.
async function ensureDefaultMistri(shop, db = prisma) {
  const count = await db.mistri.count({ where: { shopId: shop.id } });
  if (count > 0) return;
  await db.mistri.create({
    data: {
      shopId: shop.id,
      name: shop.ownerName || 'Team Member',
      startTime: isValidTime(shop.openTime) ? shop.openTime : '10:00',
      endTime: isValidTime(shop.closeTime) ? shop.closeTime : '19:00',
      bufferMin: 30,
    },
  });
}

function isMistriFree(mistri, slotMin, slotDate, bookings, dateStr, durationMin = SLOT_MIN) {
  const holidayDates = (mistri.holidays || []).map((h) => dateKey(h.date));
  if (holidayDates.includes(dateStr)) return false;

  const span = Math.max(SLOT_MIN, durationMin || SLOT_MIN);
  const startMin = toMin(mistri.startTime || '10:00');
  const endMin = toMin(mistri.endTime || '19:00');
  if (slotMin < startMin || slotMin + span > endMin) return false;

  if (mistri.breakStart && mistri.breakEnd) {
    const bStart = toMin(mistri.breakStart);
    const bEnd = toMin(mistri.breakEnd);
    if (slotMin < bEnd && slotMin + span > bStart) return false;
  }

  if (mistri.bufferUntil && slotDate < new Date(mistri.bufferUntil)) return false;

  const busy = bookings.some((b) => {
    if (b.mistriId !== mistri.id) return false;
    const bs = toMin(b.startTime);
    const be = bs + SLOT_MIN + (b.extendedMin || 0);
    return slotMin < be && slotMin + span > bs;
  });
  if (busy) return false;

  return true;
}

// Returns shop level slot list plus the eligible mistri list per time.
async function getSlotAvailability(shop, dateStrIn, db = prisma, durationMin = SLOT_MIN) {
  const dateStr = dateKey(dateStrIn);
  const day = parseDate(dateStr);
  if (shop.temporarilyClosed || shop.isBlocked || !shop.isActive) {
    return { date: dateStr, slots: [], eligibleByTime: {}, mistris: [] };
  }
  const shopAvail = await db.shopAvailability.findUnique({ where: { shopId_date: { shopId: shop.id, date: day } } });
  if (shopAvail && shopAvail.isHoliday) {
    return { date: dateStr, slots: [], eligibleByTime: {}, mistris: [] };
  }

  await ensureDefaultMistri(shop, db);

  const [mistris, bookings] = await Promise.all([
    db.mistri.findMany({
      where: { shopId: shop.id, isActive: true, isBlocked: false },
      include: { holidays: { where: { date: day } } },
      orderBy: { createdAt: 'asc' },
    }),
    db.booking.findMany({
      where: { shopId: shop.id, date: day, status: { in: ACTIVE_STATUSES }, mistriId: { not: null } },
      select: { id: true, mistriId: true, startTime: true, extendedMin: true },
    }),
  ]);

  let openMin = 10 * 60;
  let closeMin = 19 * 60;
  if (mistris.length) {
    openMin = Math.min(...mistris.map((m) => toMin(m.startTime || '10:00')));
    closeMin = Math.max(...mistris.map((m) => toMin(m.endTime || '19:00')));
  } else if (isValidTime(shop.openTime) && isValidTime(shop.closeTime)) {
    openMin = toMin(shop.openTime);
    closeMin = toMin(shop.closeTime);
  }
  if (closeMin <= openMin) closeMin = openMin + 30;

  const now = new Date();
  const slots = [];
  const eligibleByTime = {};
  for (let t = openMin; t + SLOT_MIN <= closeMin; t += SLOT_MIN) {
    const startTime = toTime(t);
    const endTime = toTime(t + SLOT_MIN);
    const slotDate = slotDateTime(dateStr, startTime);
    if (slotDate <= now) continue;
    const eligible = mistris.filter((m) => isMistriFree(m, t, slotDate, bookings, dateStr, durationMin));
    eligibleByTime[startTime] = eligible;
    slots.push({
      id: `${dateStr}|${startTime}`,
      date: dateStr,
      startTime,
      endTime,
      isFull: eligible.length === 0,
      freeCount: eligible.length,
      totalCount: mistris.length,
      isAvailable: eligible.length > 0,
      isBooked: eligible.length === 0,
    });
  }

  return { date: dateStr, slots, eligibleByTime, mistris };
}

function timeRangeOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && aEnd > bStart;
}

module.exports = {
  SLOT_MIN,
  ACTIVE_STATUSES,
  toMin,
  toTime,
  dateKey,
  parseDate,
  slotDateTime,
  isValidTime,
  ensureDefaultMistri,
  getSlotAvailability,
  timeRangeOverlap,
};
