/**
 * Key-value storage ขนาดเล็กของแอป (deviceId, session, prefs, vocab pack cache)
 * - บนเครื่องจริง: react-native-mmkv v4 (Nitro, New Architecture)
 * - ถ้า native module ยังไม่ถูก link (ยังไม่ได้ `pod install` / rebuild) หรือรันใน jest
 *   → fallback เป็น memory store (ไม่ crash แต่ไม่จำข้ามการเปิดแอป)
 */
export interface KeyValueStore {
  getString(key: string): string | undefined;
  getBoolean(key: string): boolean | undefined;
  set(key: string, value: string | boolean): void;
  remove(key: string): void;
}

export function createMemoryStore(initial: Record<string, string | boolean> = {}): KeyValueStore {
  const map = new Map<string, string | boolean>(Object.entries(initial));
  return {
    getString: (k) => {
      const v = map.get(k);
      return typeof v === 'string' ? v : undefined;
    },
    getBoolean: (k) => {
      const v = map.get(k);
      return typeof v === 'boolean' ? v : undefined;
    },
    set: (k, v) => {
      map.set(k, v);
    },
    remove: (k) => {
      map.delete(k);
    },
  };
}

/** อ่าน JSON + ตรวจรูปด้วย guard — ข้อมูลพัง/รูปไม่ตรงคืน null (ไม่ throw) */
export function readJson<T>(store: KeyValueStore, key: string, guard: (v: unknown) => v is T): T | null {
  const raw = store.getString(key);
  if (raw === undefined) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return guard(v) ? v : null;
  } catch {
    return null;
  }
}

export function writeJson(store: KeyValueStore, key: string, value: unknown): void {
  store.set(key, JSON.stringify(value));
}

export interface AppStorage {
  store: KeyValueStore;
  /** false = memory fallback (ค่าหายเมื่อปิดแอป) */
  persistent: boolean;
}

let shared: AppStorage | null = null;

/** storage กลางของแอป (สร้างครั้งเดียว) */
export function getAppStorage(): AppStorage {
  if (shared) return shared;
  try {
    // require แบบ lazy: ถ้า native module ไม่มี จะ throw ตรงนี้แทนตอน import ไฟล์
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    const mmkv = createMMKV({ id: 'vocab-battle' });
    shared = {
      persistent: true,
      store: {
        getString: (k) => mmkv.getString(k),
        getBoolean: (k) => mmkv.getBoolean(k),
        set: (k, v) => mmkv.set(k, v),
        remove: (k) => {
          mmkv.remove(k);
        },
      },
    };
  } catch (err) {
    console.warn('[storage] react-native-mmkv unavailable — using in-memory store', err);
    shared = { persistent: false, store: createMemoryStore() };
  }
  return shared;
}
