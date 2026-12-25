import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import type { PlayerSide } from '@vocab-battle/game-core';
import {
  CHARACTER_POSES,
  DEFAULT_CHARACTER_ID,
  floatHeightFor,
  getCharacterById,
  resolveCharacterPose,
  shouldFlipSprite,
  type CharacterId,
  type FighterOutcome,
} from '../../services/characters';
import type { FighterAnim } from '../../store/soloBattle';
import { colors } from '../../theme';

export interface FighterAvatarProps {
  side: PlayerSide;
  animState: FighterAnim;
  /** ความกว้าง = ความสูงของกรอบภาพ (ภาพต้นฉบับเป็นสี่เหลี่ยมจัตุรัส) */
  size?: number;
  characterId?: CharacterId;
  /** การโจมตีครั้งล่าสุดเป็นคอมโบ (comboCount ≥ 2) → ท่า combo */
  isComboAttack?: boolean;
  /** ผลแมตช์ของฝั่งนี้ (null = ยังเล่นอยู่) → ท่า win / lose */
  matchOutcome?: FighterOutcome;
}

/**
 * ตัวละคร 1 ตัว — sprite PNG 6 ท่า + Animated (native driver) เติมท่าที่ไม่มีภาพแยก (charging / block)
 *
 * ภาพนิ่ง:
 * - กรอบขนาดคงที่ `size × size` ภาพทุกท่าใช้กรอบเดียวกัน (resizeMode contain) → ขนาด/ตำแหน่งไม่เด้งตอนสลับท่า
 * - แต่ละท่าเลื่อนลงตาม bottomPad (วัดจากภาพจริงด้วย scripts/generate-sprites.mjs) → ขอบล่างของตัวละครแตะพื้นกรอบเสมอ
 * - render ครบ 6 ท่าซ้อนกันแล้วสลับ opacity → ภาพถูก decode ตั้งแต่แรก ไม่กระพริบ/หายแวบตอนเปลี่ยนท่าครั้งแรก
 * - p2 พลิกแนวนอนตาม `facing` ของตัวละคร → หันหน้าเข้าหากัน
 *
 * จุดเปลี่ยนเป็น Rive (เมื่อมี .riv ต่อตัวละคร และตรวจ rive-react-native กับ New Architecture แล้ว):
 *   แทน <Animated.View style={styles.body}> ทั้งก้อนด้วย
 *   <RiveView resourceName={characterId} artboardName={RIVE_FIGHTER.artboard} stateMachineName={RIVE_FIGHTER.stateMachine}
 *     ref={riveRef} style={{ width: size, height: size }} />
 *   แล้วใน useEffect([animState]) ตั้ง input ตาม riveContract.ts (RIVE_STATE_VALUE[animState], isP2)
 *   props ของ component นี้ไม่ต้องเปลี่ยน → CharacterStage / BattleScreen ไม่ต้องแก้
 */
