// Auto-reassign: if a shop does not confirm a booking within 10 minutes,
// the booking moves to the next available shop (same category, free slot).
const prisma = require('../config/prisma');
const { getSlotAvailability, parseDate, dateKey, toTime, toMin, SLOT_MIN, slotDateTime } = require('./mistri');
const { clearReminders, createNotification, templateFor, renderTemplate, formatDateLabel } = require('./notify');

const REASSIGN_AFTER_MS = 10 * 60 * 1000;
const MAX_SHOPS_TRIED = 5;

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function reassignBooking(booking) {
  const currentShop = booking.shop;
  if (!currentShop) return false;
  const tried = Array.isArray(booking.triedShopIds) ? booking.triedShopIds : [];
  if (tried.length >= MAX_SHOPS_TRIED) return false;

  const where = {
    id: { notIn: [...new Set([...tried, currentShop.id])] },
    isActive: true,
    isApproved: true,
    isBlocked: false,
    temporarilyClosed: false,
  };
  if (currentShop.categoryId) where.categoryId = currentShop.categoryId;
  let candidates = await prisma.shop.findMany({ where });
  if (!candidates.length) return false;

  const customer = await prisma.user.findUnique({ where: { id: booking.customerId }, select: { latitude: true, longitude: true } });
  const lat = customer?.latitude ?? currentShop.latitude;
  const lng = customer?.longitude ?? currentShop.longitude;
  if (lat != null && lng != null) {
    candidates = candidates
      .map((s) => ({ ...s, _dist: s.latitude != null && s.longitude != null ? haversine(lat, lng, s.latitude, s.longitude) : 99999 }))
      .sort((a, b) => a._dist - b._dist);
  }

  const dateStr = dateKey(booking.date);
  const day = parseDate(dateStr);
  const endTime = toTime(toMin(booking.startTime) + SLOT_MIN + (booking.extendedMin || 0));

  for (const cand of candidates) {
    let assigned = null;
    try {
      const { eligibleByTime } = await getSlotAvailability(cand, dateStr);
      const eligible = eligibleByTime[booking.startTime] || [];
      if (!eligible.length) continue;
      assigned = eligible[0];

      await prisma.$transaction(async (tx) => {
        // Re-check inside the transaction so two parallel sweeps cannot move the same booking twice.
        const fresh = await tx.booking.findUnique({ where: { id: booking.id }, select: { status: true, shopId: true, reassignAt: true } });
        if (!fresh || fresh.status !== 'PENDING' || fresh.shopId !== currentShop.id || !fresh.reassignAt) throw new Error('Booking changed');
        if (booking.timeSlotId) {
          await tx.timeSlot.updateMany({ where: { id: booking.timeSlotId, isBooked: true }, data: { isBooked: false } });
        }
        const existing = await tx.timeSlot.findUnique({
          where: { mistriId_date_startTime: { mistriId: assigned.id, date: day, startTime: booking.startTime } },
        });
        if (existing && existing.isBooked) throw new Error('Slot taken');
        const slot = existing
          ? await tx.timeSlot.update({ where: { id: existing.id }, data: { isBooked: true, shopId: cand.id, endTime } })
          : await tx.timeSlot.create({ data: { shopId: cand.id, mistriId: assigned.id, date: day, startTime: booking.startTime, endTime, isBooked: true } });
        await tx.booking.update({
          where: { id: booking.id },
          data: {
            shopId: cand.id,
            mistriId: assigned.id,
            timeSlotId: slot.id,
            triedShopIds: [...new Set([...tried, currentShop.id, cand.id])],
            reassignAt: new Date(Date.now() + REASSIGN_AFTER_MS),
          },
        });
      }, { timeout: 25000, maxWait: 10000 });
    } catch (e) {
      console.error('reassign candidate failed', cand.id, e.message);
      if (assigned) continue;
      continue;
    }

    // Clear old reminders, notify both sides, and schedule new reminders.
    try {
      await clearReminders(prisma, booking.id);
      const serviceNames = (booking.services || []).map((x) => x.service?.name).filter(Boolean).join(', ');
      const vars = {
        shop: cand.name, customer: booking.customer?.name || 'Customer', mistri: assigned.name,
        date: formatDateLabel(booking.date), time: booking.startTime, services: serviceNames,
      };
      await createNotification(prisma, cand.ownerId, {
        title: cand.name,
        body: `New booking for ${booking.startTime} (${vars.date}) assigned to ${assigned.name}.`,
        category: 'BOOKING_CONFIRM',
        data: { bookingId: booking.id, shopId: cand.id },
      });
      await createNotification(prisma, booking.customerId, {
        title: cand.name,
        body: `Your booking moved to ${cand.name}.`,
        category: 'BOOKING',
        data: { bookingId: booking.id, shopId: cand.id },
      });
      const start = slotDateTime(dateStr, booking.startTime);
      if (start.getTime() > Date.now()) {
        const sendAt = new Date(Math.max(Date.now(), start.getTime() - 15 * 60 * 1000));
        const bodyR = renderTemplate(templateFor(cand, 'REMINDER'), vars);
        for (const uid of [booking.customerId, cand.ownerId]) {
          await createNotification(prisma, uid, {
            title: cand.name,
            body: bodyR,
            type: 'REMINDER',
            category: 'REMINDER',
            data: { bookingId: booking.id, shopId: cand.id, startTime: booking.startTime },
            sendAt,
            dedupeKey: `remind:${booking.id}:${uid}`,
          });
        }
      }
    } catch (e) { console.error('reassign notify failed', e.message); }
    return true;
  }
  return false;
}

async function reassignStaleBookings(limit = 10, now = new Date()) {
  let moved = 0;
  try {
    const stale = await prisma.booking.findMany({
      where: { status: 'PENDING', reassignAt: { lte: now } },
      take: limit,
      orderBy: { reassignAt: 'asc' },
      include: {
        shop: true,
        customer: { select: { id: true, name: true } },
        services: { include: { service: true } },
      },
    });
    for (const booking of stale) {
      try {
        const ok = await reassignBooking(booking);
        if (ok) moved++;
        else {
          // No other shop available, or all options tried: keep the booking at the current shop.
          await prisma.booking.updateMany({ where: { id: booking.id, status: 'PENDING' }, data: { reassignAt: null } });
        }
      } catch (e) {
        console.error('reassign stale failed', booking.id, e.message);
        await prisma.booking.updateMany({
          where: { id: booking.id, status: 'PENDING' },
          data: { reassignAt: new Date(Date.now() + REASSIGN_AFTER_MS) },
        });
      }
    }
  } catch (e) { console.error('reassign sweep failed', e.message); }
  return moved;
}

module.exports = { REASSIGN_AFTER_MS, MAX_SHOPS_TRIED, reassignStaleBookings };
