import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { PendingHit, PlayerSide } from '@vocab-battle/game-core';
import { colors, sideColor } from '../theme';

/**
 * แถบนับถอยหลังของ Pending Hit Window (BLOCK_WINDOW_MS) — GAME_DESIGN §3.5
 * วางใต้พื้นสนาม (ไม่บังตัวละคร รวมถึงกระสือที่ลอยเหนือพื้น) พร้อมแถบสีเตือนจังหวะ BLOCK
 */
export function BlockWindowBar({
  pending,
  now,
  viewer,
}: {
  pending: Pick<PendingHit, 'attacker' | 'startedAtMs' | 'resolvesAtMs'> | null;
  now: number;
  viewer: PlayerSide;
}) {
  const pulse = useRef(new Animated.Value(1)).current;
  const incoming = pending !== null && pending.attacker !== viewer;
  const total = pending ? Math.max(1, pending.resolvesAtMs - pending.startedAtMs) : 1;
  const left = pending ? Math.max(0, pending.resolvesAtMs - now) : 0;
  const ratio = pending ? Math.max(0, Math.min(1, left / total)) : 0;
  const urgent = incoming && ratio < 0.45;

  useEffect(() => {
    if (!incoming) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: urgent ? 0.5 : 0.78, duration: urgent ? 110 : 180, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: urgent ? 110 : 180, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [incoming, urgent, pulse]);

  if (!pending) return <View style={styles.placeholder} />;

  const fillColor = incoming ? (urgent ? colors.hpLow : colors.block) : sideColor(viewer);

  return (
    <View testID="block-window-bar" style={styles.root}>
      <View style={styles.labelRow}>
        <Animated.Text style={[styles.label, { color: fillColor, opacity: pulse }]} numberOfLines={1}>
          {incoming ? `ศัตรูกำลังโจมตี! ตอบถูกภายใน ${(left / 1000).toFixed(1)}s` : 'กำลังโจมตี…'}
        </Animated.Text>
        {incoming ? (
          <View style={[styles.badge, urgent && styles.badgeUrgent]}>
            <Text style={[styles.badgeText, urgent && styles.badgeTextUrgent]}>BLOCK!</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.track, incoming && styles.trackIncoming, urgent && styles.trackUrgent]}>
        <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: fillColor }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { height: 34 },
  root: { height: 34, justifyContent: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '800', textAlign: 'center', flexShrink: 1 },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 209, 102, 0.2)',
    borderWidth: 1,
    borderColor: colors.block,
  },
  badgeUrgent: {
    backgroundColor: 'rgba(239, 71, 111, 0.25)',
    borderColor: colors.hpLow,
  },
  badgeText: { color: colors.block, fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  badgeTextUrgent: { color: colors.hpLow },
  track: { height: 7, borderRadius: 4, backgroundColor: colors.hpTrack, overflow: 'hidden' },
  trackIncoming: { borderWidth: 1, borderColor: 'rgba(255, 209, 102, 0.55)' },
  trackUrgent: { borderColor: colors.hpLow },
  fill: { height: '100%' },
});
