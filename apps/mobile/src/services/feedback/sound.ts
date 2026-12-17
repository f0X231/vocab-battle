import { Image } from 'react-native';
import { SFX_NAMES, type SfxName } from './cueMap';

/**
 * SFX ผ่าน react-native-sound (TurboModule) + ไฟล์ .wav ใน src/assets/sfx (Metro asset)
 * - dev: Metro เสิร์ฟไฟล์ทาง http://…:8081/assets/… (react-native-sound โหลด URL ได้)
 * - release iOS: file:// ใน app bundle · release Android: ชื่อ resource ใน res/raw
 * iOS ใช้ category Ambient → เงียบตามสวิตช์ silent และเล่นปนกับเพลงอื่นได้
 * ไม่มี native module / โหลดไฟล์ไม่ได้ → เงียบ ไม่ throw
 */
export interface SoundDriver {
  readonly available: boolean;
  play(name: SfxName): void;
  release(): void;
}

const SFX_ASSETS: Record<SfxName, number> = {
  attack: require('../../assets/sfx/attack.wav'),
  hit: require('../../assets/sfx/hit.wav'),
  block: require('../../assets/sfx/block.wav'),
  wrong: require('../../assets/sfx/wrong.wav'),
  ko: require('../../assets/sfx/ko.wav'),
  win: require('../../assets/sfx/win.wav'),
  lose: require('../../assets/sfx/lose.wav'),
  draw: require('../../assets/sfx/draw.wav'),
};

/** ส่วนของ react-native-sound ที่ใช้ */
export interface SoundInstance {
  isLoaded(): boolean;
  play(onEnd?: (ok: boolean) => void): unknown;
  stop(cb?: () => void): unknown;
  setVolume(v: number): unknown;
  release(): unknown;
}
export interface SoundClass {
  new (uri: string, onLoad: (error: unknown) => void): SoundInstance;
  setCategory?(category: string, mixWithOthers?: boolean): void;
}

export const noopSound: SoundDriver = { available: false, play: () => {}, release: () => {} };

export const SFX_VOLUME = 0.8;

export function createSoundDriver(
  load: () => SoundClass = defaultLoad,
  resolveUri: (asset: number) => string | undefined = (a) => Image.resolveAssetSource(a)?.uri,
): SoundDriver {
  let Sound: SoundClass;
  try {
    Sound = load();
    Sound.setCategory?.('Ambient', true);
  } catch (err) {
    console.warn('[sound] react-native-sound unavailable', err);
    return noopSound;
  }

  const players = new Map<SfxName, SoundInstance>();
  for (const name of SFX_NAMES) {
    try {
      const uri = resolveUri(SFX_ASSETS[name]);
      if (!uri) continue;
      let failed = false;
      // callback อาจถูกเรียกทันทีใน constructor หรือภายหลัง — ห้ามอ้าง `s` ตรง ๆ ในนี้
      const s = new Sound(uri, (error) => {
        if (error) {
          console.warn(`[sound] failed to load ${name}`, error);
          failed = true;
          players.delete(name);
        } else {
          players.get(name)?.setVolume(SFX_VOLUME);
        }
      });
      if (!failed) {
        players.set(name, s);
        if (s.isLoaded()) s.setVolume(SFX_VOLUME);
      }
    } catch (err) {
      console.warn(`[sound] cannot create ${name}`, err);
    }
  }

  return {
    available: true,
    play(name) {
      const s = players.get(name);
      if (!s || !s.isLoaded()) return;
      try {
        // เล่นซ้ำเร็ว ๆ (HIT ติดกัน) → หยุดแล้วเริ่มใหม่จากต้น
        s.stop(() => s.play());
      } catch {
        // ข้าม
      }
    },
    release() {
      players.forEach((s) => {
        try {
          s.release();
        } catch {
          // ข้าม
        }
      });
      players.clear();
    },
  };
}

function defaultLoad(): SoundClass {
  const mod = require('react-native-sound') as { default?: SoundClass } & SoundClass;
  return mod.default ?? mod;
}
