import type { FastifyInstance } from 'fastify';
import { unauthorized } from '../../lib/http-error';
import { GuestLoginBody, type AccessTokenPayload } from './auth.schema';
import { toPublicUser } from './auth.service';

/** prefix: /api/auth — ต้อง register หลัง authPlugin */
export async function authRoutes(app: FastifyInstance) {
  // POST /api/auth/guest — 201 เมื่อสร้างใหม่, 200 เมื่อ deviceId เดิม
  app.post('/guest', async (request, reply) => {
    const body = GuestLoginBody.parse(request.body ?? {});
    const { user, created } = await app.authService.loginGuest(body);
    const token = await reply.jwtSign({ sub: user.id } satisfies AccessTokenPayload);
    return reply.status(created ? 201 : 200).send({ token, user: toPublicUser(user) });
  });

  // GET /api/auth/me
  app.get('/me', { preHandler: app.authenticate }, async (request) => {
    if (!request.authUser) throw unauthorized();
    return { user: request.authUser };
  });
}
