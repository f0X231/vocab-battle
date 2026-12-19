import React, { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { PendingHit, PlayerSide, PlayerState, PvpResult } from '@vocab-battle/game-core';
import type { ActivePopup } from '../hooks/useBattleFeedback';
import { fighterOutcome, type CharacterDefinition } from '../services/characters';
import type { FighterAnim } from '../store/soloBattle';
import { colors } from '../theme';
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
  feedback: { popups: readonly ActivePopup[]; anims: Record<PlayerSide, FighterAnim>; attackCombo: Record<PlayerSide, number> };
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

      <View style={[styles.arena, { paddingBottom: arena.floor }]} onLayout={onArenaLayout}>
        {stage('p1')}
        <Text style={styles.vs}>VS</Text>
        {stage('p2')}
        <View style={[styles.floor, { bottom: arena.floor }]} pointerEvents="none" />
      </View>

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
