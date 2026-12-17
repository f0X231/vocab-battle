import { Prisma, type PrismaClient, type User } from '@prisma/client';

export type AuthUser = Pick<User, 'id' | 'nickname' | 'createdAt' | 'updatedAt'>;

const publicSelect = { id: true, nickname: true, createdAt: true, updatedAt: true } as const;

export function createAuthRepository(prisma: PrismaClient) {
  return {
    findById(id: string): Promise<AuthUser | null> {
      return prisma.user.findUnique({ where: { id }, select: publicSelect });
    },

    findByDeviceId(deviceId: string): Promise<AuthUser | null> {
      return prisma.user.findUnique({ where: { deviceId }, select: publicSelect });
    },

    updateNickname(id: string, nickname: string): Promise<AuthUser> {
      return prisma.user.update({ where: { id }, data: { nickname }, select: publicSelect });
    },

    /** คืน null ถ้าชน unique deviceId (มีคนสร้างพร้อมกัน) — ให้ service อ่านซ้ำ */
    async createGuest(deviceId: string, nickname: string): Promise<AuthUser | null> {
      try {
        return await prisma.user.create({ data: { deviceId, nickname }, select: publicSelect });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return null;
        throw err;
      }
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
