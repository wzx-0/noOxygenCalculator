import { useCallback, useEffect, useState } from 'react';

const UI_PREF_EVENT = 'oni-ui-pref-change';

export const UI_PREF_KEYS = {
  HIDE_TRANSPORT_ESTIMATOR: 'oni_ui_hide_transport',
  HIDE_FOOD_PROCESSING: 'oni_ui_hide_food_processing',
} as const;

export function readBooleanPref(key: string, fallback = false): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '1' || raw === 'true') return true;
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function writeBooleanPref(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
    window.dispatchEvent(new CustomEvent(UI_PREF_EVENT, { detail: { key, value } }));
  } catch {
    // ignore storage errors
  }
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
      setValue((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        writeBooleanPref(key, resolved);
        return resolved;
      });
    },
    [key],
  );

  return [value, update];
}
