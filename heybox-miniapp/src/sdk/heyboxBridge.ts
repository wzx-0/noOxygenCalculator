import hbSDK from '@heybox/hb-sdk';
import type { CloudKvBackend } from '@oni-src/shell/cloudSync';
import type { ResolvedTheme } from '@oni-src/types/oni';

export type HeyboxHostPlatform = 'mobile' | 'desktop' | 'unknown';

export interface HeyboxSessionState {
  /** Whether we successfully shook hands with Heybox Host runtime */
  isHeyboxHost: boolean;
  /** Whether Heybox App has an active logged-in user */
  isLoggedIn: boolean;
  /** Account isolation key for localStorage ('guest' when unauthenticated or in standalone browser) */
  accountKey: string;
  /** Current mini-program foreground/background lifecycle state */
  lifecycle: 'active' | 'background';
  /** Monotonically increases whenever the mini-program enters foreground via launch/show */
  foregroundNonce: number;
  /** Host platform category derived from official hbSDK.environment.getInfo() */
  hostPlatform: HeyboxHostPlatform;
  /** Raw operating system reported by Heybox Host (android/ios/ohos/windows/macos/unknown) */
  hostOs: string;
}

export type HeyboxSessionListener = (state: HeyboxSessionState) => void;

const GUEST_ACCOUNT_KEY = 'guest';

function classifyOperatingSystem(osName: string | undefined | null): HeyboxHostPlatform {
  if (!osName) return 'unknown';
  const norm = osName.trim().toLowerCase();
  if (
    norm.includes('android') ||
    norm.includes('ios') ||
    norm.includes('ohos') ||
    norm.includes('harmony') ||
    norm.includes('iphone') ||
    norm.includes('ipad') ||
    norm.includes('mobile')
  ) {
    return 'mobile';
  }
  if (
    norm.includes('win') ||
    norm.includes('mac') ||
    norm.includes('darwin') ||
    norm.includes('linux') ||
    norm.includes('pc') ||
    norm.includes('desktop')
  ) {
    return 'desktop';
  }
  return 'unknown';
}

/**
 * Derive an account-isolated localStorage key so switching Heybox accounts
 * never leaks previous user's colony profiles or preferences.
 */
export function getScopedStorageKey(baseKey: string, accountKey: string): string {
  const safeAccount = (accountKey || GUEST_ACCOUNT_KEY).replace(/[^a-zA-Z0-9._-]/g, '_');
  return `oni_hb::${safeAccount}::${baseKey}`;
}

export function hasScopedKey(baseKey: string, accountKey: string): boolean {
  try {
    return window.localStorage.getItem(getScopedStorageKey(baseKey, accountKey)) !== null;
  } catch {
    return false;
  }
}

