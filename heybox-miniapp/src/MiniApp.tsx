import { useCallback, useEffect, useState } from 'react';
import {
  type SavedColonyState,
  sanitizeLoadedColonyState,
} from '@oni-src/shell/colonyState';
import { PlannerShell } from '@oni-src/shell/PlannerShell';
import { usePlannerController } from '@oni-src/shell/usePlannerController';
import type { BlueprintUserPrefs } from '@oni-src/types/blueprint';
import type { ThemePreference } from '@oni-src/types/oni';
import { usePlatformMode } from '@oni-src/utils/platformMode';
import {
  type HeyboxSessionState,
  heyboxBridge,
  readScopedJson,
  writeScopedJson,
} from './sdk/heyboxBridge';

const STATE_BUCKET = 'colony_state_v2';
const THEME_BUCKET = 'theme_pref_v1';
const BLUEPRINT_PREFS_BUCKET = 'blueprint_prefs_v1';

function loadStateForAccount(accountKey: string): SavedColonyState {
  const parsed = readScopedJson<Partial<SavedColonyState>>(STATE_BUCKET, accountKey);
  return sanitizeLoadedColonyState(parsed);
}

function saveStateForAccount(accountKey: string, payload: SavedColonyState): void {
  writeScopedJson(STATE_BUCKET, accountKey, payload);
}

function loadThemeForAccount(accountKey: string): ThemePreference {
  const saved = readScopedJson<ThemePreference>(THEME_BUCKET, accountKey);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

function saveThemeForAccount(accountKey: string, pref: ThemePreference): void {
  writeScopedJson(THEME_BUCKET, accountKey, pref);
  try {
    window.localStorage.setItem('oni_hb_last_theme', pref);
  } catch {
    // Ignore storage quota errors
  }
}

export default function MiniApp() {
  const [session, setSession] = useState<HeyboxSessionState>(() => heyboxBridge.getState());

  // Subscribe to official Heybox SDK lifecycle & login events
  useEffect(() => {
    return heyboxBridge.subscribe(setSession);
  }, []);

  const handleCopyText = useCallback((text: string) => heyboxBridge.writeClipboard(text), []);

  const controller = usePlannerController({
    accountKey: session.accountKey,
    loadState: loadStateForAccount,
    saveState: saveStateForAccount,
    loadTheme: loadThemeForAccount,
    saveTheme: saveThemeForAccount,
    onResolvedThemeApplied: (resolved) => {
      void heyboxBridge.syncNavigationBarTheme(resolved);
    },
    onToast: (message, type) => {
      void heyboxBridge.showToast(message, type === 'success' ? 'success' : undefined);
    },
    isBackground: session.lifecycle === 'background',
  });

  const platformMode = usePlatformMode(session.hostPlatform);
  const hostSubtitle = `${session.isHeyboxHost ? '小黑盒工坊宿主' : '本地预览模式'} · ${
    session.isLoggedIn ? '黑盒账号独立存档' : '游客本地存档'
  }`;

  const loadBlueprintPrefs = useCallback(
    () => readScopedJson<Partial<BlueprintUserPrefs>>(BLUEPRINT_PREFS_BUCKET, session.accountKey),
    [session.accountKey],
  );
  const saveBlueprintPrefs = useCallback(
    (prefs: BlueprintUserPrefs) => {
      writeScopedJson(BLUEPRINT_PREFS_BUCKET, session.accountKey, prefs);
    },
    [session.accountKey],
  );

  return (
    <PlannerShell
      controller={controller}
      platformMode={platformMode}
      hostSubtitle={hostSubtitle}
      onCopyText={handleCopyText}
      hideFileDownload={session.isHeyboxHost}
      rootHeightClass="h-[100dvh]"
      loadBlueprintPrefs={loadBlueprintPrefs}
      saveBlueprintPrefs={saveBlueprintPrefs}
    />
  );
}