export function FighterAvatar({
  side,
  animState,
  size = 140,
  characterId = DEFAULT_CHARACTER_ID,
  isComboAttack = false,
  matchOutcome = null,
}: FighterAvatarProps) {
  const character = getCharacterById(characterId);
  const pose = resolveCharacterPose({ animState, isComboAttack, matchOutcome });
  const flip = shouldFlipSprite(side, character.facing);
  /** ทิศ "เดินหน้า" บนจอ: p1 ไปขวา, p2 ไปซ้าย */
  const dir = side === 'p1' ? 1 : -1;

  const x = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const aura = useRef(new Animated.Value(0)).current;
  const shield = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;

  // ตัวที่ลอย (character.floating): ขยับขึ้นลงเบา ๆ เฉพาะท่าที่ลอยอยู่ — ท่าแตะพื้น (เช่น lose) หยุดนิ่ง
  const floatH = floatHeightFor(character, pose);
  const floating = floatH > 0;
  useEffect(() => {
    if (!floating) {
      const settleBob = Animated.timing(bob, { toValue: 0, duration: 160, useNativeDriver: true });
      settleBob.start();
      return () => settleBob.stop();
    }
    const amp = size * 0.025;
    const half = (toValue: number) =>
      Animated.timing(bob, { toValue, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([half(-amp), half(amp)]));
    loop.start();
    return () => loop.stop();
  }, [floating, size, bob]);

  useEffect(() => {
    const t = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad)) =>
      Animated.timing(v, { toValue, duration, easing, useNativeDriver: true });
    const pulse = (v: Animated.Value, hi: number, lo: number, ms: number) =>
      Animated.loop(Animated.sequence([t(v, hi, ms, Easing.inOut(Easing.sin)), t(v, lo, ms, Easing.inOut(Easing.sin))]));
    // ค่าที่ท่านี้ไม่ได้ใช้ → คืนค่าปกติ
    const settle = (keep: Animated.Value[] = []) =>
      ([
        [x, 0],
        [lift, 0],
        [scale, 1],
        [opacity, 1],
        [aura, 0],
        [shield, 0],
        [flash, 0],
      ] as const)
        .filter(([v]) => !keep.includes(v))
        .map(([v, to]) => t(v, to, 160));

    let anim: Animated.CompositeAnimation;
    if (matchOutcome === 'win') {
      // กระโดดดีใจเบา ๆ
      anim = Animated.parallel([...settle([lift]), pulse(lift, -size * 0.04, 0, 320)]);
    } else if (matchOutcome === 'lose' || matchOutcome === 'draw') {
      anim = Animated.parallel(settle());
    } else {
      switch (animState) {
        case 'charging':
          // โน้มตัวไปข้างหน้า + ออร่าเรืองแสง รอปล่อยหมัด
          anim = Animated.parallel([
            ...settle([x, scale, aura]),
            t(x, 8 * dir, 140),
            pulse(scale, 1.05, 1, 180),
            pulse(aura, 0.55, 0.2, 220),
          ]);
          break;
        case 'attack': {
          const reach = isComboAttack ? 34 : 24;
          anim = Animated.parallel([
            ...settle([x, scale]),
            Animated.sequence([t(x, reach * dir, 90), t(x, 0, 300)]),
            Animated.sequence([t(scale, isComboAttack ? 1.14 : 1.08, 90), t(scale, 1, 300)]),
          ]);
          break;
        }
        case 'block':
          // ถอยหลังเล็กน้อย + โล่
          anim = Animated.parallel([
            ...settle([x, scale, shield]),
            Animated.sequence([t(x, -10 * dir, 80), t(x, -4 * dir, 300)]),
            Animated.sequence([t(scale, 0.95, 80), t(scale, 1, 220)]),
            Animated.sequence([t(shield, 1, 80), Animated.delay(220), t(shield, 0, 200)]),
          ]);
          break;
        case 'hit':
          anim = Animated.parallel([
            ...settle([x, flash]),
            Animated.sequence([t(x, -12 * dir, 50), t(x, 8 * dir, 60), t(x, -5 * dir, 60), t(x, 0, 80)]),
            Animated.sequence([t(flash, 0.75, 40), t(flash, 0, 260)]),
          ]);
          break;
        case 'ko':
          anim = Animated.parallel([...settle([x, opacity]), t(x, -22 * dir, 360), t(opacity, 0.55, 520)]);
          break;
        case 'idle':
        default:
          // หายใจเบา ๆ ให้ดูมีชีวิต
          anim = Animated.parallel([...settle([scale]), pulse(scale, 1.02, 1, 900)]);
      }
    }
    anim.start();
    return () => anim.stop();
  }, [animState, isComboAttack, matchOutcome, dir, size, x, lift, scale, opacity, aura, shield, flash]);

  const spriteBox = { width: size, height: size };
  // ชิดพื้นตาม bottomPad แล้วยกขึ้นตามระยะลอยของท่านั้น (ต่อท่า → สลับเป็นท่าแตะพื้นแล้วตกถึงพื้นทันที)
  const padTop = (p: (typeof CHARACTER_POSES)[number]) =>
    Math.round((character.bottomPad[p] - floatHeightFor(character, p)) * size);
  const flipStyle = flip ? styles.flipped : null;

  return (
    <View
      testID={`fighter-${side}`}
      accessibilityLabel={`${side} ${character.nameEn} ${pose}`}
      pointerEvents="none"
      style={[styles.frame, spriteBox]}
    >
      <View
        style={[
          styles.shadow,
          { width: size * 0.46, height: size * 0.07, borderRadius: size, bottom: -size * 0.025 },
          floating && styles.shadowFloating,
        ]}
      />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity, transform: [{ translateX: x }, { translateY: Animated.add(lift, bob) }, { scale }] },
        ]}
      >
        <Animated.View
          style={[
            styles.aura,
            { width: size * 0.62, height: size * 0.62, borderRadius: size, left: size * 0.19, bottom: size * 0.02 },
            { opacity: aura, transform: [{ scaleY: 1.1 }] },
          ]}
        />
        <View style={[StyleSheet.absoluteFill, flipStyle]}>
          {CHARACTER_POSES.map((p) => (
            <Image
              key={p}
              testID={p === pose ? `fighter-${side}-sprite` : undefined}
              source={character.sprites[p]}
              fadeDuration={0}
              resizeMode="contain"
              style={[styles.sprite, spriteBox, { top: padTop(p) }, p === pose ? styles.shown : styles.hidden]}
            />
          ))}
          <Animated.Image
            source={character.sprites[pose]}
            fadeDuration={0}
            resizeMode="contain"
            style={[styles.sprite, spriteBox, styles.flashTint, { top: padTop(pose), opacity: flash }]}
          />
        </View>
        <Animated.View
          style={[
            styles.shield,
            {
              width: size * 0.24,
              height: size * 0.54,
              borderColor: colors.p1,
              bottom: size * 0.05,
            },
            dir > 0 ? [styles.shieldFacingRight, { right: size * 0.08 }] : [styles.shieldFacingLeft, { left: size * 0.08 }],
            { opacity: shield, transform: [{ scale: Animated.add(0.82, Animated.multiply(shield, 0.22)) }] },
          ]}
        >
          <View style={[styles.shieldInner, dir > 0 ? styles.shieldFacingRight : styles.shieldFacingLeft]} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'visible' },
  shadow: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  // เงาบนพื้นของตัวที่ลอย: เล็กและจางลง ให้เห็นว่าอยู่สูงจากพื้น
  shadowFloating: { opacity: 0.5, transform: [{ scaleX: 0.7 }] },
  aura: { position: 'absolute', backgroundColor: colors.block, shadowColor: colors.block, shadowOpacity: 0.9, shadowRadius: 16 },
  sprite: { position: 'absolute', left: 0 },
  flipped: { transform: [{ scaleX: -1 }] },
  shown: { opacity: 1 },
  hidden: { opacity: 0 },
  flashTint: { tintColor: colors.damage },
  shield: { position: 'absolute', borderWidth: 4, backgroundColor: 'rgba(76, 201, 240, 0.22)', overflow: 'hidden' },
  shieldInner: { flex: 1, margin: 3, borderWidth: 2, borderColor: colors.block, backgroundColor: 'rgba(255, 209, 102, 0.22)' },
  // โล่ครึ่งวงรีหันออกไปทางคู่ต่อสู้
  shieldFacingRight: { borderTopRightRadius: 999, borderBottomRightRadius: 999 },
  shieldFacingLeft: { borderTopLeftRadius: 999, borderBottomLeftRadius: 999 },
});
