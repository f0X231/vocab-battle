/**
 * นาฬิกาของเกมฝั่ง client — monotonic ถ้ามี (performance.now) เพื่อไม่ให้ย้อนหลังตอนผู้ใช้เปลี่ยนเวลาเครื่อง
 * (game-core จะ throw ถ้า nowMs ย้อนหลังเกิน pending window)
 */
const perf = (globalThis as { performance?: { now(): number } }).performance;

export const nowMs: () => number = perf && typeof perf.now === 'function' ? () => perf.now() : () => Date.now();
