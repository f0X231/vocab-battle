import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

interface Props {
  /** testID ของ <Text> แสดงตัวเลข/ข้อความ (ไม่ตั้งชื่อ prop ว่า testID เพื่อไม่ให้ซ้ำกับ wrapper component ใน Jest) */
  labelTestID: string;
  /** ข้อความหลัก เช่น "3", "2", "1" หรือ "FIGHT!" */
  label: string;
  /** ข้อความรองสั้น ๆ ด้านใต้ (optional) */
  sublabel?: string;
  /** true = ใส่พื้นหลังโปร่งแสงเข้ม (ระหว่างล็อกปุ่มนับถอยหลัง) */
  dimBackdrop?: boolean;
  /** true = เน้นคำว่า FIGHT! */
  emphasis?: boolean;
}

/** Overlay นับถอยหลังก่อนเริ่มสู้ — ใช้ร่วมกันทั้ง Solo และ PvP */
export function CountdownOverlay({ labelTestID, label, sublabel, dimBackdrop = true, emphasis = false }: Props) {
  return (
    <View style={[styles.overlay, dimBackdrop && styles.backdrop]} pointerEvents="none">
      <Text testID={labelTestID} style={[styles.label, emphasis && styles.emphasis]}>
        {label}
      </Text>
      {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    backgroundColor: 'rgba(15, 16, 32, 0.55)',
  },
  label: {
    color: colors.hpMid,
    fontSize: 120,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textShadowColor: '#000',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 14,
  },
  emphasis: {
    color: colors.p1,
    fontSize: 64,
    letterSpacing: 3,
  },
  sublabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 6,
    textShadowColor: '#000',
    textShadowRadius: 8,
  },
});
