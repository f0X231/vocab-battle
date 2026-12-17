import { Server as SocketIOServer } from 'socket.io';
import { buildApp } from './app';
import { env } from './config/env';

async function main() {
  const app = await buildApp();

  // Socket.io ใช้ HTTP server ตัวเดียวกับ Fastify (Monolith: process เดียว)
  const io = new SocketIOServer(app.server, {
    cors: { origin: env.corsOrigin },
  });

  io.on('connection', (socket) => {
    app.log.info({ socketId: socket.id }, 'socket connected');
    // TODO(phase-4): registerGameRoomHandlers(io, socket) จาก modules/game-room
    // Server-authoritative: ห้ามเชื่อ damage/hp ที่ client ส่งมา — คำนวณด้วย @vocab-battle/game-core เท่านั้น
  });

  const shutdown = async () => {
    io.close();
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: env.port, host: '0.0.0.0' });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
