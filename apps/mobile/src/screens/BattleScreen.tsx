import React, { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MATCH_DURATION_SEC } from '@vocab-battle/game-core';
import { BattleField } from '../components/BattleField';
import { CountdownOverlay } from '../components/CountdownOverlay';
import { ResultOverlay } from '../components/ResultOverlay';
import { noopFeedbackSink, useBattleFeedback, type FeedbackSink } from '../hooks/useBattleFeedback';
import { useSoloBattle } from '../hooks/useSoloBattle';
import {
  DEFAULT_CHARACTER_ID,
  getCharacterById,
  pickRandomOpponent,
  type CharacterId,
} from '../services/characters';
import { bundledVocab, type VocabPackInfo } from '../services/vocab';
import { PLAYER, canAnswer, type BotDifficulty } from '../store/soloBattle';
import { colors } from '../theme';

export const SOLO_COUNTDOWN_MS = 3000;
export const FIGHT_BANNER_MS = 500;
const COUNTDOWN_TICK_MS = 50;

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
  /** บันทึกระดับความยากใหม่ลง storage เมื่อผู้เล่นเปลี่ยนจากหน้าจบเกม */
  onDifficultyChange?: (difficulty: BotDifficulty) => void;
  /** ระยะเวลานับถอยหลังก่อนเริ่มสู้ (ms) — default 3000; 0 = เริ่มทันที */
  countdownMs?: number;
  /** ปลายทางเสียง/สั่น (services/feedback) */
  feedbackSink?: FeedbackSink;
  /** แถบด้านบน (StatusStrip + SettingsSheet) */
  renderHeader?: (ctx: BattleHeaderContext) => ReactNode;
  /** ปุ่มกลับไปหน้า Setup / Lobby */
  onBackToSetup?: () => void;
  /** ปุ่มออกจากเกมบนหน้าผลแพ้ชนะ (แสดงเฉพาะ Android) */
  onExitApp?: () => void;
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
 * หน้าจอนี้แค่แสดง state, นับถอยหลัง 3 วิก่อนเริ่ม และส่ง choiceIndex เข้าไป
 */
