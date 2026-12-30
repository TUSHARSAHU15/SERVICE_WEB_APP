require('dotenv').config();
const http = require('http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const app = require('./app');
const prisma = require('./config/prisma');
const { reassignStaleBookings } = require('./utils/reassign');

const PORT = process.env.PORT || 4000;
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Authenticate Socket.IO connections with JWT
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) return next(new Error('Unauthorized'));
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== 'ADMIN' && payload.userId) {
      const user = await prisma.user.findUnique({ where: { id: payload.userId }, select: { isBlocked: true } });
      if (!user || user.isBlocked) return next(new Error('Forbidden'));
    }
    socket.user = payload;
    next();
  } catch (e) {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  socket.on('join', async (chatId) => {
    if (!chatId) return;
    try {
      const chat = await prisma.chat.findUnique({
        where: { id: String(chatId) },
        include: { shop: { select: { ownerId: true } } },
      });
      if (!chat) return;
      const isParticipant =
        socket.user.role === 'ADMIN' ||
        chat.customerId === socket.user.userId ||
        chat.shop?.ownerId === socket.user.userId;
      if (isParticipant) socket.join(`chat:${chat.id}`);
    } catch (e) { /* ignore invalid join */ }
  });

  socket.on('message', (payload) => {
    if (!payload?.chatId) return;
    const room = `chat:${payload.chatId}`;
    if (!socket.rooms.has(room)) return;
    io.to(room).emit('message', { ...payload, senderId: socket.user.userId });
  });

  socket.on('disconnect', () => {});
});

// Automatically reassign unconfirmed bookings every 60 seconds
const sweepTimer = setInterval(() => {
  reassignStaleBookings().catch((e) => console.error('auto-reassign sweep error:', e.message));
}, 60 * 1000);
if (sweepTimer.unref) sweepTimer.unref();

server.listen(PORT, () => {
  console.log(`Booking API running on http://localhost:${PORT}`);
});

process.on('SIGINT', async () => {
  clearInterval(sweepTimer);
  await prisma.$disconnect();
  process.exit(0);
});
