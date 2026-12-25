import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PlayerSide } from '@vocab-battle/game-core';
import type { ActivePopup } from '../../hooks/useBattleFeedback';
import type { CharacterId, FighterOutcome } from '../../services/characters';
import type { FighterAnim } from '../../store/soloBattle';
import { DamagePopup } from '../DamagePopup';
import { FighterAvatar } from './FighterAvatar';

/** สัดส่วนของกรอบภาพที่ตัวละครใช้จริงหลังชิดพื้น (ด้านบนของภาพต้นฉบับโปร่งใส ~40%) */
const VISIBLE_RATIO = 0.64;

/**
 * ขนาดกรอบ sprite จากพื้นที่สนาม (กว้าง × สูงของแถว arena)
 * — กรอบล้นขึ้นด้านบนได้เพราะส่วนบนของภาพโปร่งใส แต่ตัวละครต้องไม่ล้นพื้นที่สนาม
 */
export function fighterSizeFor(arenaWidth: number, arenaHeight: number): number {
  const perSide = (arenaWidth - 36) / 2; // หัก "VS" ตรงกลาง
  const raw = Math.min(perSide * 1.1, (arenaHeight - 8) / VISIBLE_RATIO);
  return Math.round(Math.max(96, Math.min(220, raw)));
}

/**
 * ระยะพื้นจากขอบล่างของสนาม — จอสูงมีที่ว่างเหลือ ให้ยกพื้นขึ้น (~40% ของที่ว่าง) ตัวละครจะไม่ไปกองชิดคำถาม
 */
export function arenaFloorFor(arenaWidth: number, arenaHeight: number): number {
  const spare = arenaHeight - fighterSizeFor(arenaWidth, arenaHeight) * VISIBLE_RATIO;
  return Math.round(Math.max(6, spare * 0.4));
}

interface Props {
  side: PlayerSide;
  animState: FighterAnim;
  /** ตัวเลขดาเมจ / ป้าย ที่ลอยเหนือตัวละครฝั่งนี้ */
  popups: readonly ActivePopup[];
  characterId: CharacterId;
  isComboAttack?: boolean;
  matchOutcome?: FighterOutcome;
  size?: number;
  /** แตะตัวละคร (ฝั่ง YOU) → เปิดหน้าเลือกตัวละคร */
  onPress?: () => void;
}

/** ช่องของตัวละคร 1 ฝั่งในสนาม: ตัวละครยืนบนพื้นร่วม + popup เหนือหัว — เปลี่ยนเป็น Rive ได้ที่ FighterAvatar ตัวเดียว */
export function CharacterStage({ side, animState, popups, characterId, isComboAttack, matchOutcome, size = 140, onPress }: Props) {
  const slotHeight = Math.round(size * VISIBLE_RATIO);
  const body = (
    <>
      <View style={[styles.frameAnchor, { width: size, height: size, marginLeft: -size / 2 }]}>
        <FighterAvatar
          side={side}
          animState={animState}
          size={size}
          characterId={characterId}
          isComboAttack={isComboAttack}
          matchOutcome={matchOutcome}
        />
      </View>
      {popups.map((p, i) => (
        <DamagePopup key={p.id} text={p.text} tone={p.tone} comboCount={p.comboCount} offset={-10 - (i % 3) * 26} />
      ))}
    </>
  );
  return onPress ? (
    <Pressable
      testID={`stage-${side}`}
      accessibilityRole="button"
      accessibilityLabel="เปลี่ยนตัวละคร"
      onPress={onPress}
      style={[styles.slot, { height: slotHeight }]}
    >
      {body}
    </Pressable>
  ) : (
    <View testID={`stage-${side}`} style={[styles.slot, { height: slotHeight }]}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, alignItems: 'center' },
  // กรอบ size×size ชิดพื้นของช่อง (ล้นขึ้นด้านบนได้ — ส่วนนั้นโปร่งใส)
  frameAnchor: { position: 'absolute', bottom: 0, left: '50%' },
});
