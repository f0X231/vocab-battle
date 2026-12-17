import { Platform } from 'react-native';

/** port ของ apps/server (env PORT, default 4000) */
export const API_PORT = 4000;

/**
 * API base URL เริ่มต้นตาม platform
 * - iOS Simulator ใช้ network ของ Mac ตรง ๆ → `127.0.0.1` ได้เลย
 * - Android emulator มองเครื่อง host เป็น `10.0.2.2` (`127.0.0.1` คือตัว emulator เอง)
 * - เครื่องจริง: ตั้ง IP ของ Mac ใน LAN (เช่น `http://192.168.1.20:4000`) ผ่านหน้าตั้งค่า ⚙︎ ในแอป
 *   ค่าที่ตั้งเก็บใน MMKV key `api.baseUrl` และมีผลทันที
 */
export function defaultApiBaseUrl(os: string = Platform.OS): string {
  return os === 'android' ? `http://10.0.2.2:${API_PORT}` : `http://127.0.0.1:${API_PORT}`;
}

/** ตัดช่องว่าง/ `/` ท้าย และตรวจว่าเป็น http(s)://host[:port][/path] — ไม่ผ่านคืน null */
export function normalizeBaseUrl(input: string): string | null {
  const url = input.trim().replace(/\/+$/, '');
  return /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[^\s]*)?$/.test(url) ? url : null;
}
