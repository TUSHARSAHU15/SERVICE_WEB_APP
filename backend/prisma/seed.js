const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

async function main() {
  const cats = [
    { name: 'Bike Repair', nameHi: 'बाइक रिपेयर', slug: 'bike-repair', icon: '🔧' },
    { name: 'Electrician', nameHi: 'इलेक्ट्रिशियन', slug: 'electrician', icon: '⚡' },
    { name: 'Plumber', nameHi: 'प्लंबर', slug: 'plumber', icon: '🚰' },
    { name: 'Farmer', nameHi: 'किसान', slug: 'farmer', icon: '🌾' },
    { name: 'Car Wash', nameHi: 'कार वॉश', slug: 'car-wash', icon: '🧼' },
    { name: 'Salon', nameHi: 'सैलून', slug: 'salon', icon: '✂️' },
  ];
  for (const c of cats) {
    await prisma.category.upsert({ where: { slug: c.slug }, update: { name: c.name, nameHi: c.nameHi, icon: c.icon }, create: c });
  }
  // remove any categories not in the approved list
  const keepSlugs = cats.map(c => c.slug);
  const old = await prisma.category.findMany({ where: { slug: { notIn: keepSlugs } } });
  for (const c of old) {
    await prisma.shop.updateMany({ where: { categoryId: c.id }, data: { categoryId: null } });
    await prisma.category.delete({ where: { id: c.id } });
  }
  // admin
  const exists = await prisma.admin.findUnique({ where: { email: 'admin@bookingapp.com' } });
  if (!exists) {
    await prisma.admin.create({ data: { email: 'admin@bookingapp.com', name: 'Admin', password: await bcrypt.hash('admin123', 10) } });
  }
  console.log('Seeded');
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());