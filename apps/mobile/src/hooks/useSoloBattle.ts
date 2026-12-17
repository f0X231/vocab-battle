import { useCallback, useEffect, useReducer } from 'react';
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
  | { type: 'restart'; now: number; seed: number; difficulty: BotDifficulty };

function makeReducer(vocab: readonly VocabItem[]) {
  return (s: SoloBattleState, a: Action): SoloBattleState => {
    switch (a.type) {
      case 'tick':
        return stepSoloBattle(s, a.now);
      case 'answer':
        return answerAsPlayer(s, a.choiceIndex, a.now);
      case 'restart':
        return startSoloBattle({ vocab, nowMs: a.now, seed: a.seed, bot: BOT_PROFILES[a.difficulty] });
    }
  };
}

const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

export interface UseSoloBattleOptions {
  vocab: readonly VocabItem[];
  difficulty?: BotDifficulty;
  now?: () => number;
}

/**
 * Game loop ของ Solo vs Bot: reducer เป็น pure (store/soloBattle) — hook นี้แค่ป้อนเวลาและ input
 */
export function useSoloBattle({ vocab, difficulty = 'NORMAL', now = defaultNow }: UseSoloBattleOptions) {
  const [state, dispatch] = useReducer(makeReducer(vocab), undefined, () =>
    startSoloBattle({ vocab, nowMs: now(), seed: newSeed(), bot: BOT_PROFILES[difficulty] }),
  );

  const running = state.match.result === null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => dispatch({ type: 'tick', now: now() }), TICK_MS);
    return () => clearInterval(id);
  }, [running, now]);

  const answer = useCallback((choiceIndex: number) => dispatch({ type: 'answer', choiceIndex, now: now() }), [now]);
  const restart = useCallback(
    (d: BotDifficulty = difficulty) => dispatch({ type: 'restart', now: now(), seed: newSeed(), difficulty: d }),
    [difficulty, now],
  );

  return { state, answer, restart, now };
}
