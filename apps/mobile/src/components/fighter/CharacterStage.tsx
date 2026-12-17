import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PlayerSide } from '@vocab-battle/game-core';
import type { ActivePopup } from '../../hooks/useBattleFeedback';
import type { FighterAnim } from '../../store/soloBattle';
import { colors } from '../../theme';
import { DamagePopup } from '../DamagePopup';
import { FighterAvatar } from './FighterAvatar';

interface Props {
  side: PlayerSide;
  animState: FighterAnim;
  /** ตัวเลขดาเมจ / ป้าย ที่ลอยเหนือตัวละครฝั่งนี้ */
  popups: readonly ActivePopup[];
}

/** ช่องของตัวละคร 1 ฝั่งในสนาม: ตัวละคร + ป้ายสถานะ + popup — เปลี่ยนเป็น Rive ได้ที่ FighterAvatar ตัวเดียว */
export function CharacterStage({ side, animState, popups }: Props) {
  return (
    <View style={styles.slot}>
      <FighterAvatar side={side} animState={animState} />
      <Text style={styles.stateLabel}>{animState.toUpperCase()}</Text>
      {popups.map((p, i) => (
        <DamagePopup key={p.id} text={p.text} tone={p.tone} offset={-10 - (i % 3) * 26} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stateLabel: { color: colors.textDim, fontSize: 10, marginTop: 6, letterSpacing: 1 },
});
