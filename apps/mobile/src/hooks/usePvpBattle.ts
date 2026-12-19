import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { createPvpSession, createPvpSocket, type CreatePvpSocket, type PvpSession } from '../services/pvp';
import { INITIAL_PVP_STATE } from '../store/pvpBattle';
import { nowMs } from './clock';

/** ความถี่ของการวาดตัวนับเวลา (ผลเกมมาจาก server ไม่ได้ขึ้นกับค่านี้) */
export const PVP_REFRESH_MS = 100;

export interface UsePvpBattleOptions {
  baseUrl: string;
  /** false = ยังไม่มี guest session → ยังไม่เชื่อมต่อ */
  signedIn: boolean;
  getToken: () => string | null;
  refreshToken: () => Promise<void>;
  characterId: string;
  createSocket?: CreatePvpSocket;
  now?: () => number;
}

const noSubscription = () => () => {};
const initialState = () => INITIAL_PVP_STATE;

/** เชื่อมต่อ PvP ตลอดเวลาที่หน้านี้เปิดอยู่ (เปลี่ยน base URL = ต่อใหม่, unmount = ตัดการเชื่อมต่อ) */
export function usePvpBattle({
  baseUrl,
  signedIn,
  getToken,
  refreshToken,
  characterId,
  createSocket = createPvpSocket,
  now = nowMs,
}: UsePvpBattleOptions) {
  const latest = useRef({ getToken, refreshToken });
  latest.current = { getToken, refreshToken };

  const [session, setSession] = useState<PvpSession | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    const s = createPvpSession({
      socket: createSocket(baseUrl, () => latest.current.getToken()),
      now,
      refreshToken: () => latest.current.refreshToken(),
    });
    setSession(s);
    s.connect();
    return () => {
      s.dispose();
      setSession(null);
    };
  }, [baseUrl, signedIn, createSocket, now]);

  const state = useSyncExternalStore(session?.subscribe ?? noSubscription, session?.getState ?? initialState);

  useEffect(() => session?.changeCharacter(characterId), [session, characterId]);

  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const ticking = state.stage === 'READY' || state.stage === 'BATTLE';
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(refresh, PVP_REFRESH_MS);
    return () => clearInterval(id);
  }, [ticking]);

  const findMatch = useCallback(() => session?.findMatch(characterId), [session, characterId]);

  return { state, session, findMatch, serverNowMs: now() + state.clockOffsetMs };
}
