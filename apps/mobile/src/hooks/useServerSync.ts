import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultApiBaseUrl, normalizeBaseUrl } from '../config';
import { createApiClient, describeApiError, type FetchLike } from '../services/api/client';
import {
  AUTH_KEYS,
  getNickname,
  getOrCreateDeviceId,
  loadSession,
  loginGuest,
  setNickname as saveNickname,
  type GuestSession,
} from '../services/auth/guestAuth';
import type { KeyValueStore } from '../services/storage/keyValueStore';
import { initialVocab, syncVocabPack, type VocabPackInfo } from '../services/vocab';

export const BASE_URL_KEY = 'api.baseUrl';

export interface AuthState {
  session: GuestSession | null;
  pending: boolean;
  error: string | null;
}

export interface UseServerSyncOptions {
  store: KeyValueStore;
  fetchImpl?: FetchLike;
  /** เปิดแอป / เปลี่ยน baseUrl แล้ว login + sync อัตโนมัติ (default true) */
  autoSync?: boolean;
}

/**
 * สถานะการเชื่อม apps/server: Guest login + คลังคำ (live / cached / bundled)
 * - เริ่มด้วยคลังคำจาก cache/bundled ทันที (เล่นได้เลยแม้ไม่มี server)
 * - แล้ว login + sync เบื้องหลัง; ล้มเหลว → เก็บ error ไว้แสดง ไม่ throw
 */
export function useServerSync({ store, fetchImpl, autoSync = true }: UseServerSyncOptions) {
  const [baseUrl, setBaseUrlState] = useState(() => normalizeBaseUrl(store.getString(BASE_URL_KEY) ?? '') ?? defaultApiBaseUrl());
  const [vocab, setVocab] = useState<VocabPackInfo>(() => initialVocab(store));
  const [vocabPending, setVocabPending] = useState(false);
  const [auth, setAuth] = useState<AuthState>(() => ({ session: loadSession(store, baseUrl), pending: false, error: null }));
  const [nickname, setNicknameState] = useState(() => getNickname(store, getOrCreateDeviceId(store)));

  const api = useMemo(() => createApiClient({ baseUrl, fetchImpl }), [baseUrl, fetchImpl]);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const signIn = useCallback(async () => {
    setAuth((a) => ({ ...a, pending: true, error: null }));
    try {
      const session = await loginGuest(api, store);
      if (alive.current) {
        setAuth({ session, pending: false, error: null });
        setNicknameState(session.user.nickname);
      }
    } catch (err) {
      // ยังเก็บ session เดิม (ถ้ามี) ไว้ — แค่บอกว่ารอบนี้ login ไม่สำเร็จ
      if (alive.current) setAuth((a) => ({ ...a, pending: false, error: describeApiError(err) }));
    }
  }, [api, store]);

  const syncVocab = useCallback(async () => {
    setVocabPending(true);
    const info = await syncVocabPack(api, store);
    if (!alive.current) return;
    // sync ไม่สำเร็จแต่ตอนนี้ใช้ live อยู่แล้ว (เช่น server เพิ่งปิด) → คงคำชุดเดิม แค่แนบ error
    setVocab((prev) => (info.origin !== 'live' && prev.origin === 'live' ? { ...prev, error: info.error } : info));
    setVocabPending(false);
  }, [api, store]);

  const syncAll = useCallback(() => Promise.all([signIn(), syncVocab()]).then(() => undefined), [signIn, syncVocab]);

  useEffect(() => {
    if (autoSync) syncAll().catch(() => {});
  }, [autoSync, syncAll]);

  /** คืนข้อความ error หรือ null — ตั้งสำเร็จจะ login + sync กับ server ใหม่อัตโนมัติ */
  const setBaseUrl = useCallback(
    (input: string): string | null => {
      const url = normalizeBaseUrl(input);
      if (!url) return 'URL ต้องเป็น http(s)://host:port';
      store.set(BASE_URL_KEY, url);
      setBaseUrlState(url);
      setAuth({ session: loadSession(store, url), pending: false, error: null });
      return null;
    },
    [store],
  );

  const resetBaseUrl = useCallback(() => {
    store.remove(BASE_URL_KEY);
    const url = defaultApiBaseUrl();
    setBaseUrlState(url);
    setAuth({ session: loadSession(store, url), pending: false, error: null });
  }, [store]);

  /** บันทึกชื่อในเครื่อง (ส่งให้ server ตอน Guest Login ครั้งถัดไป) */
  const setNickname = useCallback(
    (input: string): string | null => {
      const error = saveNickname(store, input);
      if (!error) setNicknameState(store.getString(AUTH_KEYS.nickname) ?? input.trim());
      return error;
    },
    [store],
  );

  return {
    baseUrl,
    vocab,
    vocabPending,
    auth,
    nickname,
    signIn,
    syncVocab,
    syncAll,
    setBaseUrl,
    resetBaseUrl,
    setNickname,
  };
}

export type ServerSync = ReturnType<typeof useServerSync>;
