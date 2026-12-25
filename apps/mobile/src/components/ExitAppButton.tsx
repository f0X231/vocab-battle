import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { canExitApp } from '../services/app/exitApp';
import { colors } from '../theme';

interface Props {
  testID: string;
  onPress: () => void;
  /** override เฉพาะในเทส (default: canExitApp()) */
  os?: string;
}

/** ปุ่มออกจากเกม — แสดงเฉพาะ Android (iOS ซ่อนตามแนวทางแพลตฟอร์ม) */
export function ExitAppButton({ testID, onPress, os }: Props) {
  if (!canExitApp(os)) return null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="ออกจากเกม"
      onPress={onPress}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
    >
      <Text style={styles.text}>ออกจากเกม</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(229, 72, 77, 0.55)',
    backgroundColor: 'rgba(229, 72, 77, 0.12)',
  },
  text: {
    color: colors.incorrect,
    fontSize: 14,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.72,
  },
});
