import { useEffect, useRef, useState } from 'react';
import type { PlayerSide } from '@vocab-battle/game-core';
import {
  ANIM_DURATION_MS,
  feedbackForEvent,
  noopFeedbackSink,
  type FeedbackSink,
  type FighterAnim,
  type ImpactKind,
  type LoggedFeedbackEvent,
  type Popup,
} from '../store/soloBattle';

// sink จริง (เสียง + สั่น) สร้างที่ services/feedback → createDeviceFeedbackSink
export { noopFeedbackSink, type FeedbackSink };

export interface ActivePopup extends Popup {
  id: number;
  /** ระดับคอมโบสำหรับการปรับขนาด/สีตัวเลขดาเมจ */
  comboCount?: number;
}

export interface ImpactBurst {
  id: number;
  kind: ImpactKind;
  /** ฝั่งที่เกิดผลกระทบ (hit/ko = defender, block = blocker) */
  side: PlayerSide;
  comboCount: number;
}

/** ตัวเลข/ป้ายเด้งค้างบนจอนานเท่าไร */
export const POPUP_TTL_MS = 900;
/** เอฟเฟกต์ slash / shockwave / shield flare ค้างนานเท่าไร */
export const IMPACT_TTL_MS = 520;
/** ช่วง throttle กัน screen shake / hit-stop ซ้อนกันจนเฟรมตก */
export const SHAKE_THROTTLE_MS = 140;
/** ระยะเวลา flash ขาว/ทองตอน KO */
export const KO_FLASH_MS = 320;

/**
 * อ่าน event log ของแมตช์ (ตาม seq) → popups (-160 / BLOCK / 2 HIT COMBO / MISS),
 * สถานะแอนิเมชันของแต่ละฝั่ง, และ impact bursts สำหรับ VFX/shake
 */
export function useBattleFeedback(
  log: readonly LoggedFeedbackEvent[],
  /** เปลี่ยนค่าเมื่อเริ่มแมตช์ใหม่ (เช่น match.startedAtMs, PvP: logKey) → ล้าง feedback และเริ่มนับ seq ใหม่ */
  resetKey: number,
  viewer: PlayerSide = 'p1',
  sink: FeedbackSink = noopFeedbackSink,
) {
  const [popups, setPopups] = useState<ActivePopup[]>([]);
  const [anims, setAnims] = useState<Record<PlayerSide, FighterAnim>>({ p1: 'idle', p2: 'idle' });
  /** comboCount ของการโจมตี (HIT) ล่าสุดของแต่ละฝั่ง — ใช้คู่กับ anims[side] === 'attack' เพื่อเลือกท่า combo */
  const [attackCombo, setAttackCombo] = useState<Record<PlayerSide, number>>({ p1: 0, p2: 0 });
  const [impact, setImpact] = useState<ImpactBurst | null>(null);
  const [koFlash, setKoFlash] = useState(false);

  const lastSeq = useRef(0);
  const lastShakeAt = useRef(0);
  const koTriggered = useRef(false);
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

    const emitImpact = (burst: ImpactBurst) => {
      const now = Date.now();
      // Throttle shake/burst ยกเว้น KO ที่ต้องแสดงทันทีเสมอ
      if (burst.kind !== 'ko' && now - lastShakeAt.current < SHAKE_THROTTLE_MS) {
        return;
      }
      lastShakeAt.current = now;
      setImpact(burst);
      later(IMPACT_TTL_MS, () => setImpact((prev) => (prev?.id === burst.id ? null : prev)));
    };

    if (lastResetKey.current !== resetKey) {
      // แมตช์ใหม่ (Play Again) หรือ match:resume: ล้าง timers และ VFX ที่ค้างทั้งหมด
      lastResetKey.current = resetKey;
      lastSeq.current = 0;
      lastShakeAt.current = 0;
      koTriggered.current = false;
      timers.current.forEach(clearTimeout);
      timers.current.clear();
      setAnims({ p1: 'idle', p2: 'idle' });
      setAttackCombo({ p1: 0, p2: 0 });
      setPopups([]);
      setImpact(null);
      setKoFlash(false);
    }

    for (const { seq, event } of log) {
      if (seq <= lastSeq.current) continue;
      lastSeq.current = seq;
      const fx = feedbackForEvent(event, viewer);
      // sink ห้ามทำให้ game loop พัง (native module เสีย/ไม่มี)
      fx.cues.forEach((c) => {
        try {
          sinkRef.current.onCue(c);
        } catch (err) {
          console.warn('[feedback] onCue failed', err);
        }
      });

      const combo = fx.attackCombo;
      if (combo) setAttackCombo((prev) => ({ ...prev, [combo.side]: combo.count }));

      if (fx.popups.length) {
        const comboCount = event.type === 'HIT' ? event.comboCount : undefined;
        const added = fx.popups.map((p, i) => ({
          ...p,
          id: seq * 10 + i,
          ...(comboCount !== undefined ? { comboCount } : {}),
        }));
        setPopups((prev) => [...prev, ...added]);
        const ids = new Set(added.map((p) => p.id));
        later(POPUP_TTL_MS, () => setPopups((prev) => prev.filter((p) => !ids.has(p.id))));
      }

      if (event.type === 'HIT') {
        const isKo = event.defenderHp <= 0;
        if (isKo) {
          koTriggered.current = true;
          setKoFlash(true);
          later(KO_FLASH_MS, () => setKoFlash(false));
        }
        emitImpact({
          id: seq,
          kind: isKo ? 'ko' : 'hit',
          side: event.defender,
          comboCount: event.comboCount,
        });
      } else if (event.type === 'BLOCK') {
        emitImpact({
          id: seq,
          kind: 'block',
          side: event.blocker,
          comboCount: 0,
        });
      } else if (event.type === 'MATCH_END') {
        const isKoEnd = event.result.reason === 'KO' || event.result.reason === 'DOUBLE_KO';
        if (isKoEnd && !koTriggered.current) {
          koTriggered.current = true;
          const koSide: PlayerSide =
            event.result.outcome === 'WIN' ? (event.result.winner === 'p1' ? 'p2' : 'p1') : 'p1';
          setKoFlash(true);
          later(KO_FLASH_MS, () => setKoFlash(false));
          emitImpact({ id: seq, kind: 'ko', side: koSide, comboCount: 1 });
        }
      }

      for (const side of ['p1', 'p2'] as const) {
        const anim = fx.anims[side];
        if (!anim) continue;
        setAnims((prev) => ({ ...prev, [side]: anim }));
        try {
          sinkRef.current.onAnim?.(side, anim);
        } catch (err) {
          console.warn('[feedback] onAnim failed', err);
        }
        const ttl = ANIM_DURATION_MS[anim];
        if (ttl !== null) {
          later(ttl, () => setAnims((prev) => (prev[side] === anim ? { ...prev, [side]: 'idle' } : prev)));
        }
      }
    }
  }, [log, resetKey, viewer]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  return { popups, anims, attackCombo, impact, koFlash };
}
