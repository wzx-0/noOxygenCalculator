import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CloudSyncConflictModal } from '../components/CloudSyncConflictModal';
import { Sidebar } from '../components/Sidebar';
import { TopControlBar } from '../components/TopControlBar';
import type { BlueprintUserPrefs } from '../types/blueprint';
import type { NavTab } from '../types/oni';
import type { PlatformMode } from '../utils/platformMode';
import type { CloudSyncUiState } from './cloudSync';
import { computeBlueprintWorkbenchDiff } from '../utils/blueprint/workbenchSync';
import type { PlannerController } from './usePlannerController';

const loadMobileWorkspace = () =>
  import('../components/mobile/MobileWorkspace').then((m) => ({ default: m.MobileWorkspace }));
const loadExportImportModal = () =>
  import('../components/ExportImportModal').then((m) => ({ default: m.ExportImportModal }));
const loadWikiGraphModule = () =>
  import('../components/WikiGraphModule').then((m) => ({ default: m.WikiGraphModule }));
const loadProductionPlannerModule = () =>
  import('../components/ProductionPlannerModule').then((m) => ({
    default: m.ProductionPlannerModule,
  }));
const loadBlueprintDesignerModule = () =>
  import('../components/BlueprintDesignerModule').then((m) => ({
    default: m.BlueprintDesignerModule,
  }));
const loadGeyserCalculatorModule = () =>
  import('../components/GeyserCalculatorModule').then((m) => ({
    default: m.GeyserCalculatorModule,
  }));
const loadNuclearPowerModule = () =>
  import('../components/NuclearPowerModule').then((m) => ({ default: m.NuclearPowerModule }));
const loadRanchingModule = () =>
  import('../components/RanchingModule').then((m) => ({ default: m.RanchingModule }));
const loadMaterialLoopModule = () =>
  import('../components/MaterialLoopModule').then((m) => ({ default: m.MaterialLoopModule }));
const loadMaterialReferenceModule = () =>
  import('../components/MaterialReferenceModule').then((m) => ({
    default: m.MaterialReferenceModule,
  }));

const DESKTOP_MODULE_LOADERS: Record<NavTab, () => Promise<unknown>> = {
  wiki_graph: loadWikiGraphModule,
  production: loadProductionPlannerModule,
  blueprint: loadBlueprintDesignerModule,
  ranching: loadRanchingModule,
  geyser_calc: loadGeyserCalculatorModule,
  nuclear_calc: loadNuclearPowerModule,
  material_loop: loadMaterialLoopModule,
  reference: loadMaterialReferenceModule,
};

const DESKTOP_PREFETCH_ORDER: NavTab[] = [
  'production',
  'ranching',
  'material_loop',
  'geyser_calc',
  'nuclear_calc',
  'reference',
  'wiki_graph',
];

const prefetchedKeys = new Set<string>();

function prefetchKey(key: string, loader: () => Promise<unknown>): void {
  if (prefetchedKeys.has(key)) return;
  prefetchedKeys.add(key);
  loader().catch(() => {
    prefetchedKeys.delete(key);
  });
}

function prefetchDesktopTab(tab: NavTab): void {
  prefetchKey(`desktop:${tab}`, DESKTOP_MODULE_LOADERS[tab]);
}

const MobileWorkspace = lazy(loadMobileWorkspace);
const ExportImportModal = lazy(loadExportImportModal);
const WikiGraphModule = lazy(loadWikiGraphModule);
const ProductionPlannerModule = lazy(loadProductionPlannerModule);
const BlueprintDesignerModule = lazy(loadBlueprintDesignerModule);
const GeyserCalculatorModule = lazy(loadGeyserCalculatorModule);
const NuclearPowerModule = lazy(loadNuclearPowerModule);
const RanchingModule = lazy(loadRanchingModule);
const MaterialLoopModule = lazy(loadMaterialLoopModule);
const MaterialReferenceModule = lazy(loadMaterialReferenceModule);

const ModuleLoadingFallback: React.FC<{ fullScreen?: boolean }> = ({ fullScreen }) => (
  <div
    className={`flex items-center justify-center text-sm text-oni-text-muted ${
      fullScreen ? 'h-[100dvh] w-full bg-oni-bg' : 'min-h-[320px] w-full'
    }`}
  >
    <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-oni-border bg-oni-surface/80">
      <span className="inline-block w-4 h-4 rounded-full border-2 border-oni-oxygen/30 border-t-oni-oxygen animate-spin" />
      <span>正在加载工作台模块…</span>
    </div>
  </div>
);

