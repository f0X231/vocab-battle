import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { BattleVfxOverlay } from '../src/components/BattleVfxOverlay';
import { BlockWindowBar } from '../src/components/BlockWindowBar';
import { damageStyleForCombo } from '../src/components/DamagePopup';
import { IMPACT_TTL_MS, KO_FLASH_MS, SHAKE_THROTTLE_MS, useBattleFeedback } from '../src/hooks/useBattleFeedback';
import { HAPTIC_FOR_CUE, SFX_FOR_CUE } from '../src/services/feedback/cueMap';
import type { LoggedFeedbackEvent } from '../src/store/soloBattle';

jest.useFakeTimers();
const { act } = ReactTestRenderer;

type HookApi = ReturnType<typeof useBattleFeedback>;

function Harness({
  log,
  resetKey = 1,
  onState,
}: {
  log: readonly LoggedFeedbackEvent[];
  resetKey?: number;
  onState: (s: HookApi) => void;
}) {
  const fx = useBattleFeedback(log, resetKey, 'p1');
  onState(fx);
  return <BattleVfxOverlay anims={fx.anims} attackCombo={fx.attackCombo} impact={fx.impact} koFlash={fx.koFlash} />;
}

test('damageStyleForCombo scales fontSize and color across 160/220/300/360/440 tiers', () => {
  const tiers = [1, 2, 3, 4, 5].map((c) => damageStyleForCombo(c));
  for (let i = 1; i < tiers.length; i++) {
    expect(tiers[i]!.fontSize).toBeGreaterThan(tiers[i - 1]!.fontSize);
  }
  expect(new Set(tiers.map((t) => t.color)).size).toBe(5);
});

test('HIT shows speed lines and hit burst, clears cleanly after TTL', async () => {
  let latest!: HookApi;
  let r!: ReactTestRenderer.ReactTestRenderer;
  const hitLog: LoggedFeedbackEvent[] = [
    {
      seq: 1,
      event: { type: 'HIT', attacker: 'p1', defender: 'p2', damage: 220, label: '2 HIT', comboCount: 2, defenderHp: 980 },
    },
  ];
  await act(async () => {
    r = ReactTestRenderer.create(<Harness log={hitLog} onState={(s) => (latest = s)} />);
  });
  const has = (id: string) => r.root.findAllByProps({ testID: id }).length > 0;
  expect(has('vfx-speed-lines')).toBe(true);
  expect(has('vfx-hit-burst')).toBe(true);
  expect(latest.impact).toEqual({ id: 1, kind: 'hit', side: 'p2', comboCount: 2 });
  expect(latest.koFlash).toBe(false);

  await act(async () => {
    jest.advanceTimersByTime(IMPACT_TTL_MS);
  });
  expect(latest.impact).toBeNull();
  expect(has('vfx-hit-burst')).toBe(false);
  await act(async () => r.unmount());
});

test('BLOCK renders shield flare + BLOCKED badge and has distinct SFX/haptic cues from HIT', async () => {
  expect(SFX_FOR_CUE.block).not.toBe(SFX_FOR_CUE.hit);
  expect(HAPTIC_FOR_CUE.block).not.toBe(HAPTIC_FOR_CUE.hit);

  let latest!: HookApi;
  let r!: ReactTestRenderer.ReactTestRenderer;
  const blockLog: LoggedFeedbackEvent[] = [
    { seq: 1, event: { type: 'BLOCK', attacker: 'p2', blocker: 'p1', damage: { p1: 0, p2: 0 } } },
  ];
  await act(async () => {
    r = ReactTestRenderer.create(<Harness log={blockLog} onState={(s) => (latest = s)} />);
  });
  expect(r.root.findAllByProps({ testID: 'vfx-block-flare' }).length).toBeGreaterThan(0);
  const badge = r.root.findByProps({ testID: 'vfx-blocked-badge' });
  expect([badge.props.children].flat().join('')).toBe('BLOCKED');
  expect(latest.impact).toEqual({ id: 1, kind: 'block', side: 'p1', comboCount: 0 });
  await act(async () => r.unmount());
});

