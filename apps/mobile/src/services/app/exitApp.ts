import { Alert, BackHandler, Platform, type AlertButton } from 'react-native';

export type AlertFn = (title: string, message?: string, buttons?: AlertButton[]) => void;

export interface ExitAppOptions {
  /** แพลตฟอร์มปัจจุบัน (default: Platform.OS — inject ได้ในเทส) */
  os?: string;
  /** cleanup ก่อนปิดแอป เช่น ปิด modal / sheets */
  onBeforeExit?: () => void;
  /** injectable สำหรับเทส (default: Alert.alert) */
  alertImpl?: AlertFn;
  /** injectable สำหรับเทส (default: BackHandler.exitApp) */
  exitImpl?: () => void;
}

/** true เฉพาะ Android ที่อนุญาตให้ปิดแอปด้วย BackHandler.exitApp() */
export function canExitApp(os: string = Platform.OS): boolean {
  return os === 'android';
}

/**
 * ปิดแอปแบบปลอดภัยตามแพลตฟอร์ม:
 * - Android: แสดงกล่องยืนยันก่อนเรียก onBeforeExit() แล้ว BackHandler.exitApp()
 * - iOS / อื่น ๆ: ไม่บังคับปิดแอปด้วยโค้ด (แจ้งให้ผู้ใช้ปัดปิดเองตามแนวทาง iOS)
 */
export function confirmExitApp({
  os = Platform.OS,
  onBeforeExit,
  alertImpl = Alert.alert,
  exitImpl = () => BackHandler.exitApp(),
}: ExitAppOptions = {}): void {
  if (!canExitApp(os)) {
    alertImpl('ไม่สามารถปิดแอปอัตโนมัติได้', 'บน iOS กรุณาปัดขึ้นจากด้านล่างหน้าจอเพื่อปิดแอป', [{ text: 'ตกลง' }]);
    return;
  }

  alertImpl('ออกจากเกม?', 'คุณต้องการปิดแอป Vocab Battle ใช่ไหม', [
    { text: 'ยกเลิก', style: 'cancel' },
    {
      text: 'ออกจากเกม',
      style: 'destructive',
      onPress: () => {
        onBeforeExit?.();
        exitImpl();
      },
    },
  ]);
}
