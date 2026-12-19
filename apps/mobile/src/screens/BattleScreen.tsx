import React, { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BattleField } from '../components/BattleField';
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
  const feedback = useBattleFeedback(state.log, state.match.startedAtMs, PLAYER, feedbackSink);

  // ตัวละคร Bot: สุ่มไม่ซ้ำผู้เล่น · สุ่มใหม่ทุก Play Again · ถ้าผู้เล่นเปลี่ยนมาเป็นตัวเดียวกัน → สุ่มใหม่ทันที
  const [botCharacterId, setBotCharacterId] = useState<CharacterId>(() => pickRandomOpponent(playerCharacterId, rng));
  useEffect(() => {
    if (botCharacterId === playerCharacterId) setBotCharacterId(pickRandomOpponent(playerCharacterId, rng));
  }, [botCharacterId, playerCharacterId, rng]);
  const playerCharacter = getCharacterById(playerCharacterId);
  const botCharacter = getCharacterById(botCharacterId);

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
  const lockedMs = Math.max(0, m[PLAYER].lockoutUntil - t);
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

      <BattleField
        fighters={{
          p1: { name: 'YOU', tag: playerCharacter.nameTh, state: m.p1, character: playerCharacter, onPress: onChangeCharacter },
          p2: { name: botCharacter.nameTh, tag: difficulty, state: m.p2, character: botCharacter },
        }}
        now={t}
        remainingMs={m.endsAtMs - t}
        pendingHit={m.pendingHit}
        result={m.result}
        feedback={feedback}
        question={q}
        hint={
          revealWrong
            ? `ผิด! ล็อก ${(lockedMs / 1000).toFixed(1)}s — คำตอบคือ “${q.choices[q.correctIndex]}”`
            : m.pendingHit?.attacker === PLAYER
              ? 'ตอบถูก! กำลังโจมตี…'
              : 'เลือกความหมายภาษาไทย'
        }
        canAnswer={canAnswer(state, PLAYER, t)}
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
});
