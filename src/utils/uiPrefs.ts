import { useCallback, useEffect, useState } from 'react';

const UI_PREF_EVENT = 'oni-ui-pref-change';

export const UI_PREF_KEYS = {
  HIDE_TRANSPORT_ESTIMATOR: 'oni_ui_hide_transport',
  HIDE_FOOD_PROCESSING: 'oni_ui_hide_food_processing',
  SHOW_ENV_SPECS: 'oni_ui_show_env_specs',
  SHOW_MACHINE_DETAILS: 'oni_ui_show_machine_details',
  SHOW_FULL_IO_AND_BOM: 'oni_ui_show_full_io_bom',
  SHOW_SIDEBAR_SUMMARY: 'oni_ui_show_sidebar_summary',
} as const;

export type DisplayPresetMode = 'focused' | 'detailed';

const memoryPrefs = new Map<string, boolean>();

export function readBooleanPref(key: string, fallback = false): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '1' || raw === 'true') return true;
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  if (memoryPrefs.has(key)) {
    return memoryPrefs.get(key)!;
  }
  return fallback;
}

export function writeBooleanPref(key: string, value: boolean): void {
  memoryPrefs.set(key, value);
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  try {
    window.dispatchEvent(new CustomEvent(UI_PREF_EVENT, { detail: { key, value } }));
  } catch {
    // ignore event errors
  }
}

export function applyDisplayPreset(mode: DisplayPresetMode): void {
  const detailed = mode === 'detailed';
  writeBooleanPref(UI_PREF_KEYS.SHOW_ENV_SPECS, detailed);
  writeBooleanPref(UI_PREF_KEYS.SHOW_MACHINE_DETAILS, detailed);
  writeBooleanPref(UI_PREF_KEYS.HIDE_TRANSPORT_ESTIMATOR, !detailed);
  writeBooleanPref(UI_PREF_KEYS.HIDE_FOOD_PROCESSING, !detailed);
  writeBooleanPref(UI_PREF_KEYS.SHOW_FULL_IO_AND_BOM, detailed);
  writeBooleanPref(UI_PREF_KEYS.SHOW_SIDEBAR_SUMMARY, true);
}

export function usePersistedBoolean(
  key: string,
  defaultValue = false,
): [boolean, (next: boolean | ((prev: boolean) => boolean)) => void] {
  const [value, setValue] = useState<boolean>(() => readBooleanPref(key, defaultValue));

  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<{ key: string; value: boolean }>).detail;
      if (detail && detail.key === key) {
        setValue(detail.value);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        memoryPrefs.delete(key);
        setValue(readBooleanPref(key, defaultValue));
      }
    };
    window.addEventListener(UI_PREF_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(UI_PREF_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, [key, defaultValue]);

  const update = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const current = readBooleanPref(key, defaultValue);
      const resolved = typeof next === 'function' ? next(current) : next;
      setValue(resolved);
      writeBooleanPref(key, resolved);
    },
    [key, defaultValue],
  );

  return [value, update];
}

export interface DisplayPrefsState {
  showEnvSpecs: boolean;
  setShowEnvSpecs: (next: boolean | ((prev: boolean) => boolean)) => void;
  showMachineDetails: boolean;
  setShowMachineDetails: (next: boolean | ((prev: boolean) => boolean)) => void;
  hideTransportEstimator: boolean;
  setHideTransportEstimator: (next: boolean | ((prev: boolean) => boolean)) => void;
  hideFoodProcessing: boolean;
  setHideFoodProcessing: (next: boolean | ((prev: boolean) => boolean)) => void;
  showFullIoAndBom: boolean;
  setShowFullIoAndBom: (next: boolean | ((prev: boolean) => boolean)) => void;
  showSidebarSummary: boolean;
  setShowSidebarSummary: (next: boolean | ((prev: boolean) => boolean)) => void;
  enabledExtraCount: number;
  totalExtraCount: number;
  applyPreset: (mode: DisplayPresetMode) => void;
}

export function useDisplayPrefs(): DisplayPrefsState {
  const [showEnvSpecs, setShowEnvSpecs] = usePersistedBoolean(UI_PREF_KEYS.SHOW_ENV_SPECS, false);
  const [showMachineDetails, setShowMachineDetails] = usePersistedBoolean(
    UI_PREF_KEYS.SHOW_MACHINE_DETAILS,
    false,
  );
  const [hideTransportEstimator, setHideTransportEstimator] = usePersistedBoolean(
    UI_PREF_KEYS.HIDE_TRANSPORT_ESTIMATOR,
    true,
  );
  const [hideFoodProcessing, setHideFoodProcessing] = usePersistedBoolean(
    UI_PREF_KEYS.HIDE_FOOD_PROCESSING,
    false,
  );
  const [showFullIoAndBom, setShowFullIoAndBom] = usePersistedBoolean(
    UI_PREF_KEYS.SHOW_FULL_IO_AND_BOM,
    false,
  );
  const [showSidebarSummary, setShowSidebarSummary] = usePersistedBoolean(
    UI_PREF_KEYS.SHOW_SIDEBAR_SUMMARY,
    true,
  );

  const enabledExtraCount =
    Number(showEnvSpecs) +
    Number(showMachineDetails) +
    Number(!hideTransportEstimator) +
    Number(!hideFoodProcessing) +
    Number(showFullIoAndBom);

  return {
    showEnvSpecs,
    setShowEnvSpecs,
    showMachineDetails,
    setShowMachineDetails,
    hideTransportEstimator,
    setHideTransportEstimator,
    hideFoodProcessing,
    setHideFoodProcessing,
    showFullIoAndBom,
    setShowFullIoAndBom,
    showSidebarSummary,
    setShowSidebarSummary,
    enabledExtraCount,
    totalExtraCount: 5,
    applyPreset: applyDisplayPreset,
  };
}
