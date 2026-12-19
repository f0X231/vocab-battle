import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export type GameMode = 'solo' | 'pvp';

const MODES: readonly [GameMode, string][] = [
  ['solo', 'Solo vs Bot'],
  ['pvp', 'PvP 1v1'],
];

/** เลือกโหมดเกม — เปลี่ยนแล้วออกจากหน้าของโหมดเดิมทันที */
export function ModeTabs({ mode, onChange }: { mode: GameMode; onChange: (mode: GameMode) => void }) {
  return (
    <View style={styles.root} accessibilityRole="tablist">
      {MODES.map(([id, label]) => {
        const active = id === mode;
        return (
          <Pressable
            key={id}
            testID={`mode-${id}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(id)}
            style={[styles.tab, active && styles.active]}
          >
            <Text style={[styles.text, active && styles.activeText]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 12, backgroundColor: colors.panel, marginBottom: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 9 },
  active: { backgroundColor: colors.choicePressed },
  text: { color: colors.textDim, fontSize: 13, fontWeight: '800' },
  activeText: { color: colors.text },
});
