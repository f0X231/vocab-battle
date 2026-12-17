import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BattleScreen } from './screens/BattleScreen';

/** Root ของแอป — ตอนนี้เข้าหน้า Solo vs Bot ตรง (ยังไม่มี navigation / หน้าเมนู) */
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <BattleScreen />
    </SafeAreaProvider>
  );
}
