import React, { useState } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsSheet } from './components/SettingsSheet';
import { StatusStrip } from './components/StatusStrip';
import { useFeedbackPrefs } from './hooks/useFeedbackPrefs';
import { useServerSync } from './hooks/useServerSync';
import { BattleScreen } from './screens/BattleScreen';
import type { FetchLike } from './services/api/client';
import type { FeedbackDrivers } from './services/feedback';
import { getAppStorage, type KeyValueStore } from './services/storage/keyValueStore';

export interface AppProps {
  /** inject ได้สำหรับเทส — ปกติใช้ MMKV (getAppStorage) */
  store?: KeyValueStore;
  fetchImpl?: FetchLike;
  feedbackDrivers?: FeedbackDrivers;
  autoSync?: boolean;
}

/** Root ของแอป — เข้าหน้า Solo vs Bot ตรง (ยังไม่มี navigation / หน้าเมนู) */
export default function App(props: AppProps) {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <Root {...props} />
    </SafeAreaProvider>
  );
}

function Root({ store: injectedStore, fetchImpl, feedbackDrivers, autoSync = true }: AppProps) {
  const [store] = useState(() => injectedStore ?? getAppStorage().store);
  const server = useServerSync({ store, fetchImpl, autoSync });
  const feedback = useFeedbackPrefs(store, feedbackDrivers);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <BattleScreen
      vocab={server.vocab}
      feedbackSink={feedback.sink}
      renderHeader={({ nextMatchVocab, matchRunning }) => (
        <>
          <StatusStrip
            vocab={server.vocab}
            vocabPending={server.vocabPending}
            nextMatch={nextMatchVocab}
            playerName={server.auth.session?.user.nickname ?? null}
            soundOn={feedback.prefs.soundOn}
            onToggleSound={feedback.toggleSound}
            onOpenSettings={() => setSettingsOpen(true)}
          />
          <SettingsSheet
            visible={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            server={server}
            feedback={feedback}
            matchRunning={matchRunning}
          />
        </>
      )}
    />
  );
}
