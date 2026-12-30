// Shared mistri CRUD helpers used by owner routes and admin routes.
const prisma = require('../config/prisma');
const { isValidTime, parseDate, toMin } = require('./mistri');

function validateMistriPayload(body, { partial = false, existing = null } = {}) {
  const b = body || {};
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  const data = {};

  if (!partial || has('name')) {
    const name = String(b.name || '').trim();
    if (!name) throw new Error('Name is required');
    data.name = name;
  }
  if (has('phone')) data.phone = b.phone ? String(b.phone).trim() : null;

  if (!partial || has('startTime')) {
    const v = b.startTime ?? '10:00';
    if (!isValidTime(v)) throw new Error('Invalid start time (use HH:MM)');
    data.startTime = v;
  }
  if (!partial || has('endTime')) {
    const v = b.endTime ?? '19:00';
    if (!isValidTime(v)) throw new Error('Invalid end time (use HH:MM)');
    data.endTime = v;
  }
  const start = data.startTime ?? existing?.startTime;
  const end = data.endTime ?? existing?.endTime;
  if (start && end && toMin(end) <= toMin(start)) throw new Error('End time must be after start time');

  if (has('breakStart') || has('breakEnd') || !partial) {
    let bs = has('breakStart') ? (b.breakStart ? String(b.breakStart) : null) : (existing?.breakStart || null);
    let be = has('breakEnd') ? (b.breakEnd ? String(b.breakEnd) : null) : (existing?.breakEnd || null);
    if ((bs && !be) || (!bs && be)) throw new Error('Set both break start and break end');
    if (bs && !isValidTime(bs)) throw new Error('Invalid break start (use HH:MM)');
    if (be && !isValidTime(be)) throw new Error('Invalid break end (use HH:MM)');
    if (bs && be && toMin(be) <= toMin(bs)) throw new Error('Break end must be after break start');
    data.breakStart = bs;
    data.breakEnd = be;
  }

  if (has('bufferMin')) {
    const n = Number(b.bufferMin);
    if (!Number.isFinite(n) || n < 0 || n > 240) throw new Error('Buffer must be between 0 and 240 minutes');
    data.bufferMin = Math.round(n);
  }
  if (has('isBlocked')) data.isBlocked = !!b.isBlocked;
  if (has('isActive')) data.isActive = !!b.isActive;

  return data;
}

async function createMistri(shopId, body) {
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop) throw new Error('Shop not found');
  const data = validateMistriPayload(body, { partial: false });
  const count = await prisma.mistri.count({ where: { shopId } });
  // If this is the first real mistri and a default placeholder exists, rename it.
  if (count === 1 && !String(body?.name || '').trim().startsWith('Team')) {
    // keep explicit creation simple: always add a new row
  }
  return prisma.mistri.create({ data: { ...data, shopId } });
}

async function updateMistri(id, body) {
  const existing = await prisma.mistri.findUnique({ where: { id } });
  if (!existing) throw Object.assign(new Error('Mistri not found'), { status: 404 });
  const data = validateMistriPayload(body, { partial: true, existing });
  if (data.isBlocked === true) data.bufferUntil = existing.bufferUntil;
  return prisma.mistri.update({ where: { id }, data });
}

async function removeMistri(id) {
  const existing = await prisma.mistri.findUnique({ where: { id } });
  if (!existing) throw Object.assign(new Error('Mistri not found'), { status: 404 });
  // Soft remove: keep history, block all new bookings.
  const activeBookings = await prisma.booking.count({
    where: { mistriId: id, status: { in: ['PENDING', 'ACCEPTED', 'CONFIRMED'] } },
  });
  if (activeBookings > 0) throw new Error('Mistri has active bookings. Complete or reassign them first.');
  return prisma.mistri.update({ where: { id }, data: { isActive: false, isBlocked: true } });
}

async function addHoliday(mistriId, date, reason) {
  const existing = await prisma.mistri.findUnique({ where: { id: mistriId } });
  if (!existing) throw Object.assign(new Error('Mistri not found'), { status: 404 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('Invalid date (use YYYY-MM-DD)');
  return prisma.mistriHoliday.upsert({
    where: { mistriId_date: { mistriId, date: parseDate(date) } },
    update: { reason: reason ? String(reason).trim() : null },
    create: { mistriId, date: parseDate(date), reason: reason ? String(reason).trim() : null },
  });
}

async function deleteHoliday(mistriId, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('Invalid date (use YYYY-MM-DD)');
  await prisma.mistriHoliday.deleteMany({ where: { mistriId, date: parseDate(date) } });
  return { ok: true };
}

module.exports = { validateMistriPayload, createMistri, updateMistri, removeMistri, addHoliday, deleteHoliday };
