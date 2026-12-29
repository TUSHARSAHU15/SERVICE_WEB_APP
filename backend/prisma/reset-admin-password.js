// Sets a new password for an admin account.
// Usage: node prisma/reset-admin-password.js <email> [newPassword]
// When no password is given, a random one is generated and printed once.
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2] || 'admin@bookingapp.com';
  const password = process.argv[3] || `ApnaMistri-${crypto.randomBytes(9).toString('base64url')}`;
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (!admin) throw new Error(`Admin not found: ${email}`);
  await prisma.admin.update({ where: { email }, data: { password: await bcrypt.hash(password, 10) } });
  console.log(`Password updated for ${email}`);
  console.log(`New password: ${password}`);
}

main()
  .catch((e) => { console.error(e.message || e); process.exit(1); })
  .finally(() => prisma.$disconnect());
