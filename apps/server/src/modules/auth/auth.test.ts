import type { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app';
import type { AuthRepository, AuthUser } from './auth.repository';
import { GuestLoginBody } from './auth.schema';
import { createAuthService } from './auth.service';

function memoryRepo() {
  const byDevice = new Map<string, AuthUser>();
  let seq = 0;
  let clock = Date.UTC(2026, 11, 17);
  const now = () => new Date((clock += 1000));
  const repo: AuthRepository = {
    findById: async (id) => [...byDevice.values()].find((u) => u.id === id) ?? null,
    findByDeviceId: async (d) => byDevice.get(d) ?? null,
    updateNickname: async (id, nickname) => {
      const [d, u] = [...byDevice.entries()].find(([, u]) => u.id === id)!;
      const next = { ...u, nickname, updatedAt: now() };
      byDevice.set(d, next);
      return next;
    },
    createGuest: async (d, nickname) => {
      if (byDevice.has(d)) return null;
      const t = now();
      const u = { id: `u${++seq}`, nickname, createdAt: t, updatedAt: t };
      byDevice.set(d, u);
      return u;
    },
  };
  return { repo, byDevice };
}

describe('GuestLoginBody validation', () => {
  it('trims and accepts valid input', () => {
    expect(GuestLoginBody.parse({ deviceId: '  device-1234  ', nickname: '  สมชาย ' })).toEqual({
      deviceId: 'device-1234',
      nickname: 'สมชาย',
    });
  });

  it.each([
    [{ deviceId: 'short', nickname: 'ok name' }],
    [{ deviceId: 'x'.repeat(129), nickname: 'ok name' }],
    [{ deviceId: 'device 1234', nickname: 'ok name' }],
    [{ deviceId: 'device-1234', nickname: ' a ' }],
    [{ deviceId: 'device-1234', nickname: 'n'.repeat(25) }],
    [{ deviceId: 'device-1234', nickname: 'bad\u0007name' }],
    [{ deviceId: 'device-1234' }],
  ])('rejects %j', (body) => {
    expect(GuestLoginBody.safeParse(body).success).toBe(false);
  });
});

describe('auth service: loginGuest upsert by deviceId', () => {
  it('creates once, then returns the same user and updates nickname only when changed', async () => {
    const { repo } = memoryRepo();
    const svc = createAuthService(repo);

    const a = await svc.loginGuest({ deviceId: 'device-1234', nickname: 'Alice' });
    expect(a.created).toBe(true);

    const same = await svc.loginGuest({ deviceId: 'device-1234', nickname: 'Alice' });
    expect(same).toEqual({ user: a.user, created: false });

    const renamed = await svc.loginGuest({ deviceId: 'device-1234', nickname: 'Alicia' });
    expect(renamed.created).toBe(false);
    expect(renamed.user.id).toBe(a.user.id);
    expect(renamed.user.nickname).toBe('Alicia');
    expect(renamed.user.updatedAt.getTime()).toBeGreaterThan(a.user.updatedAt.getTime());
  });

  it('recovers when a concurrent request created the same deviceId first', async () => {
    const { repo } = memoryRepo();
    const winner = await repo.createGuest('device-race', 'First');
    const svc = createAuthService({ ...repo, findByDeviceId: racyFind(repo) });
    const r = await svc.loginGuest({ deviceId: 'device-race', nickname: 'Second' });
    expect(r).toMatchObject({ created: false, user: { id: winner!.id, nickname: 'Second' } });

    // ครั้งแรกตอบว่า "ไม่มี" (เหมือนอ่านก่อนอีก request จะ commit) แล้วค่อยเห็นของจริง
    function racyFind(base: AuthRepository): AuthRepository['findByDeviceId'] {
      let first = true;
      return async (d) => {
        if (first) {
          first = false;
          return null;
        }
        return base.findByDeviceId(d);
      };
    }
  });
});

describe('auth routes (no DB needed)', () => {
  const fakePrisma = { $connect: async () => {}, $disconnect: async () => {} } as unknown as PrismaClient;

  it('GET /api/auth/me without token => 401 JSON error', async () => {
    const app = await buildApp({ prisma: fakePrisma, logger: false });
    const res = await app.inject({ method: 'GET', url: '/api/auth/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'UNAUTHORIZED', message: 'Missing Bearer token' });
    await app.close();
  });

  it('GET /api/auth/me with a garbage token => 401', async () => {
    const app = await buildApp({ prisma: fakePrisma, logger: false });
    const res = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { authorization: 'Bearer not.a.jwt' } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe('UNAUTHORIZED');
    await app.close();
  });

  it('POST /api/auth/guest with invalid body => 400 VALIDATION_ERROR without stack', async () => {
    const app = await buildApp({ prisma: fakePrisma, logger: false });
    const res = await app.inject({ method: 'POST', url: '/api/auth/guest', payload: { deviceId: 'x', nickname: 'y' } });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.error).toBe('VALIDATION_ERROR');
    expect(body.issues.map((i: { path: string }) => i.path).sort()).toEqual(['deviceId', 'nickname']);
    expect(JSON.stringify(body)).not.toContain('at ');
    await app.close();
  });

  it('unknown route => 404 JSON error', async () => {
    const app = await buildApp({ prisma: fakePrisma, logger: false });
    const res = await app.inject({ method: 'GET', url: '/nope?x=1' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'NOT_FOUND', message: 'Route GET /nope not found' });
    await app.close();
  });
});
