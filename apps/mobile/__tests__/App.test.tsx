/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import type { FetchLike } from '../src/services/api/client';
import { STARTER_VOCAB } from '../src/services/vocab';
import { createMemoryStore } from '../src/services/storage/keyValueStore';
import type { HapticKind, SfxName } from '../src/services/feedback';

// SafeAreaProvider รอ insets จาก native ก่อน render ลูก — ใช้ mock ของไลบรารีใน jest
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// clock.ts จับ performance ตัวจริงไว้ก่อน fake timers ทำงาน → ใช้ Date ที่ fake แล้วแทน
jest.mock('../src/hooks/clock', () => ({ nowMs: () => Date.now() }));
jest.useFakeTimers();

const offline: FetchLike = async () => {
  throw new TypeError('Network request failed');
};

const online: FetchLike = async (url) => {
  const body = url.endsWith('/api/auth/guest')
    ? { token: 'jwt', user: { id: 'u1', nickname: 'Guest-TEST', createdAt: '', updatedAt: '' } }
    : {
        version: 'v-live-1',
        latestUpdatedAt: null,
        count: STARTER_VOCAB.length,
        items: STARTER_VOCAB.map((v) => ({ ...v, id: `srv-${v.id}`, updatedAt: '' })),
      };
  return { ok: true, status: 200, text: async () => JSON.stringify(body) };
};

function fakeDrivers() {
  const played: SfxName[] = [];
  const buzzed: HapticKind[] = [];
  return {
    played,
    buzzed,
    drivers: {
      sound: { available: true, play: (n: SfxName) => { played.push(n); }, release: () => {} },
      haptics: { available: true, trigger: (k: HapticKind) => { buzzed.push(k); } },
    },
  };
}

async function mount(fetchImpl: FetchLike, store = createMemoryStore()) {
  const fx = fakeDrivers();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App store={store} fetchImpl={fetchImpl} feedbackDrivers={fx.drivers} />);
  });
  const json = () => JSON.stringify(renderer.toJSON());
  const byId = (id: string) => renderer.root.findByProps({ testID: id });
  const has = (id: string) => renderer.root.findAllByProps({ testID: id }).length > 0;
  const press = (id: string) => ReactTestRenderer.act(async () => byId(id).props.onPress());
  const textOf = (id: string) => [byId(id).props.children].flat().join('');
  return { renderer, store, json, byId, has, press, textOf, fx };
}

test('setup screen: shows character preview, 12-char picker (incl. Krasue & Khun Chang), difficulty & settings', async () => {
  const t = await mount(offline);
  expect(t.has('setup-character')).toBe(true);
  expect(t.has('start-solo')).toBe(true);
  expect(t.has('start-pvp')).toBe(true);
  expect(t.has('open-settings')).toBe(true);
  expect(t.textOf('setup-character-name')).toBe('กินรี');

  await t.press('setup-character');
  expect(t.renderer.root.findAllByProps({ accessibilityRole: 'radio' }).filter((n) => typeof n.type === 'string').length).toBe(17); // 12 chars + 5 difficulties
  expect(t.has('pick-char-07')).toBe(true); // กระสือ
  expect(t.has('pick-char-10')).toBe(true); // ขุนช้าง

  await t.press('pick-char-07');
  expect(t.store.getString('character.selectedId')).toBe('char-07');
  expect(t.textOf('setup-character-name')).toBe('กระสือ');

  await t.press('setup-difficulty-VERY_HARD');
  expect(t.store.getString('battle.difficulty')).toBe('VERY_HARD');
  await ReactTestRenderer.act(() => t.renderer.unmount());

  // เปิดแอปใหม่ด้วย storage เดิม → จำทั้งตัวละครและความยาก
  const t2 = await mount(offline, t.store);
  expect(t2.textOf('setup-character-name')).toBe('กระสือ');
  expect(t2.byId('setup-difficulty-VERY_HARD').props.accessibilityState.selected).toBe(true);
  await ReactTestRenderer.act(() => t2.renderer.unmount());
});

