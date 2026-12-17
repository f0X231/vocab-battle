import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

/** เวลาที่เหลือของแมตช์ (นับถอยหลังจาก MATCH_DURATION_SEC) */
export function MatchTimer({ remainingMs }: { remainingMs: number }) {
  const sec = Math.max(0, Math.ceil(remainingMs / 1000));
  return (
    <View style={styles.root}>
      <Text style={[styles.text, sec <= 10 && styles.urgent]}>{sec}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.panelBorder,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 10,
  },
  text: { color: colors.text, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  urgent: { color: colors.hpLow },
});
