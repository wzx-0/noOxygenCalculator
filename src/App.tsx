import { useMemo } from 'react';
import {
  type SavedColonyState,
  createDefaultColonyState,
  sanitizeLoadedColonyState,
} from './shell/colonyState';
import { PlannerShell } from './shell/PlannerShell';
import { usePlannerController } from './shell/usePlannerController';
import { usePlatformMode } from './utils/platformMode';
import { loadThemePreference, saveThemePreference } from './utils/theme';

const STORAGE_KEY = 'oni_u60_planner_state_v2';

function loadWebColonyState(): SavedColonyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return sanitizeLoadedColonyState(JSON.parse(raw) as Partial<SavedColonyState>);
    }
  } catch {
    // Fallback to initial default map
  }
  return createDefaultColonyState();
}

function saveWebColonyState(_accountKey: string, payload: SavedColonyState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function isGraphStandaloneFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('view') === 'graph';
}

function syncGraphStandaloneToUrl(next: boolean): void {
  try {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set('view', 'graph');
    else url.searchParams.delete('view');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history restrictions
  }
}

export default function App() {
  const initialStandalone = useMemo(() => isGraphStandaloneFromUrl(), []);
  const platformMode = usePlatformMode('unknown');

  const controller = usePlannerController({
    accountKey: 'web-default',
    loadState: loadWebColonyState,
    saveState: saveWebColonyState,
    loadTheme: () => loadThemePreference(),
    saveTheme: (_accountKey, pref) => saveThemePreference(pref),
    initialGraphStandalone: initialStandalone,
    onGraphStandaloneChange: syncGraphStandaloneToUrl,
  });

  return (
    <PlannerShell
      controller={controller}
      platformMode={platformMode}
      hostSubtitle="网页移动版 · 本地自动存档"
      rootHeightClass="h-screen"
    />
  );
}
