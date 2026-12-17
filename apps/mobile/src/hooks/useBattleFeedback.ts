import { useEffect, useRef, useState } from 'react';
import type { PlayerSide } from '@vocab-battle/game-core';
import {
  ANIM_DURATION_MS,
  feedbackForEvent,
  type FeedbackCue,
  type FighterAnim,
  type LoggedEvent,
  type Popup,
} from '../store/soloBattle';

/**
 * ปลายทางของ SFX / Haptics / Rive — ตอนนี้เป็น no-op
 * TODO(phase-3): ต่อ react-native-haptic-feedback / sound / Rive state machine
 * หลังตรวจ New Architecture + RN 0.89 แล้ว (skill rn-bare-monorepo)
 */
export interface FeedbackSink {
  onCue(cue: FeedbackCue): void;
  onAnim?(side: PlayerSide, anim: FighterAnim): void;
}

export const noopFeedbackSink: FeedbackSink = { onCue: () => {} };

export interface ActivePopup extends Popup {
  id: number;
}

/** ตัวเลข/ป้ายเด้งค้างบนจอนานเท่าไร */
export const POPUP_TTL_MS = 900;

/**
 * อ่าน event log ของแมตช์ (ตาม seq) → popups (-160 / BLOCK / 2 HIT COMBO / MISS) + สถานะแอนิเมชันของแต่ละฝั่ง
 */
export function useBattleFeedback(
  log: readonly LoggedEvent[],
  /** เปลี่ยนค่าเมื่อเริ่มแมตช์ใหม่ (เช่น match.startedAtMs) → ล้าง feedback และเริ่มนับ seq ใหม่ */
  resetKey: number,
  viewer: PlayerSide = 'p1',
  sink: FeedbackSink = noopFeedbackSink,
) {
  const [popups, setPopups] = useState<ActivePopup[]>([]);
  const [anims, setAnims] = useState<Record<PlayerSide, FighterAnim>>({ p1: 'idle', p2: 'idle' });
  const lastSeq = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const sinkRef = useRef(sink);
  sinkRef.current = sink;

  const lastResetKey = useRef(resetKey);

  useEffect(() => {
    const later = (ms: number, fn: () => void) => {
      const t = setTimeout(() => {
        timers.current.delete(t);
        fn();
      }, ms);
      timers.current.add(t);
    };

    if (lastResetKey.current !== resetKey) {
      // แมตช์ใหม่ (Play Again): seq เริ่มที่ 1 อีกครั้ง
      lastResetKey.current = resetKey;
      lastSeq.current = 0;
      timers.current.forEach(clearTimeout);
      timers.current.clear();
      setAnims({ p1: 'idle', p2: 'idle' });
      setPopups([]);
    }

    for (const { seq, event } of log) {
      if (seq <= lastSeq.current) continue;
      lastSeq.current = seq;
      const fx = feedbackForEvent(event, viewer);
      fx.cues.forEach((c) => sinkRef.current.onCue(c));

      if (fx.popups.length) {
        const added = fx.popups.map((p, i) => ({ ...p, id: seq * 10 + i }));
        setPopups((prev) => [...prev, ...added]);
        const ids = new Set(added.map((p) => p.id));
        later(POPUP_TTL_MS, () => setPopups((prev) => prev.filter((p) => !ids.has(p.id))));
      }

      for (const side of ['p1', 'p2'] as const) {
        const anim = fx.anims[side];
        if (!anim) continue;
        setAnims((prev) => ({ ...prev, [side]: anim }));
        sinkRef.current.onAnim?.(side, anim);
        const ttl = ANIM_DURATION_MS[anim];
        if (ttl !== null) {
          later(ttl, () => setAnims((prev) => (prev[side] === anim ? { ...prev, [side]: 'idle' } : prev)));
        }
      }
    }
  }, [log, resetKey, viewer]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  return { popups, anims };
}
