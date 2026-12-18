import React, { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlockWindowBar } from '../components/BlockWindowBar';
import { ChoiceGrid } from '../components/ChoiceGrid';
import { FighterHud } from '../components/FighterHud';
import { CharacterStage, arenaFloorFor, fighterSizeFor } from '../components/fighter';
import { MatchTimer } from '../components/MatchTimer';
import { ResultOverlay } from '../components/ResultOverlay';
import { noopFeedbackSink, useBattleFeedback, type FeedbackSink } from '../hooks/useBattleFeedback';
import { useSoloBattle } from '../hooks/useSoloBattle';
import {
  DEFAULT_CHARACTER_ID,
  fighterOutcome,
  getCharacterById,
  pickRandomOpponent,
  type CharacterId,
} from '../services/characters';
import { bundledVocab, type VocabPackInfo } from '../services/vocab';
import { BOT, PLAYER, canAnswer, type BotDifficulty } from '../store/soloBattle';
import { colors } from '../theme';

const POS_TH: Record<string, string> = { NOUN: 'n.', VERB: 'v.', ADJECTIVE: 'adj.', ADVERB: 'adv.' };

export interface BattleHeaderContext {
  /** คลังคำที่แมตช์ปัจจุบันใช้อยู่ */
  matchVocab: VocabPackInfo;
  /** มีคลังคำใหม่ที่จะใช้ตั้งแต่แมตช์หน้า */
  nextMatchVocab: boolean;
  matchRunning: boolean;
}

interface Props {
  /** คลังคำล่าสุด (live / cached / bundled) — แมตช์ที่กำลังเล่นไม่เปลี่ยนคำกลางทาง */
  vocab?: VocabPackInfo;
  initialDifficulty?: BotDifficulty;
  /** ปลายทางเสียง/สั่น (services/feedback) */
  feedbackSink?: FeedbackSink;
  /** แถบด้านบน (StatusStrip + SettingsSheet) */
  renderHeader?: (ctx: BattleHeaderContext) => ReactNode;
  /** ตัวละครฝั่ง YOU (เลือกที่ CharacterPickerModal) */
  playerCharacterId?: CharacterId;
  /** เปิดหน้าเลือกตัวละคร (แตะตัวละครฝั่ง YOU / ปุ่มในหน้าจบเกม) — ไม่ส่ง = ปิดการแตะ */
  onChangeCharacter?: () => void;
  /** RNG สำหรับสุ่มตัวละคร Bot (เทส inject ได้) */
  rng?: () => number;
}

const DEFAULT_VOCAB = bundledVocab();

/**
 * Solo vs Bot — กติกาทั้งหมดมาจาก @vocab-battle/game-core ผ่าน store/soloBattle
 * หน้าจอนี้แค่แสดง state และส่ง choiceIndex เข้าไป
 */
