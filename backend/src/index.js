require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const prisma = require('./config/prisma');

const PORT = process.env.PORT || 4000;
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

io.on('connection', (socket) => {
  socket.on('join', (chatId) => socket.join(`chat:${chatId}`));
  socket.on('message', (payload) => {
    io.to(`chat:${payload.chatId}`).emit('message', payload);
  });
  socket.on('disconnect', () => {});
});

server.listen(PORT, () => {
  console.log(`Booking API running on http://localhost:${PORT}`);
});

process.on('SIGINT', async () => { await prisma.$disconnect(); process.exit(0); });