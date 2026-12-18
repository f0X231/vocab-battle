import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PlayerSide, PlayerState } from '@vocab-battle/game-core';
import { colors, sideColor } from '../theme';
import { HpBar } from './HpBar';

interface Props {
  side: PlayerSide;
  name: string;
  /** ข้อความเล็กต่อท้ายชื่อ เช่น ชื่อตัวละคร หรือระดับความยากของ Bot */
  tag?: string;
  player: PlayerState;
  charging: boolean;
  lockedMs: number;
}

/** HUD ของผู้เล่นหนึ่งฝั่ง: ชื่อ, HP, Combo, Level, สถานะ */
export function FighterHud({ side, name, tag, player, charging, lockedMs }: Props) {
  const mirrored = side === 'p2';
  const status = charging ? 'ATTACKING…' : lockedMs > 0 ? `LOCK ${(lockedMs / 1000).toFixed(1)}s` : null;
  return (
    <View style={[styles.root, mirrored && styles.alignRight]}>
      <Text style={[styles.name, { color: sideColor(side) }, mirrored && styles.textRight]} numberOfLines={1}>
        {name}
        {tag ? <Text style={styles.tag}>{` · ${tag}`}</Text> : null}
      </Text>
      <HpBar hp={player.hp} mirrored={mirrored} />
      <View style={[styles.row, mirrored && styles.rowReverse]}>
        <Text style={styles.stat}>Lv {player.currentLevel}</Text>
        <Text style={[styles.stat, player.comboCount >= 2 && styles.combo]}>Combo {player.comboCount}</Text>
      </View>
      <Text style={[styles.status, charging ? styles.charging : styles.locked]}>{status ?? ' '}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  alignRight: { alignItems: 'stretch' },
  name: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  tag: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
  textRight: { textAlign: 'right' },
  row: { flexDirection: 'row', gap: 10, marginTop: 2 },
  rowReverse: { flexDirection: 'row-reverse' },
  stat: { color: colors.text, fontSize: 12, fontWeight: '600' },
  combo: { color: colors.combo },
  status: { fontSize: 11, fontWeight: '800', marginTop: 2 },
  charging: { color: colors.block },
  locked: { color: colors.incorrect },
});
