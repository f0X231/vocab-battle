import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BattleScreen } from '../BattleScreen';
import type { CharacterId } from '../../services/characters';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.useFakeTimers();

const spriteSource = (r: ReactTestRenderer.ReactTestRenderer, side: 'p1' | 'p2') =>
  r.root.findByProps({ testID: `fighter-${side}` }).props.accessibilityLabel as string;

function screen(playerCharacterId: CharacterId, rng: () => number, onChangeCharacter?: () => void) {
  return (
    <SafeAreaProvider>
      <BattleScreen playerCharacterId={playerCharacterId} rng={rng} onChangeCharacter={onChangeCharacter} />
    </SafeAreaProvider>
  );
}

describe('BattleScreen characters', () => {
  it('bot gets a different character; switching the player onto it re-rolls the bot', async () => {
    const rng = () => 0; // สุ่มได้ตัวแรกของ pool ที่ตัดตัวผู้เล่นออก
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(() => {
      r = ReactTestRenderer.create(screen('char-02', rng));
    });
    expect(spriteSource(r, 'p1')).toBe('p1 Khun Phaen idle');
    expect(spriteSource(r, 'p2')).toBe('p2 Phra Aphai Mani idle');
    const json = JSON.stringify(r.toJSON());
    expect(json).toContain('ขุนแผน'); // ชื่อตัวละคร YOU ใน HUD
    expect(json).toContain('พระอภัยมณี');
    expect(json).toContain(' · NORMAL'); // ระดับความยากต่อท้ายชื่อ Bot

    // ผู้เล่นเปลี่ยนเป็นตัวเดียวกับ bot (char-01) → bot ต้องสุ่มใหม่ทันที
    await ReactTestRenderer.act(() => {
      r.update(screen('char-01', rng));
    });
    expect(spriteSource(r, 'p1')).toBe('p1 Phra Aphai Mani idle');
    expect(spriteSource(r, 'p2')).toBe('p2 Khun Phaen idle');
    await ReactTestRenderer.act(() => r.unmount());
  });

  it('tapping the YOU fighter opens the character picker', async () => {
    const open = jest.fn();
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(() => {
      r = ReactTestRenderer.create(screen('char-05', Math.random, open));
    });
    await ReactTestRenderer.act(() => r.root.findByProps({ testID: 'stage-p1' }).props.onPress());
    expect(open).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(() => r.unmount());
  });
});
