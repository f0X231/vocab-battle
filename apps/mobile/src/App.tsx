import React, { useCallback, useState } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CharacterPickerModal } from './components/CharacterPickerModal';
import { ModeTabs, type GameMode } from './components/ModeTabs';
import { SettingsSheet } from './components/SettingsSheet';
import { StatusStrip } from './components/StatusStrip';
import { useCharacterSelection } from './hooks/useCharacterSelection';
import { useDifficultySelection } from './hooks/useDifficultySelection';
import { useFeedbackPrefs } from './hooks/useFeedbackPrefs';
import { useServerSync } from './hooks/useServerSync';
import { BattleScreen, type BattleHeaderContext } from './screens/BattleScreen';
import { PvpScreen } from './screens/PvpScreen';
import { SetupScreen } from './screens/SetupScreen';
import type { FetchLike } from './services/api/client';
import { confirmExitApp } from './services/app/exitApp';
import { loadSession } from './services/auth/guestAuth';
import type { FeedbackDrivers } from './services/feedback';
import type { CreatePvpSocket } from './services/pvp';
import { getAppStorage, type KeyValueStore } from './services/storage/keyValueStore';

export type AppScreen = 'setup' | GameMode;

export interface AppProps {
  /** inject ได้สำหรับเทส — ปกติใช้ MMKV (getAppStorage) */
  store?: KeyValueStore;
  fetchImpl?: FetchLike;
  feedbackDrivers?: FeedbackDrivers;
  autoSync?: boolean;
  createSocket?: CreatePvpSocket;
  /** หน้าจอเริ่มต้น (default: 'setup' — เลือกตัวละคร → ความยาก → Solo/PvP) */
  initialScreen?: AppScreen;
}

/** Root ของแอป — เปิดมาที่หน้า Setup ก่อนเข้าสนาม Solo vs Bot หรือ PvP 1v1 */
export default function App(props: AppProps) {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <Root {...props} />
    </SafeAreaProvider>
  );
}

function Root({
  store: injectedStore,
  fetchImpl,
  feedbackDrivers,
  autoSync = true,
  createSocket,
  initialScreen = 'setup',
}: AppProps) {
  const [store] = useState(() => injectedStore ?? getAppStorage().store);
  const server = useServerSync({ store, fetchImpl, autoSync });
  const feedback = useFeedbackPrefs(store, feedbackDrivers);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const fighter = useCharacterSelection(store);
  const difficulty = useDifficultySelection(store);
  const [pickerOpen, setPickerOpen] = useState(false);
  const openPicker = () => setPickerOpen(true);
  const [screen, setScreen] = useState<AppScreen>(initialScreen);

  const getToken = useCallback(() => loadSession(store, server.baseUrl)?.token ?? null, [store, server.baseUrl]);
  const closeSheets = useCallback(() => {
    setSettingsOpen(false);
    setPickerOpen(false);
  }, []);
  const goSetup = useCallback(() => setScreen('setup'), []);
  const goMode = useCallback((next: GameMode) => setScreen(next), []);
  const handleExitApp = useCallback(() => confirmExitApp({ onBeforeExit: closeSheets }), [closeSheets]);

  const renderChrome = (
    { nextMatchVocab, matchRunning }: Pick<BattleHeaderContext, 'nextMatchVocab' | 'matchRunning'>,
    showModeTabs: boolean,
  ) => (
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
      {showModeTabs && screen !== 'setup' ? <ModeTabs mode={screen} onChange={goMode} /> : null}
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

  if (screen === 'setup') {
    return (
      <SetupScreen
        character={fighter.character}
        onOpenCharacters={openPicker}
        difficulty={difficulty.difficulty}
        onSelectDifficulty={difficulty.select}
        onStartSolo={() => setScreen('solo')}
        onStartPvp={() => setScreen('pvp')}
        onExitApp={handleExitApp}
        renderHeader={() => renderChrome({ nextMatchVocab: false, matchRunning: false }, false)}
      />
    );
  }

  if (screen === 'pvp') {
    return (
      <PvpScreen
        server={server}
        getToken={getToken}
        characterId={fighter.characterId}
        onChangeCharacter={openPicker}
        feedbackSink={feedback.sink}
        renderHeader={() => renderChrome({ nextMatchVocab: false, matchRunning: false }, true)}
        onEnterMatch={closeSheets}
        onBackToSetup={goSetup}
        onExitApp={handleExitApp}
        createSocket={createSocket}
      />
    );
  }

  return (
    <BattleScreen
      vocab={server.vocab}
      initialDifficulty={difficulty.difficulty}
      onDifficultyChange={difficulty.select}
      feedbackSink={feedback.sink}
      playerCharacterId={fighter.characterId}
      onChangeCharacter={openPicker}
      onBackToSetup={goSetup}
      onExitApp={handleExitApp}
      renderHeader={(ctx) => renderChrome(ctx, true)}
    />
  );
}
