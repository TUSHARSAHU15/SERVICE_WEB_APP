// Seeds demo shops, services, customers, bookings, payments, reviews and
// coupons so the app and the admin panel look filled. Safe to re-run: it only
// replaces the demo records created here and leaves other data alone.
//
// Usage: DATABASE_URL=<unpooled url> node prisma/seed-demo.js
const { PrismaClient } = require('@prisma/client');
const { computeCommission } = require('../src/utils/commission');

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;

const IMG = {
  bike: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800&q=80',
  bike2: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=800&q=80',
  electrician: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=800&q=80',
  plumber: 'https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?w=800&q=80',
  farmer: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
  carwash: 'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?w=800&q=80',
  salon: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=800&q=80',
};
const docImg = (text) => `https://placehold.co/600x400/png?text=${encodeURIComponent(text)}`;

// Demo numbers (listed in DEMO_PHONES): 9876543210, 9876543211 (customers),
// 9876543212, 9876543213 (providers).
const CUSTOMERS = [
  { phone: '9876543210', name: 'Rahul Sharma', email: 'rahul.demo@example.com' },
  { phone: '9876543211', name: 'Priya Verma', email: 'priya.demo@example.com' },
  { phone: '9811100301', name: 'Amit Sahu', email: 'amit.demo@example.com' },
  { phone: '9811100302', name: 'Neha Gupta', email: 'neha.demo@example.com' },
];

