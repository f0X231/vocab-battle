import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PlayerSide } from '@vocab-battle/game-core';
import type { ActivePopup } from '../hooks/useBattleFeedback';
import type { FighterAnim } from '../store/soloBattle';
import { colors, sideColor } from '../theme';
import { DamagePopup } from './DamagePopup';

const ANIM_GLYPH: Record<FighterAnim, string> = {
  idle: '🙂',
  charging: '😤',
  attack: '👊',
  block: '🛡️',
  hit: '😵',
  ko: '💀',
};

/**
 * ตัวละคร placeholder — `anim` คือ state ที่จะส่งเข้า Rive state machine ในอนาคต
 * TODO(phase-3): แทนด้วย Rive character (ต้องตรวจ rive-react-native กับ New Architecture ก่อน)
 */
export function Fighter({ side, anim, popups }: { side: PlayerSide; anim: FighterAnim; popups: readonly ActivePopup[] }) {
  const lunge = anim === 'attack' || anim === 'charging' ? (side === 'p1' ? 14 : -14) : 0;
  const shake = anim === 'hit' ? (side === 'p1' ? -8 : 8) : 0;
  return (
    <View style={styles.slot}>
      <View
        style={[
          styles.body,
          { borderColor: sideColor(side), transform: [{ translateX: lunge + shake }] },
          anim === 'charging' && styles.charging,
          anim === 'block' && styles.blocking,
          anim === 'ko' && styles.ko,
        ]}
      >
        <Text style={styles.glyph}>{ANIM_GLYPH[anim]}</Text>
      </View>
      <Text style={styles.animLabel}>{anim.toUpperCase()}</Text>
      {popups.map((p, i) => (
        <DamagePopup key={p.id} text={p.text} tone={p.tone} offset={-10 - (i % 3) * 26} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  charging: { borderWidth: 6, borderColor: colors.block },
  blocking: { backgroundColor: '#3a3320' },
  ko: { opacity: 0.4 },
  glyph: { fontSize: 44 },
  animLabel: { color: colors.textDim, fontSize: 10, marginTop: 6, letterSpacing: 1 },
});
