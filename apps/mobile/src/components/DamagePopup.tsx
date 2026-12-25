import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import type { PopupTone } from '../store/soloBattle';
import { colors } from '../theme';

const TONE_COLOR: Record<PopupTone, string> = {
  damage: colors.damage,
  block: colors.block,
  combo: colors.combo,
  wrong: colors.wrong,
};

/** ขนาดและสีตัวเลขดาเมจตามระดับคอมโบ (160 / 220 / 300 / 360 / 440) */
export function damageStyleForCombo(comboCount: number = 1): { color: string; fontSize: number } {
  if (comboCount >= 5) return { color: '#ffea70', fontSize: 46 };
  if (comboCount === 4) return { color: '#ff9f1c', fontSize: 42 };
  if (comboCount === 3) return { color: '#ff6b6b', fontSize: 39 };
  if (comboCount === 2) return { color: '#ff5d8f', fontSize: 36 };
  return { color: colors.damage, fontSize: 34 };
}

/** ตัวเลขดาเมจ / ป้าย BLOCK / "2 HIT COMBO" ที่ลอยขึ้นแล้วจางหาย (Animated ของ RN — ไม่มี native dep เพิ่ม) */
export function DamagePopup({
  text,
  tone,
  offset,
  comboCount = 1,
}: {
  text: string;
  tone: PopupTone;
  offset: number;
  comboCount?: number;
}) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(t, { toValue: 1, duration: 850, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [t]);

  const isDamage = tone === 'damage';
  const dmgStyle = isDamage ? damageStyleForCombo(comboCount) : null;
  const big = isDamage || tone === 'block';
  const floatDist = isDamage ? -50 - Math.min(4, Math.max(0, comboCount - 1)) * 6 : -46;
  const peakScale = isDamage ? 1.18 + Math.min(4, Math.max(0, comboCount - 1)) * 0.06 : 1.2;

  return (
    <Animated.Text
      style={[
        styles.text,
        big ? styles.big : styles.small,
        {
          color: dmgStyle ? dmgStyle.color : TONE_COLOR[tone],
          fontSize: dmgStyle ? dmgStyle.fontSize : big ? 34 : 18,
          top: offset,
        },
        {
          opacity: t.interpolate({ inputRange: [0, 0.72, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, floatDist] }) },
            { scale: t.interpolate({ inputRange: [0, 0.16, 1], outputRange: [0.55, peakScale, 1] }) },
          ],
        },
      ]}
    >
      {text}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  text: {
    position: 'absolute',
    alignSelf: 'center',
    fontWeight: '900',
    textShadowColor: '#000',
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 2 },
  },
  big: { fontSize: 34 },
  small: { fontSize: 18 },
});
