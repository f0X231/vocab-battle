import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlockWindowBar } from '../components/BlockWindowBar';
import { ChoiceGrid } from '../components/ChoiceGrid';
import { Fighter } from '../components/Fighter';
import { FighterHud } from '../components/FighterHud';
import { MatchTimer } from '../components/MatchTimer';
import { ResultOverlay } from '../components/ResultOverlay';
import { useBattleFeedback } from '../hooks/useBattleFeedback';
import { useSoloBattle } from '../hooks/useSoloBattle';
import { STARTER_VOCAB, type VocabItem } from '../services/vocab';
import { BOT, PLAYER, canAnswer, type BotDifficulty } from '../store/soloBattle';
import { colors } from '../theme';

const POS_TH: Record<string, string> = { NOUN: 'n.', VERB: 'v.', ADJECTIVE: 'adj.', ADVERB: 'adv.' };

interface Props {
  vocab?: readonly VocabItem[];
  initialDifficulty?: BotDifficulty;
}

/**
 * Solo vs Bot — กติกาทั้งหมดมาจาก @vocab-battle/game-core ผ่าน store/soloBattle
 * หน้าจอนี้แค่แสดง state และส่ง choiceIndex เข้าไป
 */
export function BattleScreen({ vocab = STARTER_VOCAB, initialDifficulty = 'NORMAL' }: Props) {
  const insets = useSafeAreaInsets();
  const [difficulty, setDifficulty] = useState<BotDifficulty>(initialDifficulty);
  const { state, answer, restart, now } = useSoloBattle({ vocab, difficulty });
  const { popups, anims } = useBattleFeedback(state.log, state.match.startedAtMs, PLAYER);

  const t = now();
  const m = state.match;
  const mine = state.active[PLAYER];
  const q = mine.question;
  const enabled = canAnswer(state, PLAYER, t);
  const lockedMs = (side: 'p1' | 'p2') => Math.max(0, m[side].lockoutUntil - t);
  const revealWrong = mine.answer && !mine.answer.correct;

  const playAgain = (d: BotDifficulty) => {
    setDifficulty(d);
    restart(d);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      {/* HUD */}
      <View style={styles.hud}>
        <FighterHud
          side={PLAYER}
          name="YOU"
          player={m.p1}
          charging={m.pendingHit?.attacker === PLAYER}
          lockedMs={lockedMs(PLAYER)}
        />
        <MatchTimer remainingMs={m.result ? 0 : m.endsAtMs - t} />
        <FighterHud
          side={BOT}
          name={state.bot.name}
          player={m.p2}
          charging={m.pendingHit?.attacker === BOT}
          lockedMs={lockedMs(BOT)}
        />
      </View>

      {/* Arena */}
      <View style={styles.arena}>
        <Fighter side={PLAYER} anim={anims.p1} popups={popups.filter((p) => p.side === PLAYER)} />
        <Text style={styles.vs}>VS</Text>
        <Fighter side={BOT} anim={anims.p2} popups={popups.filter((p) => p.side === BOT)} />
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

      <ResultOverlay match={m} viewer={PLAYER} difficulty={difficulty} onPlayAgain={playAgain} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  hud: { flexDirection: 'row', alignItems: 'flex-start' },
  arena: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 160 },
  vs: { color: colors.textDim, fontSize: 18, fontWeight: '900' },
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
