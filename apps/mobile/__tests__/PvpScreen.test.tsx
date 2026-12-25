import React from 'react';
import { Alert } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import type { FetchLike } from '../src/services/api/client';
import { createMemoryStore } from '../src/services/storage/keyValueStore';
import { FakeSocket, SERVER_T0, head, question, roomState } from './support/fakePvp';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// clock.ts จับ performance ตัวจริงไว้ก่อน fake timers ทำงาน → ใช้ Date ที่ fake แล้วแทน
jest.mock('../src/hooks/clock', () => ({ nowMs: () => Date.now() }));
jest.useFakeTimers();

const { act } = ReactTestRenderer;

const serverOnline: FetchLike = async (url) =>
  url.endsWith('/api/auth/guest')
    ? { ok: true, status: 200, text: async () => JSON.stringify({ token: 'jwt-1', user: { id: 'u1', nickname: 'Alice' } }) }
    : { ok: false, status: 500, text: async () => '' };
const offline: FetchLike = async () => {
  throw new TypeError('Network request failed');
};

async function mount(fetchImpl: FetchLike = serverOnline, stored: Record<string, string> = {}) {
  const sockets: { url: string; token: () => string | null; socket: FakeSocket }[] = [];
  const store = createMemoryStore({ 'character.selectedId': 'char-07', ...stored });
  let r!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    r = ReactTestRenderer.create(
      <App
        store={store}
        fetchImpl={fetchImpl}
        feedbackDrivers={{
          sound: { available: true, play: () => {}, release: () => {} },
          haptics: { available: true, trigger: () => {} },
        }}
        createSocket={(url, token) => {
          const socket = new FakeSocket();
          sockets.push({ url, token, socket });
          return socket.asSocket();
        }}
      />,
    );
  });
  const byId = (id: string) => r.root.findByProps({ testID: id });
  const has = (id: string) => r.root.findAllByProps({ testID: id }).length > 0;
  const press = (id: string) => act(async () => byId(id).props.onPress());
  const textOf = (id: string) => [byId(id).props.children].flat().join('');
  const fighter = (side: 'p1' | 'p2') => byId(`fighter-${side}`).props.accessibilityLabel as string;
  const json = () => JSON.stringify(r.toJSON());
  const unmount = () => act(async () => r.unmount());
  return { r, store, sockets, byId, has, press, textOf, fighter, json, unmount };
}

/** เปิดโหมด PvP จากหน้า Setup แล้วเล่นจนถึงคำถามข้อแรก */
async function battle(side: 'p1' | 'p2' = 'p1') {
  const t = await mount();
  await t.press('start-pvp');
  const { socket } = t.sockets[0]!;
  await act(async () => socket.open());
  await t.press('pvp-find');
  await act(async () =>
    socket.receive('match:found', { ...head(), side, readyDeadlineMs: SERVER_T0 + 10_000, state: roomState('READY') }),
  );
  await t.press('pvp-ready');
  await act(async () => socket.receive('match:start', { ...head(), state: roomState('COUNTDOWN') }));
  return { ...t, socket };
}
async function firstQuestion(t: { socket: FakeSocket }) {
  await act(async () => {
    jest.advanceTimersByTime(3000);
    t.socket.receive('round:question', { ...head(SERVER_T0 + 3000), question: question(1) });
  });
}

const hit = (attacker: 'p1' | 'p2', comboCount: number) =>
  ({
    ...head(SERVER_T0 + 3600),
    kind: 'HIT',
    attacker,
    defender: attacker === 'p1' ? 'p2' : 'p1',
    damage: 220,
    label: `${comboCount} HIT`,
    comboCount,
    buzzer: false,
    atMs: SERVER_T0 + 3600,
    state: roomState('PLAYING'),
  }) as const;

test('setup stays the default entry screen and opens no socket', async () => {
  const t = await mount();
  expect(t.sockets).toHaveLength(0);
  expect(t.has('start-solo')).toBe(true);
  expect(t.has('start-pvp')).toBe(true);
  await t.unmount();
});