const SHOPS = [
  {
    key: 'yadavBike',
    owner: { phone: '9876543212', name: 'Suresh Yadav', docNumber: 'XXXX XXXX 4821' },
    name: 'Yadav Bike & Auto Care',
    categorySlug: 'bike-repair',
    photoUrl: IMG.bike,
    address: 'Main Road, Nehru Nagar, Bhilai, Chhattisgarh',
    latitude: 21.1630, longitude: 81.3540,
    openTime: '09:00', closeTime: '20:00',
    rating: 4.6, reviewCount: 128,
    services: [
      { name: 'General Bike Service', nameHi: 'बाइक की पूरी सर्विसिंग', price: 499, durationMin: 60 },
      { name: 'Puncture Repair', nameHi: 'पंचर रिपेयर', price: 80, durationMin: 20 },
      { name: 'Engine Oil Change', nameHi: 'इंजन ऑयल चेंज', price: 450, durationMin: 30 },
      { name: 'Bike Wash', nameHi: 'बाइक धुलाई', price: 150, durationMin: 30 },
    ],
  },
  {
    key: 'sharmaElectrical',
    owner: { phone: '9811100201', name: 'Ramesh Sharma', docNumber: 'XXXX XXXX 5102' },
    name: 'Sharma Electrical Services',
    categorySlug: 'electrician',
    photoUrl: IMG.electrician,
    address: 'Near Bus Stand, Supela, Bhilai, Chhattisgarh',
    latitude: 21.2138, longitude: 81.3832,
    openTime: '08:00', closeTime: '20:00',
    rating: 4.5, reviewCount: 86,
    services: [
      { name: 'Fan Installation', nameHi: 'पंखा फिटिंग', price: 250, durationMin: 30 },
      { name: 'House Wiring Check', nameHi: 'घर की वायरिंग जांच', price: 600, durationMin: 60 },
      { name: 'MCB / Fuse Repair', nameHi: 'एमसीबी / फ्यूज रिपेयर', price: 300, durationMin: 30 },
      { name: 'Inverter Repair', nameHi: 'इन्वर्टर रिपेयर', price: 500, durationMin: 45 },
    ],
  },
  {
    key: 'vermaPlumbing',
    owner: { phone: '9811100202', name: 'Dinesh Verma', docNumber: 'XXXX XXXX 6234' },
    name: 'Verma Plumbing Works',
    categorySlug: 'plumber',
    photoUrl: IMG.plumber,
    address: 'Plot 14, Vaishali Nagar, Bhilai, Chhattisgarh',
    latitude: 21.2035, longitude: 81.3620,
    openTime: '08:00', closeTime: '19:00',
    rating: 4.4, reviewCount: 64,
    services: [
      { name: 'Tap Repair / Replacement', nameHi: 'नल रिपेयर', price: 200, durationMin: 30 },
      { name: 'Pipe Leakage Fix', nameHi: 'पाइप लीक रिपेयर', price: 350, durationMin: 45 },
      { name: 'Bathroom Fitting', nameHi: 'बाथरूम फिटिंग', price: 700, durationMin: 90 },
      { name: 'Water Tank Cleaning', nameHi: 'पानी की टंकी सफाई', price: 900, durationMin: 120 },
    ],
  },
  {
    key: 'kisanAgro',
    owner: { phone: '9811100203', name: 'Balram Patel', docNumber: 'XXXX XXXX 7145' },
    name: 'Kisan Agro Services',
    categorySlug: 'farmer',
    photoUrl: IMG.farmer,
    address: 'Utai Road, Bhilai, Chhattisgarh',
    latitude: 21.1904, longitude: 81.3890,
    openTime: '07:00', closeTime: '18:00',
    rating: 4.7, reviewCount: 52,
    services: [
      { name: 'Tractor Repair', nameHi: 'ट्रैक्टर रिपेयर', price: 800, durationMin: 90 },
      { name: 'Seed Drill Maintenance', nameHi: 'सीड ड्रिल मेंटेनेंस', price: 500, durationMin: 60 },
      { name: 'Spray Pump Repair', nameHi: 'स्प्रे पंप रिपेयर', price: 300, durationMin: 45 },
      { name: 'Irrigation Pump Check', nameHi: 'सिंचाई पंप जांच', price: 400, durationMin: 60 },
    ],
  },
  {
    key: 'shineCarWash',
    owner: { phone: '9811100204', name: 'Vikas Sonkar', docNumber: 'XXXX XXXX 8267' },
    name: 'Shine Car Wash & Detailing',
    categorySlug: 'car-wash',
    photoUrl: IMG.carwash,
    address: 'Kohka Road, Junwani, Bhilai, Chhattisgarh',
    latitude: 21.1690, longitude: 81.3720,
    openTime: '09:00', closeTime: '20:00',
    rating: 4.3, reviewCount: 97,
    services: [
      { name: 'Car Wash (Hatchback)', nameHi: 'कार वॉश (हैचबैक)', price: 300, durationMin: 30 },
      { name: 'Car Wash (SUV)', nameHi: 'कार वॉश (एसयूवी)', price: 450, durationMin: 40 },
      { name: 'Interior Cleaning', nameHi: 'अंदर की सफाई', price: 700, durationMin: 60 },
      { name: 'Full Body Polish', nameHi: 'फुल बॉडी पॉलिश', price: 1500, durationMin: 120 },
    ],
  },
  {
    key: 'glowSalon',
    owner: { phone: '9876543213', name: 'Anjali Mehta', docNumber: 'XXXX XXXX 9378' },
    name: 'Glow Salon & Spa',
    categorySlug: 'salon',
    photoUrl: IMG.salon,
    address: 'Shopping Centre, Sector 10, Bhilai, Chhattisgarh',
    latitude: 21.1570, longitude: 81.3610,
    openTime: '10:00', closeTime: '20:00',
    rating: 4.8, reviewCount: 143,
    services: [
      { name: 'Haircut (Men)', nameHi: 'हेयरकट (पुरुष)', price: 150, durationMin: 30 },
      { name: 'Haircut & Styling (Women)', nameHi: 'हेयरकट और स्टाइलिंग (महिला)', price: 500, durationMin: 60 },
      { name: 'Facial', nameHi: 'फेशियल', price: 600, durationMin: 45 },
      { name: 'Hair Spa', nameHi: 'हेयर स्पा', price: 800, durationMin: 60 },
    ],
  },
  {
    key: 'quickFix',
    owner: { phone: '9811100205', name: 'Imran Khan', docNumber: 'XXXX XXXX 1490' },
    name: 'QuickFix Electrician & AC',
    categorySlug: 'electrician',
    photoUrl: IMG.electrician,
    address: 'Smriti Nagar, Bhilai, Chhattisgarh',
    latitude: 21.1740, longitude: 81.3450,
    openTime: '09:00', closeTime: '21:00',
    rating: 4.2, reviewCount: 41,
    services: [
      { name: 'AC Service', nameHi: 'एसी सर्विस', price: 599, durationMin: 60 },
      { name: 'AC Gas Refill', nameHi: 'एसी गैस रिफिल', price: 1800, durationMin: 90 },
      { name: 'Switch / Socket Repair', nameHi: 'स्विच / सॉकेट रिपेयर', price: 150, durationMin: 20 },
      { name: 'Cooler Repair', nameHi: 'कूलर रिपेयर', price: 350, durationMin: 45 },
    ],
  },
  {
    key: 'speedyBike',
    owner: { phone: '9811100206', name: 'Deepak Sahu', docNumber: 'XXXX XXXX 2511' },
    name: 'Speedy Bike Service',
    categorySlug: 'bike-repair',
    photoUrl: IMG.bike2,
    address: 'Station Road, Durg, Chhattisgarh',
    latitude: 21.1910, longitude: 81.2880,
    openTime: '09:00', closeTime: '20:00',
    rating: 4.1, reviewCount: 37,
    services: [
      { name: 'Basic Bike Service', nameHi: 'बेसिक बाइक सर्विस', price: 399, durationMin: 45 },
      { name: 'Chain Sprocket Cleaning', nameHi: 'चेन स्प्रोकेट सफाई', price: 150, durationMin: 20 },
      { name: 'Brake Adjustment', nameHi: 'ब्रेक एडजस्टमेंट', price: 120, durationMin: 20 },
      { name: 'Clutch Plate Repair', nameHi: 'क्लच प्लेट रिपेयर', price: 900, durationMin: 90 },
    ],
  },
];

