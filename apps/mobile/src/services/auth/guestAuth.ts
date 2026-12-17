import { ApiError, type ApiClient } from '../api/client';
import { readJson, writeJson, type KeyValueStore } from '../storage/keyValueStore';

/**
 * Guest auth (ADR-008): deviceId ที่แอปสร้างเองครั้งแรก + nickname → `POST /api/auth/guest` → JWT
 * deviceId ไม่ใช่หลักฐานตัวตน — แค่ทำให้เครื่องเดิมได้ user เดิม
 */
export const AUTH_KEYS = {
  deviceId: 'auth.deviceId',
  nickname: 'auth.nickname',
  session: 'auth.session',
} as const;

export interface GuestUser {
  id: string;
  nickname: string;
}

export interface GuestSession {
  token: string;
  user: GuestUser;
  /** token ใช้ได้กับ server ตัวที่ออกให้เท่านั้น */
  baseUrl: string;
  signedInAt: string;
}

/** กติกาเดียวกับ server: deviceId 8–128 ตัว `[A-Za-z0-9._:-]`, nickname 2–24 ตัว ไม่มีอักขระควบคุม */
const DEVICE_ID_RE = /^[A-Za-z0-9._:-]{8,128}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f-\u009f]/;

/** สุ่ม deviceId รูป `vb-<เวลา base36>-<สุ่ม 12 ตัว>` (Hermes ไม่มี crypto.randomUUID — ไม่ต้องปลอดภัยระดับ crypto) */
export function generateDeviceId(rand: () => number = Math.random, now: () => number = Date.now): string {
  let tail = '';
  while (tail.length < 12) tail += Math.floor(rand() * 36).toString(36);
  return `vb-${now().toString(36)}-${tail}`;
}

export function getOrCreateDeviceId(store: KeyValueStore, generate: () => string = generateDeviceId): string {
  const existing = store.getString(AUTH_KEYS.deviceId);
  if (existing && DEVICE_ID_RE.test(existing)) return existing;
  const id = generate();
  store.set(AUTH_KEYS.deviceId, id);
  return id;
}

/** ชื่อเริ่มต้นอ่านง่ายและคงที่ต่อเครื่อง เช่น `Guest-7K3Q` */
export function defaultNickname(deviceId: string): string {
  const tag = deviceId.replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase().padStart(4, '0');
  return `Guest-${tag}`;
}

/** คืนข้อความ error (ไทย) หรือ null ถ้าใช้ได้ */
export function validateNickname(input: string): string | null {
  const n = input.trim();
  if (n.length < 2 || n.length > 24) return 'ชื่อต้องยาว 2–24 ตัวอักษร';
  if (CONTROL_CHARS_RE.test(n)) return 'ชื่อมีอักขระที่ใช้ไม่ได้';
  return null;
}

export function getNickname(store: KeyValueStore, deviceId: string): string {
  const saved = store.getString(AUTH_KEYS.nickname);
  return saved && validateNickname(saved) === null ? saved : defaultNickname(deviceId);
}

export function setNickname(store: KeyValueStore, input: string): string | null {
  const error = validateNickname(input);
  if (!error) store.set(AUTH_KEYS.nickname, input.trim());
  return error;
}

function isSession(v: unknown): v is GuestSession {
  const s = v as GuestSession;
  return (
    !!s &&
    typeof s.token === 'string' &&
    typeof s.baseUrl === 'string' &&
    typeof s.signedInAt === 'string' &&
    !!s.user &&
    typeof s.user.id === 'string' &&
    typeof s.user.nickname === 'string'
  );
}

/** session ที่เคย login ไว้กับ server ตัวนี้ (เปลี่ยน baseUrl → ถือว่ายังไม่ login) */
export function loadSession(store: KeyValueStore, baseUrl: string): GuestSession | null {
  const s = readJson(store, AUTH_KEYS.session, isSession);
  return s && s.baseUrl === baseUrl ? s : null;
}

export function clearSession(store: KeyValueStore): void {
  store.remove(AUTH_KEYS.session);
}

/** แปลง response `{ token, user }` ของ POST /api/auth/guest */
export function parseGuestLoginResponse(json: unknown): { token: string; user: GuestUser } {
  const r = json as { token?: unknown; user?: { id?: unknown; nickname?: unknown } } | null;
  if (!r || typeof r.token !== 'string' || !r.token || typeof r.user?.id !== 'string' || typeof r.user.nickname !== 'string') {
    throw new ApiError('parse', 'Unexpected /api/auth/guest response');
  }
  return { token: r.token, user: { id: r.user.id, nickname: r.user.nickname } };
}

/** Guest login แล้วเก็บ session ลง store — error โยนต่อเป็น ApiError */
export async function loginGuest(
  api: ApiClient,
  store: KeyValueStore,
  now: () => Date = () => new Date(),
): Promise<GuestSession> {
  const deviceId = getOrCreateDeviceId(store);
  const nickname = getNickname(store, deviceId);
  const json = await api.request('POST', '/api/auth/guest', { body: { deviceId, nickname } });
  const { token, user } = parseGuestLoginResponse(json);
  const session: GuestSession = { token, user, baseUrl: api.baseUrl, signedInAt: now().toISOString() };
  writeJson(store, AUTH_KEYS.session, session);
  return session;
}
