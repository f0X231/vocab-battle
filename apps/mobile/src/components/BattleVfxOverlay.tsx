import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { PlayerSide } from '@vocab-battle/game-core';
import type { ImpactBurst } from '../hooks/useBattleFeedback';
import type { FighterAnim } from '../store/soloBattle';
import { colors, sideColor } from '../theme';

interface Props {
  anims: Record<PlayerSide, FighterAnim>;
  attackCombo: Record<PlayerSide, number>;
  impact: ImpactBurst | null;
  koFlash: boolean;
}

/**
 * Layer เอฟเฟกต์การต่อสู้บนสนาม (pure RN Animated, native driver, pointerEvents="none")
 * - Speed lines ตอนพุ่งโจมตี (หนา/สว่างขึ้นตามคอมโบ)
 * - Slash / Shockwave burst ตอน HIT และ KO
 * - Shield flare + shock ring สีฟ้า-ทอง + ป้าย BLOCKED ตอน BLOCK
 * - Full-arena flash ตอน KO
 */
export function BattleVfxOverlay({ anims, attackCombo, impact, koFlash }: Props) {
  const attackingSide: PlayerSide | null =
    anims.p1 === 'attack' ? 'p1' : anims.p2 === 'attack' ? 'p2' : null;
  const speedCombo = attackingSide ? attackCombo[attackingSide] : 0;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {attackingSide ? (
        <SpeedLines key={`speed-${attackingSide}-${speedCombo}`} side={attackingSide} comboCount={speedCombo} />
      ) : null}

      {impact ? (
        impact.kind === 'block' ? (
          <BlockFlare key={`blk-${impact.id}`} side={impact.side} />
        ) : (
          <HitBurst
            key={`hit-${impact.id}`}
            side={impact.side}
            comboCount={impact.comboCount}
            isKo={impact.kind === 'ko'}
          />
        )
      ) : null}

      {koFlash ? <KoFlashOverlay /> : null}
    </View>
  );
}

function SpeedLines({ side, comboCount }: { side: PlayerSide; comboCount: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress]);

  const dir = side === 'p1' ? 1 : -1;
  const tint = comboCount >= 2 ? colors.combo : sideColor(side);
  const lineCount = comboCount >= 3 ? 4 : 3;

  return (
    <View testID="vfx-speed-lines" style={styles.speedWrap}>
      {Array.from({ length: lineCount }).map((_, i) => (
        <Animated.View
          key={i}
          style={[
            styles.speedLine,
            {
              top: `${24 + i * 16}%`,
              backgroundColor: tint,
              width: comboCount >= 2 ? 120 - i * 10 : 88 - i * 10,
              opacity: progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.85, 0] }),
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-50 * dir, 90 * dir],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

function HitBurst({ side, comboCount, isKo }: { side: PlayerSide; comboCount: number; isKo: boolean }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: isKo ? 500 : 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, isKo]);

  const burstColor = isKo ? colors.hpMid : comboCount >= 3 ? '#ff9f1c' : comboCount >= 2 ? colors.combo : colors.damage;
  const size = isKo ? 136 : 92 + Math.min(3, Math.max(0, comboCount - 1)) * 16;

  return (
    <View
      testID={isKo ? 'vfx-ko-burst' : 'vfx-hit-burst'}
      style={[styles.anchor, side === 'p1' ? styles.anchorLeft : styles.anchorRight]}
    >
      {/* Expanding shockwave ring */}
      <Animated.View
        style={[
          styles.shockRing,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: burstColor,
            opacity: progress.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.95, 0.8, 0] }),
            transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.3, isKo ? 1.7 : 1.35] }) }],
          },
        ]}
      />
      {/* Crossed slash arcs */}
      <Animated.View
        style={[
          styles.slash,
          {
            width: size * 1.15,
            backgroundColor: burstColor,
            opacity: progress.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
            transform: [
              { rotate: '-32deg' },
              { scaleX: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1.15, 0.9] }) },
            ],
          },
        ]}
      />
      {comboCount >= 2 || isKo ? (
        <Animated.View
          style={[
            styles.slash,
            {
              width: size * 1.05,
              backgroundColor: colors.text,
              opacity: progress.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
              transform: [
                { rotate: '32deg' },
                { scaleX: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1.1, 0.85] }) },
              ],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

function BlockFlare({ side }: { side: PlayerSide }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 460,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress]);

  return (
    <View
      testID="vfx-block-flare"
      style={[styles.anchor, side === 'p1' ? styles.anchorLeft : styles.anchorRight]}
    >
      {/* Blue outer shock ring */}
      <Animated.View
        style={[
          styles.blockRingOuter,
          {
            opacity: progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.95, 0.75, 0] }),
            transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.55] }) }],
          },
        ]}
      />
      {/* Gold inner shield flare */}
      <Animated.View
        style={[
          styles.blockRingInner,
          {
            opacity: progress.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.9, 0.85, 0] }),
            transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.25] }) }],
          },
        ]}
      />
      {/* BLOCKED badge */}
      <Animated.View
        style={[
          styles.blockedBadge,
          {
            opacity: progress.interpolate({ inputRange: [0, 0.15, 0.78, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-34, -64] }) },
              { scale: progress.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1.15, 1] }) },
            ],
          },
        ]}
      >
        <Text testID="vfx-blocked-badge" style={styles.blockedText}>
          BLOCKED
        </Text>
      </Animated.View>
    </View>
  );
}

function KoFlashOverlay() {
  const opacity = useRef(new Animated.Value(0.85)).current;
  useEffect(() => {
    const anim = Animated.timing(opacity, {
      toValue: 0,
      duration: 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return <Animated.View testID="vfx-ko-flash" style={[styles.koFlash, { opacity }]} />;
}

const styles = StyleSheet.create({
  speedWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedLine: {
    position: 'absolute',
    height: 4,
    borderRadius: 2,
    opacity: 0.75,
  },
  anchor: {
    position: 'absolute',
    top: '48%',
    alignItems: 'center',
    justifyContent: 'center',
    width: 0,
    height: 0,
  },
  anchorLeft: { left: '25%' },
  anchorRight: { right: '25%' },
  shockRing: {
    position: 'absolute',
    borderWidth: 5,
  },
  slash: {
    position: 'absolute',
    height: 6,
    borderRadius: 3,
  },
  blockRingOuter: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 4,
    borderColor: colors.p1,
    backgroundColor: 'rgba(76, 201, 240, 0.14)',
  },
  blockRingInner: {
    position: 'absolute',
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 4,
    borderColor: colors.block,
    backgroundColor: 'rgba(255, 209, 102, 0.22)',
  },
  blockedBadge: {
    position: 'absolute',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.panel,
    borderWidth: 1.5,
    borderColor: colors.block,
  },
  blockedText: {
    color: colors.p1,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  koFlash: {
    position: 'absolute',
    top: -12,
    left: -16,
    right: -16,
    bottom: -12,
    backgroundColor: 'rgba(255, 244, 214, 0.85)',
  },
});