export function BattleScreen({
  vocab = DEFAULT_VOCAB,
  initialDifficulty = 'NORMAL',
  feedbackSink = noopFeedbackSink,
  renderHeader,
  playerCharacterId = DEFAULT_CHARACTER_ID,
  onChangeCharacter,
  rng = Math.random,
}: Props) {
  const insets = useSafeAreaInsets();
  const [difficulty, setDifficulty] = useState<BotDifficulty>(initialDifficulty);
  const [matchVocab, setMatchVocab] = useState<VocabPackInfo>(vocab);
  const { state, answer, restart, now } = useSoloBattle({ vocab: matchVocab.items, difficulty });
  const { popups, anims, attackCombo } = useBattleFeedback(state.log, state.match.startedAtMs, PLAYER, feedbackSink);

  // ตัวละคร Bot: สุ่มไม่ซ้ำผู้เล่น · สุ่มใหม่ทุก Play Again · ถ้าผู้เล่นเปลี่ยนมาเป็นตัวเดียวกัน → สุ่มใหม่ทันที
  const [botCharacterId, setBotCharacterId] = useState<CharacterId>(() => pickRandomOpponent(playerCharacterId, rng));
  useEffect(() => {
    if (botCharacterId === playerCharacterId) setBotCharacterId(pickRandomOpponent(playerCharacterId, rng));
  }, [botCharacterId, playerCharacterId, rng]);
  const playerCharacter = getCharacterById(playerCharacterId);
  const botCharacter = getCharacterById(botCharacterId);

  const [arena, setArena] = useState({ size: 140, floor: 6 });
  const onArenaLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const next = { size: fighterSizeFor(width, height), floor: arenaFloorFor(width, height) };
    setArena((prev) => (prev.size === next.size && prev.floor === next.floor ? prev : next));
  };
  const fighterSize = arena.size;

  // คลังคำใหม่มาถึง (เช่น sync จาก server เสร็จหลังเปิดแอป)
  // - ยังไม่มีใครตอบในแมตช์นี้ → เปลี่ยนเงียบ ๆ แล้วเริ่มแมตช์ใหม่ทันที
  // - version เดิม (cached → live) → แค่อัปเดตป้าย
  // - นอกนั้น → รอแมตช์หน้า (Play Again)
  const pristine = state.log.length === 0 && state.match.result === null;
  useEffect(() => {
    if (vocab === matchVocab) return;
    if (vocab.version === matchVocab.version) {
      setMatchVocab(vocab);
    } else if (pristine) {
      setMatchVocab(vocab);
      restart(difficulty, vocab.items);
    }
  }, [vocab, matchVocab, pristine, restart, difficulty]);

  const t = now();
  const m = state.match;
  const mine = state.active[PLAYER];
  const q = mine.question;
  const enabled = canAnswer(state, PLAYER, t);
  const lockedMs = (side: 'p1' | 'p2') => Math.max(0, m[side].lockoutUntil - t);
  const revealWrong = mine.answer && !mine.answer.correct;

  const playAgain = (d: BotDifficulty) => {
    setDifficulty(d);
    setBotCharacterId(pickRandomOpponent(playerCharacterId, rng));
    setMatchVocab(vocab);
    restart(d, vocab.items);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      {renderHeader?.({ matchVocab, nextMatchVocab: vocab.version !== matchVocab.version, matchRunning: m.result === null })}

      {/* HUD */}
      <View style={styles.hud}>
        <FighterHud
          side={PLAYER}
          name="YOU"
          tag={playerCharacter.nameTh}
          player={m.p1}
          charging={m.pendingHit?.attacker === PLAYER}
          lockedMs={lockedMs(PLAYER)}
        />
        <MatchTimer remainingMs={m.result ? 0 : m.endsAtMs - t} />
        <FighterHud
          side={BOT}
          name={botCharacter.nameTh}
          tag={difficulty}
          player={m.p2}
          charging={m.pendingHit?.attacker === BOT}
          lockedMs={lockedMs(BOT)}
        />
      </View>

      {/* Arena */}
      <View style={[styles.arena, { paddingBottom: arena.floor }]} onLayout={onArenaLayout}>
        <CharacterStage
          side={PLAYER}
          animState={anims.p1}
          popups={popups.filter((p) => p.side === PLAYER)}
          characterId={playerCharacter.id}
          isComboAttack={attackCombo.p1 >= 2}
          matchOutcome={fighterOutcome(m.result, PLAYER)}
          size={fighterSize}
          onPress={onChangeCharacter}
        />
        <Text style={styles.vs}>VS</Text>
        <CharacterStage
          side={BOT}
          animState={anims.p2}
          popups={popups.filter((p) => p.side === BOT)}
          characterId={botCharacter.id}
          isComboAttack={attackCombo.p2 >= 2}
          matchOutcome={fighterOutcome(m.result, BOT)}
          size={fighterSize}
        />
        <View style={[styles.floor, { bottom: arena.floor }]} pointerEvents="none" />
      </View>

      <BlockWindowBar pending={m.pendingHit} now={t} viewer={PLAYER} />

      {/* Question */}
      <View style={styles.question}>
        <View style={styles.qMeta}>
          <Text style={styles.chip}>{POS_TH[q.partOfSpeech] ?? q.partOfSpeech}</Text>
          <Text style={styles.chip}>Lv {q.level}</Text>
        </View>
        <Text style={styles.word} adjustsFontSizeToFit numberOfLines={1}>
          {q.wordEn}
        </Text>
        <Text style={styles.hint}>
          {revealWrong
            ? `ผิด! ล็อก ${(lockedMs(PLAYER) / 1000).toFixed(1)}s — คำตอบคือ “${q.choices[q.correctIndex]}”`
            : m.pendingHit?.attacker === PLAYER
              ? 'ตอบถูก! กำลังโจมตี…'
              : 'เลือกความหมายภาษาไทย'}
        </Text>
      </View>

      <ChoiceGrid
        key={q.id}
        choices={q.choices}
        disabled={!enabled}
        onPick={answer}
        reveal={mine.answer ? { correctIndex: q.correctIndex, pickedIndex: mine.answer.choiceIndex } : null}
      />

      <ResultOverlay
        key={m.startedAtMs}
        match={m}
        viewer={PLAYER}
        difficulty={difficulty}
        onPlayAgain={playAgain}
        playerCharacter={playerCharacter}
        botCharacter={botCharacter}
        onChangeCharacter={onChangeCharacter}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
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
