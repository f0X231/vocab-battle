import { parseMatchRef, parseQueueJoin, parseRoundAnswer, type PvpServerToClientEvents } from '@vocab-battle/game-core';
import { INITIAL_PVP_STATE, isInMatch, pvpReducer, type PvpAction, type PvpBattleState } from '../../store/pvpBattle';
import type { PvpSocket } from './pvpSocket';

/** server ตัด socket เอง (เช่น restart) — socket.io ไม่ต่อใหม่ให้ในกรณีนี้ */
export const SERVER_DROP_RETRY_MS = 1000;

export interface PvpSessionOptions {
  socket: PvpSocket;
  /** นาฬิกาของเครื่อง (monotonic) */
  now: () => number;
  /** ขอ token ใหม่ (Guest login) — ต้องไม่ reject */
  refreshToken: () => Promise<void>;
}

/**
 * ผูก Socket.io กับ pvpReducer: ส่งคำสั่งของผู้เล่น, รับ event, จัดการหลุด/กลับเข้าห้อง
 * ไม่รู้จัก React — hook `usePvpBattle` subscribe จาก store นี้
 */
export function createPvpSession({ socket, now, refreshToken }: PvpSessionOptions) {
  let state: PvpBattleState = INITIAL_PVP_STATE;
  const listeners = new Set<() => void>();
  let disposed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  let characterId = '';
  /** ได้รับ match:found / match:resume ตั้งแต่เชื่อมต่อรอบนี้แล้วหรือยัง */
  let matchSeen = false;
  /** กดยกเลิกคิวแล้ว รอ server ยืนยัน — ถ้าจับคู่ได้พอดีให้ออกจากห้องนั้น */
  let cancelling = false;
  /** กดออกจากแมตช์นี้แล้ว — ถ้ากลับเข้ามาได้ต้องออกจริง ไม่ดึงผู้เล่นกลับเข้าห้อง */
  let leavingMatchId: string | null = null;
  let replaced = false;
  let tokenRefreshed = false;

  function dispatch(action: PvpAction): void {
    if (disposed) return;
    const next = pvpReducer(state, action);
    if (next === state) return;
    state = next;
    listeners.forEach((l) => l());
  }

  // ---------- ส่ง: ส่งเฉพาะตอนต่ออยู่ ไม่งั้น socket.io จะ buffer ไว้ส่งทีหลังเมื่อคำสั่งหมดความหมายแล้ว ----------

  function sendJoin(): void {
    const payload = parseQueueJoin({ characterId });
    if (!payload) {
      dispatch({ type: 'idle', notice: 'INVALID_PAYLOAD' });
      return;
    }
    socket.emit('queue:join', payload, (res) => {
      if (res.ok || state.stage !== 'QUEUED') return;
      // ห้องเก่าที่กำลังออก: sendLeave จะเข้าคิวให้ใหม่เมื่อออกเสร็จ
      if (res.error.code === 'ALREADY_IN_MATCH' && leavingMatchId) return;
      dispatch({ type: 'idle', notice: res.error.code });
    });
  }

  function sendLeave(matchId: string): void {
    const payload = parseMatchRef({ matchId });
    if (!payload) return;
    socket.emit('match:leave', payload, () => {
      if (leavingMatchId === matchId) leavingMatchId = null;
      if (state.stage === 'QUEUED') sendJoin();
    });
  }

  // ---------- รับ ----------

  function onMatch(type: 'match:found' | 'match:resume') {
    return (message: Parameters<PvpServerToClientEvents[typeof type]>[0]) => {
      matchSeen = true;
      const unwanted = message.matchId === leavingMatchId || (type === 'match:found' && cancelling);
      if (unwanted) {
        leavingMatchId = message.matchId;
        sendLeave(message.matchId);
        if (!isInMatch(state)) return;
      }
      dispatch({ type, message, nowMs: now() } as PvpAction);
    };
  }
  socket.on('match:found', onMatch('match:found'));
  socket.on('match:resume', onMatch('match:resume'));

  const forward = <E extends Exclude<keyof PvpServerToClientEvents, 'session:replaced'>>(type: E) =>
    // type ของ message ผูกกับ type แล้วในลายเซ็น แต่ TS จับคู่ union แบบ generic ไม่ได้
    ((message: unknown) => dispatch({ type, message, nowMs: now() } as PvpAction)) as never;
  for (const type of [
    'match:cancelled',
    'match:start',
    'round:question',
    'round:pending',
    'round:result',
    'match:end',
    'opponent:disconnected',
    'opponent:reconnected',
  ] as const) {
    socket.on(type, forward(type));
  }

  socket.on('session:replaced', () => {
    replaced = true;
    dispatch({ type: 'idle', notice: 'SESSION_REPLACED' });
  });

  socket.on('connect', () => {
    matchSeen = false;
    cancelling = false;
    tokenRefreshed = false;
    dispatch({ type: 'connection', connection: 'online' });
    if (state.stage === 'QUEUED') {
      sendJoin(); // หลุดระหว่างรอคิว = server เอาออกจากคิวแล้ว
    } else if (isInMatch(state)) {
      // server ส่ง match:resume ทันทีที่ต่อได้ ก่อนตอบคำสั่งใด ๆ → ถ้า ack นี้มาก่อน แปลว่าไม่มีแมตช์แล้ว
      socket.emit('queue:leave', () => {
        if (!matchSeen && isInMatch(state)) dispatch({ type: 'idle', notice: 'MATCH_GONE' });
      });
    }
  });

  socket.on('disconnect', (reason) => {
    dispatch({ type: 'connection', connection: replaced ? 'stopped' : 'retrying' });
    if (reason === 'io server disconnect' && !replaced) {
      retryTimer = setTimeout(() => socket.connect(), SERVER_DROP_RETRY_MS);
    }
  });

  socket.on('connect_error', (err) => {
    if (socket.active) {
      dispatch({ type: 'connection', connection: 'retrying' });
      return;
    }
    // server ปฏิเสธ handshake: ขอ token ใหม่ให้เองหนึ่งครั้ง ถ้ายังไม่ผ่านให้ผู้เล่นกดเอง
    if (err.message === 'UNAUTHORIZED' && !tokenRefreshed) {
      tokenRefreshed = true;
      refreshToken().then(() => {
        if (!disposed) socket.connect();
      });
      return;
    }
    dispatch({ type: 'connection', connection: 'stopped' });
    dispatch({ type: 'idle', notice: err.message === 'UNAUTHORIZED' ? 'UNAUTHORIZED' : 'INTERNAL_ERROR' });
  });

  return {
    getState: () => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** เริ่มเชื่อมต่อ หรือลองใหม่หลัง connection = 'stopped' */
    connect(): void {
      replaced = false;
      tokenRefreshed = false;
      dispatch({ type: 'connection', connection: 'connecting' });
      socket.connect();
    },

    findMatch(id: string): void {
      if (isInMatch(state) || state.stage === 'QUEUED') return;
      characterId = id;
      dispatch({ type: 'queued' });
      if (socket.connected) sendJoin();
    },

    /** เปลี่ยนตัวละครระหว่างรอคิว (server คงลำดับคิวเดิม) */
    changeCharacter(id: string): void {
      if (state.stage !== 'QUEUED' || id === characterId) return;
      characterId = id;
      if (socket.connected) sendJoin();
    },

    cancelQueue(): void {
      if (state.stage !== 'QUEUED') return;
      dispatch({ type: 'idle' });
      if (!socket.connected) return;
      cancelling = true;
      socket.emit('queue:leave', () => {
        cancelling = false;
      });
    },

    ready(): void {
      const payload = parseMatchRef({ matchId: state.matchId });
      if (state.stage !== 'READY' || state.readySent || !payload || !socket.connected) return;
      dispatch({ type: 'readySent' });
      socket.emit('room:ready', payload);
    },

    answer(choiceIndex: number): void {
      const questionId = state.question?.question.questionId;
      const payload = parseRoundAnswer({ matchId: state.matchId, questionId, choiceIndex });
      if (state.stage !== 'BATTLE' || !payload || state.question?.answer || !socket.connected) return;
      dispatch({ type: 'picked', questionId: payload.questionId, choiceIndex });
      socket.emit('round:answer', payload, (res) => {
        if (res.ok) dispatch({ type: 'answered', answer: res.answer });
      });
    },

    /** ออกกลางแมตช์ = แพ้ (GAME_DESIGN §3.6) — ผลมาจาก server ผ่าน match:end */
    leaveMatch(): void {
      if (!isInMatch(state) || !state.matchId) return;
      leavingMatchId = state.matchId;
      if (socket.connected) sendLeave(state.matchId);
      else dispatch({ type: 'idle', notice: 'LEFT_OFFLINE' });
    },

    /** ปิดหน้าสรุปผล / ข้อความแจ้งเตือน */
    backToLobby(): void {
      if (state.stage === 'ENDED' || state.stage === 'IDLE') dispatch({ type: 'idle' });
    },

    dispose(): void {
      disposed = true;
      clearTimeout(retryTimer);
      listeners.clear();
      socket.off();
      socket.disconnect();
    },
  };
}

export type PvpSession = ReturnType<typeof createPvpSession>;
