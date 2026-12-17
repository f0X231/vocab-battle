import { z } from 'zod';

/**
 * อ่านและตรวจค่า environment ครั้งเดียวตอนบูต (fail fast ถ้าค่าไม่ถูกต้อง)
 */
const nonEmpty = (name: string) =>
  z
    .string({ error: `Missing required env: ${name}` })
    .trim()
    .min(1, `Missing required env: ${name}`);

const JWT_SECRET_PLACEHOLDER = 'replace-with-a-long-random-string';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: nonEmpty('DATABASE_URL'),
    JWT_SECRET: nonEmpty('JWT_SECRET'),
    JWT_EXPIRES_IN: z.string().trim().min(1).default('30d'),
    CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:3000'),
  })
  .superRefine((v, ctx) => {
    // production: ห้ามใช้ placeholder จาก .env.example และ secret สั้นกว่า 32 ตัว (dev แค่เตือนใน loadEnv)
    if (v.NODE_ENV !== 'production') return;
    if (v.JWT_SECRET === JWT_SECRET_PLACEHOLDER) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'JWT_SECRET is still the .env.example placeholder' });
    }
    if (v.JWT_SECRET.length < 32) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'JWT_SECRET must be at least 32 characters in production' });
    }
  });

function loadEnv() {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // แสดงเฉพาะชื่อตัวแปร + เหตุผล ไม่พิมพ์ค่า secret
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.') || '(env)'}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join('\n')}`);
  }
  const e = parsed.data;
  if (e.JWT_SECRET === JWT_SECRET_PLACEHOLDER) {
    console.warn('[env] JWT_SECRET is still the .env.example placeholder — set a random value (required in production)');
  }
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    jwtSecret: e.JWT_SECRET,
    jwtExpiresIn: e.JWT_EXPIRES_IN,
    /** คั่นหลาย origin ด้วย comma ได้ เช่น "http://localhost:3000,http://localhost:8081" */
    corsOrigin: e.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean),
  } as const;
}

export const env = loadEnv();
export type Env = typeof env;
