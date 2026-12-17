import type { AuthRepository, AuthUser } from './auth.repository';
import type { GuestLoginBody, PublicUser } from './auth.schema';

export function toPublicUser(u: AuthUser): PublicUser {
  return {
    id: u.id,
    nickname: u.nickname,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  };
}

export function createAuthService(repo: AuthRepository) {
  return {
    /**
     * Guest login (ADR-008): upsert ตาม deviceId
     * - ยังไม่มี → สร้างใหม่ (created = true)
     * - มีแล้ว → อัปเดต nickname เฉพาะเมื่อเปลี่ยน
     */
    async loginGuest({ deviceId, nickname }: GuestLoginBody): Promise<{ user: AuthUser; created: boolean }> {
      const existing = await repo.findByDeviceId(deviceId);
      if (!existing) {
        const created = await repo.createGuest(deviceId, nickname);
        if (created) return { user: created, created: true };
        // ชน unique จาก request ที่มาพร้อมกัน → แถวมีแล้ว อ่านใหม่แล้วไปทาง update
        const raced = await repo.findByDeviceId(deviceId);
        if (!raced) throw new Error('Guest user vanished after unique conflict');
        return { user: await syncNickname(raced, nickname), created: false };
      }
      return { user: await syncNickname(existing, nickname), created: false };
    },

    getUser(id: string): Promise<AuthUser | null> {
      return repo.findById(id);
    },
  };

  function syncNickname(user: AuthUser, nickname: string): Promise<AuthUser> | AuthUser {
    return user.nickname === nickname ? user : repo.updateNickname(user.id, nickname);
  }
}

export type AuthService = ReturnType<typeof createAuthService>;
