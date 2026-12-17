import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createDeviceFeedbackSink,
  createHapticsDriver,
  createSoundDriver,
  loadFeedbackPrefs,
  saveFeedbackPrefs,
  type FeedbackDrivers,
  type FeedbackPrefs,
} from '../services/feedback';
import type { KeyValueStore } from '../services/storage/keyValueStore';

/**
 * เสียง/สั่น: prefs (จำใน storage) + drivers (สร้างครั้งเดียว, ปล่อยตอน unmount) + FeedbackSink สำหรับ useBattleFeedback
 * `drivers` ส่งเข้ามาเองได้ (เทส) — ไม่ส่งจะโหลด native module แบบปลอดภัย
 */
export function useFeedbackPrefs(store: KeyValueStore, drivers?: FeedbackDrivers) {
  const [prefs, setPrefs] = useState<FeedbackPrefs>(() => loadFeedbackPrefs(store));
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const [ownDrivers] = useState<FeedbackDrivers>(() => drivers ?? { sound: createSoundDriver(), haptics: createHapticsDriver() });
  useEffect(() => () => ownDrivers.sound.release(), [ownDrivers]);

  const sink = useMemo(() => createDeviceFeedbackSink(ownDrivers, () => prefsRef.current), [ownDrivers]);

  const update = useCallback(
    (patch: Partial<FeedbackPrefs>) => {
      setPrefs((p) => {
        const next = { ...p, ...patch };
        saveFeedbackPrefs(store, next);
        return next;
      });
    },
    [store],
  );

  return {
    prefs,
    sink,
    soundAvailable: ownDrivers.sound.available,
    hapticsAvailable: ownDrivers.haptics.available,
    toggleSound: useCallback(() => update({ soundOn: !prefsRef.current.soundOn }), [update]),
    setPrefs: update,
  };
}

export type FeedbackControls = ReturnType<typeof useFeedbackPrefs>;
