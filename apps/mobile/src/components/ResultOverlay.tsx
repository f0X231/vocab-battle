import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MatchState, PlayerSide } from '@vocab-battle/game-core';
import type { CharacterDefinition } from '../services/characters';
import { DIFFICULTY_META } from '../services/vocab';
import { BOT_PROFILES, type BotDifficulty } from '../store/soloBattle';
import { colors } from '../theme';
import { ResultCard } from './ResultCard';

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
  /** ปุ่มออกจากเกม (แสดงเฉพาะ Android) */
  onExitApp?: () => void;
}

export const DIFFICULTIES: readonly BotDifficulty[] = ['VERY_EASY', 'EASY', 'NORMAL', 'HARD', 'VERY_HARD'];

/**
 * หน้าสรุปผลเมื่อจบแมตช์
 * แถว 1: เลือกความยาก (แค่เลือก ยังไม่เริ่ม) · แถว 2: ปุ่ม Play Again เต็มความกว้าง = เริ่มแมตช์ใหม่ด้วยระดับที่เลือก
 * parent ควรใส่ `key` ตามแมตช์ เพื่อรีเซ็ตตัวเลือกทุกครั้งที่จบแมตช์ใหม่
 */
export function ResultOverlay({
  match,
  viewer,
  difficulty,
  onPlayAgain,
  playerCharacter,
  botCharacter,
  onChangeCharacter,
  onExitApp,
}: Props) {
  const [selected, setSelected] = useState<BotDifficulty>(difficulty);
  if (!match.result) return null;
  const opponent: PlayerSide = viewer === 'p1' ? 'p2' : 'p1';
  return (
    <ResultCard
      result={match.result}
      viewer={viewer}
      columns={[
        { side: viewer, stats: match[viewer], character: playerCharacter, label: 'คุณ' },
        { side: opponent, stats: match[opponent], character: botCharacter, label: botCharacter ? `Bot · ${difficulty}` : 'Bot' },
      ]}
      onExitApp={onExitApp}
    >
      <Text style={styles.sectionLabel}>ความยากของ Bot ({DIFFICULTY_META[selected].tierLabel} · {DIFFICULTY_META[selected].shortDesc})</Text>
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
                {DIFFICULTY_META[d].tierLabel}
              </Text>
              <Text style={[styles.segSub, active && styles.segSubActive]} numberOfLines={1} adjustsFontSizeToFit>
                {DIFFICULTY_META[d].shortLabel}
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
    </ResultCard>
  );
}

const styles = StyleSheet.create({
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