test('WRONG shows MISS popup without hit/block/KO VFX overlays', async () => {
  let latest!: HookApi;
  let r!: ReactTestRenderer.ReactTestRenderer;
  const wrongLog: LoggedFeedbackEvent[] = [{ seq: 1, event: { type: 'WRONG', side: 'p1' } }];
  await act(async () => {
    r = ReactTestRenderer.create(<Harness log={wrongLog} onState={(s) => (latest = s)} />);
  });
  expect(latest.popups.map((p) => p.text)).toEqual(['MISS']);
  expect(latest.impact).toBeNull();
  expect(latest.koFlash).toBe(false);
  expect(r.root.findAllByProps({ testID: 'vfx-hit-burst' })).toHaveLength(0);
  expect(r.root.findAllByProps({ testID: 'vfx-block-flare' })).toHaveLength(0);
  await act(async () => r.unmount());
});

test('KO overrides shake throttle, shows KO flash + burst, and clears on resetKey/unmount', async () => {
  let latest!: HookApi;
  let r!: ReactTestRenderer.ReactTestRenderer;
  const hit1: LoggedFeedbackEvent = {
    seq: 1,
    event: { type: 'HIT', attacker: 'p1', defender: 'p2', damage: 160, label: '1 HIT', comboCount: 1, defenderHp: 500 },
  };
  await act(async () => {
    r = ReactTestRenderer.create(<Harness log={[hit1]} resetKey={1} onState={(s) => (latest = s)} />);
  });
  expect(latest.impact?.id).toBe(1);

  // Non-KO hit within throttle window does NOT replace burst
  const hit2: LoggedFeedbackEvent = {
    seq: 2,
    event: { type: 'HIT', attacker: 'p1', defender: 'p2', damage: 220, label: '2 HIT', comboCount: 2, defenderHp: 280 },
  };
  await act(async () => {
    jest.advanceTimersByTime(SHAKE_THROTTLE_MS - 40);
    r.update(<Harness log={[hit1, hit2]} resetKey={1} onState={(s) => (latest = s)} />);
  });
  expect(latest.impact?.id).toBe(1);

  // KO hit ALWAYS overrides throttle immediately
  const koHit: LoggedFeedbackEvent = {
    seq: 3,
    event: { type: 'HIT', attacker: 'p1', defender: 'p2', damage: 300, label: '3 HIT', comboCount: 3, defenderHp: 0 },
  };
  await act(async () => {
    r.update(<Harness log={[hit1, hit2, koHit]} resetKey={1} onState={(s) => (latest = s)} />);
  });
  expect(latest.impact).toEqual({ id: 3, kind: 'ko', side: 'p2', comboCount: 3 });
  expect(latest.koFlash).toBe(true);
  expect(r.root.findAllByProps({ testID: 'vfx-ko-flash' }).length).toBeGreaterThan(0);

  // resetKey change (e.g. match:resume / Play Again) clears VFX immediately
  await act(async () => {
    r.update(<Harness log={[]} resetKey={2} onState={(s) => (latest = s)} />);
  });
  expect(latest.impact).toBeNull();
  expect(latest.koFlash).toBe(false);
  expect(latest.popups).toHaveLength(0);

  // Advancing past KO_FLASH_MS after unmount triggers no warnings/timers
  const clearSpy = jest.spyOn(globalThis, 'clearTimeout');
  await act(async () => {
    r.update(<Harness log={[koHit]} resetKey={2} onState={(s) => (latest = s)} />);
  });
  await act(async () => r.unmount());
  expect(clearSpy).toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(KO_FLASH_MS + IMPACT_TTL_MS + 1000);
  });
  clearSpy.mockRestore();
});

test('BlockWindowBar shows incoming BLOCK! chip without crashing on edge timings', async () => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    r = ReactTestRenderer.create(
      <BlockWindowBar pending={{ attacker: 'p2', startedAtMs: 1000, resolvesAtMs: 1600 }} now={1400} viewer="p1" />,
    );
  });
  expect(r.root.findAllByProps({ testID: 'block-window-bar' }).length).toBeGreaterThan(0);
  expect(JSON.stringify(r.toJSON())).toContain('BLOCK!');
  await act(async () => r.unmount());
});
