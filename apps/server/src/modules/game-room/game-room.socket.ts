import {
  parseMatchRef,
  parseQueueJoin,
  parseRoundAnswer,
  type PvpAck,
  type PvpClientToServerEvents,
  type PvpConfig,
  type PvpServerToClientEvents,
  type Rng,
} from '@vocab-battle/game-core';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { Server, type DefaultEventsMap, type Socket } from 'socket.io';
import { createVocabRepository } from '../vocab/vocab.repository';
import { createVocabService } from '../vocab/vocab.service';
import { createWordPoolCache } from './game-room.questions';
import { PvpError, createGameRoomService, type GameRoomService } from './game-room.service';

interface SocketData {
  userId: string;
  nickname: string;
}
type PvpServer = Server<PvpClientToServerEvents, PvpServerToClientEvents, DefaultEventsMap, SocketData>;
type PvpSocket = Socket<PvpClientToServerEvents, PvpServerToClientEvents, DefaultEventsMap, SocketData>;

declare module 'fastify' {
  interface FastifyInstance {
    io: PvpServer;
    gameRooms: GameRoomService;
  }
}

export interface GameRoomPluginOptions {
  corsOrigin: string[];
  /** ปรับเวลา/กติกาต่อห้อง (ใช้ในเทส) — ไม่ส่ง = ค่าจาก game-core */
  config?: Partial<PvpConfig>;
  makeRng?: () => Rng;
}

/** Socket.io บน HTTP server เดียวกับ Fastify — ต้อง register หลัง prismaPlugin และ authPlugin */
export const gameRoomPlugin = fp(
  async (app: FastifyInstance, opts: GameRoomPluginOptions) => {
    const io: PvpServer = new Server(app.server, {
      cors: { origin: opts.corsOrigin },
      maxHttpBufferSize: 16 * 1024,
    });

    const vocab = createVocabService(createVocabRepository(app.prisma));
    const getPool = createWordPoolCache(
      async () => (await vocab.getPack()).items,
      (err) => app.log.warn({ err }, 'vocabulary reload failed, using the last loaded pack'),
    );

    /** socket ปัจจุบันของแต่ละผู้ใช้ — มีได้ครั้งละ 1 */
    const active = new Map<string, PvpSocket>();
    const rooms = createGameRoomService({
      getPool,
      send: (userId, event, ...args) => {
        active.get(userId)?.emit(event, ...args);
      },
      onError: (err, matchId) => app.log.error({ err, matchId }, 'game-room error'),
      config: opts.config,
      makeRng: opts.makeRng,
    });

    io.use((socket, next) => {
      authenticate(app, socket).then(
        () => next(),
        (err: unknown) => {
          const unauthorized = err instanceof SocketAuthError;
          if (!unauthorized) app.log.error({ err }, 'socket authentication failed');
          next(new Error(unauthorized ? 'UNAUTHORIZED' : 'INTERNAL_ERROR'));
        },
      );
    });

    io.on('connection', (socket) => {
      const { userId, nickname } = socket.data;
      const isActive = () => active.get(userId) === socket;

      const previous = active.get(userId);
      active.set(userId, socket);
      if (previous) {
        previous.emit('session:replaced');
        previous.disconnect(true);
      }

      socket.on('disconnect', () => {
        if (!isActive()) return; // ถูกแทนด้วย socket ใหม่แล้ว
        active.delete(userId);
        rooms.disconnected(userId);
      });

      /** payload และ ack มาจาก client: เป็นอะไรก็ได้ และ handler ห้ามทำให้ process ล้ม */
      async function handle<P, T extends object>(
        parse: (raw: unknown) => P | null,
        args: unknown[],
        run: (payload: P, reply: (extra: T) => void) => void | Promise<void>,
      ): Promise<void> {
        const last = args.at(-1);
        const ack = typeof last === 'function' ? (last as (res: PvpAck<T>) => void) : () => {};
        const fail = (err: PvpError) => ack({ ok: false, error: { code: err.code, message: err.message } });
        try {
          const payload = parse(args[0]);
          if (payload === null) throw new PvpError('INVALID_PAYLOAD', 'Invalid payload');
          await run(payload, (extra) => ack({ ok: true, ...extra }));
        } catch (err) {
          if (err instanceof PvpError) return fail(err);
          app.log.error({ err, userId }, 'socket handler failed');
          fail(new PvpError('INTERNAL_ERROR', 'Internal server error'));
        }
      }

      socket.on('queue:join', (...args) =>
        void handle(parseQueueJoin, args, async ({ characterId }, reply) => {
          await rooms.joinQueue({ userId, nickname, characterId }, isActive);
          reply({});
        }),
      );
      socket.on('queue:leave', (...args) =>
        void handle(() => ({}), args, (_, reply) => reply({ removed: rooms.leaveQueue(userId) })),
      );
      socket.on('room:ready', (...args) =>
        void handle(parseMatchRef, args, ({ matchId }, reply) => {
          rooms.ready(userId, matchId);
          reply({});
        }),
      );
      socket.on('round:answer', (...args) =>
        void handle(parseRoundAnswer, args, (payload, reply) => {
          rooms.answer(userId, payload, (answer) => reply({ answer }));
        }),
      );
      socket.on('match:leave', (...args) =>
        void handle(parseMatchRef, args, ({ matchId }, reply) => {
          rooms.leaveMatch(userId, matchId);
          reply({});
        }),
      );

      rooms.connected(userId);
    });

    app.decorate('io', io);
    app.decorate('gameRooms', rooms);

    // Fastify เป็นเจ้าของ HTTP server: ตัด socket ก่อน ไม่งั้น app.close() จะรอ connection ที่ค้าง
    app.addHook('preClose', async () => {
      rooms.close();
      io.disconnectSockets(true);
      io.engine.close();
    });
  },
  { name: 'game-room', dependencies: ['prisma', 'auth'] },
);

class SocketAuthError extends Error {}

async function authenticate(app: FastifyInstance, socket: PvpSocket): Promise<void> {
  const token: unknown = socket.handshake.auth.token;
  if (typeof token !== 'string') throw new SocketAuthError('Missing token');
  let sub: unknown;
  try {
    ({ sub } = app.jwt.verify<{ sub?: unknown }>(token));
  } catch {
    throw new SocketAuthError('Invalid or expired token');
  }
  if (typeof sub !== 'string' || sub.length === 0) throw new SocketAuthError('Invalid token payload');
  const user = await app.authService.getUser(sub);
  if (!user) throw new SocketAuthError('User not found');
  socket.data = { userId: user.id, nickname: user.nickname };
}
