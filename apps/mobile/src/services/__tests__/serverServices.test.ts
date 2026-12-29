import { ApiError, createApiClient, describeApiError, type FetchLike } from '../api/client';
import {
  AUTH_KEYS,
  defaultNickname,
  generateDeviceId,
  getOrCreateDeviceId,
  loadSession,
  loginGuest,
  setNickname,
  validateNickname,
} from '../auth/guestAuth';
import { createMemoryStore, readJson } from '../storage/keyValueStore';
import {
  BUNDLED_VERSION,
  MIN_PLAYABLE_WORDS,
  STARTER_VOCAB,
  initialVocab,
  parseVocabPack,
  playableVocab,
  syncVocabPack,
  vocabCacheKey,
} from '../vocab';
import { defaultApiBaseUrl, normalizeBaseUrl } from '../../config';

const BASE = 'http://127.0.0.1:4000';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

/** fetch ปลอม: ตอบตามลำดับ (status + body) หรือ throw */
function fakeFetch(...replies: ({ status: number; body: unknown } | Error)[]) {
  const calls: Call[] = [];
  const impl: FetchLike = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body });
    const r = replies.shift();
    if (!r) throw new Error('no more replies');
    if (r instanceof Error) throw r;
    return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => JSON.stringify(r.body) };
  };
  return { impl, calls };
}

/** ทำ pack แบบที่ server ส่ง (มี updatedAt) จาก starter */
const serverPack = (items = STARTER_VOCAB, version = 'abc123def4567890') => ({
  version,
  latestUpdatedAt: '2026-12-17T08:26:43.164Z',
  count: items.length,
  items: items.map((v, i) => ({ ...v, id: `cm${i}`, updatedAt: '2026-12-17T08:26:43.164Z' })),
});

describe('config', () => {
  it('defaults to loopback on iOS and 10.0.2.2 on Android emulator', () => {
    expect(defaultApiBaseUrl('ios')).toBe('http://127.0.0.1:4000');
    expect(defaultApiBaseUrl('android')).toBe('http://10.0.2.2:4000');
  });

  it('normalizes base URLs and rejects junk', () => {
    expect(normalizeBaseUrl(' http://192.168.1.20:4000/ ')).toBe('http://192.168.1.20:4000');
    expect(normalizeBaseUrl('https://api.example.com/v1')).toBe('https://api.example.com/v1');
    expect(normalizeBaseUrl('192.168.1.20:4000')).toBeNull();
    expect(normalizeBaseUrl('ftp://x')).toBeNull();
    expect(normalizeBaseUrl('')).toBeNull();
  });
});

describe('api client', () => {
  it('builds query string, skips undefined, sends JSON + bearer', async () => {
    const { impl, calls } = fakeFetch({ status: 200, body: { ok: true } });
    const api = createApiClient({ baseUrl: BASE, fetchImpl: impl });
    await expect(api.request('POST', '/x', { query: { level: 2, skip: undefined }, body: { a: 1 }, token: 't0k' })).resolves.toEqual({
      ok: true,
    });
    expect(calls[0]).toMatchObject({
      url: `${BASE}/x?level=2`,
      method: 'POST',
      body: '{"a":1}',
      headers: { 'content-type': 'application/json', authorization: 'Bearer t0k' },
    });
  });

  it('maps server error JSON to ApiError(http) with code', async () => {
    const { impl } = fakeFetch({ status: 400, body: { error: 'VALIDATION_ERROR', message: 'bad body' } });
    const err = await createApiClient({ baseUrl: BASE, fetchImpl: impl })
      .request('GET', '/x')
      .catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ kind: 'http', status: 400, code: 'VALIDATION_ERROR', message: 'bad body' });
    expect(describeApiError(err)).toBe('server ตอบ 400 VALIDATION_ERROR');
  });

  it('maps fetch failure to network error', async () => {
    const { impl } = fakeFetch(new TypeError('Network request failed'));
    const err = await createApiClient({ baseUrl: BASE, fetchImpl: impl })
      .request('GET', '/x')
      .catch((e) => e);
    expect(err).toMatchObject({ kind: 'network' });
    expect(describeApiError(err)).toBe('ต่อ server ไม่ได้');
  });

  it('aborts and reports timeout when the server hangs', async () => {
    jest.useFakeTimers();
    try {
      const hang: FetchLike = (_url, init) =>
        new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('Aborted'))));
      const p = createApiClient({ baseUrl: BASE, fetchImpl: hang, timeoutMs: 1000 }).request('GET', '/x');
      jest.advanceTimersByTime(1001);
      await expect(p).rejects.toMatchObject({ kind: 'timeout' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('rejects a 200 that is not JSON', async () => {
    const impl: FetchLike = async () => ({ ok: true, status: 200, text: async () => '<html>' });
    await expect(createApiClient({ baseUrl: BASE, fetchImpl: impl }).request('GET', '/x')).rejects.toMatchObject({ kind: 'parse' });
  });
});

