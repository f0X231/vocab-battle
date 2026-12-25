import type { PendingHit, PlayerSide, PlayerState, PvpResult } from '@vocab-battle/game-core';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { ActivePopup, ImpactBurst } from '../hooks/useBattleFeedback';
import { fighterOutcome, type CharacterDefinition } from '../services/characters';
import type { FighterAnim } from '../store/soloBattle';
import { colors } from '../theme';
import { BattleVfxOverlay } from './BattleVfxOverlay';
import { BlockWindowBar } from './BlockWindowBar';
import { ChoiceGrid } from './ChoiceGrid';
import { CharacterStage, arenaFloorFor, fighterSizeFor } from './fighter';
import { FighterHud } from './FighterHud';
import { MatchTimer } from './MatchTimer';

const POS_TH: Record<string, string> = { NOUN: 'n.', VERB: 'v.', ADJECTIVE: 'adj.', ADVERB: 'adv.' };

export interface FieldFighter {
  name: string;
  tag: string;
  state: PlayerState;
  character: CharacterDefinition;
  /** แตะตัวละคร */
  onPress?: () => void;
}

export interface FieldQuestion {
  id: string;
  wordEn: string;
  partOfSpeech: string;
  level: number;
  choices: readonly string[];
}

interface Props {
  /** p1 = ผู้เล่นเครื่องนี้ (ซ้าย), p2 = คู่ต่อสู้ (ขวา) */
  fighters: Record<PlayerSide, FieldFighter>;
  /** เวลาปัจจุบันใน clock เดียวกับเวลาของแมตช์ */
  now: number;
  remainingMs: number;
  pendingHit: Pick<PendingHit, 'attacker' | 'startedAtMs' | 'resolvesAtMs'> | null;
  result: PvpResult | null;
  feedback: {
    popups: readonly ActivePopup[];
    anims: Record<PlayerSide, FighterAnim>;
    attackCombo: Record<PlayerSide, number>;
    impact?: ImpactBurst | null;
    koFlash?: boolean;
  };
  question: FieldQuestion | null;
  hint: string;
  canAnswer: boolean;
  onPick: (choiceIndex: number) => void;
  /** เฉลย — ส่งเฉพาะข้อที่ผู้เล่นเครื่องนี้ตอบแล้ว */
  reveal: { correctIndex: number; pickedIndex: number } | null;
}

