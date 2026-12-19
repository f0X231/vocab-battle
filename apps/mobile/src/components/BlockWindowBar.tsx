import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PendingHit, PlayerSide } from '@vocab-battle/game-core';
import { colors, sideColor } from '../theme';

/**
 * แถบนับถอยหลังของ Pending Hit Window (BLOCK_WINDOW_MS) — GAME_DESIGN §3.5
 * ฝั่งที่ถูกโจมตีตอบถูกก่อนแถบหมด = BLOCK
 */
export function BlockWindowBar({ pending, now, viewer }: {
  pending: Pick<PendingHit, 'attacker' | 'startedAtMs' | 'resolvesAtMs'> | null;
  now: number;
  viewer: PlayerSide;
}) {
  if (!pending) return <View style={styles.placeholder} />;
  const total = pending.resolvesAtMs - pending.startedAtMs;
  const left = Math.max(0, pending.resolvesAtMs - now);
  const incoming = pending.attacker !== viewer;
  return (
    <View style={styles.root}>
      <Text style={[styles.label, { color: incoming ? colors.block : sideColor(viewer) }]}>
        {incoming ? `ศัตรูกำลังโจมตี! ตอบถูกภายใน ${(left / 1000).toFixed(1)}s เพื่อ BLOCK` : 'กำลังโจมตี…'}
      </Text>
      <View style={styles.track}>
        <View
          style={[styles.fill, { width: `${(left / total) * 100}%`, backgroundColor: sideColor(pending.attacker) }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { height: 30 },
  root: { height: 30, justifyContent: 'center' },
  label: { fontSize: 12, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.hpTrack, overflow: 'hidden' },
  fill: { height: '100%' },
});