const COUPONS = [
  { code: 'WELCOME10', type: 'PERCENT', value: 10, minAmount: 300, maxDiscount: 100, usageLimit: 500, usedCount: 1 },
  { code: 'FLAT50', type: 'FLAT', value: 50, minAmount: 400, maxDiscount: null, usageLimit: 200, usedCount: 1 },
  { code: 'SAVE20', type: 'PERCENT', value: 20, minAmount: 500, maxDiscount: 150, usageLimit: 100, usedCount: 0 },
];

const BOOKINGS = [
  {
    customer: '9876543210', shop: 'yadavBike', services: ['General Bike Service', 'Engine Oil Change'],
    status: 'COMPLETED', dayOffset: -6, startTime: '10:00', payment: { method: 'UPI', txn: 'UPI-DEMO-1001' },
    notes: 'Full service before a trip.', review: { rating: 5, comment: 'Very good service and fair price.' },
  },
  {
    customer: '9876543211', shop: 'glowSalon', services: ['Haircut & Styling (Women)', 'Facial'],
    status: 'COMPLETED', dayOffset: -5, startTime: '11:00', payment: { method: 'ONLINE', txn: 'PAY-DEMO-2002' },
    review: { rating: 5, comment: 'Loved the haircut. Clean salon and polite staff.' },
  },
  {
    customer: '9811100301', shop: 'shineCarWash', services: ['Car Wash (SUV)'],
    status: 'COMPLETED', dayOffset: -4, startTime: '15:00', payment: { method: 'CASH' },
    review: { rating: 4, comment: 'Good wash, took a little time.' },
  },
  {
    customer: '9811100302', shop: 'vermaPlumbing', services: ['Pipe Leakage Fix', 'Tap Repair / Replacement'],
    status: 'COMPLETED', dayOffset: -3, startTime: '12:00', payment: { method: 'CASH' },
    review: { rating: 4, comment: 'Leak fixed quickly.' },
  },
  {
    customer: '9876543210', shop: 'sharmaElectrical', services: ['Fan Installation', 'MCB / Fuse Repair'],
    status: 'COMPLETED', dayOffset: -2, startTime: '16:30', payment: { method: 'UPI', txn: 'UPI-DEMO-1005' },
    review: { rating: 5, comment: 'Neat work and on time.' },
  },
  {
    customer: '9876543211', shop: 'glowSalon', services: ['Hair Spa'],
    status: 'COMPLETED', dayOffset: -1, startTime: '10:30', payment: { method: 'UPI', txn: 'UPI-DEMO-1006' },
  },
  {
    customer: '9811100301', shop: 'yadavBike', services: ['Puncture Repair', 'Bike Wash'],
    status: 'CONFIRMED', dayOffset: 1, startTime: '10:00', payment: { method: 'CASH' },
    chat: [
      { from: 'customer', text: 'Hi, can I get the bike wash with the puncture repair?' },
      { from: 'owner', text: 'Yes sir, both will be done. Please come at 10 AM.' },
      { from: 'customer', text: 'Thank you, I will be there on time.' },
    ],
  },
  {
    customer: '9811100302', shop: 'kisanAgro', services: ['Irrigation Pump Check'],
    status: 'CONFIRMED', dayOffset: 1, startTime: '14:00', payment: { method: 'ONLINE', txn: 'PAY-DEMO-2008' },
  },
  {
    customer: '9876543210', shop: 'quickFix', services: ['AC Service'],
    status: 'CONFIRMED', dayOffset: 2, startTime: '11:00', payment: { method: 'UPI', txn: 'UPI-DEMO-1009' },
    coupon: 'FLAT50', notes: 'Split AC in the bedroom.',
    chat: [
      { from: 'customer', text: 'Is tomorrow 11 AM free for AC service?' },
      { from: 'owner', text: 'Yes sir, our technician will reach at 11 AM.' },
    ],
  },
  {
    customer: '9811100302', shop: 'speedyBike', services: ['Basic Bike Service'],
    status: 'ACCEPTED', dayOffset: 2, startTime: '12:30',
  },
  {
    customer: '9876543211', shop: 'shineCarWash', services: ['Interior Cleaning'],
    status: 'PENDING', dayOffset: 3, startTime: '16:00',
  },
  {
    customer: '9876543210', shop: 'vermaPlumbing', services: ['Water Tank Cleaning'],
    status: 'PENDING', dayOffset: 3, startTime: '09:30', notes: 'Tank is on the terrace.',
  },
  {
    customer: '9811100301', shop: 'sharmaElectrical', services: ['House Wiring Check'],
    status: 'CANCELLED', dayOffset: 2, startTime: '17:00',
  },
  {
    customer: '9811100302', shop: 'yadavBike', services: ['Engine Oil Change'],
    status: 'REJECTED', dayOffset: 2, startTime: '18:00',
  },
  {
    customer: '9876543211', shop: 'sharmaElectrical', services: ['Fan Installation'],
    status: 'COMPLETED', dayOffset: 0, startTime: '10:00', payment: { method: 'CASH' }, createdDaysAgo: 0,
    review: { rating: 5, comment: 'Quick response and good work.' },
  },
  {
    customer: '9876543210', shop: 'speedyBike', services: ['Brake Adjustment'],
    status: 'COMPLETED', dayOffset: 0, startTime: '12:00', payment: { method: 'CASH' }, createdDaysAgo: 0,
  },
];

