import jwt from '@fastify/jwt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import { unauthorized } from '../../lib/http-error';
import { createAuthRepository } from './auth.repository';
import type { AccessTokenPayload, PublicUser } from './auth.schema';
import { createAuthService, toPublicUser, type AuthService } from './auth.service';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AccessTokenPayload;
    user: AccessTokenPayload;
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authService: AuthService;
    /** preHandler: ต้องมี `Authorization: Bearer <token>` ที่ valid และ user ยังอยู่ใน DB */
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    /** ตั้งโดย `authenticate` เท่านั้น */
    authUser?: PublicUser;
  }
}

export interface AuthPluginOptions {
  secret: string;
  expiresIn: string;
}

/**
 * ลงทะเบียน @fastify/jwt + authService + guard `authenticate` (ใช้ได้ทุก module)
 * ต้อง register หลัง prismaPlugin
 */
export const authPlugin = fp(
  async (app: FastifyInstance, opts: AuthPluginOptions) => {
    if (!opts.secret) throw new Error('authPlugin: JWT secret must not be empty');

    await app.register(jwt, { secret: opts.secret, sign: { expiresIn: opts.expiresIn } });

    const service = createAuthService(createAuthRepository(app.prisma));
    app.decorate('authService', service);
    app.decorateRequest('authUser', undefined);

    app.decorate('authenticate', async (request: FastifyRequest) => {
      const header = request.headers.authorization;
      if (!header || !/^Bearer\s+\S+$/i.test(header)) throw unauthorized('Missing Bearer token');

      let payload: AccessTokenPayload;
      try {
        payload = await request.jwtVerify<AccessTokenPayload>();
      } catch {
        throw unauthorized('Invalid or expired token');
      }
      if (typeof payload.sub !== 'string' || payload.sub.length === 0) throw unauthorized('Invalid token payload');

      const user = await service.getUser(payload.sub);
      if (!user) throw unauthorized('User not found');
      request.authUser = toPublicUser(user);
    });
  },
  { name: 'auth', dependencies: ['prisma'] },
);
