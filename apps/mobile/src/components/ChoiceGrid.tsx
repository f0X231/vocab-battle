import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

interface Props {
  choices: readonly string[];
  disabled: boolean;
  onPick: (index: number) => void;
  /** โชว์เฉลยหลังตอบ (ช่องถูกเขียว, ช่องที่เลือกผิดแดง) */
  reveal?: { correctIndex: number; pickedIndex: number } | null;
}

/** ตัวเลือกภาษาไทย 4 ช่อง (Grid 2×2) */
export function ChoiceGrid({ choices, disabled, onPick, reveal }: Props) {
  return (
    <View style={styles.grid}>
      {choices.map((text, i) => {
        const isCorrect = reveal && i === reveal.correctIndex;
        const isWrongPick = reveal && i === reveal.pickedIndex && i !== reveal.correctIndex;
        return (
          <Pressable
            key={`${i}-${text}`}
            testID={`choice-${i}`}
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => onPick(i)}
            style={({ pressed }) => [
              styles.cell,
              pressed && styles.pressed,
              disabled && !reveal && styles.disabled,
              isCorrect && styles.correct,
              isWrongPick && styles.incorrect,
            ]}
          >
            <Text style={styles.text} numberOfLines={2} adjustsFontSizeToFit>
              {text}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  cell: {
    width: '48.5%',
    minHeight: 72,
    borderRadius: 14,
    backgroundColor: colors.choice,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pressed: { backgroundColor: colors.choicePressed },
  disabled: { opacity: 0.45 },
  correct: { backgroundColor: colors.correct, borderColor: colors.correct },
  incorrect: { backgroundColor: colors.incorrect, borderColor: colors.incorrect },
  text: { color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
});
