import { randomInt as cryptoRandomInt, randomUUID } from 'node:crypto';
import {
  createSeededRng,
  type PlayerSide,
  type PvpConfig,
  type PvpErrorCode,
  type PvpPlayerInfo,
  type PvpServerToClientEvents,
  type Rng,
} from '@vocab-battle/game-core';
import type { WordPool } from './game-room.questions';
import { MatchmakingQueue } from './game-room.queue';
import { GameRoom } from './game-room.room';

/** error ที่ตั้งใจส่งกลับ client ผ่าน ack */
export class PvpError extends Error {
  constructor(
    readonly code: PvpErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PvpError';
  }
}

export type SendToUser = <E extends keyof PvpServerToClientEvents>(
  userId: string,
  event: E,
  ...args: Parameters<PvpServerToClientEvents[E]>
) => void;

export interface GameRoomServiceOptions {
  getPool: () => Promise<WordPool>;
  send: SendToUser;
  onError: (err: unknown, matchId?: string) => void;
  config?: Partial<PvpConfig>;
  makeRng?: () => Rng;
}

interface Seat {
  room: GameRoom;
  side: PlayerSide;
}

/**
 * คิว + ห้องที่กำลังเล่นทั้งหมดของ process นี้ (ADR-012: in-memory, instance เดียว)
 * ผู้ใช้หนึ่งคนอยู่ได้ที่เดียว: ในคิว หรือในห้องเดียว
 */
export function createGameRoomService(opts: GameRoomServiceOptions) {
  const makeRng = opts.makeRng ?? (() => createSeededRng(cryptoRandomInt(2 ** 31)));
  const queue = new MatchmakingQueue();
  const seats = new Map<string, Seat>();
  const rooms = new Set<GameRoom>();

  function openRoom(p1: PvpPlayerInfo, p2: PvpPlayerInfo, pool: WordPool): void {
    const players = { p1, p2 };
    const matchId = randomUUID();
    const room = new GameRoom({
      matchId,
      players,
      pool,
      rng: makeRng(),
      config: opts.config,
      transport: {
        toAll: (event, ...args) => {
          opts.send(p1.userId, event, ...args);
          opts.send(p2.userId, event, ...args);
        },
        toPlayer: (side, event, ...args) => opts.send(players[side].userId, event, ...args),
      },
      onClosed: () => {
        rooms.delete(room);
        seats.delete(p1.userId);
        seats.delete(p2.userId);
      },
      onError: (err) => opts.onError(err, matchId),
    });
    rooms.add(room);
    seats.set(p1.userId, { room, side: 'p1' });
    seats.set(p2.userId, { room, side: 'p2' });
    room.open();
  }

  function seatIn(userId: string, matchId: string): Seat {
    const seat = seats.get(userId);
    if (!seat || seat.room.matchId !== matchId) throw new PvpError('NOT_IN_MATCH', 'You are not in this match');
    return seat;
  }

  return {
    stats: () => ({ queued: queue.size, rooms: rooms.size }),

    /** isActive: ผู้เล่นอาจหลุดระหว่างรอโหลดคลังคำ — ห้ามเอาคนที่ไม่อยู่แล้วเข้าคิว */
    async joinQueue(player: PvpPlayerInfo, isActive: () => boolean): Promise<void> {
      const assertFree = () => {
        if (seats.has(player.userId)) throw new PvpError('ALREADY_IN_MATCH', 'You are already in a match');
      };
      assertFree();
      let pool: WordPool;
      try {
        pool = await opts.getPool();
      } catch (err) {
        opts.onError(err);
        throw new PvpError('VOCAB_UNAVAILABLE', 'Vocabulary is not available right now');
      }
      if (!isActive()) return;
      assertFree();
      queue.join(player);
      const pair = queue.takePair();
      if (pair) openRoom(pair[0], pair[1], pool);
    },

    leaveQueue: (userId: string): boolean => queue.leave(userId),

    ready(userId: string, matchId: string): void {
      const { room, side } = seatIn(userId, matchId);
      room.ready(side);
    },

    leaveMatch(userId: string, matchId: string): void {
      const { room, side } = seatIn(userId, matchId);
      room.leave(side);
    },

    answer(
      userId: string,
      { matchId, ...input }: { matchId: string; questionId: string; choiceIndex: number },
      reply: Parameters<GameRoom['answer']>[2],
    ): void {
      const { room, side } = seatIn(userId, matchId);
      room.answer(side, input, reply);
    },

    /** เชื่อมต่อใหม่ (ครั้งแรก, reconnect หรือแทน socket เดิม) */
    connected(userId: string): void {
      queue.leave(userId); // client ใหม่ไม่รู้ว่าตัวเองเคยอยู่ในคิว — ให้กดเข้าคิวเอง
      const seat = seats.get(userId);
      seat?.room.resume(seat.side);
    },

    disconnected(userId: string): void {
      queue.leave(userId);
      const seat = seats.get(userId);
      seat?.room.disconnect(seat.side);
    },

    close(): void {
      for (const room of rooms) room.dispose();
      rooms.clear();
      seats.clear();
    },
  };
}

export type GameRoomService = ReturnType<typeof createGameRoomService>;
