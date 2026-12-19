import type { PvpClientToServerEvents, PvpServerToClientEvents } from '@vocab-battle/game-core';
import { io, type Socket } from 'socket.io-client';

export type PvpSocket = Socket<PvpServerToClientEvents, PvpClientToServerEvents>;
export type CreatePvpSocket = (baseUrl: string, getToken: () => string | null) => PvpSocket;

/** แยก origin กับ path prefix — socket.io ตีความ path ใน URL เป็น namespace */
export function socketEndpoint(baseUrl: string): { origin: string; path: string } {
  const origin = /^https?:\/\/[^/]+/.exec(baseUrl)?.[0] ?? baseUrl;
  return { origin, path: `${baseUrl.slice(origin.length).replace(/\/+$/, '')}/socket.io` };
}

/** ใช้ API base URL ตัวเดียวกับ REST (ตั้งที่ ⚙️) — ยังไม่เชื่อมต่อจนกว่าจะเรียก connect() */
export const createPvpSocket: CreatePvpSocket = (baseUrl, getToken) => {
  const { origin, path } = socketEndpoint(baseUrl);
  return io(origin, {
    path,
    // อ่าน token ใหม่ทุกครั้งที่ต่อ เผื่อเพิ่ง login ใหม่
    auth: (cb) => cb({ token: getToken() }),
    transports: ['websocket'],
    autoConnect: false,
    forceNew: true,
    // server ให้เวลากลับเข้าห้องแค่ PVP_DISCONNECT_GRACE_MS → ลองถี่กว่าค่า default
    reconnectionDelay: 500,
    reconnectionDelayMax: 2000,
  });
};
