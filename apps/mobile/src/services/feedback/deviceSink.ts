import type { FeedbackSink } from '../../store/soloBattle';
import type { KeyValueStore } from '../storage/keyValueStore';
import { HAPTIC_FOR_CUE, SFX_FOR_CUE } from './cueMap';
import type { HapticsDriver } from './haptics';
import type { SoundDriver } from './sound';

export interface FeedbackPrefs {
  soundOn: boolean;
  hapticsOn: boolean;
}

export const DEFAULT_FEEDBACK_PREFS: FeedbackPrefs = { soundOn: true, hapticsOn: true };

const PREF_KEYS = { soundOn: 'prefs.soundOn', hapticsOn: 'prefs.hapticsOn' } as const;

export function loadFeedbackPrefs(store: KeyValueStore): FeedbackPrefs {
  return {
    soundOn: store.getBoolean(PREF_KEYS.soundOn) ?? DEFAULT_FEEDBACK_PREFS.soundOn,
    hapticsOn: store.getBoolean(PREF_KEYS.hapticsOn) ?? DEFAULT_FEEDBACK_PREFS.hapticsOn,
  };
}

export function saveFeedbackPrefs(store: KeyValueStore, prefs: FeedbackPrefs): void {
  store.set(PREF_KEYS.soundOn, prefs.soundOn);
  store.set(PREF_KEYS.hapticsOn, prefs.hapticsOn);
}

export interface FeedbackDrivers {
  sound: SoundDriver;
  haptics: HapticsDriver;
}

/**
 * FeedbackSink จริง: cue → เสียง + สั่น ตาม prefs ปัจจุบัน (อ่านผ่าน getter → toggle มีผลทันที)
 * onAnim เว้นไว้ให้ Rive (components/fighter/riveContract.ts)
 */
export function createDeviceFeedbackSink(drivers: FeedbackDrivers, getPrefs: () => FeedbackPrefs): FeedbackSink {
  return {
    onCue(cue) {
      const prefs = getPrefs();
      const sfx = SFX_FOR_CUE[cue];
      if (prefs.soundOn && sfx) drivers.sound.play(sfx);
      const haptic = HAPTIC_FOR_CUE[cue];
      if (prefs.hapticsOn && haptic) drivers.haptics.trigger(haptic);
    },
  };
}
