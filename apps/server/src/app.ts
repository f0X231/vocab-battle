import cors from '@fastify/cors';
import type { PrismaClient } from '@prisma/client';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './config/env';
import { authPlugin } from './modules/auth/auth.plugin';
import { authRoutes } from './modules/auth/auth.routes';
import { vocabRoutes } from './modules/vocab/vocab.routes';
import { errorHandlerPlugin } from './plugins/error-handler';
import { prismaPlugin } from './plugins/prisma';

export interface BuildAppOptions {
  /** inject PrismaClient (เช่นในเทส) — ไม่ส่ง = สร้างใหม่ */
  prisma?: PrismaClient;
  logger?: boolean;
}

/**
 * สร้าง Fastify instance (ยังไม่ listen) — แยกจาก server.ts เพื่อให้เทสด้วย app.inject() ได้
 */
export async function buildApp(opts: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger ?? env.nodeEnv !== 'test',
    bodyLimit: 16 * 1024,
  });

  await app.register(errorHandlerPlugin);
  await app.register(cors, { origin: env.corsOrigin });
  await app.register(prismaPlugin, { client: opts.prisma });
  await app.register(authPlugin, { secret: env.jwtSecret, expiresIn: env.jwtExpiresIn });

  app.get('/health', async () => ({ status: 'ok' }));

  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(vocabRoutes, { prefix: '/api/vocab' });
  // TODO(phase-4): await app.register(matchRoutes, { prefix: '/api/matches' });

  return app;
}
