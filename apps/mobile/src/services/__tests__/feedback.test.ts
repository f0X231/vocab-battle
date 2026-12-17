import type { FeedbackCue } from '../../store/soloBattle';
import { FIGHTER_ANIM_STATES, RIVE_ONE_SHOT, RIVE_STATE_VALUE } from '../../components/fighter/riveContract';
import { ANIM_DURATION_MS } from '../../store/soloBattle';
import {
  HAPTIC_FOR_CUE,
  SFX_FOR_CUE,
  SFX_NAMES,
  createDeviceFeedbackSink,
  createHapticsDriver,
  createSoundDriver,
  loadFeedbackPrefs,
  saveFeedbackPrefs,
  type FeedbackPrefs,
  type HapticKind,
  type SfxName,
  type SoundClass,
} from '../feedback';
import { createMemoryStore } from '../storage/keyValueStore';

const ALL_CUES: FeedbackCue[] = ['charge', 'hit', 'block', 'wrong', 'ko', 'victory', 'defeat', 'draw'];

function recorder() {
  const played: SfxName[] = [];
  const buzzed: HapticKind[] = [];
  return {
    played,
    buzzed,
    drivers: {
      sound: { available: true, play: (n: SfxName) => { played.push(n); }, release: () => {} },
      haptics: { available: true, trigger: (k: HapticKind) => { buzzed.push(k); } },
    },
  };
}

describe('cue → SFX / haptics mapping', () => {
  it('maps every cue to an existing sound', () => {
    for (const cue of ALL_CUES) {
      const sfx = SFX_FOR_CUE[cue];
      if (sfx) expect(SFX_NAMES).toContain(sfx);
    }
    expect(SFX_FOR_CUE.charge).toBe('attack');
    expect(SFX_FOR_CUE.hit).toBe('hit');
  });

  it('light buzz on HIT/BLOCK, warning on WRONG, strong on KO', () => {
    expect(HAPTIC_FOR_CUE.hit).toBe('light');
    expect(HAPTIC_FOR_CUE.block).toBe('medium');
    expect(HAPTIC_FOR_CUE.wrong).toBe('warning');
    expect(HAPTIC_FOR_CUE.ko).toBe('heavy');
    expect(HAPTIC_FOR_CUE.charge).toBeNull();
  });
});

describe('device feedback sink', () => {
  it('plays sound + haptics according to current prefs (read on every cue)', () => {
    const r = recorder();
    let prefs: FeedbackPrefs = { soundOn: true, hapticsOn: true };
    const sink = createDeviceFeedbackSink(r.drivers, () => prefs);

    sink.onCue('hit');
    expect(r.played).toEqual(['hit']);
    expect(r.buzzed).toEqual(['light']);

    prefs = { soundOn: false, hapticsOn: true }; // Mute
    sink.onCue('wrong');
    expect(r.played).toEqual(['hit']);
    expect(r.buzzed).toEqual(['light', 'warning']);

    prefs = { soundOn: true, hapticsOn: false };
    sink.onCue('ko');
    expect(r.played).toEqual(['hit', 'ko']);
    expect(r.buzzed).toEqual(['light', 'warning']);
  });

  it('persists prefs (default on)', () => {
    const store = createMemoryStore();
    expect(loadFeedbackPrefs(store)).toEqual({ soundOn: true, hapticsOn: true });
    saveFeedbackPrefs(store, { soundOn: false, hapticsOn: true });
    expect(loadFeedbackPrefs(store)).toEqual({ soundOn: false, hapticsOn: true });
  });
});

describe('haptics driver', () => {
  it('translates kinds to react-native-haptic-feedback types', () => {
    const calls: [string, unknown][] = [];
    const d = createHapticsDriver(() => ({ trigger: (t, o) => { calls.push([t, o]); } }));
    d.trigger('light');
    d.trigger('error');
    expect(d.available).toBe(true);
    expect(calls.map((c) => c[0])).toEqual(['impactLight', 'notificationError']);
    expect(calls[0]![1]).toEqual({ enableVibrateFallback: true, ignoreAndroidSystemSettings: false });
  });

  it('is a silent no-op when the native module is missing or throws', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const missing = createHapticsDriver(() => {
      throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNHapticFeedback' could not be found");
    });
    expect(missing.available).toBe(false);
    expect(() => missing.trigger('heavy')).not.toThrow();

    const broken = createHapticsDriver(() => ({
      trigger: () => {
        throw new Error('no taptic engine');
      },
    }));
    expect(() => broken.trigger('heavy')).not.toThrow();
    warn.mockRestore();
  });
});

describe('sound driver', () => {
  function fakeSoundClass(failing: string[] = []) {
    const log: string[] = [];
    let category: unknown[] = [];
    class FakeSound {
      loaded = false;
      constructor(readonly uri: string, onLoad: (e: unknown) => void) {
        const fail = failing.some((f) => uri.includes(f));
        this.loaded = !fail;
        onLoad(fail ? new Error('decode error') : null);
      }
      isLoaded() {
        return this.loaded;
      }
      play() {
        log.push(`play ${this.uri}`);
      }
      stop(cb?: () => void) {
        log.push(`stop ${this.uri}`);
        cb?.();
      }
      setVolume() {}
      release() {
        log.push(`release ${this.uri}`);
      }
      static setCategory(...args: unknown[]) {
        category = args;
      }
    }
    return { Sound: FakeSound as unknown as SoundClass, log, category: () => category };
  }

  const uriOf = (asset: number) => `asset-${asset}`;

  it('preloads all SFX, uses Ambient category, restarts on replay', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fakeSoundClass();
    let n = 0;
    const d = createSoundDriver(
      () => f.Sound,
      () => `sfx-${n++}`,
    );
    expect(d.available).toBe(true);
    expect(f.category()).toEqual(['Ambient', true]);
    d.play('attack');
    expect(f.log).toEqual(['stop sfx-0', 'play sfx-0']);
    d.release();
    expect(f.log.filter((l) => l.startsWith('release'))).toHaveLength(SFX_NAMES.length);
    warn.mockRestore();
  });

  it('skips sounds that failed to load and is a no-op without the native module', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fakeSoundClass(['asset-1']); // jest map .wav → 1 → ทุกไฟล์ "พัง"
    const d = createSoundDriver(() => f.Sound, uriOf);
    expect(() => d.play('hit')).not.toThrow();
    expect(f.log).toEqual([]);

    const none = createSoundDriver(() => {
      throw new Error("The package 'react-native-sound' doesn't seem to be linked");
    });
    expect(none.available).toBe(false);
    expect(() => none.play('ko')).not.toThrow();
    warn.mockRestore();
  });
});

describe('Rive contract', () => {
  it('has a unique numeric state for every FighterAnim, and one-shots match timed anims', () => {
    expect([...FIGHTER_ANIM_STATES].sort()).toEqual(Object.keys(ANIM_DURATION_MS).sort());
    const values = FIGHTER_ANIM_STATES.map((s) => RIVE_STATE_VALUE[s]);
    expect(new Set(values).size).toBe(values.length);
    for (const s of FIGHTER_ANIM_STATES) {
      expect(RIVE_ONE_SHOT[s]).toBe(ANIM_DURATION_MS[s] !== null);
    }
  });
});
