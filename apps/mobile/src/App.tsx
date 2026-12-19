import React, { useCallback, useState } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CharacterPickerModal } from './components/CharacterPickerModal';
import { ModeTabs, type GameMode } from './components/ModeTabs';
import { SettingsSheet } from './components/SettingsSheet';
import { StatusStrip } from './components/StatusStrip';
import { useCharacterSelection } from './hooks/useCharacterSelection';
import { useFeedbackPrefs } from './hooks/useFeedbackPrefs';
import { useServerSync } from './hooks/useServerSync';
import { BattleScreen, type BattleHeaderContext } from './screens/BattleScreen';
import { PvpScreen } from './screens/PvpScreen';
import type { FetchLike } from './services/api/client';
import { loadSession } from './services/auth/guestAuth';
import type { FeedbackDrivers } from './services/feedback';
import type { CreatePvpSocket } from './services/pvp';
import { getAppStorage, type KeyValueStore } from './services/storage/keyValueStore';

export interface AppProps {
  /** inject ได้สำหรับเทส — ปกติใช้ MMKV (getAppStorage) */
  store?: KeyValueStore;
  fetchImpl?: FetchLike;
  feedbackDrivers?: FeedbackDrivers;
  autoSync?: boolean;
  createSocket?: CreatePvpSocket;
}

/** Root ของแอป — เข้าหน้า Solo vs Bot ตรง, สลับเป็น PvP 1v1 ที่แถบโหมด */
export default function App(props: AppProps) {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <Root {...props} />
    </SafeAreaProvider>
  );
}

function Root({ store: injectedStore, fetchImpl, feedbackDrivers, autoSync = true, createSocket }: AppProps) {
  const [store] = useState(() => injectedStore ?? getAppStorage().store);
  const server = useServerSync({ store, fetchImpl, autoSync });
  const feedback = useFeedbackPrefs(store, feedbackDrivers);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const fighter = useCharacterSelection(store);
  const [pickerOpen, setPickerOpen] = useState(false);
  const openPicker = () => setPickerOpen(true);
  const [mode, setMode] = useState<GameMode>('solo');

  const getToken = useCallback(() => loadSession(store, server.baseUrl)?.token ?? null, [store, server.baseUrl]);
  const closeSheets = useCallback(() => {
    setSettingsOpen(false);
    setPickerOpen(false);
  }, []);

  const renderHeader = ({ nextMatchVocab, matchRunning }: Pick<BattleHeaderContext, 'nextMatchVocab' | 'matchRunning'>) => (
    <>
      <StatusStrip
        vocab={server.vocab}
        vocabPending={server.vocabPending}
        nextMatch={nextMatchVocab}
        playerName={server.auth.session?.user.nickname ?? null}
        soundOn={feedback.prefs.soundOn}
        onToggleSound={feedback.toggleSound}
        onOpenSettings={() => setSettingsOpen(true)}
        character={fighter.character}
        onOpenCharacters={openPicker}
      />
      <ModeTabs mode={mode} onChange={setMode} />
      <SettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        server={server}
        feedback={feedback}
        matchRunning={matchRunning}
      />
      <CharacterPickerModal
        visible={pickerOpen}
        selectedId={fighter.characterId}
        onSelect={fighter.select}
        onClose={() => setPickerOpen(false)}
        matchRunning={matchRunning}
      />
    </>
  );

  if (mode === 'pvp') {
    return (
      <PvpScreen
        server={server}
        getToken={getToken}
        characterId={fighter.characterId}
        onChangeCharacter={openPicker}
        feedbackSink={feedback.sink}
        renderHeader={() => renderHeader({ nextMatchVocab: false, matchRunning: false })}
        onEnterMatch={closeSheets}
        createSocket={createSocket}
      />
    );
  }
  return (
    <BattleScreen
      vocab={server.vocab}
      feedbackSink={feedback.sink}
      playerCharacterId={fighter.characterId}
      onChangeCharacter={openPicker}
      renderHeader={renderHeader}
    />
  );
}