describe('guest auth', () => {
  const SERVER_DEVICE_ID = /^[A-Za-z0-9._:-]{8,128}$/; // = GuestLoginBody ใน apps/server

  it('generates a server-valid deviceId and keeps it stable per store', () => {
    expect(generateDeviceId()).toMatch(SERVER_DEVICE_ID);
    const store = createMemoryStore();
    const a = getOrCreateDeviceId(store);
    expect(getOrCreateDeviceId(store)).toBe(a);
    // ค่าเสียใน storage → สร้างใหม่
    store.set(AUTH_KEYS.deviceId, 'bad id!');
    expect(getOrCreateDeviceId(store, () => 'vb-fresh-000000')).toBe('vb-fresh-000000');
  });

  it('derives a readable default nickname and validates like the server', () => {
    expect(defaultNickname('vb-mj3k2-abc7k3q')).toBe('Guest-7K3Q');
    expect(validateNickname(defaultNickname('x'))).toBeNull();
    expect(validateNickname(' a ')).not.toBeNull();
    expect(validateNickname('n'.repeat(25))).not.toBeNull();
    expect(validateNickname('bad\u0007name')).not.toBeNull();
    expect(validateNickname('สมชาย')).toBeNull();
  });

  it('POSTs deviceId + nickname, stores the session per baseUrl', async () => {
    const store = createMemoryStore({ [AUTH_KEYS.deviceId]: 'vb-device-1234' });
    expect(setNickname(store, '  Alice ')).toBeNull();
    const { impl, calls } = fakeFetch({
      status: 201,
      body: { token: 'jwt.token.here', user: { id: 'u1', nickname: 'Alice', createdAt: 'x', updatedAt: 'y' } },
    });
    const api = createApiClient({ baseUrl: BASE, fetchImpl: impl });
    const session = await loginGuest(api, store, () => new Date('2026-12-17T10:00:00Z'));

    expect(calls[0]).toMatchObject({ url: `${BASE}/api/auth/guest`, method: 'POST' });
    expect(JSON.parse(calls[0]!.body!)).toEqual({ deviceId: 'vb-device-1234', nickname: 'Alice' });
    expect(session).toEqual({
      token: 'jwt.token.here',
      user: { id: 'u1', nickname: 'Alice' },
      baseUrl: BASE,
      signedInAt: '2026-12-17T10:00:00.000Z',
    });
    expect(loadSession(store, BASE)).toEqual(session);
    // token ของ server อื่นใช้ไม่ได้
    expect(loadSession(store, 'http://10.0.2.2:4000')).toBeNull();
  });

  it('does not store anything when the response shape is wrong', async () => {
    const store = createMemoryStore();
    const { impl } = fakeFetch({ status: 200, body: { token: 123 } });
    await expect(loginGuest(createApiClient({ baseUrl: BASE, fetchImpl: impl }), store)).rejects.toMatchObject({ kind: 'parse' });
    expect(loadSession(store, BASE)).toBeNull();
  });
});

describe('vocab pack: parse + playable', () => {
  it('parses the server pack and drops updatedAt / malformed rows', () => {
    const raw = serverPack(STARTER_VOCAB.slice(0, 3));
    raw.items.push({ id: '', wordEn: 'x', meaningTh: 'y', partOfSpeech: 'NOUN', difficultyLevel: 1, updatedAt: '' });
    const { version, items } = parseVocabPack(raw);
    expect(version).toBe('abc123def4567890');
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({ ...STARTER_VOCAB[0], id: 'cm0' });
    expect(() => parseVocabPack({ items: [] })).toThrow(ApiError);
  });

  it('keeps every starter word (all can build 3 distractors)', () => {
    expect(playableVocab(STARTER_VOCAB)).toHaveLength(STARTER_VOCAB.length);
  });

  it('removes words that cannot build choices, until stable', () => {
    // 4 NOUN level 1 ใช้ได้ (ต่างมีตัวหลอก 3) + 1 VERB โดด ๆ ใช้ไม่ได้
    const nouns = STARTER_VOCAB.filter((v) => v.partOfSpeech === 'NOUN' && v.difficultyLevel === 1);
    const lonelyVerb = STARTER_VOCAB.find((v) => v.partOfSpeech === 'VERB')!;
    expect(nouns).toHaveLength(12);
    expect(playableVocab([...nouns, lonelyVerb]).map((v) => v.id)).toEqual(nouns.map((v) => v.id));
  });
});

