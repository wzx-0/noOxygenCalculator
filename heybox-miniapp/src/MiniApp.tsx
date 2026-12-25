import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type CloudSyncConflictInfo,
  type CloudSyncPayload,
  type CloudSyncStatus,
  type CloudSyncUiState,
  type LocalSyncMeta,
  classifyCloudSyncError,
  computeSyncContentHash,
  createEmptyLocalSyncMeta,
  decideCloudSyncAction,
  readCloudMeta,
  readCloudSnapshot,
  summarizeColonySnapshot,
  writeCloudSnapshot,
} from '@oni-src/shell/cloudSync';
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
  getOrCreateDeviceId,
  hasScopedKey,
  heyboxBridge,
  heyboxCloudKvBackend,
  readScopedJson,
  writeScopedJson,
} from './sdk/heyboxBridge';

const STATE_BUCKET = 'colony_state_v2';
const THEME_BUCKET = 'theme_pref_v1';
const BLUEPRINT_PREFS_BUCKET = 'blueprint_prefs_v1';
const SYNC_META_BUCKET = 'cloud_sync_meta_v1';

const CLOUD_PUSH_DEBOUNCE_MS = 3500;
const FOREGROUND_CHECK_MIN_INTERVAL_MS = 15000;

function loadStateForAccount(accountKey: string): SavedColonyState {
  const parsed = readScopedJson<Partial<SavedColonyState>>(STATE_BUCKET, accountKey);
  return sanitizeLoadedColonyState(parsed);
}

