import { HIT_STUN_MS, type MatchEvent, type PlayerSide, type PvpResult } from '@vocab-battle/game-core';

/**
 * แปลง game-core events → feedback บนจอ (pure) — ใช้ร่วมกับ hook `useBattleFeedback`
 * FighterAnim ตั้งชื่อให้ตรงกับ input ของ Rive state machine ที่จะต่อในอนาคต
 */
export type FighterAnim = 'idle' | 'charging' | 'attack' | 'block' | 'hit' | 'ko';

/** สัญญาณสำหรับ SFX / Haptics — แปลงเป็นเสียง/การสั่นที่ services/feedback (cueMap) */
export type FeedbackCue = 'charge' | 'hit' | 'block' | 'wrong' | 'ko' | 'victory' | 'defeat' | 'draw';

/** ปลายทางของ feedback: SFX / Haptics (services/feedback) และ Rive (onAnim) */
export interface FeedbackSink {
  onCue(cue: FeedbackCue): void;
  onAnim?(side: PlayerSide, anim: FighterAnim): void;
}

export const noopFeedbackSink: FeedbackSink = { onCue: () => {} };

/**
 * ส่วนของ event ที่ feedback ใช้ — `MatchEvent` ของ game-core (Solo) ใส่ได้ตรง ๆ
 * ส่วน PvP สร้างจากข้อความของ server (store/pvpBattle)
 */
export type FeedbackEvent =
  | { type: 'ATTACK_PENDING'; attacker: PlayerSide }
  | {
      type: 'HIT';
      attacker: PlayerSide;
      defender: PlayerSide;
      damage: number;
      label: string;
      comboCount: number;
      defenderHp: number;
    }
  | { type: 'BLOCK'; attacker: PlayerSide; blocker: PlayerSide; damage: Record<PlayerSide, number> }
  | { type: 'WRONG'; side: PlayerSide }
  | { type: 'ANSWER_REJECTED' }
  | { type: 'MATCH_END'; result: PvpResult };

export interface LoggedFeedbackEvent {
  seq: number;
  event: FeedbackEvent;
}

export type PopupTone = 'damage' | 'block' | 'combo' | 'wrong';

export type ImpactKind = 'hit' | 'block' | 'ko';

export interface Popup {
  /** แสดงเหนือ fighter ฝั่งไหน */
  side: PlayerSide;
  text: string;
  tone: PopupTone;
}

export interface FeedbackEffect {
  cues: FeedbackCue[];
  popups: Popup[];
  anims: Partial<Record<PlayerSide, FighterAnim>>;
  /** HIT: comboCount ของการโจมตีครั้งนี้ (ค่าจาก event — ไม่อ่านจาก state ที่อาจรีเซ็ตไปแล้ว) → เลือกท่า attack/combo */
  attackCombo?: { side: PlayerSide; count: number };
}

/** แอนิเมชันชั่วคราวกลับเป็น idle หลังกี่ ms (charging / ko ค้างจนกว่าจะมี event ใหม่) */
export const ANIM_DURATION_MS: Record<FighterAnim, number | null> = {
  idle: null,
  charging: null,
  attack: 450,
  block: 500,
  hit: HIT_STUN_MS,
  ko: null,
};

/** ข้อความป้ายโจมตี: "1 HIT", "2 HIT COMBO", ... */
export function hitLabelText(label: string, comboCount: number): string {
  return comboCount >= 2 ? `${label} COMBO` : label;
}

export function feedbackForEvent(e: FeedbackEvent | MatchEvent, viewer: PlayerSide = 'p1'): FeedbackEffect {
  switch (e.type) {
    case 'ATTACK_PENDING':
      return { cues: ['charge'], popups: [], anims: { [e.attacker]: 'charging' } };

    case 'HIT':
      return {
        cues: ['hit'],
        popups: [
          { side: e.defender, text: `-${e.damage}`, tone: 'damage' },
          { side: e.attacker, text: hitLabelText(e.label, e.comboCount), tone: 'combo' },
        ],
        anims: { [e.attacker]: 'attack', [e.defender]: e.defenderHp <= 0 ? 'ko' : 'hit' },
        attackCombo: { side: e.attacker, count: e.comboCount },
      };

    case 'BLOCK': {
      const popups: Popup[] = [
        { side: e.attacker, text: 'BLOCK', tone: 'block' },
        { side: e.blocker, text: 'BLOCK', tone: 'block' },
      ];
      // chip damage (BLOCK_DAMAGE_MULTIPLIER > 0) — ตอนนี้ค่าเป็น 0 จึงไม่แสดง
      for (const side of ['p1', 'p2'] as const) {
        if (e.damage[side] > 0) popups.push({ side, text: `-${e.damage[side]}`, tone: 'damage' });
      }
      return { cues: ['block'], popups, anims: { [e.attacker]: 'block', [e.blocker]: 'block' } };
    }

    case 'WRONG':
      return { cues: ['wrong'], popups: [{ side: e.side, text: 'MISS', tone: 'wrong' }], anims: { [e.side]: 'idle' } };

    case 'ANSWER_REJECTED':
      return { cues: [], popups: [], anims: {} };

    case 'MATCH_END': {
      const r = e.result;
      const cues: FeedbackCue[] = [];
      const anims: FeedbackEffect['anims'] = {};
      if (r.outcome === 'WIN') {
        cues.push(r.winner === viewer ? 'victory' : 'defeat');
        if (r.reason === 'KO') {
          cues.unshift('ko');
          anims[r.winner === 'p1' ? 'p2' : 'p1'] = 'ko';
        }
      } else {
        cues.push('draw');
        if (r.reason === 'DOUBLE_KO') anims.p1 = anims.p2 = 'ko';
      }
      return { cues, popups: [], anims };
    }
  }
}