describe('vocab pack: sync, cache and fallback', () => {
  const now = () => new Date('2026-12-17T10:00:00Z');

  it('live: downloads, caches with version, and uses it on next launch', async () => {
    const store = createMemoryStore();
    const { impl, calls } = fakeFetch({ status: 200, body: serverPack() });
    const info = await syncVocabPack(createApiClient({ baseUrl: BASE, fetchImpl: impl }), store, { now });

    expect(calls[0]!.url).toBe(`${BASE}/api/vocab/pack`);
    expect(info).toMatchObject({ origin: 'live', version: 'abc123def4567890', fetchedAt: '2026-12-17T10:00:00.000Z' });
    expect(info.items).toHaveLength(240);
    expect(info.error).toBeUndefined();

    const next = initialVocab(store);
    expect(next).toMatchObject({ origin: 'cached', version: 'abc123def4567890' });
    expect(next.items).toEqual(info.items);
  });

  it('server down → cached pack with error', async () => {
    const store = createMemoryStore();
    const ok = fakeFetch({ status: 200, body: serverPack() });
    await syncVocabPack(createApiClient({ baseUrl: BASE, fetchImpl: ok.impl }), store, { now });

    const down = fakeFetch(new TypeError('Network request failed'));
    const info = await syncVocabPack(createApiClient({ baseUrl: BASE, fetchImpl: down.impl }), store, { now });
    expect(info).toMatchObject({ origin: 'cached', version: 'abc123def4567890', error: 'ต่อ server ไม่ได้' });
    expect(info.items).toHaveLength(240);
  });

  it('server down and no cache → bundled starter vocab with error', async () => {
    const { impl } = fakeFetch(new TypeError('Network request failed'));
    const info = await syncVocabPack(createApiClient({ baseUrl: BASE, fetchImpl: impl }), createMemoryStore());
    expect(info).toMatchObject({ origin: 'bundled', version: BUNDLED_VERSION, fetchedAt: null, error: 'ต่อ server ไม่ได้' });
    expect(info.items).toBe(STARTER_VOCAB);
  });

  it('a pack too small to play is rejected and does not overwrite the cache', async () => {
    const store = createMemoryStore();
    const tiny = STARTER_VOCAB.slice(0, MIN_PLAYABLE_WORDS - 1);
    const { impl } = fakeFetch({ status: 200, body: serverPack(tiny, 'tiny') });
    const info = await syncVocabPack(createApiClient({ baseUrl: BASE, fetchImpl: impl }), store);
    expect(info.origin).toBe('bundled');
    expect(info.error).toMatch(/ข้อมูลจาก server ไม่ถูกรูปแบบ/);
    expect(store.getString(vocabCacheKey())).toBeUndefined();
  });

  it('corrupt cache is ignored', () => {
    const store = createMemoryStore({ [vocabCacheKey()]: '{not json' });
    expect(initialVocab(store).origin).toBe('bundled');
    store.set(vocabCacheKey(), JSON.stringify({ version: 'v', fetchedAt: 'x', items: [{ id: 1 }] }));
    expect(initialVocab(store).origin).toBe('bundled');
  });

  it('supports ?level= with its own cache key', async () => {
    const store = createMemoryStore();
    const lv3 = STARTER_VOCAB.filter((v) => v.difficultyLevel === 3);
    const { impl, calls } = fakeFetch({ status: 200, body: serverPack(lv3, 'lv3') });
    const info = await syncVocabPack(createApiClient({ baseUrl: BASE, fetchImpl: impl }), store, { level: 3 });
    expect(calls[0]!.url).toBe(`${BASE}/api/vocab/pack?level=3`);
    expect(info).toMatchObject({ origin: 'live', version: 'lv3' });
    expect(readJson(store, vocabCacheKey(3), (v): v is { version: string } => typeof (v as { version?: unknown }).version === 'string'))
      .toMatchObject({ version: 'lv3' });
    expect(store.getString(vocabCacheKey())).toBeUndefined();
  });
});
