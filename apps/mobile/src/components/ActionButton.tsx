import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';

interface Props {
  testID: string;
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

/** ปุ่มเต็มความกว้าง */
export function ActionButton({ testID, label, onPress, variant = 'primary', disabled = false }: Props) {
  const primary = variant === 'primary';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, primary ? styles.primary : styles.secondary, (pressed || disabled) && styles.dim]}
    >
      <Text style={[styles.text, primary ? styles.primaryText : styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignSelf: 'stretch', alignItems: 'center', borderRadius: 14, marginTop: 8, borderWidth: 1 },
  primary: { backgroundColor: colors.p1, borderColor: colors.p1, paddingVertical: 14 },
  secondary: { borderColor: colors.panelBorder, paddingVertical: 10 },
  dim: { opacity: 0.6 },
  text: { textAlign: 'center' },
  primaryText: { color: colors.bg, fontSize: 18, fontWeight: '900' },
  secondaryText: { color: colors.text, fontSize: 14, fontWeight: '700' },
});
