import { z } from 'zod';

// ห้ามอักขระควบคุม (C0/C1) ใน nickname — กันข้อความแปลกบน UI / log
const NO_CONTROL_CHARS = /^[^\u0000-\u001f\u007f-\u009f]*$/;

export const GuestLoginBody = z.object({
  /** ID ที่แอปสร้าง/อ่านจากเครื่อง (เช่น UUID) — ไม่ใช่หลักฐานตัวตนที่เชื่อถือได้ (ADR-008) */
  deviceId: z
    .string()
    .trim()
    .min(8)
    .max(128)
    .regex(/^[A-Za-z0-9._:-]+$/, 'deviceId may contain only letters, digits, ".", "_", ":" and "-"'),
  nickname: z.string().trim().min(2).max(24).regex(NO_CONTROL_CHARS, 'nickname must not contain control characters'),
});
export type GuestLoginBody = z.infer<typeof GuestLoginBody>;

/** payload ใน JWT — เก็บแค่ user id */
export interface AccessTokenPayload {
  sub: string;
}

/** ข้อมูลผู้ใช้ที่เปิดเผยได้ — ไม่มี deviceId / passwordHash / email */
export interface PublicUser {
  id: string;
  nickname: string;
  createdAt: string;
  updatedAt: string;
}