function loadThemeForAccount(accountKey: string): ThemePreference {
  const saved = readScopedJson<ThemePreference>(THEME_BUCKET, accountKey);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

function loadBlueprintPrefsForAccount(accountKey: string): Partial<BlueprintUserPrefs> | undefined {
  const saved = readScopedJson<Partial<BlueprintUserPrefs>>(BLUEPRINT_PREFS_BUCKET, accountKey);
  return saved ?? undefined;
}

function readLocalSyncMeta(accountKey: string): LocalSyncMeta {
  const saved = readScopedJson<Partial<LocalSyncMeta>>(SYNC_META_BUCKET, accountKey);
  const hasColonySave = hasScopedKey(STATE_BUCKET, accountKey);
  if (!saved || typeof saved !== 'object') {
    const empty = createEmptyLocalSyncMeta();
    return {
      ...empty,
      hasLocalSave: hasColonySave,
    };
  }
  return {
    hasLocalSave: Boolean(saved.hasLocalSave || hasColonySave),
    localUpdatedAt: typeof saved.localUpdatedAt === 'number' ? saved.localUpdatedAt : 0,
    localHash: typeof saved.localHash === 'string' ? saved.localHash : '',
    lastSyncedRev: typeof saved.lastSyncedRev === 'number' ? saved.lastSyncedRev : 0,
    lastSyncedHash: typeof saved.lastSyncedHash === 'string' ? saved.lastSyncedHash : '',
    lastSyncedAt: typeof saved.lastSyncedAt === 'number' ? saved.lastSyncedAt : 0,
  };
}

function writeLocalSyncMeta(accountKey: string, meta: LocalSyncMeta): void {
  writeScopedJson(SYNC_META_BUCKET, accountKey, meta);
}

function readLocalBundle(accountKey: string): {
  colony: SavedColonyState;
  themePref: ThemePreference;
  blueprintPrefs: Partial<BlueprintUserPrefs> | undefined;
  hash: string;
  meta: LocalSyncMeta;
} {
  const colony = loadStateForAccount(accountKey);
  const themePref = loadThemeForAccount(accountKey);
  const blueprintPrefs = loadBlueprintPrefsForAccount(accountKey);
  const hash = computeSyncContentHash({ colony, themePref, blueprintPrefs });
  const meta = readLocalSyncMeta(accountKey);
  return { colony, themePref, blueprintPrefs, hash, meta };
}

type SyncTriggerReason = 'login' | 'edit' | 'foreground' | 'background' | 'manual';

export default function MiniApp() {
  const [session, setSession] = useState<HeyboxSessionState>(() => heyboxBridge.getState());
  const deviceIdRef = useRef<string>(getOrCreateDeviceId());

  // Subscribe to official Heybox SDK lifecycle & login events
  useEffect(() => {
    return heyboxBridge.subscribe(setSession);
  }, []);

  const canUseCloudSync = session.isHeyboxHost && session.isLoggedIn && session.accountKey !== 'guest';

  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(() =>
    canUseCloudSync ? 'idle' : 'unauthenticated',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncConflict, setSyncConflict] = useState<CloudSyncConflictInfo | null>(null);

  const sessionRef = useRef<HeyboxSessionState>(session);
  sessionRef.current = session;

  const syncEpochRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const pendingResyncRef = useRef<boolean>(false);
  const unsupportedRef = useRef<boolean>(false);
  const applyingRemoteRef = useRef<boolean>(false);
  const pushTimerRef = useRef<number | null>(null);
  const lastCheckAtRef = useRef<number>(0);

  const controllerRef = useRef<ReturnType<typeof usePlannerController> | null>(null);

  const clearPushTimer = useCallback(() => {
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
  }, []);

  const runCloudSyncRef = useRef<(reason: SyncTriggerReason) => Promise<void>>(async () => {});

  const scheduleDebouncedPush = useCallback(() => {
    const s = sessionRef.current;
    if (!s.isHeyboxHost || !s.isLoggedIn || s.accountKey === 'guest' || unsupportedRef.current) {
      return;
    }
    setSyncStatus((prev) => (prev === 'conflict' ? prev : 'pending'));
    setSyncError(null);
    clearPushTimer();
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      void runCloudSyncRef.current('edit');
    }, CLOUD_PUSH_DEBOUNCE_MS);
  }, [clearPushTimer]);

  const markLocalBundleChanged = useCallback(
    (accountKey: string) => {
      const bundle = readLocalBundle(accountKey);
      const prevMeta = bundle.meta;
      if (prevMeta.hasLocalSave && prevMeta.localHash === bundle.hash) {
        return;
      }
      const nextMeta: LocalSyncMeta = {
        ...prevMeta,
        hasLocalSave: true,
        localUpdatedAt: Date.now(),
        localHash: bundle.hash,
      };
      writeLocalSyncMeta(accountKey, nextMeta);
      if (accountKey === sessionRef.current.accountKey) {
        scheduleDebouncedPush();
      }
    },
    [scheduleDebouncedPush],
  );

  const saveStateForAccount = useCallback(
    (accountKey: string, payload: SavedColonyState) => {
      writeScopedJson(STATE_BUCKET, accountKey, payload);
      if (!applyingRemoteRef.current) {
        markLocalBundleChanged(accountKey);
      }
    },
    [markLocalBundleChanged],
  );

  const saveThemeForAccount = useCallback(
    (accountKey: string, pref: ThemePreference) => {
      const existing = readScopedJson<ThemePreference>(THEME_BUCKET, accountKey);
      writeScopedJson(THEME_BUCKET, accountKey, pref);
      try {
        window.localStorage.setItem('oni_hb_last_theme', pref);
      } catch {
        // Ignore storage quota errors
      }
      if (!applyingRemoteRef.current && existing !== null && existing !== pref) {
        markLocalBundleChanged(accountKey);
      }
    },
    [markLocalBundleChanged],
  );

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
  controllerRef.current = controller;

  const applyRemotePayloadToAccount = useCallback(
    (accountKey: string, remotePayload: CloudSyncPayload, rev: number) => {
      const nextTheme = remotePayload.themePref ?? loadThemeForAccount(accountKey);
      const nextBpPrefs =
        remotePayload.blueprintPrefs ?? loadBlueprintPrefsForAccount(accountKey);
      const nextHash = computeSyncContentHash({
        colony: remotePayload.colony,
        themePref: nextTheme,
        blueprintPrefs: nextBpPrefs,
      });

      applyingRemoteRef.current = true;
      try {
        writeScopedJson(STATE_BUCKET, accountKey, remotePayload.colony);
        if (remotePayload.themePref) {
          writeScopedJson(THEME_BUCKET, accountKey, remotePayload.themePref);
          try {
            window.localStorage.setItem('oni_hb_last_theme', remotePayload.themePref);
          } catch {
            // Ignore storage quota errors
          }
        }
        if (remotePayload.blueprintPrefs) {
          writeScopedJson(BLUEPRINT_PREFS_BUCKET, accountKey, remotePayload.blueprintPrefs);
        }

        const now = Date.now();
        writeLocalSyncMeta(accountKey, {
          hasLocalSave: true,
          localUpdatedAt: remotePayload.updatedAt || now,
          localHash: nextHash,
          lastSyncedRev: rev,
          lastSyncedHash: nextHash,
          lastSyncedAt: now,
        });

        controllerRef.current?.applyExternalSnapshot(
          remotePayload.colony,
          remotePayload.themePref,
        );
        setLastSyncedAt(now);
        setSyncConflict(null);
        setSyncError(null);
        setSyncStatus('synced');
      } finally {
        applyingRemoteRef.current = false;
      }
    },
    [],
  );

  const openConflictFromRemote = useCallback(
    async (accountKey: string, reqEpoch: number): Promise<boolean> => {
      const readRes = await readCloudSnapshot(heyboxCloudKvBackend);
      if (reqEpoch !== syncEpochRef.current || accountKey !== sessionRef.current.accountKey) {
        return false;
      }
      if (!readRes.ok) {
        setSyncError(readRes.message);
        setSyncStatus('error');
        return false;
      }
      if (!readRes.meta || !readRes.payload) {
        return false;
      }
      const bundle = readLocalBundle(accountKey);
      setSyncConflict({
        localSummary: summarizeColonySnapshot(
          bundle.colony,
          bundle.meta.localUpdatedAt || Date.now(),
          deviceIdRef.current,
        ),
        remoteSummary: summarizeColonySnapshot(
          readRes.payload.colony,
          readRes.payload.updatedAt,
          readRes.payload.deviceId,
        ),
        remotePayload: readRes.payload,
        remoteMeta: readRes.meta,
      });
      setSyncError(null);
      setSyncStatus('conflict');
      return true;
    },
    [],
  );

  const runCloudSync = useCallback(
    async (reason: SyncTriggerReason) => {
      const s = sessionRef.current;
      if (!s.isHeyboxHost || !s.isLoggedIn || s.accountKey === 'guest') {
        setSyncStatus('unauthenticated');
        setSyncError(null);
        setSyncConflict(null);
        if (reason === 'manual') {
          void heyboxBridge.showToast('请先登录小黑盒账号以启用跨端云同步');
        }
        return;
      }
      if (unsupportedRef.current) {
        setSyncStatus('unsupported');
        if (reason === 'manual') {
          void heyboxBridge.showToast('当前客户端暂不支持云存储，存档已保存在本机');
        }
        return;
      }

      if (reason === 'manual' || reason === 'background') {
        controllerRef.current?.flushPendingPersist();
        clearPushTimer();
      }

      if (inFlightRef.current) {
        if (reason === 'edit' || reason === 'background' || reason === 'manual') {
          pendingResyncRef.current = true;
        }
        return;
      }

      const accountKey = s.accountKey;
      const reqEpoch = syncEpochRef.current;
      inFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const bundle = readLocalBundle(accountKey);
        const remoteMeta = await readCloudMeta(heyboxCloudKvBackend);
        if (reqEpoch !== syncEpochRef.current || accountKey !== sessionRef.current.accountKey) {
          return;
        }

        lastCheckAtRef.current = Date.now();
        const decision = decideCloudSyncAction({
          hasLocalSave: bundle.meta.hasLocalSave,
          localHash: bundle.hash,
          lastSyncedRev: bundle.meta.lastSyncedRev,
          lastSyncedHash: bundle.meta.lastSyncedHash,
          remoteMeta,
        });

        if (decision === 'noop') {
          const now = Date.now();
          if (remoteMeta) {
            writeLocalSyncMeta(accountKey, {
              ...bundle.meta,
              localHash: bundle.hash,
              lastSyncedRev: remoteMeta.rev,
              lastSyncedHash: remoteMeta.hash,
              lastSyncedAt: now,
            });
            setLastSyncedAt(now);
            setSyncStatus('synced');
            if (reason === 'manual') {
              void heyboxBridge.showToast('已是最新云端存档', 'success');
            }
          } else {
            setSyncStatus('synced');
            if (reason === 'manual') {
              void heyboxBridge.showToast('当前尚无修改，编辑后将自动云同步');
            }
          }
          setSyncConflict(null);
          return;
        }

        if (decision === 'pull') {
          const readRes = await readCloudSnapshot(heyboxCloudKvBackend);
          if (reqEpoch !== syncEpochRef.current || accountKey !== sessionRef.current.accountKey) {
            return;
          }
          if (!readRes.ok) {
            setSyncError(readRes.message);
            setSyncStatus('error');
            if (reason === 'manual') {
              void heyboxBridge.showToast(readRes.message, 'error');
            }
            return;
          }
          if (readRes.meta && readRes.payload) {
            applyRemotePayloadToAccount(accountKey, readRes.payload, readRes.meta.rev);
            if (reason === 'manual' || reason === 'login' || reason === 'foreground') {
              void heyboxBridge.showToast('已从黑盒云端同步最新存档', 'success');
            }
          }
          return;
        }

        if (decision === 'push') {
          const payload: CloudSyncPayload = {
            schemaVersion: 1,
            updatedAt: bundle.meta.localUpdatedAt || Date.now(),
            deviceId: deviceIdRef.current,
            colony: bundle.colony,
            themePref: bundle.themePref,
            blueprintPrefs: bundle.blueprintPrefs,
          };
          const writeRes = await writeCloudSnapshot(heyboxCloudKvBackend, payload, {
            expectedBaseRev: bundle.meta.lastSyncedRev > 0 ? bundle.meta.lastSyncedRev : undefined,
          });
          if (reqEpoch !== syncEpochRef.current || accountKey !== sessionRef.current.accountKey) {
            return;
          }

          if (writeRes.ok) {
            const now = Date.now();
            writeLocalSyncMeta(accountKey, {
              hasLocalSave: true,
              localUpdatedAt: payload.updatedAt,
              localHash: bundle.hash,
              lastSyncedRev: writeRes.meta.rev,
              lastSyncedHash: writeRes.meta.hash,
              lastSyncedAt: now,
            });
            setLastSyncedAt(now);
            setSyncConflict(null);
            setSyncError(null);
            setSyncStatus('synced');
            if (reason === 'manual') {
              void heyboxBridge.showToast('已同步至黑盒云端', 'success');
            }
            return;
          }

          if (writeRes.kind === 'conflict') {
            await openConflictFromRemote(accountKey, reqEpoch);
            return;
          }

          if (writeRes.kind === 'too_large') {
            setSyncError(writeRes.message);
            setSyncStatus('error');
            if (reason === 'manual') {
              void heyboxBridge.showToast('存档体积超出云端上限，已保存在本机', 'error');
            }
            return;
          }
        }

        if (decision === 'conflict') {
          await openConflictFromRemote(accountKey, reqEpoch);
        }
      } catch (err) {
        if (reqEpoch !== syncEpochRef.current || accountKey !== sessionRef.current.accountKey) {
          return;
        }
        const classified = classifyCloudSyncError(err);
        if (classified.kind === 'unauthorized') {
          setSyncStatus('unauthenticated');
          setSyncError(null);
        } else if (classified.kind === 'unsupported') {
          unsupportedRef.current = true;
          setSyncStatus('unsupported');
          setSyncError(classified.message);
        } else {
          setSyncStatus(classified.kind === 'rate_limited' ? 'pending' : 'error');
          setSyncError(classified.message);
          if (reason === 'manual') {
            void heyboxBridge.showToast(classified.message, 'error');
          }
        }
      } finally {
        inFlightRef.current = false;
        if (
          pendingResyncRef.current &&
          reqEpoch === syncEpochRef.current &&
          accountKey === sessionRef.current.accountKey
        ) {
          pendingResyncRef.current = false;
          scheduleDebouncedPush();
        }
      }
    },
    [
      applyRemotePayloadToAccount,
      clearPushTimer,
      openConflictFromRemote,
      scheduleDebouncedPush,
    ],
  );

  runCloudSyncRef.current = runCloudSync;

  const handleResolveConflict = useCallback(
    async (choice: 'remote' | 'local') => {
      const conflict = syncConflict;
      const s = sessionRef.current;
      if (!conflict || !s.isHeyboxHost || !s.isLoggedIn || s.accountKey === 'guest') {
        return;
      }
      const accountKey = s.accountKey;
      const reqEpoch = syncEpochRef.current;

      if (choice === 'remote') {
        applyRemotePayloadToAccount(accountKey, conflict.remotePayload, conflict.remoteMeta.rev);
        void heyboxBridge.showToast('已恢复云端存档', 'success');
        return;
      }

      // Overwrite remote with local snapshot
      controllerRef.current?.flushPendingPersist();
      clearPushTimer();
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const bundle = readLocalBundle(accountKey);
        const payload: CloudSyncPayload = {
          schemaVersion: 1,
          updatedAt: Date.now(),
          deviceId: deviceIdRef.current,
          colony: bundle.colony,
          themePref: bundle.themePref,
          blueprintPrefs: bundle.blueprintPrefs,
        };
        const writeRes = await writeCloudSnapshot(heyboxCloudKvBackend, payload, {
          forceOverwrite: true,
        });
        if (reqEpoch !== syncEpochRef.current || accountKey !== sessionRef.current.accountKey) {
          return;
        }
        if (writeRes.ok) {
          const now = Date.now();
          writeLocalSyncMeta(accountKey, {
            hasLocalSave: true,
            localUpdatedAt: payload.updatedAt,
            localHash: bundle.hash,
            lastSyncedRev: writeRes.meta.rev,
            lastSyncedHash: writeRes.meta.hash,
            lastSyncedAt: now,
          });
          setLastSyncedAt(now);
          setSyncConflict(null);
          setSyncError(null);
          setSyncStatus('synced');
          void heyboxBridge.showToast('已用本机存档更新云端', 'success');
        } else if (writeRes.kind === 'too_large') {
          setSyncError(writeRes.message);
          setSyncStatus('error');
          void heyboxBridge.showToast('本机存档体积超出云端上限', 'error');
        } else {
          await openConflictFromRemote(accountKey, reqEpoch);
        }
      } catch (err) {
        if (reqEpoch !== syncEpochRef.current || accountKey !== sessionRef.current.accountKey) {
          return;
        }
        const classified = classifyCloudSyncError(err);
        setSyncError(classified.message);
        setSyncStatus('error');
        void heyboxBridge.showToast(classified.message, 'error');
      } finally {
        inFlightRef.current = false;
      }
    },
    [applyRemotePayloadToAccount, clearPushTimer, openConflictFromRemote, syncConflict],
  );

  // React to Heybox login / account switching
  useEffect(() => {
    syncEpochRef.current += 1;
    pendingResyncRef.current = false;
    clearPushTimer();
    setSyncConflict(null);
    setSyncError(null);

    if (!canUseCloudSync) {
      setLastSyncedAt(null);
      setSyncStatus(session.isHeyboxHost ? 'unauthenticated' : 'disabled');
      return;
    }

    const meta = readLocalSyncMeta(session.accountKey);
    setLastSyncedAt(meta.lastSyncedAt > 0 ? meta.lastSyncedAt : null);
    void runCloudSync('login');
  }, [canUseCloudSync, session.isHeyboxHost, session.accountKey, clearPushTimer, runCloudSync]);

  // Check for remote updates when returning to foreground (throttled to respect 30s cache & rate limits)
  useEffect(() => {
    if (!canUseCloudSync || session.foregroundNonce === 0) return;
    if (Date.now() - lastCheckAtRef.current < FOREGROUND_CHECK_MIN_INTERVAL_MS) return;
    void runCloudSync('foreground');
  }, [canUseCloudSync, session.foregroundNonce, runCloudSync]);

  // Flush pending cloud uploads immediately when moving to background
  useEffect(() => {
    if (!canUseCloudSync || session.lifecycle !== 'background') return;
    if (pushTimerRef.current !== null || syncStatus === 'pending') {
      void runCloudSync('background');
    }
  }, [canUseCloudSync, session.lifecycle, syncStatus, runCloudSync]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      clearPushTimer();
    };
  }, [clearPushTimer]);

  const platformMode = usePlatformMode(session.hostPlatform);
  const hostSubtitle = useMemo(() => {
    const hostLabel = session.isHeyboxHost ? '小黑盒工坊宿主' : '本地预览模式';
    if (!session.isLoggedIn) return `${hostLabel} · 游客本地存档`;
    if (syncStatus === 'synced') return `${hostLabel} · 黑盒账号云同步`;
    if (syncStatus === 'syncing') return `${hostLabel} · 正在同步云端`;
    if (syncStatus === 'conflict') return `${hostLabel} · 云端存档待合并`;
    if (syncStatus === 'unsupported') return `${hostLabel} · 黑盒账号本地存档`;
    return `${hostLabel} · 黑盒账号云同步`;
  }, [session.isHeyboxHost, session.isLoggedIn, syncStatus]);

  const loadBlueprintPrefs = useCallback(
    () => readScopedJson<Partial<BlueprintUserPrefs>>(BLUEPRINT_PREFS_BUCKET, session.accountKey),
    [session.accountKey],
  );
  const saveBlueprintPrefs = useCallback(
    (prefs: BlueprintUserPrefs) => {
      const prev = readScopedJson<BlueprintUserPrefs>(BLUEPRINT_PREFS_BUCKET, session.accountKey);
      writeScopedJson(BLUEPRINT_PREFS_BUCKET, session.accountKey, prefs);
      if (
        !applyingRemoteRef.current &&
        JSON.stringify(prev ?? null) !== JSON.stringify(prefs)
      ) {
        markLocalBundleChanged(session.accountKey);
      }
    },
    [session.accountKey, markLocalBundleChanged],
  );

  const cloudSyncUi = useMemo<CloudSyncUiState>(
    () => ({
      status: session.isHeyboxHost ? syncStatus : 'disabled',
      lastSyncedAt,
      errorMessage: syncError,
      conflict: syncConflict,
      onSyncNow: () => {
        void runCloudSync('manual');
      },
      onResolveConflict: (choice) => {
        void handleResolveConflict(choice);
      },
    }),
    [
      session.isHeyboxHost,
      syncStatus,
      lastSyncedAt,
      syncError,
      syncConflict,
      runCloudSync,
      handleResolveConflict,
    ],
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
      cloudSync={cloudSyncUi}
    />
  );
}