export interface PlannerShellProps {
  controller: PlannerController;
  platformMode: PlatformMode;
  hostSubtitle: string;
  onCopyText?: (text: string) => Promise<boolean>;
  onReadClipboard?: () => Promise<string | null>;
  onExportFile?: (filename: string, content: string) => Promise<boolean>;
  exportFileLabel?: string;
  hideFileDownload?: boolean;
  mobileConfigOpen?: boolean;
  onMobileConfigOpenChange?: (open: boolean) => void;
  /** Desktop root height class: e.g. 'h-screen' on Web or 'h-[100dvh]' in Heybox host */
  rootHeightClass?: string;
  loadBlueprintPrefs?: () => Partial<BlueprintUserPrefs> | null;
  saveBlueprintPrefs?: (prefs: BlueprintUserPrefs) => void;
  cloudSync?: CloudSyncUiState;
}

export const PlannerShell: React.FC<PlannerShellProps> = ({
  controller: c,
  platformMode,
  hostSubtitle,
  onCopyText,
  onReadClipboard,
  onExportFile,
  exportFileLabel,
  hideFileDownload,
  mobileConfigOpen,
  onMobileConfigOpenChange,
  rootHeightClass = 'h-screen',
  loadBlueprintPrefs,
  saveBlueprintPrefs,
  cloudSync,
}) => {
  const [isTabPending, startTabTransition] = useTransition();
  const [conflictModalDismissedKey, setConflictModalDismissedKey] = useState<string | null>(null);
  const [desktopNavCollapsed, setDesktopNavCollapsed] = useState<boolean>(false);
  const conflictKey = cloudSync?.conflict
    ? `${cloudSync.conflict.remoteMeta.rev}:${cloudSync.conflict.remoteMeta.hash}:${cloudSync.conflict.localSummary.updatedAt}`
    : null;
  const showConflictModal = Boolean(
    cloudSync?.conflict && conflictKey && conflictModalDismissedKey !== conflictKey,
  );
  const handleOpenCloudConflict = useCallback(() => {
    setConflictModalDismissedKey(null);
  }, []);
  const handleDismissCloudConflict = useCallback(() => {
    if (conflictKey) setConflictModalDismissedKey(conflictKey);
    cloudSync?.onDismissConflict?.();
  }, [conflictKey, cloudSync]);

  const linkedBlueprintSummary = useMemo(() => {
    const bp = c.blueprints.find((b) => b.linkedModuleId === c.activeCustomModuleId);
    if (!bp) return null;
    const mod = c.customModules.find((m) => m.id === c.activeCustomModuleId) || null;
    const diff = computeBlueprintWorkbenchDiff(bp, mod, c.enabledDlcs);
    return {
      name: bp.name,
      width: bp.width,
      height: bp.height,
      diffCount: diff ? diff.totalDiffItems : 0,
    };
  }, [c.blueprints, c.customModules, c.activeCustomModuleId, c.enabledDlcs]);

  const handleSelectDesktopTab = useCallback(
    (tab: NavTab) => {
      prefetchDesktopTab(tab);
      startTabTransition(() => {
        c.setGraphStandalone(false);
        c.setActiveTab(tab);
      });
    },
    [c],
  );

  // Desktop Ctrl/Cmd+Z (Undo) & Ctrl/Cmd+Shift+Z / Ctrl/Cmd+Y (Redo) in Workbench
  useEffect(() => {
    if (platformMode !== 'desktop') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (c.activeTab !== 'production' || c.graphStandalone) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (c.canUndoModules) {
          e.preventDefault();
          c.undoModules();
        }
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (c.canRedoModules) {
          e.preventDefault();
          c.redoModules();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [platformMode, c.activeTab, c.graphStandalone, c.canUndoModules, c.canRedoModules, c.undoModules, c.redoModules]);

  // Silently pre-warm remaining desktop chunks on idle right after first paint
  // so switching to any tab feels instantaneous even over remote connections.
  useEffect(() => {
    if (platformMode !== 'desktop') return;
    let cancelled = false;
    const timers: number[] = [];

    const startWarmup = () => {
      if (cancelled) return;
      const queue = DESKTOP_PREFETCH_ORDER.filter((tab) => tab !== c.activeTab);
      queue.forEach((tab, idx) => {
        // Stagger gently in pairs so we never starve first-paint interaction
        const delay = Math.floor(idx / 2) * 140;
        const t = window.setTimeout(() => {
          if (!cancelled) prefetchDesktopTab(tab);
        }, delay);
        timers.push(t);
      });
      const modalTimer = window.setTimeout(() => {
        if (!cancelled) prefetchKey('exportModal', loadExportImportModal);
      }, 450);
      timers.push(modalTimer);
    };

    const ric = (window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    }).requestIdleCallback;
    const cic = (window as unknown as {
      cancelIdleCallback?: (id: number) => void;
    }).cancelIdleCallback;

    let idleId: number | null = null;
    if (typeof ric === 'function') {
      idleId = ric(startWarmup, { timeout: 600 });
    } else {
      timers.push(window.setTimeout(startWarmup, 250));
    }

    return () => {
      cancelled = true;
      if (idleId !== null && typeof cic === 'function') cic(idleId);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [platformMode]);

  if (platformMode === 'mobile') {
    return (
      <>
        <Suspense fallback={<ModuleLoadingFallback fullScreen />}>
          <MobileWorkspace
            activeTab={c.activeTab}
            onSelectTab={(tab) => {
              startTabTransition(() => {
                c.setGraphStandalone(false);
                c.setActiveTab(tab);
              });
            }}
            hostSubtitle={hostSubtitle}
            configOpen={mobileConfigOpen}
            onConfigOpenChange={onMobileConfigOpenChange}
            enabledDlcs={c.enabledDlcs}
            onToggleDlc={c.handleToggleDlc}
            timeUnit={c.timeUnit}
            onChangeTimeUnit={c.setTimeUnit}
            stochasticYieldMode={c.stochasticYieldMode}
            onChangeStochasticYieldMode={c.setStochasticYieldMode}
            themePref={c.themePref}
            onChangeThemePref={c.setThemePref}
            maps={c.syncedMaps}
            activeMapId={c.activeMapId}
            activeMapName={c.activeMapName}
            onSwitchMap={c.handleSwitchMap}
            onCreateMap={c.handleCreateMap}
            onRenameMap={c.handleRenameMap}
            onDeleteMap={c.handleDeleteMap}
            onOpenExportModal={c.openExportModal}
            wikiGraphDataset={c.activeWikiGraph}
            customModules={c.customModules}
            activeCustomModuleId={c.activeCustomModuleId}
            activeCustomModuleName={c.activeCustomModuleName}
            onChangeCustomModules={c.setCustomModules}
            onSelectCustomModule={c.setActiveCustomModuleId}
            canUndoModules={c.canUndoModules}
            canRedoModules={c.canRedoModules}
            onUndoModules={c.undoModules}
            onRedoModules={c.redoModules}
            contentPackVersion={c.contentPackVersion}
            irPackStatus={c.irPackStatus}
            onRetryLoadContentPack={c.retryLoadContentPack}
            onImportModuleToColony={c.handleImportModuleToColony}
            onLinkModuleToColony={c.handleLinkModuleToColony}
            onClearLedger={c.handleClearCurrentLedger}
            onOpenModuleInGraph={(modId) => {
              c.setActiveCustomModuleId(modId);
              startTabTransition(() => {
                c.setGraphStandalone(false);
                c.setActiveTab('wiki_graph');
              });
            }}
            designerSeed={c.designerSeed}
            plannerRanches={c.plannerRanches}
            onChangePlannerRanches={c.setPlannerRanches}
            plannerPlants={c.plannerPlants}
            onChangePlannerPlants={c.setPlannerPlants}
            onMergeDraftToLedger={c.handleMergeDraftToLedger}
            onLoadDraftFromLedger={c.handleLoadDraftFromLedger}
            onPushRanchToCurrentModule={c.handlePushRanchToCurrentModule}
            onCreateModuleFromRanch={c.handleCreateModuleFromRanch}
            duplicants={c.duplicants}
            onChangeDuplicants={c.setDuplicants}
            buildings={c.buildings}
            onChangeBuildings={c.setBuildings}
            ranches={c.ranches}
            onChangeRanches={c.setRanches}
            plants={c.plants}
            onChangePlants={c.setPlants}
            geysers={c.geysers}
            onChangeGeysers={c.setGeysers}
            onDesignModuleFromGeyser={c.handleDesignModuleFromGeyser}
            includedModules={c.includedModules}
            onChangeIncludedModules={c.setIncludedModules}
            stockpiles={c.stockpiles}
            onChangeStockpile={c.handleChangeStockpile}
            includeBuildingsInLoop={c.includeBuildingsInLoop}
            onToggleIncludeBuildings={c.setIncludeBuildingsInLoop}
            includeRanchesInLoop={c.includeRanchesInLoop}
            onToggleIncludeRanches={c.setIncludeRanchesInLoop}
            includePlantsInLoop={c.includePlantsInLoop}
            onToggleIncludePlants={c.setIncludePlantsInLoop}
            includeGeysersInLoop={c.includeGeysersInLoop}
            onToggleIncludeGeysers={c.setIncludeGeysersInLoop}
            balance={c.balance}
            blueprints={c.blueprints}
            activeBlueprintId={c.activeBlueprintId}
            onSelectBlueprint={c.setActiveBlueprintId}
            onAddBlueprint={c.handleAddBlueprint}
            onUpdateBlueprint={c.handleUpdateBlueprint}
            onSyncBlueprintToModule={c.handleSyncBlueprintToModule}
            onOpenWorkbenchModule={(modId) => {
              c.setActiveCustomModuleId(modId);
              startTabTransition(() => {
                c.setGraphStandalone(false);
                c.setActiveTab('production');
              });
            }}
            resolvedTheme={c.resolvedTheme}
            onCopyText={onCopyText}
            onReadClipboard={onReadClipboard}
            hideFileDownload={hideFileDownload}
            cloudSync={cloudSync}
            onOpenCloudConflict={handleOpenCloudConflict}
          />
        </Suspense>

        {showConflictModal && cloudSync?.conflict && (
          <CloudSyncConflictModal
            conflict={cloudSync.conflict}
            busy={cloudSync.status === 'syncing'}
            onChooseRemote={() => cloudSync.onResolveConflict?.('remote')}
            onChooseLocal={() => cloudSync.onResolveConflict?.('local')}
            onDismiss={handleDismissCloudConflict}
          />
        )}

        {c.exportModalOpen && (
          <Suspense fallback={null}>
            <ExportImportModal
              open={c.exportModalOpen}
              initialTab={c.exportModalTab}
              markdownReport={c.markdownReport}
              jsonConfig={c.jsonConfig}
              blueprintShareCode={c.blueprintShareCode}
              onImportJson={c.handleImportJson}
              onClose={c.closeExportModal}
              onCopyText={onCopyText}
              onReadClipboard={onReadClipboard}
              onExportFile={onExportFile}
              exportFileLabel={exportFileLabel}
              hideFileDownload={hideFileDownload}
            />
          </Suspense>
        )}
      </>
    );
  }

  return (
    <div className={`${rootHeightClass} overflow-hidden bg-oni-bg text-oni-text flex flex-col pt-safe-hb`}>
      <TopControlBar
        enabledDlcs={c.enabledDlcs}
        onToggleDlc={c.handleToggleDlc}
        timeUnit={c.timeUnit}
        onChangeTimeUnit={c.setTimeUnit}
        themePref={c.themePref}
        onChangeThemePref={c.setThemePref}
        maps={c.syncedMaps}
        activeMapId={c.activeMapId}
        onSwitchMap={c.handleSwitchMap}
        onCreateMap={c.handleCreateMap}
        onRenameMap={c.handleRenameMap}
        onDeleteMap={c.handleDeleteMap}
        onOpenExportModal={c.openExportModal}
        onToggleMobileNav={() => c.setMobileNavOpen((o) => !o)}
        cloudSync={cloudSync}
        onOpenCloudConflict={handleOpenCloudConflict}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {!c.graphStandalone && (
          <>
            <Sidebar
              activeTab={c.activeTab}
              onSelectTab={handleSelectDesktopTab}
              onPrefetchTab={prefetchDesktopTab}
              netPowerW={c.balance.netPowerW}
              netHeatKdtu={c.balance.netHeatKdtu}
              deficitCount={c.balance.deficitCount}
              enabledDlcCount={c.enabledDlcs.filter((d) => d !== 'industrial_rev').length}
              industrialRevEnabled={c.enabledDlcs.includes('industrial_rev')}
              desktopCollapsed={desktopNavCollapsed}
              mobileOpen={c.mobileNavOpen}
              onCloseMobile={() => c.setMobileNavOpen(false)}
            />
            <div className="relative hidden lg:block w-0 shrink-0 z-30">
              <button
                type="button"
                data-testid="nav-toggle-sidebar"
                onClick={() => setDesktopNavCollapsed((v) => !v)}
                title={desktopNavCollapsed ? '展开左侧导航栏' : '收起左侧导航栏'}
                aria-label={desktopNavCollapsed ? '展开左侧导航栏' : '收起左侧导航栏'}
                className="absolute top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center w-3.5 h-16 rounded-full border border-oni-border bg-oni-surface/95 text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/70 hover:bg-oni-surface shadow-sm transition-colors cursor-pointer"
              >
                {desktopNavCollapsed ? (
                  <ChevronRight className="w-3 h-3 shrink-0" />
                ) : (
                  <ChevronLeft className="w-3 h-3 shrink-0" />
                )}
              </button>
            </div>
          </>
        )}

        <main
          className={`relative flex-1 min-w-0 h-full overflow-x-hidden ${
            c.activeTab === 'blueprint' && !c.graphStandalone
              ? 'overflow-hidden p-2 sm:p-3 flex flex-col'
              : 'overflow-y-auto p-4 sm:p-6 lg:p-7'
          }`}
        >
          {isTabPending && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed top-0 left-0 right-0 z-50 h-0.5 bg-oni-oxygen/85 animate-pulse"
            />
          )}
          <div
            className={
              c.activeTab === 'blueprint' && !c.graphStandalone
                ? 'max-w-[1800px] w-full mx-auto flex-1 min-h-0 flex flex-col'
                : c.graphStandalone
                  ? 'max-w-[1800px] mx-auto'
                  : 'max-w-[1440px] mx-auto'
            }
          >
            {c.enabledDlcs.includes('industrial_rev') &&
              (c.irPackStatus.status === 'loading' || c.irPackStatus.status === 'error') && (
                <div className="mb-3 rounded-lg border border-oni-mod/40 bg-oni-mod/10 px-3.5 py-2 text-xs text-oni-mod flex items-center justify-between gap-3">
                  <span>
                    {c.irPackStatus.status === 'loading'
                      ? '正在按需加载「工业革命」扩展包数据…'
                      : `「工业革命」扩展包加载失败：${c.irPackStatus.error || '网络异常'}`}
                  </span>
                  {c.irPackStatus.status === 'error' && (
                    <button
                      type="button"
                      onClick={() => c.retryLoadContentPack('industrial_rev')}
                      className="px-2.5 py-1 rounded bg-oni-mod text-oni-on-accent font-semibold shrink-0"
                    >
                      重试加载
                    </button>
                  )}
                </div>
              )}
            <Suspense fallback={<ModuleLoadingFallback />}>
              {(c.activeTab === 'wiki_graph' || c.graphStandalone) &&
                (c.activeWikiGraph ? (
                  <WikiGraphModule
                    dataset={c.activeWikiGraph}
                    isExternalDataset={Boolean(c.customExternalGraph)}
                    onLoadExternalDataset={(ds) => c.setCustomExternalGraph(ds)}
                    onResetDataset={() => c.setCustomExternalGraph(null)}
                    enabledDlcs={c.enabledDlcs}
                    timeUnit={c.timeUnit}
                    stochasticYieldMode={c.stochasticYieldMode}
                    onChangeStochasticYieldMode={c.setStochasticYieldMode}
                    analyzedGeysers={c.geysers}
                    customModules={c.customModules}
                    activeCustomModuleId={c.activeCustomModuleId}
                    onChangeCustomModules={c.setCustomModules}
                    onSelectCustomModule={c.setActiveCustomModuleId}
                    onOpenPlannerForModule={(modId) => {
                      c.setActiveCustomModuleId(modId);
                      handleSelectDesktopTab('production');
                    }}
                    standaloneMode={c.graphStandalone}
                    onToggleStandalone={c.handleToggleGraphStandalone}
                    onImportBuildingsToColony={c.handleImportModuleToColony}
                    includedModules={c.includedModules}
                    onLinkModuleToColony={c.handleLinkModuleToColony}
                    onJumpToLedger={() => handleSelectDesktopTab('material_loop')}
                    externalSeed={c.designerSeed}
                    onCopyText={onCopyText}
                    hideFileDownload={hideFileDownload}
                  />
                ) : (
                  <ModuleLoadingFallback />
                ))}

              {c.activeTab === 'production' && !c.graphStandalone && (
                <ProductionPlannerModule
                  enabledDlcs={c.enabledDlcs}
                  timeUnit={c.timeUnit}
                  stochasticYieldMode={c.stochasticYieldMode}
                  onChangeStochasticYieldMode={c.setStochasticYieldMode}
                  analyzedGeysers={c.geysers}
                  customModules={c.customModules}
                  activeCustomModuleId={c.activeCustomModuleId}
                  onChangeCustomModules={c.setCustomModules}
                  onSelectCustomModule={c.setActiveCustomModuleId}
                  canUndoModules={c.canUndoModules}
                  canRedoModules={c.canRedoModules}
                  onUndoModules={c.undoModules}
                  onRedoModules={c.redoModules}
                  contentPackVersion={c.contentPackVersion}
                  onOpenModuleInGraph={(modId) => {
                    c.setActiveCustomModuleId(modId);
                    handleSelectDesktopTab('wiki_graph');
                  }}
                  onOpenModuleInBlueprint={c.handleOpenModuleInBlueprint}
                  linkedBlueprintName={linkedBlueprintSummary?.name || null}
                  linkedBlueprintSummary={linkedBlueprintSummary}
                  includedModules={c.includedModules}
                  onLinkModuleToColony={c.handleLinkModuleToColony}
                  onJumpToLedger={() => handleSelectDesktopTab('material_loop')}
                  onImportModuleToColony={c.handleImportModuleToColony}
                />
              )}

              {c.activeTab === 'blueprint' && !c.graphStandalone && (
                <BlueprintDesignerModule
                  blueprints={c.blueprints}
                  activeBlueprintId={c.activeBlueprintId}
                  onSelectBlueprint={c.setActiveBlueprintId}
                  onUpdateBlueprint={c.handleUpdateBlueprint}
                  onAddBlueprint={c.handleAddBlueprint}
                  onDeleteBlueprint={c.handleDeleteBlueprint}
                  customModules={c.customModules}
                  globalGeysers={c.geysers}
                  enabledDlcs={c.enabledDlcs}
                  stochasticYieldMode={c.stochasticYieldMode}
                  timeUnit={c.timeUnit}
                  resolvedTheme={c.resolvedTheme}
                  onSyncBlueprintToModule={c.handleSyncBlueprintToModule}
                  onOpenWorkbenchModule={(modId) => {
                    c.setActiveCustomModuleId(modId);
                    handleSelectDesktopTab('production');
                  }}
                  onCopyText={onCopyText}
                  onReadClipboard={onReadClipboard}
                  hideFileDownload={hideFileDownload}
                  loadBlueprintPrefs={loadBlueprintPrefs}
                  saveBlueprintPrefs={saveBlueprintPrefs}
                />
              )}

              {c.activeTab === 'geyser_calc' && !c.graphStandalone && (
                <GeyserCalculatorModule
                  enabledDlcs={c.enabledDlcs}
                  timeUnit={c.timeUnit}
                  geysers={c.geysers}
                  onChangeGeysers={c.setGeysers}
                  onDesignModuleFromGeyser={c.handleDesignModuleFromGeyser}
                />
              )}

              {c.activeTab === 'nuclear_calc' && !c.graphStandalone && (
                <NuclearPowerModule enabledDlcs={c.enabledDlcs} timeUnit={c.timeUnit} />
              )}

              {c.activeTab === 'ranching' && !c.graphStandalone && (
                <RanchingModule
                  enabledDlcs={c.enabledDlcs}
                  timeUnit={c.timeUnit}
                  ranches={c.plannerRanches}
                  onChangeRanches={c.setPlannerRanches}
                  plants={c.plannerPlants}
                  onChangePlants={c.setPlannerPlants}
                  activeMapName={c.activeMapName}
                  ledgerRanchCount={c.ranches.length}
                  ledgerPlantCount={c.plants.length}
                  onMergeDraftToLedger={c.handleMergeDraftToLedger}
                  onLoadDraftFromLedger={c.handleLoadDraftFromLedger}
                  onJumpToLedger={() => handleSelectDesktopTab('material_loop')}
                  activeCustomModuleName={c.activeCustomModuleName}
                  onPushRanchToCurrentModule={c.handlePushRanchToCurrentModule}
                  onCreateModuleFromRanch={c.handleCreateModuleFromRanch}
                  onJumpToWorkbench={() => handleSelectDesktopTab('production')}
                />
              )}

              {c.activeTab === 'material_loop' && !c.graphStandalone && (
                <MaterialLoopModule
                  enabledDlcs={c.enabledDlcs}
                  timeUnit={c.timeUnit}
                  stochasticYieldMode={c.stochasticYieldMode}
                  onChangeStochasticYieldMode={c.setStochasticYieldMode}
                  activeMapName={c.activeMapName}
                  duplicants={c.duplicants}
                  onChangeDuplicants={c.setDuplicants}
                  buildings={c.buildings}
                  onChangeBuildings={c.setBuildings}
                  ranches={c.ranches}
                  onChangeRanches={c.setRanches}
                  plants={c.plants}
                  onChangePlants={c.setPlants}
                  geysers={c.geysers}
                  onChangeGeysers={c.setGeysers}
                  customModules={c.customModules}
                  includedModules={c.includedModules}
                  onChangeIncludedModules={c.setIncludedModules}
                  onOpenModuleInWorkbench={(modId) => {
                    c.setActiveCustomModuleId(modId);
                    handleSelectDesktopTab('production');
                  }}
                  stockpiles={c.stockpiles}
                  onChangeStockpile={c.handleChangeStockpile}
                  includeBuildingsInLoop={c.includeBuildingsInLoop}
                  onToggleIncludeBuildings={c.setIncludeBuildingsInLoop}
                  includeRanchesInLoop={c.includeRanchesInLoop}
                  onToggleIncludeRanches={c.setIncludeRanchesInLoop}
                  includePlantsInLoop={c.includePlantsInLoop}
                  onToggleIncludePlants={c.setIncludePlantsInLoop}
                  ranchCount={c.ranches.length}
                  plantCount={c.plants.length}
                  includeGeysersInLoop={c.includeGeysersInLoop}
                  onToggleIncludeGeysers={c.setIncludeGeysersInLoop}
                  geyserCount={c.geysers.reduce((sum, g) => sum + g.count, 0)}
                  balance={c.balance}
                  onClearLedger={c.handleClearCurrentLedger}
                  onNavigateTab={handleSelectDesktopTab}
                />
              )}

              {c.activeTab === 'reference' && !c.graphStandalone && (
                <MaterialReferenceModule enabledDlcs={c.enabledDlcs} />
              )}
            </Suspense>
          </div>
        </main>
      </div>

      {showConflictModal && cloudSync?.conflict && (
        <CloudSyncConflictModal
          conflict={cloudSync.conflict}
          busy={cloudSync.status === 'syncing'}
          onChooseRemote={() => cloudSync.onResolveConflict?.('remote')}
          onChooseLocal={() => cloudSync.onResolveConflict?.('local')}
          onDismiss={handleDismissCloudConflict}
        />
      )}

      {c.exportModalOpen && (
        <Suspense fallback={null}>
          <ExportImportModal
            open={c.exportModalOpen}
            initialTab={c.exportModalTab}
            markdownReport={c.markdownReport}
            jsonConfig={c.jsonConfig}
            blueprintShareCode={c.blueprintShareCode}
            onImportJson={c.handleImportJson}
            onClose={c.closeExportModal}
            onCopyText={onCopyText}
            onReadClipboard={onReadClipboard}
            onExportFile={onExportFile}
            exportFileLabel={exportFileLabel}
            hideFileDownload={hideFileDownload}
          />
        </Suspense>
      )}
    </div>
  );
};
