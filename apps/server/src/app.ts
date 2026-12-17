import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './config/env';

/**
 * สร้าง Fastify instance (ยังไม่ listen) — แยกจาก server.ts เพื่อให้เทสด้วย app.inject() ได้
 */
export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.nodeEnv !== 'test',
  });

  await app.register(cors, { origin: env.corsOrigin });

  app.get('/health', async () => ({ status: 'ok' }));

  // TODO(phase-2): register module routes
  // await app.register(authRoutes, { prefix: '/api/auth' });
  // await app.register(vocabRoutes, { prefix: '/api/vocab' });
  // await app.register(matchRoutes, { prefix: '/api/matches' });

  return app;
}
