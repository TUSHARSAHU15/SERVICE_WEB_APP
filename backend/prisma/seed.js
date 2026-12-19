const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

async function main() {
  const cats = [
    { name: 'Salon', nameHi: 'सैलून', slug: 'salon' },
    { name: 'Doctor', nameHi: 'डॉक्टर', slug: 'doctor' },
    { name: 'Car Wash', nameHi: 'कार वॉश', slug: 'car-wash' },
    { name: 'Hall', nameHi: 'हॉल', slug: 'hall' },
    { name: 'Bike Service', nameHi: 'बाइक सर्विस', slug: 'bike-service' },
    { name: 'Other', nameHi: 'अन्य', slug: 'other' },
  ];
  for (const c of cats) {
    await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: c });
  }
  // admin
  const exists = await prisma.admin.findUnique({ where: { email: 'admin@bookingapp.com' } });
  if (!exists) {
    await prisma.admin.create({ data: { email: 'admin@bookingapp.com', name: 'Admin', password: await bcrypt.hash('admin123', 10) } });
  }
  console.log('Seeded');
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());