test('uses the API URL from settings, the stored token and the selected character', async () => {
  const t = await mount(serverOnline, { 'api.baseUrl': 'http://192.168.1.20:4000' });
  await t.press('start-pvp');
  expect(t.sockets).toHaveLength(1);
  const { url, token, socket } = t.sockets[0]!;
  expect(url).toBe('http://192.168.1.20:4000');
  expect(token()).toBe('jwt-1');
  expect(t.byId('pvp-find').props.disabled).toBe(true);
  await act(async () => socket.open());
  await t.press('pvp-find');
  expect(socket.last('queue:join').payload).toEqual({ characterId: 'char-07' });

  // เปลี่ยนตัวละครระหว่างรอคิว
  await t.press('pvp-character');
  await t.press('pick-char-09');
  expect(socket.last('queue:join').payload).toEqual({ characterId: 'char-09' });

  await t.press('pvp-cancel');
  expect(socket.sentOf('queue:leave')).toHaveLength(1);
  expect(t.has('pvp-find')).toBe(true);
  await t.unmount();
});

test('without a server session it offers login instead of connecting', async () => {
  const t = await mount(offline);
  await t.press('start-pvp');
  expect(t.sockets).toHaveLength(0);
  expect(t.has('pvp-login')).toBe(true);
  await t.unmount();
});

test('ready room and 3-second countdown lock choices even if a question arrives early', async () => {
  const t = await mount();
  await t.press('start-pvp');
  const { socket } = t.sockets[0]!;
  await act(async () => socket.open());
  await t.press('pvp-find');
  await act(async () =>
    socket.receive('match:found', { ...head(), side: 'p1', readyDeadlineMs: SERVER_T0 + 10_000, state: roomState('READY') }),
  );
  expect(t.textOf('ready-countdown')).toBe('10');
  await act(async () => jest.advanceTimersByTime(4000));
  expect(t.textOf('ready-countdown')).toBe('6');
  expect([t.fighter('p1'), t.fighter('p2')]).toEqual(['p1 Krasue idle', 'p2 Khun Chang idle']);
  expect(t.has('mode-solo')).toBe(false); // ระหว่างแมตช์สลับโหมดไม่ได้

  await t.press('pvp-ready');
  expect(t.byId('pvp-ready').props.disabled).toBe(true);
  await act(async () => socket.receive('match:start', { ...head(SERVER_T0 + 4000), state: roomState('COUNTDOWN', { startsAtMs: SERVER_T0 + 7000 }) }));
  expect(t.textOf('start-countdown')).toBe('3');
  expect(t.byId('choice-0').props.disabled).toBe(true);

  // แม้คำถามมาถึงระหว่าง COUNTDOWN ปุ่มตอบยังต้องถูกล็อกจนกว่า countdown จบ
  await act(async () => socket.receive('round:question', { ...head(SERVER_T0 + 4500), question: question(1) }));
  expect(t.textOf('start-countdown')).toBe('3');
  expect(t.byId('choice-0').props.disabled).toBe(true);

  await act(async () => jest.advanceTimersByTime(3000));
  expect(t.has('start-countdown')).toBe(false);
  expect(t.byId('choice-0').props.disabled).toBe(false);
  await t.unmount();
});

test('match:resume in PLAYING skips countdown even if startsAtMs is ahead', async () => {
  const t = await mount();
  await t.press('start-pvp');
  const { socket } = t.sockets[0]!;
  await act(async () => {
    socket.open();
    // จำลอง clock skew ที่ทำให้ startsAtMs ดูเหมือนอยู่ข้างหน้า แต่ server อยู่ใน phase PLAYING แล้ว
    socket.receive('match:resume', {
      ...head(SERVER_T0 + 6000),
      side: 'p1',
      state: roomState('PLAYING', { startsAtMs: SERVER_T0 + 8000 }),
      question: question(2),
    });
  });
  expect(t.has('start-countdown')).toBe(false);
  expect(t.json()).toContain('word2');
  expect(t.byId('choice-0').props.disabled).toBe(false);
  await t.unmount();
});