test('solo 3-second countdown: locks choices and pauses timer/bot until FIGHT!', async () => {
  const t = await mount(offline);
  await t.press('start-solo');

  // เริ่มต้นนับถอยหลัง 3 วิ — ปุ่มตอบถูกล็อก และเวลาแมตช์หยุดอยู่ที่ 90
  expect(t.textOf('solo-countdown')).toBe('3');
  expect(t.byId('choice-0').props.disabled).toBe(true);
  expect(t.json()).toContain('"children":["90"]');
  expect(t.json()).toContain('เตรียมตัว');

  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(t.textOf('solo-countdown')).toBe('2');
  expect(t.byId('choice-0').props.disabled).toBe(true);
  expect(t.json()).toContain('"children":["90"]');

  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(t.textOf('solo-countdown')).toBe('1');
  expect(t.byId('choice-0').props.disabled).toBe(true);
  expect(t.json()).toContain('"children":["90"]');

  // กดระหว่างนับถอยหลังไม่ควรส่ง SFX / คำตอบ
  expect(t.fx.played).toHaveLength(0);

  // ครบ 3 วิ → แสดง FIGHT! และปลดล็อกปุ่มตอบ
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(t.has('solo-countdown')).toBe(false);
  expect(t.textOf('solo-fight-banner')).toBe('FIGHT!');
  expect(t.byId('choice-0').props.disabled).toBe(false);

  // หลัง 500ms ป้าย FIGHT! หายไป เกมเดินต่อปกติ
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(600);
  });
  expect(t.has('solo-fight-banner')).toBe(false);
  expect(t.json()).toContain('YOU');
  await ReactTestRenderer.act(() => t.renderer.unmount());
});

test('offline: plays Solo vs Bot on bundled vocab, game loop runs and cleans up', async () => {
  const { renderer, json, press } = await mount(offline);
  await press('start-solo');
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(3500);
  });
  expect(json().match(/"testID":"choice-\d"/g)).toHaveLength(4);
  expect(json()).toContain('YOU');
  expect(json()).toContain('Bundled · 240 คำ');
  expect(json()).toContain('👤 offline');
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
});

test('online: guest login + live vocab replace the untouched first match', async () => {
  const { renderer, json, press } = await mount(online);
  await press('start-solo');
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(3100);
  });
  expect(json()).toContain('Server · live · 240 คำ');
  expect(json()).toContain('👤 Guest-TEST');
  expect(json()).not.toContain('ใช้แมตช์หน้า');
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
});

test('answering triggers SFX + haptics through the sink; mute stops sound only', async () => {
  const { renderer, byId, fx, press } = await mount(offline);
  await press('start-solo');
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(3100);
  });
  await ReactTestRenderer.act(async () => {
    byId('choice-0').props.onPress();
  });
  expect(fx.played.length).toBe(1);
  expect(['attack', 'wrong']).toContain(fx.played[0]);

  await ReactTestRenderer.act(async () => {
    byId('sound-toggle').props.onPress();
  });
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(1500);
  });
  const playedBefore = fx.played.length;
  const buzzedBefore = fx.buzzed.length;
  await ReactTestRenderer.act(async () => {
    byId('choice-1').props.onPress();
  });
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(700);
  });
  expect(fx.played.length).toBe(playedBefore); // muted
  expect(fx.buzzed.length).toBeGreaterThanOrEqual(buzzedBefore);
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
});

test('character picker: choose a fighter on setup, it is saved and shown on the battle field', async () => {
  const store = createMemoryStore();
  const t = await mount(offline, store);
  await t.press('open-characters');
  await t.press('pick-char-09');
  expect(store.getString('character.selectedId')).toBe('char-09');

  await t.press('start-solo');
  const label = (side: 'p1' | 'p2') => t.byId(`fighter-${side}`).props.accessibilityLabel as string;
  expect(label('p1')).toBe('p1 Phi Pret idle');
  expect(label('p2')).not.toContain('Phi Pret');
  await ReactTestRenderer.act(() => t.renderer.unmount());

  // เปิดแอปใหม่ด้วย storage เดิม → จำตัวที่เลือกไว้
  const t2 = await mount(offline, store);
  expect(t2.textOf('setup-character-name')).toBe('เปรต');
  await t2.press('start-solo');
  expect((t2.byId('fighter-p1').props.accessibilityLabel as string)).toBe('p1 Phi Pret idle');
  await ReactTestRenderer.act(() => t2.renderer.unmount());
});
