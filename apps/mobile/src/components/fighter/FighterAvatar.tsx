import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { PlayerSide } from '@vocab-battle/game-core';
import type { FighterAnim } from '../../store/soloBattle';
import { colors, sideColor } from '../../theme';

export interface FighterAvatarProps {
  side: PlayerSide;
  animState: FighterAnim;
  size?: number;
}

const GLYPH: Record<FighterAnim, string> = {
  idle: '🙂',
  charging: '😤',
  attack: '👊',
  block: '🛡️',
  hit: '😵',
  ko: '💀',
};

/**
 * ตัวละคร 1 ตัว — รับแค่ `side` + `animState` (สัญญาเดียวกับ Rive ใน riveContract.ts)
 *
 * ตอนนี้: placeholder emoji + Animated (native driver) — พุ่ง/ส่าย/เต้นตาม animState
 *
 * จุดเปลี่ยนเป็น Rive (เมื่อมี src/assets/rive/fighter.riv และตรวจ rive-react-native กับ New Architecture แล้ว):
 *   แทน <Animated.View …> ทั้งก้อนด้วย
 *   <RiveView
 *     resourceName="fighter" artboardName={RIVE_FIGHTER.artboard} stateMachineName={RIVE_FIGHTER.stateMachine}
 *     ref={riveRef} style={{ width: size, height: size }} />
 *   แล้วใน useEffect([animState]):
 *     riveRef.current?.setInputState(RIVE_FIGHTER.stateMachine, RIVE_FIGHTER.stateInput, RIVE_STATE_VALUE[animState])
 *     riveRef.current?.setInputState(RIVE_FIGHTER.stateMachine, RIVE_FIGHTER.sideInput, side === 'p2')
 *   props ของ component นี้ไม่ต้องเปลี่ยน → CharacterStage / BattleScreen ไม่ต้องแก้
 */
export function FighterAvatar({ side, animState, size = 96 }: FighterAvatarProps) {
  const dir = side === 'p1' ? 1 : -1;
  const x = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const t = (v: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(v, { toValue, duration, easing: Easing.out(Easing.quad), useNativeDriver: true });
    let anim: Animated.CompositeAnimation;
    switch (animState) {
      case 'charging':
        anim = Animated.parallel([
          t(x, -6 * dir, 120),
          Animated.loop(Animated.sequence([t(scale, 1.08, 160), t(scale, 1, 160)])),
          t(opacity, 1, 100),
        ]);
        break;
      case 'attack':
        anim = Animated.parallel([Animated.sequence([t(x, 26 * dir, 90), t(x, 0, 260)]), t(scale, 1.12, 90), t(opacity, 1, 60)]);
        break;
      case 'block':
        anim = Animated.parallel([Animated.sequence([t(scale, 0.9, 80), t(scale, 1, 220)]), t(x, -4 * dir, 80), t(opacity, 1, 60)]);
        break;
      case 'hit':
        anim = Animated.parallel([
          Animated.sequence([t(x, -12 * dir, 50), t(x, 8 * dir, 60), t(x, -5 * dir, 60), t(x, 0, 80)]),
          t(scale, 0.94, 60),
          t(opacity, 1, 60),
        ]);
        break;
      case 'ko':
        anim = Animated.parallel([t(x, -18 * dir, 300), t(scale, 0.85, 300), t(opacity, 0.35, 400)]);
        break;
      case 'idle':
      default:
        anim = Animated.parallel([t(x, 0, 180), t(scale, 1, 180), t(opacity, 1, 180)]);
    }
    anim.start();
    return () => anim.stop();
  }, [animState, dir, x, scale, opacity]);

  return (
    <Animated.View
      accessibilityLabel={`${side} ${animState}`}
      style={[
        styles.body,
        { width: size, height: size, borderRadius: size / 2, borderColor: sideColor(side) },
        animState === 'charging' && styles.charging,
        animState === 'block' && styles.blocking,
        { opacity, transform: [{ translateX: x }, { scale }] },
      ]}
    >
      <View style={styles.face}>
        <Text style={[styles.glyph, { fontSize: size * 0.46 }]}>{GLYPH[animState]}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  body: { borderWidth: 3, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
  charging: { borderWidth: 6, borderColor: colors.block },
  blocking: { backgroundColor: '#3a3320' },
  face: { alignItems: 'center', justifyContent: 'center' },
  glyph: { textAlign: 'center' },
});