function dateOnly(offsetDays) {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate() + offsetDays));
}

function addMinutes(t, mins) {
  const [h, m] = t.split(':').map(Number);
  const total = h * 60 + m + mins;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

async function main() {
  const now = new Date();
  const cats = await prisma.category.findMany();
  const catBySlug = Object.fromEntries(cats.map(c => [c.slug, c]));

  // Demo users
  const customerByPhone = {};
  for (const c of CUSTOMERS) {
    const data = {
      name: c.name, role: 'CUSTOMER', email: c.email,
      locationLabel: 'Bhilai', latitude: 21.209, longitude: 81.378,
    };
    customerByPhone[c.phone] = await prisma.user.upsert({
      where: { phone: c.phone }, update: data, create: { phone: c.phone, ...data },
    });
  }

  const ownerByPhone = {};
  for (const s of SHOPS) {
    const o = s.owner;
    const data = {
      name: o.name, role: 'OWNER', locationLabel: s.address, latitude: s.latitude, longitude: s.longitude,
    };
    const user = await prisma.user.upsert({
      where: { phone: o.phone }, update: data, create: { phone: o.phone, ...data },
    });
    ownerByPhone[o.phone] = user;
    const kyc = {
      fullName: o.name, address: s.address, city: 'Bhilai', docType: 'AADHAAR', docNumber: o.docNumber,
      docPhotoUrl: docImg('Aadhaar Card'), selfieUrl: docImg('Selfie'), status: 'APPROVED',
      rejectionReason: null, reviewedAt: new Date(now.getTime() - 10 * DAY),
      submittedAt: new Date(now.getTime() - 11 * DAY),
    };
    await prisma.kyc.upsert({ where: { userId: user.id }, update: kyc, create: { userId: user.id, ...kyc } });
  }

  // Remove old demo records so the script can run again safely.
  const demoUserIds = [...Object.values(customerByPhone), ...Object.values(ownerByPhone)].map(u => u.id);
  const demoOwnerIds = Object.values(ownerByPhone).map(u => u.id);
  const oldShops = await prisma.shop.findMany({ where: { ownerId: { in: demoOwnerIds } }, select: { id: true } });
  const oldShopIds = oldShops.map(s => s.id);
  const oldBookings = await prisma.booking.findMany({
    where: { OR: [{ customerId: { in: demoUserIds } }, { shopId: { in: oldShopIds } }] },
    select: { id: true },
  });
  const oldBookingIds = oldBookings.map(b => b.id);
  await prisma.review.deleteMany({ where: { OR: [{ bookingId: { in: oldBookingIds } }, { customerId: { in: demoUserIds } }, { shopId: { in: oldShopIds } }] } });
  await prisma.chat.deleteMany({ where: { OR: [{ customerId: { in: demoUserIds } }, { shopId: { in: oldShopIds } }] } });
  await prisma.bookingService.deleteMany({ where: { bookingId: { in: oldBookingIds } } });
  await prisma.payment.deleteMany({ where: { bookingId: { in: oldBookingIds } } });
  await prisma.commission.deleteMany({ where: { bookingId: { in: oldBookingIds } } });
  await prisma.notification.deleteMany({ where: { userId: { in: demoUserIds } } });
  await prisma.booking.deleteMany({ where: { id: { in: oldBookingIds } } });
  await prisma.timeSlot.deleteMany({ where: { shopId: { in: oldShopIds } } });
  await prisma.shopAvailability.deleteMany({ where: { shopId: { in: oldShopIds } } });
  await prisma.service.deleteMany({ where: { shopId: { in: oldShopIds } } });
  await prisma.media.deleteMany({ where: { shopId: { in: oldShopIds } } });
  await prisma.shop.deleteMany({ where: { id: { in: oldShopIds } } });

  // Shops + services
  const shopByKey = {};
  const serviceByKey = {};
  for (const s of SHOPS) {
    const owner = ownerByPhone[s.owner.phone];
    const shop = await prisma.shop.create({
      data: {
        ownerId: owner.id, categoryId: catBySlug[s.categorySlug]?.id || null,
        name: s.name, ownerName: s.owner.name, photoUrl: s.photoUrl, address: s.address,
        latitude: s.latitude, longitude: s.longitude, phone: s.owner.phone,
        openTime: s.openTime, closeTime: s.closeTime,
        rating: s.rating, reviewCount: s.reviewCount,
        isActive: true, isApproved: true, isBlocked: false,
        services: {
          create: s.services.map(sv => ({
            name: sv.name, nameHi: sv.nameHi, price: sv.price, durationMin: sv.durationMin || 30,
          })),
        },
      },
      include: { services: true },
    });
    shopByKey[s.key] = shop;
    serviceByKey[s.key] = Object.fromEntries(shop.services.map(sv => [sv.name, sv]));
  }

  // Coupons
  const coupons = {};
  for (const c of COUPONS) {
    const data = {
      ...c, validFrom: new Date(now.getTime() - 7 * DAY), validTo: new Date(now.getTime() + 60 * DAY),
      isActive: true,
    };
    coupons[c.code] = await prisma.coupon.upsert({ where: { code: c.code }, update: data, create: data });
  }

  // Bookings, slots, payments, commissions, reviews, chats
  let created = 0;
  for (const b of BOOKINGS) {
    const shop = shopByKey[b.shop];
    const customer = customerByPhone[b.customer];
    const services = b.services.map(n => serviceByKey[b.shop][n]);
    if (services.some(s => !s)) throw new Error(`Unknown service in booking for ${b.shop}: ${b.services.join(', ')}`);

    const base = services.reduce((s, x) => s + x.price, 0);
    let discount = 0;
    let couponId = null;
    if (b.coupon) {
      const c = coupons[b.coupon];
      discount = c.type === 'PERCENT' ? Math.min(base * (c.value / 100), c.maxDiscount || Infinity) : c.value;
      couponId = c.id;
    }
    const total = Math.max(0, base - discount);
    const commission = computeCommission(total);
    const date = dateOnly(b.dayOffset);
    const startTime = b.startTime;
    const endTime = addMinutes(startTime, 30);
    const slotWhere = { shopId_date_startTime: { shopId: shop.id, date, startTime } };
    const holdsSlot = !['CANCELLED', 'REJECTED'].includes(b.status);
    const slot = await prisma.timeSlot.upsert({
      where: slotWhere,
      update: { isBooked: holdsSlot, isAvailable: true },
      create: { shopId: shop.id, date, startTime, endTime, isBooked: holdsSlot, isAvailable: true },
    });

    const daysAgo = b.createdDaysAgo ?? (b.dayOffset <= 0 ? Math.abs(b.dayOffset) + 1 : 1);
    const createdAt = new Date(now.getTime() - daysAgo * DAY);

    const booking = await prisma.booking.create({
      data: {
        customerId: customer.id, shopId: shop.id, timeSlotId: holdsSlot ? slot.id : null,
        date, startTime, status: b.status, notes: b.notes || null,
        couponId, discount, totalAmount: total, commission, createdAt,
        services: { create: services.map(s => ({ serviceId: s.id, price: s.price })) },
      },
    });
    created += 1;

    if (holdsSlot || b.payment) {
      await prisma.commission.create({ data: { bookingId: booking.id, amount: commission, rate: 0.10, createdAt } });
    }
    if (b.payment) {
      await prisma.payment.create({
        data: {
          bookingId: booking.id, method: b.payment.method, status: 'PAID',
          amount: total, transactionId: b.payment.txn || null, createdAt,
        },
      });
    }
    if (b.review) {
      await prisma.review.create({
        data: {
          customerId: customer.id, shopId: shop.id, bookingId: booking.id,
          rating: b.review.rating, comment: b.review.comment,
          createdAt: new Date(Math.min(now.getTime() - 3600000, date.getTime() + 6 * 3600 * 1000)),
        },
      });
    }
    if (b.chat && b.chat.length) {
      const chat = await prisma.chat.create({
        data: { customerId: customer.id, shopId: shop.id, bookingId: booking.id, createdAt, updatedAt: createdAt },
      });
      let t = createdAt.getTime();
      for (const m of b.chat) {
        t += 2 * 60 * 1000;
        await prisma.message.create({
          data: {
            chatId: chat.id, senderId: m.from === 'owner' ? shop.ownerId : customer.id,
            type: 'TEXT', content: m.text, isRead: true,
            createdAt: new Date(Math.min(t, now.getTime() - 60000)),
          },
        });
      }
    }
  }

  // A few notifications for the demo customers and providers
  const notifications = [
    { userId: customerByPhone['9876543210'].id, title: 'Booking confirmed', body: 'Your AC Service booking is confirmed.', type: 'BOOKING', hoursAgo: 5 },
    { userId: customerByPhone['9876543211'].id, title: 'Booking completed', body: 'Your Fan Installation booking is completed. Please rate your experience.', type: 'BOOKING', hoursAgo: 3 },
    { userId: ownerByPhone['9876543212'].id, title: 'New booking', body: 'You have a new booking for tomorrow at 10:00 AM.', type: 'BOOKING', hoursAgo: 6 },
    { userId: ownerByPhone['9876543213'].id, title: 'Payment received', body: 'Payment for Haircut & Styling is received.', type: 'PAYMENT', hoursAgo: 20 },
  ];
  for (const n of notifications) {
    await prisma.notification.create({
      data: {
        userId: n.userId, title: n.title, body: n.body, type: n.type, isRead: false,
        createdAt: new Date(now.getTime() - n.hoursAgo * 60 * 60 * 1000),
      },
    });
  }

  const counts = {
    shops: await prisma.shop.count(),
    services: await prisma.service.count(),
    customers: await prisma.user.count({ where: { role: 'CUSTOMER' } }),
    owners: await prisma.user.count({ where: { role: 'OWNER' } }),
    demoBookings: created,
    bookings: await prisma.booking.count(),
    payments: await prisma.payment.count(),
    reviews: await prisma.review.count(),
    coupons: await prisma.coupon.count(),
  };
  console.log('Demo data seeded:', counts);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