export function readScopedJson<T>(baseKey: string, accountKey: string): T | null {
  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(baseKey, accountKey));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeScopedJson<T>(baseKey: string, accountKey: string, value: T): void {
  try {
    window.localStorage.setItem(getScopedStorageKey(baseKey, accountKey), JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

const DEVICE_ID_STORAGE_KEY = 'oni_hb_device_id_v1';

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing;
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_ephemeral_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export const heyboxCloudKvBackend: CloudKvBackend = {
  getStorage: (key: string) => hbSDK.cloud.storage.getStorage(key),
  setStorage: (key: string, value: string) => hbSDK.cloud.storage.setStorage(key, value),
  getKeys: () => hbSDK.cloud.storage.getKeys(),
  removeItem: (key: string) => hbSDK.cloud.storage.removeItem(key),
};

function applySafeAreaCssVars(info: {
  windowWidth?: number;
  windowHeight?: number;
  safeArea?: { top?: number; right?: number; bottom?: number; left?: number };
}): void {
  if (!info || !info.safeArea) return;
  const root = document.documentElement;
  const top = Math.max(0, info.safeArea.top ?? 0);
  const left = Math.max(0, info.safeArea.left ?? 0);
  const right =
    typeof info.windowWidth === 'number' && typeof info.safeArea.right === 'number'
      ? Math.max(0, info.windowWidth - info.safeArea.right)
      : 0;
  const bottom =
    typeof info.windowHeight === 'number' && typeof info.safeArea.bottom === 'number'
      ? Math.max(0, info.windowHeight - info.safeArea.bottom)
      : 0;
  root.style.setProperty('--safe-area-top', `${top}px`);
  root.style.setProperty('--safe-area-right', `${right}px`);
  root.style.setProperty('--safe-area-bottom', `${bottom}px`);
  root.style.setProperty('--safe-area-left', `${left}px`);
}

class HeyboxRuntimeBridge {
  private state: HeyboxSessionState = {
    isHeyboxHost: false,
    isLoggedIn: false,
    accountKey: GUEST_ACCOUNT_KEY,
    lifecycle: 'active',
    foregroundNonce: 0,
    hostPlatform: 'unknown',
    hostOs: 'unknown',
  };

  private listeners = new Set<HeyboxSessionListener>();
  private initialized = false;
  private cleanups: Array<() => void> = [];
  private accountQuerySeq = 0;

  getState(): HeyboxSessionState {
    return this.state;
  }

  subscribe(listener: HeyboxSessionListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    this.ensureInitialized();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<HeyboxSessionState>): void {
    const next: HeyboxSessionState = { ...this.state, ...partial };
    const changed =
      next.isHeyboxHost !== this.state.isHeyboxHost ||
      next.isLoggedIn !== this.state.isLoggedIn ||
      next.accountKey !== this.state.accountKey ||
      next.lifecycle !== this.state.lifecycle ||
      next.foregroundNonce !== this.state.foregroundNonce ||
      next.hostPlatform !== this.state.hostPlatform ||
      next.hostOs !== this.state.hostOs;
    this.state = next;
    if (changed) {
      for (const listener of this.listeners) {
        listener(this.state);
      }
    }
  }

  private ensureInitialized(): void {
    if (this.initialized) return;
    this.initialized = true;

    // Official hb-sdk pattern: subscribe to events BEFORE querying getAccountState / getWindowInfo
    try {
      const offLogin = hbSDK.on('heybox_app_login_change', (payload) => {
        const loggedIn = Boolean(payload?.isHeyboxAppLoggedIn);
        const key = loggedIn && payload?.accountKey ? payload.accountKey : GUEST_ACCOUNT_KEY;
        this.emit({
          isHeyboxHost: true,
          isLoggedIn: loggedIn,
          accountKey: key,
        });
        // If logged in but accountKey was omitted during transition, confirm via getAccountState
        if (loggedIn && !payload?.accountKey) {
          void this.refreshAccountState();
        }
      });

      const offLaunch = hbSDK.on('launch', () => {
        this.emit({
          isHeyboxHost: true,
          lifecycle: 'active',
          foregroundNonce: this.state.foregroundNonce + 1,
        });
        void this.refreshAccountState();
        void this.refreshWindowInfo();
        void this.refreshEnvironmentInfo();
      });

      const offShow = hbSDK.on('show', () => {
        this.emit({
          isHeyboxHost: true,
          lifecycle: 'active',
          foregroundNonce: this.state.foregroundNonce + 1,
        });
        void this.refreshAccountState();
        void this.refreshWindowInfo();
        void this.refreshEnvironmentInfo();
      });

      const offHide = hbSDK.on('hide', () => {
        this.emit({ lifecycle: 'background' });
      });

      const offUnload = hbSDK.on('unload', () => {
        this.emit({ lifecycle: 'background' });
      });

      const offViewport = hbSDK.on('viewport_change', (info) => {
        if (info) {
          applySafeAreaCssVars(info);
        }
      });

      this.cleanups.push(offLogin, offLaunch, offShow, offHide, offUnload, offViewport);
    } catch {
      // Running in standalone browser outside Heybox Host: stay safely in guest mode
    }

    void this.refreshEnvironmentInfo();
    void this.refreshAccountState();
    void this.refreshWindowInfo();
  }

  async refreshEnvironmentInfo(): Promise<void> {
    try {
      const info = await hbSDK.environment.getInfo();
      const osName = info?.operatingSystem?.name || 'unknown';
      this.emit({
        isHeyboxHost: true,
        hostOs: osName,
        hostPlatform: classifyOperatingSystem(osName),
      });
    } catch {
      // Outside Heybox Host or older Host without environment.getInfo -> keep 'unknown' for viewport fallback
    }
  }

  async refreshAccountState(): Promise<HeyboxSessionState> {
    const seq = ++this.accountQuerySeq;
    try {
      const res = await hbSDK.auth.getAccountState();
      // Discard stale snapshots if a newer event or query superseded this one
      if (seq !== this.accountQuerySeq) return this.state;
      const loggedIn = Boolean(res?.isHeyboxAppLoggedIn);
      const key = loggedIn && res?.accountKey ? res.accountKey : GUEST_ACCOUNT_KEY;
      this.emit({
        isHeyboxHost: true,
        isLoggedIn: loggedIn,
        accountKey: key,
      });
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'AUTHORIZATION_CONTEXT_CHANGED') {
        // Account changed mid-query: re-read once to settle on latest account
        return this.refreshAccountState();
      }
      // Outside Heybox Host or unsupported older Host -> keep graceful guest mode
    }
    return this.state;
  }

  async refreshWindowInfo(): Promise<void> {
    try {
      const info = await hbSDK.viewport.getWindowInfo();
      applySafeAreaCssVars(info);
      this.emit({ isHeyboxHost: true });
    } catch {
      // Ignore outside Heybox Host
    }
  }

  async syncNavigationBarTheme(resolvedTheme: ResolvedTheme): Promise<void> {
    try {
      await hbSDK.viewport.setNavigationBarStyle({
        foregroundStyle: resolvedTheme === 'dark' ? 'light' : 'dark',
      });
    } catch {
      // Ignore outside Heybox Host
    }
  }

  /**
   * Write plain text to Host clipboard via hbSDK.device.setClipboard when <= 10,000 UTF-16 chars,
   * returning false so caller can transparently fall back to browser clipboard or selectable textarea.
   */
  async writeClipboard(text: string): Promise<boolean> {
    if (!text || !text.trim()) return false;
    if (text.length > 10000) return false;
    try {
      await hbSDK.device.setClipboard({ text });
      void this.showToast('已复制到系统剪贴板', 'success');
      return true;
    } catch {
      return false;
    }
  }

  async showToast(message: string, status?: 'success' | 'error'): Promise<void> {
    const trimmed = message.trim().slice(0, 120);
    if (!trimmed) return;
    try {
      await hbSDK.ui.showToast(status ? { message: trimmed, status } : { message: trimmed });
    } catch {
      // Ignore outside Heybox Host; UI handles local inline feedback
    }
  }

  dispose(): void {
    for (const off of this.cleanups) {
      try {
        off();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.cleanups = [];
    this.initialized = false;
  }
}

export const heyboxBridge = new HeyboxRuntimeBridge();
