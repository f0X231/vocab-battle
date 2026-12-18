import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { createMatchState, type MatchState } from '@vocab-battle/game-core';
import { ResultOverlay } from '../ResultOverlay';
import type { BotDifficulty } from '../../store/soloBattle';
import { getCharacterById } from '../../services/characters';
import { Image } from 'react-native';

const finished = (): MatchState => ({
  ...createMatchState(0),
  result: { outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO' } as MatchState['result'],
  endedAtMs: 30_000,
});

async function render(match: MatchState, difficulty: BotDifficulty, onPlayAgain = jest.fn()) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    r = ReactTestRenderer.create(<ResultOverlay match={match} viewer="p1" difficulty={difficulty} onPlayAgain={onPlayAgain} />);
  });
  return { r, onPlayAgain, byId: (id: string) => r.root.findByProps({ testID: id }) };
}

describe('ResultOverlay', () => {
  it('renders nothing while the match is running', async () => {
    const { r } = await render(createMatchState(0), 'NORMAL');
    expect(r.toJSON()).toBeNull();
  });

  it('row 1 = 3 difficulty options (current one selected), row 2 = one Play Again', async () => {
    const { r, byId } = await render(finished(), 'NORMAL');
    const json = JSON.stringify(r.toJSON());
    expect(json.match(/"accessibilityRole":"radio"/g)).toHaveLength(3);
    expect(json.match(/"accessibilityRole":"button"/g)).toHaveLength(1);
    expect(byId('difficulty-NORMAL').props.accessibilityState).toMatchObject({ selected: true });
    expect(byId('difficulty-EASY').props.accessibilityState).toMatchObject({ selected: false });
    expect(json).toContain('YOU WIN!');
    expect(json).toContain('Battle Bot · NORMAL');
  });

  it('choosing a difficulty only selects it; Play Again starts with the selection', async () => {
    const { byId, onPlayAgain } = await render(finished(), 'NORMAL');
    await ReactTestRenderer.act(() => byId('difficulty-HARD').props.onPress());
    expect(onPlayAgain).not.toHaveBeenCalled();
    expect(byId('difficulty-HARD').props.accessibilityState).toMatchObject({ selected: true });
    await ReactTestRenderer.act(() => byId('play-again').props.onPress());
    expect(onPlayAgain).toHaveBeenCalledWith('HARD');
  });

  it('Play Again without changing keeps the same difficulty', async () => {
    const { byId, onPlayAgain } = await render(finished(), 'EASY');
    await ReactTestRenderer.act(() => byId('play-again').props.onPress());
    expect(onPlayAgain).toHaveBeenCalledWith('EASY');
  });

  it('with characters: win/lose sprites + names in the header, change-character button below Play Again', async () => {
    const me = getCharacterById('char-02');
    const bot = getCharacterById('char-09');
    const onChange = jest.fn();
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(() => {
      r = ReactTestRenderer.create(
        <ResultOverlay
          match={finished()}
          viewer="p1"
          difficulty="HARD"
          onPlayAgain={jest.fn()}
          playerCharacter={me}
          botCharacter={bot}
          onChangeCharacter={onChange}
        />,
      );
    });
    const json = JSON.stringify(r.toJSON());
    expect(json.match(/"accessibilityRole":"radio"/g)).toHaveLength(3);
    expect(json.match(/"accessibilityRole":"button"/g)).toHaveLength(2);
    expect(json).toContain('ขุนแผน');
    expect(json).toContain('ทศกัณฐ์');
    expect(json).toContain('Bot · HARD');
    const sources = r.root.findAllByType(Image).map((i) => i.props.source);
    expect(sources).toEqual([me.sprites.win, bot.sprites.lose]);
    await ReactTestRenderer.act(() => r.root.findByProps({ testID: 'change-character' }).props.onPress());
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
