/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

// SafeAreaProvider รอ insets จาก native ก่อน render ลูก — ใช้ mock ของไลบรารีใน jest
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.useFakeTimers();

test('renders the Solo vs Bot battle screen and cleans up its game loop', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  // เดิน game loop ไป 1 วินาที (tick ทุก 50ms) — ต้องไม่ throw
  await ReactTestRenderer.act(() => {
    jest.advanceTimersByTime(1000);
  });
  // ตัวเลือก 2×2 = 4 ปุ่ม (ยังไม่จบแมตช์ จึงไม่มีปุ่มของหน้าสรุปผล) — นับจาก host tree
  const json = JSON.stringify(renderer.toJSON());
  expect(json.match(/"accessibilityRole":"button"/g)).toHaveLength(4);
  expect(json).toContain('YOU');
  await ReactTestRenderer.act(() => {
    renderer.unmount();
  });
});
