import { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

/**
 * PrismaClient ตัวเดียวต่อ process — ใช้ผ่าน repository ของแต่ละ module เท่านั้น
 * (route/service ห้ามเรียก app.prisma ตรง)
 */
export const prismaPlugin = fp(async (app: FastifyInstance, opts: { client?: PrismaClient }) => {
  const prisma = opts.client ?? new PrismaClient();
  await prisma.$connect();
  app.decorate('prisma', prisma);
  app.addHook('onClose', async () => {
    await prisma.$disconnect();
  });
}, { name: 'prisma' });