test('poses follow server events: attack, hurt, combo, win and lose', async () => {
  const t = await battle();
  await firstQuestion(t);
  await act(async () => t.socket.receive('round:result', hit('p1', 1)));
  expect([t.fighter('p1'), t.fighter('p2')]).toEqual(['p1 Krasue attack', 'p2 Khun Chang hurt']);
  expect(t.json()).toContain('-220');
  await act(async () => t.socket.receive('round:result', hit('p1', 2)));
  expect(t.fighter('p1')).toBe('p1 Krasue combo');
  await act(async () => jest.advanceTimersByTime(1000));
  expect([t.fighter('p1'), t.fighter('p2')]).toEqual(['p1 Krasue idle', 'p2 Khun Chang idle']);

  const result = { outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO' } as const;
  await act(async () => t.socket.receive('match:end', { ...head(), result, state: roomState('ENDED', { p2: { hp: 0 } }) }));
  expect([t.fighter('p1'), t.fighter('p2')]).toEqual(['p1 Krasue win', 'p2 Khun Chang lose']);
  expect(t.json()).toContain('YOU WIN!');
  await t.press('pvp-again');
  expect(t.socket.sentOf('queue:join')).toHaveLength(2);
  await t.unmount();
});

test('as server-side p2 I am still on the left, and losing reads as losing', async () => {
  const t = await battle('p2');
  await firstQuestion(t);
  expect([t.fighter('p1'), t.fighter('p2')]).toEqual(['p1 Khun Chang idle', 'p2 Krasue idle']);
  const result = { outcome: 'WIN', winner: 'p1', reason: 'FORFEIT' } as const;
  await act(async () => t.socket.receive('match:end', { ...head(), result, state: roomState('ENDED') }));
  expect(t.json()).toContain('YOU LOSE');
  expect(t.json()).toContain('คุณออกจากแมตช์');
  await t.press('pvp-lobby');
  expect(t.has('mode-solo')).toBe(true);
  await t.unmount();
});

test('WRONG shows the answer to the one who answered, never for the opponent', async () => {
  const t = await battle();
  await firstQuestion(t);
  const wrong = (side: 'p1' | 'p2') =>
    ({
      ...head(SERVER_T0 + 3500),
      kind: 'WRONG',
      side,
      lockoutUntilMs: SERVER_T0 + 4700,
      atMs: SERVER_T0 + 3500,
      state: roomState('PLAYING', { [side]: { lockoutUntil: SERVER_T0 + 4700 } }),
    }) as const;
  await act(async () => t.socket.receive('round:result', wrong('p2')));
  expect(t.json()).toContain('MISS');
  expect(t.json()).not.toContain('คำตอบคือ');
  expect(t.byId('choice-0').props.disabled).toBe(false);

  await t.press('choice-0');
  expect(t.byId('choice-1').props.disabled).toBe(true);
  expect(t.json()).not.toContain('คำตอบคือ');
  await act(async () => {
    const answer = { accepted: true, questionId: 'q1', correct: false, correctIndex: 3, lockoutUntilMs: SERVER_T0 + 4700 };
    t.socket.last('round:answer').ack({ ok: true, answer });
    t.socket.receive('round:result', wrong('p1'));
  });
  expect(t.json()).toContain('คำตอบคือ “ง1”');
  await t.unmount();
});

test('drop and resume keep the battle on screen with the same question', async () => {
  const t = await battle();
  await firstQuestion(t);
  await act(async () => t.socket.drop());
  expect(t.textOf('pvp-banner')).toContain('กำลังกลับเข้าห้อง');
  expect(t.json()).toContain('word1');
  expect(t.byId('choice-0').props.disabled).toBe(true);
  await act(async () => {
    t.socket.open();
    t.socket.receive('match:resume', { ...head(SERVER_T0 + 6000), side: 'p1', state: roomState('PLAYING'), question: question(1) });
  });
  expect(t.textOf('pvp-banner')).toBe('PvP 1v1');
  expect(t.json()).toContain('word1');
  expect(t.byId('choice-0').props.disabled).toBe(false);

  await act(async () => t.socket.receive('opponent:disconnected', { ...head(SERVER_T0 + 6000), graceEndsAtMs: SERVER_T0 + 16_000 }));
  expect(t.textOf('pvp-banner')).toContain('คู่ต่อสู้หลุด');
  await t.unmount();
});

test('leaving mid-match warns about the loss first', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const t = await battle();
  await firstQuestion(t);
  await t.press('pvp-leave');
  expect(alert.mock.calls[0]![1]).toContain('แพ้');
  expect(t.socket.sentOf('match:leave')).toHaveLength(0);
  await act(async () => alert.mock.calls[0]![2]!.find((b) => b.style === 'destructive')!.onPress!());
  expect(t.socket.sentOf('match:leave')).toHaveLength(1);
  alert.mockRestore();
  await t.unmount();
});

test('switching to solo or unmounting closes the socket and leaves no timers', async () => {
  const t = await mount();
  await t.press('start-pvp');
  await act(async () => t.sockets[0]!.socket.open());
  await t.press('mode-solo');
  expect(t.sockets[0]!.socket.disposed).toBe(true);
  await t.unmount();

  const b = await battle();
  await firstQuestion(b);
  const setSpy = jest.spyOn(globalThis, 'setInterval');
  await b.unmount();
  expect(b.socket.disposed).toBe(true);
  await act(async () => jest.advanceTimersByTime(5000));
  expect(setSpy).not.toHaveBeenCalled();
  setSpy.mockRestore();
});
