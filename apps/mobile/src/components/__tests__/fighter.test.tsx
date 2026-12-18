import React from 'react';
import { Image } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import type { MatchEvent, PlayerSide } from '@vocab-battle/game-core';
import { FighterAvatar, type FighterAvatarProps } from '../fighter';
import { useBattleFeedback } from '../../hooks/useBattleFeedback';
import { getCharacterById } from '../../services/characters';
import type { LoggedEvent } from '../../store/soloBattle';

jest.useFakeTimers();

async function renderAvatar(props: FighterAvatarProps) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    r = ReactTestRenderer.create(<FighterAvatar {...props} />);
  });
  const visible = r.root.findByProps({ testID: `fighter-${props.side}-sprite` });
  const images = r.root.findAllByType(Image);
  const json = JSON.stringify(r.toJSON());
  return { r, visible, images, json };
}

describe('FighterAvatar (sprites)', () => {
  it('shows the combo sprite for a combo attack and pre-renders all 6 poses', async () => {
    const c = getCharacterById('char-03');
    const { visible, images, json, r } = await renderAvatar({ side: 'p1', animState: 'attack', characterId: 'char-03', isComboAttack: true });
    expect(visible.props.source).toBe(c.sprites.combo);
    // 6 ท่า + ภาพ flash ตอนโดนตี
    expect(images.length).toBe(7);
    expect(images.every((i) => i.props.fadeDuration === 0)).toBe(true);
    expect(json).not.toContain('"scaleX":-1');
    await ReactTestRenderer.act(() => r.unmount());
  });

  it('p2 is flipped to face p1; match outcome overrides the anim state', async () => {
    const c = getCharacterById('char-09');
    const { visible, json, r } = await renderAvatar({ side: 'p2', animState: 'attack', characterId: 'char-09', matchOutcome: 'lose' });
    expect(json).toContain('"scaleX":-1');
    expect(visible.props.source).toBe(c.sprites.lose);
    await ReactTestRenderer.act(() => r.unmount());
  });

  it('unknown character id falls back to char-01 sprites', async () => {
    const { visible, r } = await renderAvatar({ side: 'p1', animState: 'hit', characterId: 'char-77' as never });
    expect(visible.props.source).toBe(getCharacterById('char-01').sprites.hurt);
    await ReactTestRenderer.act(() => r.unmount());
  });
});

describe('FighterAvatar floating (char-07 Krasue)', () => {
  const topOf = (r: ReactTestRenderer.ReactTestRenderer, side: string) => {
    const styles = [r.root.findByProps({ testID: `fighter-${side}-sprite` }).props.style].flat(3);
    return styles.reduce((t: number | undefined, st: { top?: number } | null) => (st && st.top !== undefined ? st.top : t), undefined);
  };

  it('is lifted above the ground in idle but lies on the ground in lose', async () => {
    const c = getCharacterById('char-07');
    const size = 200;
    const idle = await renderAvatar({ side: 'p1', animState: 'idle', characterId: 'char-07', size });
    expect(topOf(idle.r, 'p1')).toBe(Math.round((c.bottomPad.idle - 0.14) * size));
    expect(idle.json).toContain('"scaleX":0.7'); // เงาเล็กลงเมื่อลอย
    await ReactTestRenderer.act(() => idle.r.unmount());

    const lose = await renderAvatar({ side: 'p1', animState: 'ko', characterId: 'char-07', size });
    expect(topOf(lose.r, 'p1')).toBe(Math.round(c.bottomPad.lose * size));
    expect(lose.json).not.toContain('"scaleX":0.7');
    await ReactTestRenderer.act(() => lose.r.unmount());
  });

  it('grounded characters are not lifted', async () => {
    const c = getCharacterById('char-04');
    const { r } = await renderAvatar({ side: 'p2', animState: 'idle', characterId: 'char-04', size: 200 });
    expect(topOf(r, 'p2')).toBe(Math.round(c.bottomPad.idle * 200));
    await ReactTestRenderer.act(() => r.unmount());
  });
});

describe('useBattleFeedback attackCombo', () => {
  function Harness({ log, onState }: { log: LoggedEvent[]; onState: (s: ReturnType<typeof useBattleFeedback>) => void }) {
    onState(useBattleFeedback(log, 1, 'p1'));
    return null;
  }
  const hit = (seq: number, attacker: PlayerSide, comboCount: number): LoggedEvent => ({
    seq,
    event: {
      type: 'HIT', attacker, defender: attacker === 'p1' ? 'p2' : 'p1', damage: 100, label: `${comboCount} HIT`,
      comboCount, defenderHp: 800, atMs: 0, buzzer: false,
    } as MatchEvent,
  });

  it('keeps the combo count of the attack that is being animated', async () => {
    let last!: ReturnType<typeof useBattleFeedback>;
    const onState = (s: ReturnType<typeof useBattleFeedback>) => {
      last = s;
    };
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(() => {
      r = ReactTestRenderer.create(<Harness log={[hit(1, 'p1', 1)]} onState={onState} />);
    });
    expect(last.anims.p1).toBe('attack');
    expect(last.attackCombo.p1).toBe(1);

    await ReactTestRenderer.act(() => {
      r.update(<Harness log={[hit(1, 'p1', 1), hit(2, 'p1', 2)]} onState={onState} />);
    });
    expect(last.anims.p1).toBe('attack');
    expect(last.attackCombo.p1).toBe(2);
    expect(last.attackCombo.p2).toBe(0);
    await ReactTestRenderer.act(() => r.unmount());
  });
});
