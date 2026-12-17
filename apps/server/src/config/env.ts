/**
 * อ่านและตรวจค่า environment ครั้งเดียวตอนบูต
 * TODO(phase-2): เปลี่ยนเป็น schema validation (เช่น zod / @fastify/env) เมื่อมีตัวแปรมากขึ้น
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env: ${name}`);
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
} as const;
