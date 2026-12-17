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

/** ตัวเลขดาเมจ / ป้าย BLOCK / "2 HIT COMBO" ที่ลอยขึ้นแล้วจางหาย (Animated ของ RN — ไม่มี native dep เพิ่ม) */
export function DamagePopup({ text, tone, offset }: { text: string; tone: PopupTone; offset: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 850, useNativeDriver: true }).start();
  }, [t]);

  const big = tone === 'damage' || tone === 'block';
  return (
    <Animated.Text
      style={[
        styles.text,
        big ? styles.big : styles.small,
        { color: TONE_COLOR[tone], top: offset },
        {
          opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -46] }) },
            { scale: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.6, 1.2, 1] }) },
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
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 2 },
  },
  big: { fontSize: 34 },
  small: { fontSize: 18 },
});