export function BattleScreen({
  vocab = DEFAULT_VOCAB,
  initialDifficulty = 'NORMAL',
  onDifficultyChange,
  countdownMs = SOLO_COUNTDOWN_MS,
  feedbackSink = noopFeedbackSink,
  renderHeader,
  onBackToSetup,
  onExitApp,
  playerCharacterId = DEFAULT_CHARACTER_ID,
  onChangeCharacter,
  rng = Math.random,
}: Props) {
  const insets = useSafeAreaInsets();
  const [difficulty, setDifficulty] = useState<BotDifficulty>(initialDifficulty);
  const [matchVocab, setMatchVocab] = useState<VocabPackInfo>(vocab);
  const [countdownEndsAtMs, setCountdownEndsAtMs] = useState<number>(0);
  const [fightUntilMs, setFightUntilMs] = useState<number>(0);
  const [, bumpCountdown] = useReducer((n: number) => n + 1, 0);
  const initializedRef = useRef(false);

  const { state, answer, restart, now } = useSoloBattle({
    vocab: matchVocab.items,
    difficulty,
    paused: countdownEndsAtMs > 0,
  });
  const feedback = useBattleFeedback(state.log, state.match.startedAtMs, PLAYER, feedbackSink);

  // ตั้งนับถอยหลังรอบแรกครั้งเดียวตอนเข้าหน้าจอ
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    if (countdownMs > 0) {
      setCountdownEndsAtMs(now() + countdownMs);
    }
  }, [countdownMs, now]);

  // เดินตัวนับ 3 → 2 → 1 → FIGHT! และรีเซ็ตแมตช์ใหม่ทันทีที่ครบ 3 วิ
  // เพื่อให้เวลาแมตช์เต็ม 90s และบอทเริ่มคิดหลัง FIGHT! เท่านั้น
  const showingFight = fightUntilMs > 0 && now() < fightUntilMs;
  useEffect(() => {
    if (countdownEndsAtMs === 0 && fightUntilMs === 0) return;
    const id = setInterval(() => {
      const current = now();
      if (countdownEndsAtMs > 0 && current >= countdownEndsAtMs) {
        setCountdownEndsAtMs(0);
        setFightUntilMs(current + FIGHT_BANNER_MS);
        restart(difficulty, matchVocab.items);
      } else if (fightUntilMs > 0 && current >= fightUntilMs) {
        setFightUntilMs(0);
      } else {
        bumpCountdown();
      }
    }, COUNTDOWN_TICK_MS);
    return () => clearInterval(id);
  }, [countdownEndsAtMs, fightUntilMs, now, restart, difficulty, matchVocab.items]);

  // ตัวละคร Bot: สุ่มไม่ซ้ำผู้เล่น · สุ่มใหม่ทุก Play Again · ถ้าผู้เล่นเปลี่ยนมาเป็นตัวเดียวกัน → สุ่มใหม่ทันที
  const [botCharacterId, setBotCharacterId] = useState<CharacterId>(() => pickRandomOpponent(playerCharacterId, rng));
  useEffect(() => {
    if (botCharacterId === playerCharacterId) setBotCharacterId(pickRandomOpponent(playerCharacterId, rng));
  }, [botCharacterId, playerCharacterId, rng]);
  const playerCharacter = getCharacterById(playerCharacterId);
  const botCharacter = getCharacterById(botCharacterId);

  // คลังคำใหม่มาถึง (เช่น sync จาก server เสร็จหลังเปิดแอป)
  // - ยังไม่มีใครตอบในแมตช์นี้ → เปลี่ยนเงียบ ๆ แล้วเริ่มแมตช์ใหม่ทันที (หรือใช้ตอนจบ countdown)
  // - version เดิม (cached → live) → แค่อัปเดตป้าย
  // - นอกนั้น → รอแมตช์หน้า (Play Again)
  const pristine = state.log.length === 0 && state.match.result === null;
  useEffect(() => {
    if (vocab === matchVocab) return;
    if (vocab.version === matchVocab.version) {
      setMatchVocab(vocab);
    } else if (pristine) {
      setMatchVocab(vocab);
      if (countdownEndsAtMs === 0) restart(difficulty, vocab.items);
    }
  }, [vocab, matchVocab, pristine, restart, difficulty, countdownEndsAtMs]);

  const t = now();
  const counting = countdownEndsAtMs > 0 && t < countdownEndsAtMs;
  const countdownSec = Math.max(1, Math.ceil((countdownEndsAtMs - t) / 1000));
  const m = state.match;
  const mine = state.active[PLAYER];
  const q = mine.question;
  const lockedMs = Math.max(0, m[PLAYER].lockoutUntil - t);
  const revealWrong = mine.answer && !mine.answer.correct;

  const playAgain = (d: BotDifficulty) => {
    setDifficulty(d);
    onDifficultyChange?.(d);
    setBotCharacterId(pickRandomOpponent(playerCharacterId, rng));
    setMatchVocab(vocab);
    setFightUntilMs(0);
    restart(d, vocab.items);
    if (countdownMs > 0) {
      setCountdownEndsAtMs(now() + countdownMs);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      {renderHeader?.({
        matchVocab,
        nextMatchVocab: vocab.version !== matchVocab.version,
        matchRunning: m.result === null && !counting,
      })}

      {onBackToSetup ? (
        <View style={styles.topRow}>
          <Pressable testID="solo-back-setup" accessibilityRole="button" onPress={onBackToSetup} hitSlop={8}>
            <Text style={styles.backText}>← หน้าหลัก</Text>
          </Pressable>
          <Text style={styles.modeTag}>Solo · {difficulty}</Text>
        </View>
      ) : null}

      <View style={styles.fieldWrap}>
        <BattleField
          fighters={{
            p1: { name: 'YOU', tag: playerCharacter.nameTh, state: m.p1, character: playerCharacter, onPress: onChangeCharacter },
            p2: { name: botCharacter.nameTh, tag: difficulty, state: m.p2, character: botCharacter },
          }}
          now={t}
          remainingMs={counting ? MATCH_DURATION_SEC * 1000 : m.endsAtMs - t}
          pendingHit={m.pendingHit}
          result={m.result}
          feedback={feedback}
          question={q}
          hint={
            counting
              ? 'เตรียมตัว…'
              : revealWrong
                ? `ผิด! ล็อก ${(lockedMs / 1000).toFixed(1)}s — คำตอบคือ “${q.choices[q.correctIndex]}”`
                : m.pendingHit?.attacker === PLAYER
                  ? 'ตอบถูก! กำลังโจมตี…'
                  : 'เลือกความหมายภาษาไทย'
          }
          canAnswer={!counting && canAnswer(state, PLAYER, t)}
          onPick={answer}
          reveal={mine.answer ? { correctIndex: q.correctIndex, pickedIndex: mine.answer.choiceIndex } : null}
        />

        {counting ? (
          <CountdownOverlay labelTestID="solo-countdown" label={String(countdownSec)} sublabel={`Solo · ${difficulty}`} />
        ) : showingFight ? (
          <CountdownOverlay labelTestID="solo-fight-banner" label="FIGHT!" dimBackdrop={false} emphasis />
        ) : null}
      </View>

      <ResultOverlay
        key={m.startedAtMs}
        match={m}
        viewer={PLAYER}
        difficulty={difficulty}
        onPlayAgain={playAgain}
        playerCharacter={playerCharacter}
        botCharacter={botCharacter}
        onChangeCharacter={onChangeCharacter}
        onExitApp={onExitApp}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  backText: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
  modeTag: { color: colors.p1, fontSize: 12, fontWeight: '800' },
  fieldWrap: { flex: 1 },
});
