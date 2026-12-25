import React, { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import type { PlayerSide, PlayerState, PvpResult } from '@vocab-battle/game-core';
import { fighterOutcome, resolveCharacterPose, shouldFlipSprite, type CharacterDefinition } from '../services/characters';
import { colors } from '../theme';
import { ExitAppButton } from './ExitAppButton';

const DECIDED_BY_TH: Record<string, string> = {
  KO: 'KO',
  HP: 'HP เหลือมากกว่า',
  MAX_COMBO: 'Combo สูงสุดมากกว่า',
  CORRECT_COUNT: 'ตอบถูกมากกว่า',
};

export function resultTitle(result: PvpResult, viewer: PlayerSide): { title: string; detail: string } {
  if (result.outcome === 'DRAW') {
    switch (result.reason) {
      case 'DOUBLE_KO':
        return { title: 'DRAW', detail: 'Double KO' };
      case 'ABANDONED':
        return { title: 'DRAW', detail: 'ทั้งสองฝั่งหลุดการเชื่อมต่อ' };
      default:
        return { title: 'DRAW', detail: 'หมดเวลา — สถิติเท่ากันทุกข้อ' };
    }
  }
  const won = result.winner === viewer;
  const title = won ? 'YOU WIN!' : 'YOU LOSE';
  switch (result.reason) {
    case 'KO':
      return { title, detail: 'KO' };
    case 'TIME_UP':
      return { title, detail: `หมดเวลา · ${DECIDED_BY_TH[result.decidedBy] ?? result.decidedBy}` };
    case 'FORFEIT':
      return { title, detail: won ? 'คู่ต่อสู้ออกจากแมตช์' : 'คุณออกจากแมตช์ — นับเป็นแพ้' };
    case 'DISCONNECT':
      return { title, detail: won ? 'คู่ต่อสู้หลุดและไม่กลับมาทันเวลา' : 'คุณหลุดและกลับมาไม่ทันเวลา — นับเป็นแพ้' };
  }
}

export interface ResultColumn {
  side: PlayerSide;
  stats: Pick<PlayerState, 'hp' | 'maxCombo' | 'correctCount'>;
  /** ไม่ส่ง = หัวตารางเป็นข้อความ label อย่างเดียว */
  character?: CharacterDefinition;
  label: string;
}

interface Props {
  result: PvpResult;
  viewer: PlayerSide;
  columns: readonly ResultColumn[];
  /** ปุ่มต่อจากตารางสถิติ */
  children: ReactNode;
  /** ปุ่มออกจากเกม (แสดงเฉพาะ Android ถัดจากปุ่มเล่นใหม่/กลับหน้าหลัก) */
  onExitApp?: () => void;
}

const ROWS: readonly [string, (s: ResultColumn['stats']) => number][] = [
  ['HP', (s) => s.hp],
  ['Max Combo', (s) => s.maxCombo],
  ['ตอบถูก', (s) => s.correctCount],
];

/** การ์ดสรุปผลแมตช์ (Solo และ PvP) คลุมทั้งจอ — fade-in นุ่มนวลหลัง KO flash */
export function ResultCard({ result, viewer, columns, children, onExitApp }: Props) {
  const { title, detail } = resultTitle(result, viewer);
  const isKo = result.reason === 'KO' || result.reason === 'DOUBLE_KO';
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.timing(fade, {
      toValue: 1,
      duration: isKo ? 620 : 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [fade, isKo]);

  const cardOpacity = isKo
    ? fade.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0, 0.06, 1] })
    : fade;
  const cardScale = isKo
    ? fade.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0.92, 0.94, 1] })
    : fade.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  return (
    <Animated.View style={[styles.backdrop, { opacity: cardOpacity }]}>
      <Animated.View style={[styles.card, { transform: [{ scale: cardScale }] }]}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={[styles.th, styles.left]} />
            {columns.map((c) => (
              <ColumnHead key={c.side} column={c} result={result} />
            ))}
          </View>
          {ROWS.map(([label, get]) => (
            <View key={label} style={styles.tr}>
              <Text style={[styles.td, styles.left]}>{label}</Text>
              {columns.map((c) => (
                <Text key={c.side} style={styles.td}>
                  {get(c.stats)}
                </Text>
              ))}
            </View>
          ))}
        </View>
        {children}
        {onExitApp ? <ExitAppButton testID="result-exit-app" onPress={onExitApp} /> : null}
      </Animated.View>
    </Animated.View>
  );
}

function ColumnHead({ column: { side, character, label }, result }: { column: ResultColumn; result: PvpResult }) {
  if (!character) return <Text style={styles.th}>{label}</Text>;
  const pose = resolveCharacterPose({ animState: 'idle', matchOutcome: fighterOutcome(result, side) });
  return (
    <View style={styles.thHead} testID={`result-head-${side}`}>
      <Image
        source={character.sprites[pose]}
        fadeDuration={0}
        resizeMode="contain"
        style={[styles.headSprite, shouldFlipSprite(side, character.facing) && styles.flipped]}
      />
      <Text style={styles.thName} numberOfLines={1} adjustsFontSizeToFit>
        {character.nameTh}
      </Text>
      <Text style={styles.headSub} numberOfLines={1}>
        {label}
      </Text>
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
});
