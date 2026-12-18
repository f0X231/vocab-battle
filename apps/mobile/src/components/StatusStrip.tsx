import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { CharacterDefinition } from '../services/characters';
import type { VocabOrigin, VocabPackInfo } from '../services/vocab';
import { colors } from '../theme';

const ORIGIN_LABEL: Record<VocabOrigin, string> = {
  live: 'Server · live',
  cached: 'Server · cached',
  bundled: 'Bundled',
};
const ORIGIN_COLOR: Record<VocabOrigin, string> = {
  live: colors.hpHigh,
  cached: colors.hpMid,
  bundled: colors.textDim,
};

/** ข้อความของป้ายคลังคำ เช่น "Server · live · 80 คำ" (+ "· ใช้แมตช์หน้า" ถ้ายังไม่เข้าแมตช์ปัจจุบัน) */
export function vocabBadgeText(vocab: Pick<VocabPackInfo, 'origin' | 'items'>, opts: { pending?: boolean; nextMatch?: boolean } = {}) {
  const parts = [ORIGIN_LABEL[vocab.origin], `${vocab.items.length} คำ`];
  if (opts.pending) parts.push('sync…');
  else if (opts.nextMatch) parts.push('ใช้แมตช์หน้า');
  return parts.join(' · ');
}

interface Props {
  vocab: VocabPackInfo;
  vocabPending: boolean;
  /** คลังคำที่โหลดใหม่ยังไม่ได้ใช้ในแมตช์นี้ */
  nextMatch: boolean;
  /** ชื่อผู้เล่นถ้า login แล้ว (null = offline) */
  playerName: string | null;
  soundOn: boolean;
  onToggleSound: () => void;
  onOpenSettings: () => void;
  /** ตัวละครฝั่ง YOU + ปุ่มเปิดหน้าเลือกตัวละคร (ไม่ส่ง = ซ่อนปุ่ม) */
  character?: CharacterDefinition;
  onOpenCharacters?: () => void;
}

/** แถบสถานะบาง ๆ เหนือ HUD: แหล่งคลังคำ · ผู้เล่น · ปุ่มเสียง · ปุ่มตั้งค่า */
export function StatusStrip({
  vocab,
  vocabPending,
  nextMatch,
  playerName,
  soundOn,
  onToggleSound,
  onOpenSettings,
  character,
  onOpenCharacters,
}: Props) {
  return (
    <View style={styles.row}>
      <Pressable
        testID="vocab-badge"
        accessibilityRole="button"
        accessibilityLabel="สถานะคลังคำ เปิดการตั้งค่า"
        onPress={onOpenSettings}
        style={styles.badge}
        hitSlop={6}
      >
        <View style={[styles.dot, { backgroundColor: ORIGIN_COLOR[vocab.origin] }]} />
        <Text style={styles.badgeText} numberOfLines={1}>
          {vocabBadgeText(vocab, { pending: vocabPending, nextMatch })}
        </Text>
      </Pressable>
      <Text style={styles.player} numberOfLines={1}>
        {playerName ? `👤 ${playerName}` : '👤 offline'}
      </Text>
      {character && onOpenCharacters ? (
        <Pressable
          testID="open-characters"
          accessibilityRole="button"
          accessibilityLabel={`เปลี่ยนตัวละคร (ตอนนี้: ${character.nameTh})`}
          onPress={onOpenCharacters}
          style={styles.icon}
          hitSlop={8}
        >
          <Image source={character.sprites.idle} fadeDuration={0} resizeMode="contain" style={styles.charThumb} />
        </Pressable>
      ) : null}
      <Pressable
        testID="sound-toggle"
        accessibilityRole="button"
        accessibilityLabel={soundOn ? 'ปิดเสียง' : 'เปิดเสียง'}
        onPress={onToggleSound}
        style={styles.icon}
        hitSlop={8}
      >
        <Text style={styles.iconText}>{soundOn ? '🔊' : '🔇'}</Text>
      </Pressable>
      <Pressable
        testID="open-settings"
        accessibilityRole="button"
        accessibilityLabel="ตั้งค่า"
        onPress={onOpenSettings}
        style={styles.icon}
        hitSlop={8}
      >
        <Text style={styles.iconText}>⚙️</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, minHeight: 28 },
  badge: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badgeText: { color: colors.text, fontSize: 11, fontWeight: '700', flexShrink: 1 },
  player: { flex: 1, color: colors.textDim, fontSize: 11, textAlign: 'right' },
  icon: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 16 },
  // ภาพต้นฉบับมีขอบโปร่งใส ~20% → ขยายเกินกรอบปุ่มเล็กน้อยให้ตัวละครเห็นชัด
  charThumb: { width: 40, height: 40 },
});
