import React from 'react';
import { Platform, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ExitAppButton } from '../src/components/ExitAppButton';
import { ResultCard } from '../src/components/ResultCard';
import { SetupScreen } from '../src/screens/SetupScreen';
import { canExitApp, confirmExitApp, type AlertFn } from '../src/services/app/exitApp';
import { getCharacterById } from '../src/services/characters';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const { act } = ReactTestRenderer;

describe('exitApp helper', () => {
  it('allows programmatic exit only on Android', () => {
    expect(canExitApp('android')).toBe(true);
    expect(canExitApp('ios')).toBe(false);
    expect(canExitApp('web')).toBe(false);
  });

  it('Android: shows confirmation dialog, cancel aborts, confirm runs cleanup before exit', () => {
    const order: string[] = [];
    const alertImpl = jest.fn<ReturnType<AlertFn>, Parameters<AlertFn>>();
    const exitImpl = jest.fn(() => order.push('exit'));
    const onBeforeExit = jest.fn(() => order.push('cleanup'));

    confirmExitApp({ os: 'android', onBeforeExit, alertImpl, exitImpl });

    expect(alertImpl).toHaveBeenCalledTimes(1);
    const [title, , buttons] = alertImpl.mock.calls[0]!;
    expect(title).toContain('ออกจากเกม');
    expect(exitImpl).not.toHaveBeenCalled();

    // กด "ยกเลิก" -> ไม่ปิดแอป
    buttons?.find((b) => b.style === 'cancel')?.onPress?.();
    expect(onBeforeExit).not.toHaveBeenCalled();
    expect(exitImpl).not.toHaveBeenCalled();

    // กด "ออกจากเกม" -> cleanup ก่อนแล้วจึง exitApp()
    buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    expect(onBeforeExit).toHaveBeenCalledTimes(1);
    expect(exitImpl).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['cleanup', 'exit']);
  });

  it('iOS: never calls exitImpl and informs user to swipe to close', () => {
    const alertImpl = jest.fn<ReturnType<AlertFn>, Parameters<AlertFn>>();
    const exitImpl = jest.fn();
    const onBeforeExit = jest.fn();

    confirmExitApp({ os: 'ios', onBeforeExit, alertImpl, exitImpl });

    expect(exitImpl).not.toHaveBeenCalled();
    expect(onBeforeExit).not.toHaveBeenCalled();
    expect(alertImpl).toHaveBeenCalledTimes(1);
    expect(alertImpl.mock.calls[0]![1]).toContain('iOS');
  });
});

describe('ExitAppButton & screen integration', () => {
  const originalOs = Platform.OS;

  afterEach(() => {
    Platform.OS = originalOs;
  });

  it('ExitAppButton renders on Android and hides on iOS', async () => {
    const onPress = jest.fn();
    let r!: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      r = ReactTestRenderer.create(<ExitAppButton testID="exit-btn" os="ios" onPress={onPress} />);
    });
    expect(r.toJSON()).toBeNull();

    await act(async () => {
      r.update(<ExitAppButton testID="exit-btn" os="android" onPress={onPress} />);
    });
    expect(r.root.findAllByProps({ testID: 'exit-btn' }).length).toBeGreaterThan(0);
    await act(async () => r.root.findByProps({ testID: 'exit-btn' }).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
    await act(async () => r.unmount());
  });

  it('SetupScreen shows setup-exit-app on Android and hides it on iOS', async () => {
    const onExit = jest.fn();
    const props = {
      character: getCharacterById('char-01'),
      onOpenCharacters: () => {},
      difficulty: 'NORMAL' as const,
      onSelectDifficulty: () => {},
      onStartSolo: () => {},
      onStartPvp: () => {},
      onExitApp: onExit,
    };

    Platform.OS = 'android';
    let r!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      r = ReactTestRenderer.create(<SetupScreen {...props} />);
    });
    expect(r.root.findAllByProps({ testID: 'setup-exit-app' }).length).toBeGreaterThan(0);
    await act(async () => r.root.findByProps({ testID: 'setup-exit-app' }).props.onPress());
    expect(onExit).toHaveBeenCalledTimes(1);
    await act(async () => r.unmount());

    Platform.OS = 'ios';
    await act(async () => {
      r = ReactTestRenderer.create(<SetupScreen {...props} />);
    });
    expect(r.root.findAllByProps({ testID: 'setup-exit-app' }).filter((n) => typeof n.type === 'string')).toHaveLength(0);
    await act(async () => r.unmount());
  });

  it('ResultCard shows result-exit-app on Android after actions and hides it on iOS', async () => {
    const onExit = jest.fn();
    const baseProps = {
      result: { outcome: 'WIN' as const, winner: 'p1' as const, reason: 'TIME_UP' as const, decidedBy: 'HP' as const },
      viewer: 'p1' as const,
      columns: [
        { side: 'p1' as const, stats: { hp: 800, maxCombo: 2, correctCount: 5 }, label: 'คุณ' },
        { side: 'p2' as const, stats: { hp: 500, maxCombo: 1, correctCount: 3 }, label: 'Bot' },
      ],
      onExitApp: onExit,
    };

    Platform.OS = 'android';
    let r!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      r = ReactTestRenderer.create(
        <ResultCard {...baseProps}>
          <Text>Play Again</Text>
        </ResultCard>,
      );
    });
    expect(r.root.findAllByProps({ testID: 'result-exit-app' }).length).toBeGreaterThan(0);
    await act(async () => r.root.findByProps({ testID: 'result-exit-app' }).props.onPress());
    expect(onExit).toHaveBeenCalledTimes(1);
    await act(async () => r.unmount());

    Platform.OS = 'ios';
    await act(async () => {
      r = ReactTestRenderer.create(
        <ResultCard {...baseProps}>
          <Text>Play Again</Text>
        </ResultCard>,
      );
    });
    expect(r.root.findAllByProps({ testID: 'result-exit-app' }).filter((n) => typeof n.type === 'string')).toHaveLength(0);
    await act(async () => r.unmount());
  });
});
