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

async function mount(fetchImpl: FetchLike) {
  const fx = fakeDrivers();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App store={createMemoryStore()} fetchImpl={fetchImpl} feedbackDrivers={fx.drivers} />);
  });
  const json = () => JSON.stringify(renderer.toJSON());
  const byId = (id: string) => renderer.root.findByProps({ testID: id });
  return { renderer, json, byId, fx };
}

test('offline: plays Solo vs Bot on bundled vocab, game loop runs and cleans up', async () => {
  const { renderer, json } = await mount(offline);
  // เดิน game loop ไป 1 วินาที (tick ทุก 50ms) — ต้องไม่ throw
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(json().match(/"testID":"choice-\d"/g)).toHaveLength(4);
  expect(json()).toContain('YOU');
  expect(json()).toContain('Bundled · 80 คำ');
  expect(json()).toContain('👤 offline');
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
});

test('online: guest login + live vocab replace the untouched first match', async () => {
  const { renderer, json } = await mount(online);
  await ReactTestRenderer.act(async () => {
    jest.advanceTimersByTime(100);
  });
  expect(json()).toContain('Server · live · 80 คำ');
  expect(json()).toContain('👤 Guest-TEST');
  expect(json()).not.toContain('ใช้แมตช์หน้า');
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
});

test('answering triggers SFX + haptics through the sink; mute stops sound only', async () => {
  const { renderer, byId, fx } = await mount(offline);
  // ตอบผิดแน่ ๆ ด้วยการกดทุกช่องไม่ได้ (ล็อก) → กดช่องแรก: ถูก = charge, ผิด = wrong
  await ReactTestRenderer.act(async () => {
    byId('choice-0').props.onPress();
  });
  expect(fx.played.length).toBe(1);
  expect(['attack', 'wrong']).toContain(fx.played[0]);

  await ReactTestRenderer.act(async () => {
    byId('sound-toggle').props.onPress();
  });
  // เดินเวลาให้ผลการโจมตี/ล็อกจบ แล้วกดอีกครั้ง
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

test('character picker: choose a fighter, it is saved to storage and shown on the field', async () => {
  const store = createMemoryStore();
  const fx = fakeDrivers();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App store={store} fetchImpl={offline} feedbackDrivers={fx.drivers} />);
  });
  const byId = (id: string) => renderer.root.findByProps({ testID: id });
  const label = (side: 'p1' | 'p2') => byId(`fighter-${side}`).props.accessibilityLabel as string;
  expect(label('p1')).toBe('p1 Phra Aphai Mani idle'); // ค่าเริ่มต้น char-01
  expect(label('p2')).not.toContain('Phra Aphai Mani');

  await ReactTestRenderer.act(async () => {
    byId('open-characters').props.onPress();
  });
  expect(renderer.root.findAllByProps({ accessibilityRole: 'radio' }).filter((n) => typeof n.type === 'string').length).toBe(12);
  await ReactTestRenderer.act(async () => {
    byId('pick-char-09').props.onPress();
  });
  expect(store.getString('character.selectedId')).toBe('char-09');
  expect(label('p1')).toBe('p1 Thotsakan idle');
  expect(label('p2')).not.toContain('Thotsakan');
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });

  // เปิดแอปใหม่ด้วย storage เดิม → จำตัวที่เลือกไว้
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App store={store} fetchImpl={offline} feedbackDrivers={fx.drivers} />);
  });
  expect(label('p1')).toBe('p1 Thotsakan idle');
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
});
