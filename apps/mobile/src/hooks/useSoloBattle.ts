import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { VocabItem } from '../services/vocab';
import {
  BOT_PROFILES,
  answerAsPlayer,
  startSoloBattle,
  stepSoloBattle,
  type BotDifficulty,
  type SoloBattleState,
} from '../store/soloBattle';
import { nowMs as defaultNow } from './clock';

/** ความถี่ของ game loop (เรียก game-core `tick`) */
export const TICK_MS = 50;

type Action =
  | { type: 'tick'; now: number }
  | { type: 'answer'; choiceIndex: number; now: number }
  | { type: 'restart'; now: number; seed: number; difficulty: BotDifficulty; vocab: readonly VocabItem[] };

function reducer(s: SoloBattleState, a: Action): SoloBattleState {
  switch (a.type) {
    case 'tick':
      return stepSoloBattle(s, a.now);
    case 'answer':
      return answerAsPlayer(s, a.choiceIndex, a.now);
    case 'restart':
      return startSoloBattle({ vocab: a.vocab, nowMs: a.now, seed: a.seed, bot: BOT_PROFILES[a.difficulty] });
  }
}

const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

export interface UseSoloBattleOptions {
  /** คลังคำของแมตช์แรก — แมตช์ถัดไปส่งผ่าน restart(difficulty, vocab) */
  vocab: readonly VocabItem[];
  difficulty?: BotDifficulty;
  now?: () => number;
  /** true = หยุด game loop ชั่วคราว (เช่น ระหว่างนับถอยหลัง 3 วิก่อนเริ่มสู้) */
  paused?: boolean;
}

/**
 * Game loop ของ Solo vs Bot: reducer เป็น pure (store/soloBattle) — hook นี้แค่ป้อนเวลาและ input
 */
export function useSoloBattle({ vocab, difficulty = 'NORMAL', now = defaultNow, paused = false }: UseSoloBattleOptions) {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    startSoloBattle({ vocab, nowMs: now(), seed: newSeed(), bot: BOT_PROFILES[difficulty] }),
  );

  const running = state.match.result === null && !paused;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => dispatch({ type: 'tick', now: now() }), TICK_MS);
    return () => clearInterval(id);
  }, [running, now]);

  const answer = useCallback((choiceIndex: number) => dispatch({ type: 'answer', choiceIndex, now: now() }), [now]);
  // คลังคำที่ส่งเข้ามาล่าสุด — ใช้ตอน restart ถ้าไม่ได้ระบุ (แมตช์ที่กำลังเล่นไม่เปลี่ยนคำกลางทาง)
  const latestVocab = useRef(vocab);
  latestVocab.current = vocab;
  const restart = useCallback(
    (d: BotDifficulty = difficulty, v: readonly VocabItem[] = latestVocab.current) =>
      dispatch({ type: 'restart', now: now(), seed: newSeed(), difficulty: d, vocab: v }),
    [difficulty, now],
  );

  return { state, answer, restart, now };
}
