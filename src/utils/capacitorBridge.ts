import { App as CapApp } from '@capacitor/app';
import { Clipboard } from '@capacitor/clipboard';
import {
  Capacitor,
  type PluginListenerHandle,
  SystemBars,
  SystemBarsStyle,
} from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';

const DARK_BG = '#14181F';
const LIGHT_BG = '#F4F6F9';

/** True only when running inside a native Capacitor iOS/Android shell (false on Web/Heybox). */
export function isNativeCapacitorApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** True specifically when running inside the Capacitor Android APK. */
export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Sync Android status bar & navigation bar icon contrast and background color
 * with the active resolved app theme ('light' | 'dark').
 */
export async function syncNativeSystemBars(resolved: 'light' | 'dark'): Promise<void> {
  if (!isNativeCapacitorApp()) return;
  const isDark = resolved === 'dark';

  try {
    await SystemBars.setStyle({
      style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    });
  } catch {
    // Ignore on platforms where SystemBars style is unsupported
  }

  try {
    await StatusBar.setStyle({
      style: isDark ? StatusBarStyle.Dark : StatusBarStyle.Light,
    });
  } catch {
    // Ignore
  }

  try {
    await StatusBar.setBackgroundColor({
      color: isDark ? DARK_BG : LIGHT_BG,
    });
  } catch {
    // Android 15+ enforces edge-to-edge and ignores setBackgroundColor
  }
}

/** Write plain text to the native OS clipboard. */
export async function writeNativeClipboard(text: string): Promise<boolean> {
  if (!isNativeCapacitorApp()) return false;
  try {
    await Clipboard.write({ string: text, label: '缺氧规划器' });
    return true;
  } catch {
    return false;
  }
}

/** Read plain text from the native OS clipboard (returns null if unavailable or empty). */
export async function readNativeClipboard(): Promise<string | null> {
  if (!isNativeCapacitorApp()) return null;
  try {
    const res = await Clipboard.read();
    return typeof res.value === 'string' ? res.value : null;
  } catch {
    return null;
  }
}

/**
 * Export a text/JSON file on native Android by writing to the app cache directory
 * and opening the native Android Share sheet so the user can save to Downloads or
 * send directly to chat apps / PC.
 */
export async function exportJsonFileNative(
  filename: string,
  content: string,
): Promise<boolean> {
  if (!isNativeCapacitorApp()) return false;
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const relativePath = `exports/${safeName}`;

  try {
    await Filesystem.writeFile({
      path: relativePath,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    });

    const { uri } = await Filesystem.getUri({
      path: relativePath,
      directory: Directory.Cache,
    });

    await Share.share({
      title: safeName,
      files: [uri],
      dialogTitle: '导出或保存殖民地配置 JSON',
    });
    return true;
  } catch (err) {
    // Treat user cancelling the Android share sheet cleanly without falling back to broken blob download
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('cancel') || msg.includes('abort')) {
      return true;
    }
    return false;
  }
}

/** Subscribe to foreground/background transitions so pending saves flush immediately. */
export function subscribeNativeAppState(
  onChange: (isActive: boolean) => void,
): () => void {
  if (!isNativeCapacitorApp()) return () => {};
  let disposed = false;
  let handle: PluginListenerHandle | null = null;

  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!disposed) onChange(isActive);
  }).then((h) => {
    if (disposed) {
      void h.remove();
    } else {
      handle = h;
    }
  });

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

/** Subscribe to the Android hardware/gesture back button. */
export function subscribeAndroidBackButton(onBack: () => void): () => void {
  if (!isNativeAndroidApp()) return () => {};
  let disposed = false;
  let handle: PluginListenerHandle | null = null;

  void CapApp.addListener('backButton', () => {
    if (!disposed) onBack();
  }).then((h) => {
    if (disposed) {
      void h.remove();
    } else {
      handle = h;
    }
  });

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

/** Exit the native Android app cleanly after double-back confirmation. */
export async function exitNativeApp(): Promise<void> {
  if (!isNativeAndroidApp()) return;
  try {
    await CapApp.exitApp();
  } catch {
    // Ignore
  }
}