/** สนาม + HUD + คำถาม ใช้ร่วมกันทั้ง Solo และ PvP — แสดงผลอย่างเดียว ไม่มีกติกาเกม */
export function BattleField({
  fighters,
  now,
  remainingMs,
  pendingHit,
  result,
  feedback,
  question,
  hint,
  canAnswer,
  onPick,
  reveal,
}: Props) {
  const [arena, setArena] = useState({ size: 140, floor: 6 });
  const shakeX = useRef(new Animated.Value(0)).current;
  const shakeY = useRef(new Animated.Value(0)).current;

  const impact = feedback.impact ?? null;
  const koFlash = feedback.koFlash ?? false;

  // Micro hit-stop / screen shake เฉพาะ HIT และ KO (throttled จาก useBattleFeedback)
  useEffect(() => {
    if (!impact || impact.kind === 'block') return;
    const isKo = impact.kind === 'ko';
    const mag = isKo ? 11 : 4 + Math.min(4, Math.max(0, impact.comboCount - 1)) * 1.5;
    const step = (dx: number, dy: number, ms: number) =>
      Animated.parallel([
        Animated.timing(shakeX, { toValue: dx, duration: ms, useNativeDriver: true }),
        Animated.timing(shakeY, { toValue: dy, duration: ms, useNativeDriver: true }),
      ]);
    const seq = isKo
      ? Animated.sequence([
          step(-mag, mag * 0.4, 35),
          step(mag, -mag * 0.4, 40),
          step(-mag * 0.7, mag * 0.2, 45),
          step(mag * 0.5, -mag * 0.2, 45),
          step(-mag * 0.25, 0, 45),
          step(0, 0, 60),
        ])
      : Animated.sequence([
          step(-mag, mag * 0.25, 28),
          step(mag, -mag * 0.25, 32),
          step(-mag * 0.4, 0, 32),
          step(0, 0, 40),
        ]);
    seq.start();
    return () => {
      seq.stop();
      shakeX.setValue(0);
      shakeY.setValue(0);
    };
  }, [impact, shakeX, shakeY]);
  const onArenaLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const next = { size: fighterSizeFor(width, height), floor: arenaFloorFor(width, height) };
    setArena((prev) => (prev.size === next.size && prev.floor === next.floor ? prev : next));
  };

  const hud = (side: PlayerSide) => (
    <FighterHud
      side={side}
      name={fighters[side].name}
      tag={fighters[side].tag}
      player={fighters[side].state}
      charging={pendingHit?.attacker === side}
      lockedMs={Math.max(0, fighters[side].state.lockoutUntil - now)}
    />
  );
  const stage = (side: PlayerSide) => (
    <CharacterStage
      side={side}
      animState={feedback.anims[side]}
      popups={feedback.popups.filter((p) => p.side === side)}
      characterId={fighters[side].character.id}
      isComboAttack={feedback.attackCombo[side] >= 2}
      matchOutcome={fighterOutcome(result, side)}
      size={arena.size}
      onPress={fighters[side].onPress}
    />
  );

  return (
    <>
      <View style={styles.hud}>
        {hud('p1')}
        <MatchTimer remainingMs={result ? 0 : remainingMs} />
        {hud('p2')}
      </View>

      <Animated.View
        style={[
          styles.arena,
          { paddingBottom: arena.floor, transform: [{ translateX: shakeX }, { translateY: shakeY }] },
        ]}
        onLayout={onArenaLayout}
      >
        {stage('p1')}
        <Text style={styles.vs}>VS</Text>
        {stage('p2')}
        <View style={[styles.floor, { bottom: arena.floor }]} pointerEvents="none" />
        <BattleVfxOverlay
          anims={feedback.anims}
          attackCombo={feedback.attackCombo}
          impact={impact}
          koFlash={koFlash}
        />
      </Animated.View>

      <BlockWindowBar pending={pendingHit} now={now} viewer="p1" />

      <View style={styles.question}>
        <View style={styles.qMeta}>
          <Text style={styles.chip}>{question ? (POS_TH[question.partOfSpeech] ?? question.partOfSpeech) : '–'}</Text>
          <Text style={styles.chip}>Lv {question?.level ?? fighters.p1.state.currentLevel}</Text>
        </View>
        <Text style={styles.word} adjustsFontSizeToFit numberOfLines={1}>
          {question?.wordEn ?? '…'}
        </Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>

      <ChoiceGrid
        key={question?.id ?? 'none'}
        choices={question?.choices ?? NO_CHOICES}
        disabled={!canAnswer}
        onPick={onPick}
        reveal={reveal}
      />
    </>
  );
}

/** ช่องว่างขนาดเท่าเดิมระหว่างรอคำถาม — สนามไม่ขยับ */
const NO_CHOICES = ['', '', '', ''];

const styles = StyleSheet.create({
  hud: { flexDirection: 'row', alignItems: 'flex-start' },
  // ตัวละครทั้งสองฝั่งยืนบนพื้นเดียวกัน (ชิดล่าง) — กรอบภาพล้นขึ้นด้านบนได้ (ส่วนบนของ sprite โปร่งใส)
  arena: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: 160 },
  vs: { color: colors.textDim, fontSize: 18, fontWeight: '900', alignSelf: 'center' },
  floor: { position: 'absolute', left: 8, right: 8, height: 1, backgroundColor: colors.panelBorder },
  question: { alignItems: 'center', marginVertical: 12 },
  qMeta: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  chip: {
    color: colors.textDim,
    fontSize: 12,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  word: { color: colors.text, fontSize: 40, fontWeight: '900' },
  hint: { color: colors.textDim, fontSize: 13, marginTop: 6, textAlign: 'center' },
});
