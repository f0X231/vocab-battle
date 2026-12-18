import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { MatchResult, MatchState, PlayerSide } from '@vocab-battle/game-core';
import { fighterOutcome, resolveCharacterPose, shouldFlipSprite, type CharacterDefinition } from '../services/characters';
import { BOT_PROFILES, type BotDifficulty } from '../store/soloBattle';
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
  /** ความยากของแมตช์ที่เพิ่งจบ — เป็นค่าเริ่มต้นที่ถูกเลือก */
  difficulty: BotDifficulty;
  onPlayAgain: (difficulty: BotDifficulty) => void;
  /** ตัวละครของแต่ละฝั่ง (ไม่ส่ง = หัวตารางแบบข้อความ "คุณ / Bot") */
  playerCharacter?: CharacterDefinition;
  botCharacter?: CharacterDefinition;
  /** ปุ่ม "เปลี่ยนตัวละคร" ใต้ Play Again (ไม่ส่ง = ซ่อน) */
  onChangeCharacter?: () => void;
}

export const DIFFICULTIES: readonly BotDifficulty[] = ['EASY', 'NORMAL', 'HARD'];

/**
 * หน้าสรุปผลเมื่อจบแมตช์
 * แถว 1: เลือกความยาก (แค่เลือก ยังไม่เริ่ม) · แถว 2: ปุ่ม Play Again เต็มความกว้าง = เริ่มแมตช์ใหม่ด้วยระดับที่เลือก
 * parent ควรใส่ `key` ตามแมตช์ เพื่อรีเซ็ตตัวเลือกทุกครั้งที่จบแมตช์ใหม่
 */
export function ResultOverlay({ match, viewer, difficulty, onPlayAgain, playerCharacter, botCharacter, onChangeCharacter }: Props) {
  const [selected, setSelected] = useState<BotDifficulty>(difficulty);
  if (!match.result) return null;
  const { title, detail } = resultTitle(match.result, viewer);
  const rows: [string, (s: PlayerSide) => number][] = [
    ['HP', (s) => match[s].hp],
    ['Max Combo', (s) => match[s].maxCombo],
    ['ตอบถูก', (s) => match[s].correctCount],
  ];
  const opponent: PlayerSide = viewer === 'p1' ? 'p2' : 'p1';
  const head = (side: PlayerSide, c: CharacterDefinition | undefined, fallback: string, sub?: string) =>
    c ? (
      <View style={styles.thHead} testID={`result-head-${side}`}>
        <Image
          source={c.sprites[resolveCharacterPose({ animState: 'idle', matchOutcome: fighterOutcome(match.result, side) })]}
          fadeDuration={0}
          resizeMode="contain"
          style={[styles.headSprite, shouldFlipSprite(side, c.facing) && styles.flipped]}
        />
        <Text style={styles.thName} numberOfLines={1} adjustsFontSizeToFit>
          {c.nameTh}
        </Text>
        <Text style={styles.headSub} numberOfLines={1}>
          {sub ?? fallback}
        </Text>
      </View>
    ) : (
      <Text style={styles.th}>{fallback}</Text>
    );
  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={[styles.th, styles.left]} />
            {head(viewer, playerCharacter, 'คุณ')}
            {head(opponent, botCharacter, 'Bot', `Bot · ${difficulty}`)}
          </View>
          {rows.map(([label, get]) => (
            <View key={label} style={styles.tr}>
              <Text style={[styles.td, styles.left]}>{label}</Text>
              <Text style={styles.td}>{get('p1')}</Text>
              <Text style={styles.td}>{get('p2')}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionLabel}>ความยากของ Bot</Text>
        <View style={styles.segment} accessibilityRole="radiogroup">
          {DIFFICULTIES.map((d) => {
            const active = d === selected;
            return (
              <Pressable
                key={d}
                testID={`difficulty-${d}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: active, checked: active }}
                onPress={() => setSelected(d)}
                style={({ pressed }) => [styles.segBtn, active && styles.segBtnActive, pressed && styles.pressed]}
              >
                <Text style={[styles.segText, active && styles.segTextActive]} numberOfLines={1} adjustsFontSizeToFit>
                  {d}
                </Text>
                <Text style={[styles.segSub, active && styles.segSubActive]} numberOfLines={1} adjustsFontSizeToFit>
                  {BOT_PROFILES[d].name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          testID="play-again"
          accessibilityRole="button"
          accessibilityLabel={`Play Again, ${selected}`}
          onPress={() => onPlayAgain(selected)}
          style={({ pressed }) => [styles.playBtn, pressed && styles.pressed]}
        >
          <Text style={styles.playText}>Play Again</Text>
          <Text style={styles.playSub} numberOfLines={1}>
            {botCharacter ? `คู่แข่งสุ่มใหม่ · ${selected}` : `vs ${BOT_PROFILES[selected].name} · ${selected}`}
          </Text>
        </Pressable>

        {onChangeCharacter && (
          <Pressable
            testID="change-character"
            accessibilityRole="button"
            onPress={onChangeCharacter}
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryText} numberOfLines={1}>
              {playerCharacter ? `เปลี่ยนตัวละคร · ${playerCharacter.nameTh}` : 'เปลี่ยนตัวละคร'}
            </Text>
          </Pressable>
        )}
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
    padding: 20,
  },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.panel, borderRadius: 20, padding: 20, alignItems: 'stretch' },
  title: { color: colors.text, fontSize: 34, fontWeight: '900', textAlign: 'center' },
  detail: { color: colors.textDim, fontSize: 14, marginTop: 4, marginBottom: 14, textAlign: 'center' },
  table: { marginBottom: 18 },
  tr: { flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 4 },
  thHead: { flex: 1, alignItems: 'center', minWidth: 0 },
  headSprite: { width: 64, height: 64, marginVertical: -6 },
  thName: { color: colors.text, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  headSub: { color: colors.disabled, fontSize: 10, marginTop: 1 },
  flipped: { transform: [{ scaleX: -1 }] },
  th: { flex: 1, color: colors.textDim, fontWeight: '700', textAlign: 'center' },
  td: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  left: { textAlign: 'left' },
  sectionLabel: { color: colors.textDim, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  segment: {
    flexDirection: 'row',
    gap: 6,
    padding: 4,
    borderRadius: 14,
    backgroundColor: colors.bg,
    marginBottom: 12,
  },
  segBtn: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segBtnActive: { backgroundColor: colors.choice, borderColor: colors.p1 },
  segText: { color: colors.textDim, fontSize: 15, fontWeight: '900', letterSpacing: 0.5 },
  segTextActive: { color: colors.text },
  segSub: { color: colors.disabled, fontSize: 10, marginTop: 2 },
  segSubActive: { color: colors.p1 },
  playBtn: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 14, borderRadius: 14, backgroundColor: colors.p1 },
  playText: { color: colors.bg, fontSize: 18, fontWeight: '900' },
  playSub: { color: colors.bg, fontSize: 12, fontWeight: '600', opacity: 0.75, marginTop: 2 },
  secondaryBtn: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  secondaryText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});
