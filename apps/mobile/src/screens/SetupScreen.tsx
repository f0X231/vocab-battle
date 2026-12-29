import React, { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CharacterDefinition } from '../services/characters';
import { DIFFICULTIES } from '../services/preferences/difficulty';
import { DIFFICULTY_META } from '../services/vocab';
import { type BotDifficulty } from '../store/soloBattle';
import { colors } from '../theme';
import { ActionButton } from '../components/ActionButton';
import { ExitAppButton } from '../components/ExitAppButton';
import { FighterAvatar } from '../components/fighter';

interface Props {
  character: CharacterDefinition;
  onOpenCharacters: () => void;
  difficulty: BotDifficulty;
  onSelectDifficulty: (d: BotDifficulty) => void;
  onStartSolo: () => void;
  onStartPvp: () => void;
  /** ปุ่มออกจากเกม (แสดงเฉพาะ Android) */
  onExitApp?: () => void;
  /** StatusStrip + SettingsSheet + CharacterPickerModal */
  renderHeader?: () => ReactNode;
}

/**
 * หน้า Setup / Lobby แรกเมื่อเปิดแอป:
 * เลือกตัวละคร (12 ตัว) → เลือกระดับความยาก (EASY/NORMAL/HARD) → เข้าโหมด Solo vs Bot หรือ PvP 1v1
 */
export function SetupScreen({
  character,
  onOpenCharacters,
  difficulty,
  onSelectDifficulty,
  onStartSolo,
  onStartPvp,
  onExitApp,
  renderHeader,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      {renderHeader?.()}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>VOCAB BATTLE</Text>
          <Text style={styles.subtitle}>เลือกตัวละครและความยากก่อนเข้าสนาม</Text>
        </View>

        {/* พรีวิวตัวละครที่เลือก + ปุ่มเปิด CharacterPickerModal (12 ตัว รวมกระสือลอยฟ้าและขุนช้าง) */}
        <Pressable
          testID="setup-character"
          accessibilityRole="button"
          accessibilityLabel={`เลือกตัวละคร (ตอนนี้: ${character.nameTh} ${character.nameEn})`}
          onPress={onOpenCharacters}
          style={({ pressed }) => [styles.characterCard, pressed && styles.pressed]}
        >
          <View style={styles.avatarWrap}>
            <FighterAvatar side="p1" animState="idle" size={184} characterId={character.id} />
          </View>
          <Text testID="setup-character-name" style={styles.charNameTh}>
            {character.nameTh}
          </Text>
          <Text style={styles.charNameEn}>{character.nameEn}</Text>
          <View style={styles.pickPill}>
            <Text style={styles.pickPillText}>เปลี่ยนตัวละคร (12 ตัว)</Text>
          </View>
        </Pressable>

        {/* เลือกระดับความยาก 5 ระดับ (บันทึกลง MMKV ใช้เป็นค่าเริ่มต้นรอบถัดไป) */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ระดับความยาก (Solo Bot · 5 ระดับ)</Text>
          <View style={styles.segment} accessibilityRole="radiogroup">
            {DIFFICULTIES.map((d) => {
              const active = d === difficulty;
              return (
                <Pressable
                  key={d}
                  testID={`setup-difficulty-${d}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active, checked: active }}
                  accessibilityLabel={`${d} ${DIFFICULTY_META[d].longDesc}`}
                  onPress={() => onSelectDifficulty(d)}
                  style={({ pressed }) => [styles.segBtn, active && styles.segBtnActive, pressed && styles.pressed]}
                >
                  <Text style={[styles.segText, active && styles.segTextActive]} numberOfLines={1} adjustsFontSizeToFit>
                    {DIFFICULTY_META[d].tierLabel}
                  </Text>
                  <Text style={[styles.segSub, active && styles.segSubActive]} numberOfLines={1} adjustsFontSizeToFit>
                    {DIFFICULTY_META[d].shortLabel}
                  </Text>
                  <Text style={[styles.segDesc, active && styles.segDescActive]} numberOfLines={1} adjustsFontSizeToFit>
                    {DIFFICULTY_META[d].shortDesc}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text testID="setup-difficulty-desc" style={styles.tierDesc}>
            {DIFFICULTY_META[difficulty].longDesc}
          </Text>
        </View>

        {/* ปุ่มเริ่มโหมดเกม */}
        <View style={styles.actions}>
          <ActionButton testID="start-solo" label={`Solo vs Bot · ${difficulty}`} onPress={onStartSolo} />
          <ActionButton testID="start-pvp" label="PvP 1v1 (ออนไลน์)" variant="secondary" onPress={onStartPvp} />
          {onExitApp ? <ExitAppButton testID="setup-exit-app" onPress={onExitApp} /> : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  content: { flexGrow: 1, justifyContent: 'center', paddingVertical: 12, gap: 16 },
  titleBlock: { alignItems: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '900', letterSpacing: 1.5 },
  subtitle: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  characterCard: {
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  avatarWrap: { height: 188, justifyContent: 'flex-end', alignItems: 'center' },
  charNameTh: { color: colors.text, fontSize: 22, fontWeight: '900', marginTop: 6 },
  charNameEn: { color: colors.textDim, fontSize: 13, fontWeight: '600', marginTop: 2 },
  pickPill: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.choice,
    borderWidth: 1,
    borderColor: colors.p1,
  },
  pickPillText: { color: colors.p1, fontSize: 13, fontWeight: '800' },
  section: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: 16,
    padding: 12,
  },
  sectionLabel: { color: colors.textDim, fontSize: 12, fontWeight: '700', marginBottom: 8 },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, backgroundColor: colors.bg },
  segBtn: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segBtnActive: { backgroundColor: colors.choice, borderColor: colors.p1 },
  segText: { color: colors.textDim, fontSize: 14, fontWeight: '900', letterSpacing: 0.3 },
  segTextActive: { color: colors.text },
  segSub: { color: colors.disabled, fontSize: 9, fontWeight: '800', marginTop: 1 },
  segSubActive: { color: colors.p1 },
  segDesc: { color: colors.textDim, fontSize: 9, marginTop: 1 },
  segDescActive: { color: colors.text },
  tierDesc: { color: colors.textDim, fontSize: 11, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  actions: { gap: 4 },
  pressed: { opacity: 0.8 },
});
