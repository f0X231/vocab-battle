import type { HapticKind } from './cueMap';

/**
 * Haptics ผ่าน react-native-haptic-feedback (TurboModule, New Architecture)
 * - iOS: Taptic Engine (iOS Simulator ไม่สั่น — ต้องทดสอบบน iPhone จริง)
 * - Android: Vibrator (ไลบรารีประกาศ permission VIBRATE ใน manifest ของตัวเอง)
 * ไม่มี native module / เรียกแล้วพัง → เงียบ ไม่ throw
 */
export interface HapticsDriver {
  readonly available: boolean;
  trigger(kind: HapticKind): void;
}

const NATIVE_TYPE: Record<HapticKind, string> = {
  light: 'impactLight',
  medium: 'impactMedium',
  heavy: 'impactHeavy',
  success: 'notificationSuccess',
  warning: 'notificationWarning',
  error: 'notificationError',
};

type HapticModule = { trigger(type: string, options?: { enableVibrateFallback?: boolean; ignoreAndroidSystemSettings?: boolean }): void };

export const noopHaptics: HapticsDriver = { available: false, trigger: () => {} };

export function createHapticsDriver(load: () => HapticModule = defaultLoad): HapticsDriver {
  let mod: HapticModule;
  try {
    mod = load();
  } catch (err) {
    console.warn('[haptics] react-native-haptic-feedback unavailable', err);
    return noopHaptics;
  }
  return {
    available: true,
    trigger(kind) {
      try {
        // เคารพการตั้งค่าสั่นของระบบ Android (ignoreAndroidSystemSettings: false)
        mod.trigger(NATIVE_TYPE[kind], { enableVibrateFallback: true, ignoreAndroidSystemSettings: false });
      } catch {
        // เครื่อง/Simulator ที่ไม่รองรับ — ข้าม
      }
    },
  };
}

function defaultLoad(): HapticModule {
  return require('react-native-haptic-feedback') as HapticModule;
}
