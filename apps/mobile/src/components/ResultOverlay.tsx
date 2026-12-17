import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MatchResult, MatchState, PlayerSide } from '@vocab-battle/game-core';
import type { BotDifficulty } from '../store/soloBattle';
import { colors } from '../theme';

const DECIDED_BY_TH: Record<string, string> = {
  KO: 'KO',
  HP: 'HP เหลือมากกว่า',
  MAX_COMBO: 'Combo สูงสุดมากกว่า',
  CORRECT_COUNT: 'ตอบถูกมากกว่า',
};

export function resultTitle(result: MatchResult, viewer: PlayerSide): { title: string; detail: string } {
  if (result.outcome === 'DRAW') {
    return { title: 'DRAW', detail: result.reason === 'DOUBLE_KO' ? 'Double KO' : 'หมดเวลา — สถิติเท่ากันทุกข้อ' };
  }
  const won = result.winner === viewer;
  const how = result.reason === 'KO' ? 'KO' : `หมดเวลา · ${DECIDED_BY_TH[result.decidedBy] ?? result.decidedBy}`;
  return { title: won ? 'YOU WIN!' : 'YOU LOSE', detail: how };
}

interface Props {
  match: MatchState;
  viewer: PlayerSide;
  difficulty: BotDifficulty;
  onPlayAgain: (difficulty: BotDifficulty) => void;
}

/** หน้าสรุปผลเมื่อจบแมตช์ + Play Again (เลือกความยาก bot ได้) */
export function ResultOverlay({ match, viewer, difficulty, onPlayAgain }: Props) {
  if (!match.result) return null;
  const { title, detail } = resultTitle(match.result, viewer);
  const rows: [string, (s: PlayerSide) => number][] = [
    ['HP', (s) => match[s].hp],
    ['Max Combo', (s) => match[s].maxCombo],
    ['ตอบถูก', (s) => match[s].correctCount],
  ];
  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={[styles.th, styles.left]} />
            <Text style={styles.th}>คุณ</Text>
            <Text style={styles.th}>Bot</Text>
          </View>
          {rows.map(([label, get]) => (
            <View key={label} style={styles.tr}>
              <Text style={[styles.td, styles.left]}>{label}</Text>
              <Text style={styles.td}>{get('p1')}</Text>
              <Text style={styles.td}>{get('p2')}</Text>
            </View>
          ))}
        </View>
        <View style={styles.diffRow}>
          {(['EASY', 'NORMAL', 'HARD'] as const).map((d) => (
            <Pressable
              key={d}
              accessibilityRole="button"
              onPress={() => onPlayAgain(d)}
              style={[styles.btn, d === difficulty && styles.btnPrimary]}
            >
              <Text style={styles.btnText}>{d === difficulty ? `Play Again (${d})` : d}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(5,6,15,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: { width: '100%', backgroundColor: colors.panel, borderRadius: 20, padding: 20, alignItems: 'center' },
  title: { color: colors.text, fontSize: 34, fontWeight: '900' },
  detail: { color: colors.textDim, fontSize: 14, marginTop: 4, marginBottom: 14 },
  table: { width: '100%', marginBottom: 16 },
  tr: { flexDirection: 'row', paddingVertical: 4 },
  th: { flex: 1, color: colors.textDim, fontWeight: '700', textAlign: 'center' },
  td: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  left: { textAlign: 'left' },
  diffRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  btn: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.choice },
  btnPrimary: { backgroundColor: colors.p1 },
  btnText: { color: colors.text, fontWeight: '800' },
});
