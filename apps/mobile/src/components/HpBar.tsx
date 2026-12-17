import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MAX_HP } from '@vocab-battle/game-core';
import { colors } from '../theme';

interface Props {
  hp: number;
  /** p2 เติมจากขวาไปซ้าย แบบเกมต่อสู้ */
  mirrored?: boolean;
}

export function HpBar({ hp, mirrored = false }: Props) {
  const ratio = Math.max(0, Math.min(1, hp / MAX_HP));
  const fill = ratio > 0.5 ? colors.hpHigh : ratio > 0.25 ? colors.hpMid : colors.hpLow;
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: MAX_HP, now: hp }}>
      <View style={[styles.track, mirrored && styles.mirrored]}>
        <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: fill }]} />
      </View>
      <Text style={[styles.label, mirrored && styles.labelRight]}>
        {hp} / {MAX_HP}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 14, borderRadius: 7, backgroundColor: colors.hpTrack, overflow: 'hidden', flexDirection: 'row' },
  mirrored: { flexDirection: 'row-reverse' },
  fill: { height: '100%', borderRadius: 7 },
  label: { color: colors.textDim, fontSize: 11, marginTop: 2, fontVariant: ['tabular-nums'] },
  labelRight: { textAlign: 'right' },
});
