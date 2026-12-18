import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CHARACTERS, type CharacterId } from '../services/characters';
import { colors } from '../theme';

interface Props {
  visible: boolean;
  selectedId: CharacterId;
  onSelect: (id: CharacterId) => void;
  onClose: () => void;
  /** true = แมตช์ยังเดินอยู่ (เกมไม่หยุดระหว่างเปิดหน้านี้) */
  matchRunning?: boolean;
}

const COLUMNS = 3;

/** เลือกตัวละครฝั่ง YOU (grid 3 คอลัมน์) — กดแล้วบันทึกและปิดทันที สไตล์ sheet เดียวกับ SettingsSheet */
export function CharacterPickerModal({ visible, selectedId, onSelect, onClose, matchRunning = false }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismiss} onPress={onClose} accessibilityLabel="ปิด" />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>เลือกตัวละคร</Text>
            <Pressable testID="close-character-picker" accessibilityRole="button" onPress={onClose} hitSlop={10}>
              <Text style={styles.close}>ปิด</Text>
            </Pressable>
          </View>
          {matchRunning && <Text style={styles.note}>แมตช์ยังเดินเวลาอยู่ — เปลี่ยนตัวแล้วสู้ต่อได้ทันที</Text>}
          <ScrollView contentContainerStyle={styles.grid}>
            {CHARACTERS.map((c) => {
              const active = c.id === selectedId;
              return (
                <Pressable
                  key={c.id}
                  testID={`pick-${c.id}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active, checked: active }}
                  accessibilityLabel={`${c.nameTh} ${c.nameEn}`}
                  onPress={() => {
                    onSelect(c.id);
                    onClose();
                  }}
                  style={({ pressed }) => [styles.cell, active && styles.cellActive, pressed && styles.pressed]}
                >
                  <Image source={c.sprites.idle} fadeDuration={0} resizeMode="contain" style={styles.thumb} />
                  <Text style={[styles.nameTh, active && styles.nameActive]} numberOfLines={1} adjustsFontSizeToFit>
                    {c.nameTh}
                  </Text>
                  <Text style={styles.nameEn} numberOfLines={1}>
                    {c.nameEn}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(5,6,15,0.6)' },
  dismiss: { flex: 1 },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.panel,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  close: { color: colors.p1, fontSize: 15, fontWeight: '700' },
  note: { color: colors.hpMid, fontSize: 12, marginTop: 4, paddingHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 12 },
  cell: {
    width: `${100 / COLUMNS}%`,
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cellActive: { borderColor: colors.p1, backgroundColor: colors.choice },
  // ภาพต้นฉบับมีขอบโปร่งใสรอบตัว → ขยายและครอปบนล่างเล็กน้อยให้ตัวละครเต็มช่อง
  thumb: { width: 92, height: 92, marginVertical: -8 },
  nameTh: { color: colors.text, fontSize: 13, fontWeight: '800', marginTop: 2 },
  nameActive: { color: colors.p1 },
  nameEn: { color: colors.textDim, fontSize: 10 },
  pressed: { opacity: 0.7 },
});
