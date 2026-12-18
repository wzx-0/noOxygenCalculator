import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type SavedColonyState,
  createDefaultColonyState,
  sanitizeLoadedColonyState,
} from './shell/colonyState';
import { PlannerShell } from './shell/PlannerShell';
import { usePlannerController } from './shell/usePlannerController';
import {
  exitNativeApp,
  exportJsonFileNative,
  isNativeAndroidApp,
  readNativeClipboard,
  subscribeAndroidBackButton,
  subscribeNativeAppState,
  syncNativeSystemBars,
  writeNativeClipboard,
} from './utils/capacitorBridge';
import { usePlatformMode } from './utils/platformMode';
import { loadThemePreference, saveThemePreference } from './utils/theme';

const STORAGE_KEY = 'oni_u60_planner_state_v2';
const DOUBLE_BACK_EXIT_MS = 2000;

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
  const isAndroidApk = useMemo(() => isNativeAndroidApp(), []);
  const initialStandalone = useMemo(
    () => (isAndroidApk ? false : isGraphStandaloneFromUrl()),
    [isAndroidApk],
  );
  const platformMode = usePlatformMode('unknown');

  const [isBackground, setIsBackground] = useState(false);
  const [mobileConfigOpen, setMobileConfigOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastBackPressRef = useRef<number>(0);

  const showToast = useCallback((message: string, type: 'success' | 'info' = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Flush pending colony saves immediately whenever the Android app moves to background
  useEffect(() => {
    if (!isAndroidApk) return;
    return subscribeNativeAppState((isActive) => {
      setIsBackground(!isActive);
    });
  }, [isAndroidApk]);

  const handleResolvedThemeApplied = useCallback(
    (resolved: 'light' | 'dark') => {
      if (isAndroidApk) {
        void syncNativeSystemBars(resolved);
      }
    },
    [isAndroidApk],
  );

  const controller = usePlannerController({
    accountKey: 'web-default',
    loadState: loadWebColonyState,
    saveState: saveWebColonyState,
    loadTheme: () => loadThemePreference(),
    saveTheme: (_accountKey, pref) => saveThemePreference(pref),
    onResolvedThemeApplied: handleResolvedThemeApplied,
    initialGraphStandalone: initialStandalone,
    onGraphStandaloneChange: isAndroidApk ? undefined : syncGraphStandaloneToUrl,
    onToast: showToast,
    isBackground,
  });

  // Keep latest navigation/overlay state accessible inside the native Android back-button handler
  const backStateRef = useRef({
    exportModalOpen: controller.exportModalOpen,
    closeExportModal: controller.closeExportModal,
    mobileConfigOpen,
    graphStandalone: controller.graphStandalone,
    setGraphStandalone: controller.setGraphStandalone,
    activeTab: controller.activeTab,
    setActiveTab: controller.setActiveTab,
  });
  backStateRef.current = {
    exportModalOpen: controller.exportModalOpen,
    closeExportModal: controller.closeExportModal,
    mobileConfigOpen,
    graphStandalone: controller.graphStandalone,
    setGraphStandalone: controller.setGraphStandalone,
    activeTab: controller.activeTab,
    setActiveTab: controller.setActiveTab,
  };

  useEffect(() => {
    if (!isAndroidApk) return;
    return subscribeAndroidBackButton(() => {
      const state = backStateRef.current;
      if (state.exportModalOpen) {
        state.closeExportModal();
        return;
      }
      if (state.mobileConfigOpen) {
        setMobileConfigOpen(false);
        return;
      }
      if (state.graphStandalone) {
        state.setGraphStandalone(false);
        return;
      }
      if (state.activeTab !== 'wiki_graph') {
        state.setActiveTab('wiki_graph');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < DOUBLE_BACK_EXIT_MS) {
        void exitNativeApp();
      } else {
        lastBackPressRef.current = now;
        showToast('再按一次返回键退出应用', 'info');
      }
    });
  }, [isAndroidApk, showToast]);

  const handleCopyText = useCallback(
    async (text: string) => {
      if (!isAndroidApk) return false;
      return writeNativeClipboard(text);
    },
    [isAndroidApk],
  );

  const handleReadClipboard = useCallback(async () => {
    if (!isAndroidApk) return null;
    return readNativeClipboard();
  }, [isAndroidApk]);

  const handleExportFile = useCallback(
    async (filename: string, content: string) => {
      if (!isAndroidApk) return false;
      const ok = await exportJsonFileNative(filename, content);
      if (ok) {
        showToast('已调起系统分享 / 保存配置面板', 'success');
      }
      return ok;
    },
    [isAndroidApk, showToast],
  );

  return (
    <>
      <PlannerShell
        controller={controller}
        platformMode={platformMode}
        hostSubtitle={isAndroidApk ? '安卓离线版 · 本地自动存档' : '网页移动版 · 本地自动存档'}
        onCopyText={isAndroidApk ? handleCopyText : undefined}
        onReadClipboard={isAndroidApk ? handleReadClipboard : undefined}
        onExportFile={isAndroidApk ? handleExportFile : undefined}
        exportFileLabel={isAndroidApk ? '导出 / 分享文件' : '下载文件'}
        mobileConfigOpen={mobileConfigOpen}
        onMobileConfigOpenChange={setMobileConfigOpen}
        rootHeightClass={isAndroidApk ? 'h-[100dvh]' : 'h-screen'}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex justify-center px-4"
        >
          <div
            className={`max-w-xs rounded-xl border px-3.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md ${
              toast.type === 'success'
                ? 'border-oni-bio/45 bg-oni-surface/95 text-oni-bio'
                : 'border-oni-border-strong bg-oni-surface/95 text-oni-text-strong'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </>
  );
}
