import React, { Suspense, lazy, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  BookOpen,
  Bug,
  Check,
  Clock,
  Cloud,
  CloudOff,
  CloudUpload,
  Cog,
  Download,
  Factory,
  Flame,
  GitFork,
  Globe2,
  Monitor,
  Moon,
  Pencil,
  PencilRuler,
  Plus,
  RefreshCw,
  Repeat,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { type CloudSyncUiState, formatSyncClockTime } from '../../shell/cloudSync';
import type { BlueprintDocument } from '../../types/blueprint';
import type { ContentPackState } from '../../data/contentPackRegistry';
import { DLC_LIST } from '../../data/dlcs';
import type {
  BuildingEntry,
  ColonyMapProfile,
  ColonyModuleLink,
  DlcId,
  DuplicantConfig,
  GeyserInstance,
  NavTab,
  PlantEntry,
  RanchEntry,
  ResolvedTheme,
  StochasticYieldMode,
  ThemePreference,
  TimeUnit,
  UserCustomModule,
  WikiGraphDataset,
} from '../../types/oni';
import type { ColonyBalanceResult } from '../../utils/calculations';
import type { LinkModuleToColonyResult } from '../../utils/ledgerSanitizer';
import { useDisplayPrefs } from '../../utils/uiPrefs';
const loadMobileColonyLedgerView = () =>
  import('./MobileColonyLedgerView').then((m) => ({ default: m.MobileColonyLedgerView }));
const loadMobileGeyserView = () =>
  import('./MobileGeyserView').then((m) => ({ default: m.MobileGeyserView }));
const loadMobileNuclearView = () =>
  import('./MobileNuclearView').then((m) => ({ default: m.MobileNuclearView }));
const loadMobileProductionView = () =>
  import('./MobileProductionView').then((m) => ({ default: m.MobileProductionView }));
const loadMobileRanchingView = () =>
  import('./MobileRanchingView').then((m) => ({ default: m.MobileRanchingView }));
const loadMobileReferenceView = () =>
  import('./MobileReferenceView').then((m) => ({ default: m.MobileReferenceView }));
const loadMobileWikiGraphView = () =>
  import('./MobileWikiGraphView').then((m) => ({ default: m.MobileWikiGraphView }));
const loadMobileBlueprintView = () =>
  import('./MobileBlueprintView').then((m) => ({ default: m.MobileBlueprintView }));

const MOBILE_VIEW_LOADERS: Record<NavTab, () => Promise<unknown>> = {
  wiki_graph: loadMobileWikiGraphView,
  production: loadMobileProductionView,
  blueprint: loadMobileBlueprintView,
  ranching: loadMobileRanchingView,
  material_loop: loadMobileColonyLedgerView,
  geyser_calc: loadMobileGeyserView,
  nuclear_calc: loadMobileNuclearView,
  reference: loadMobileReferenceView,
};

const prefetchedMobileTabs = new Set<NavTab>();

function prefetchMobileTab(tab: NavTab): void {
  if (prefetchedMobileTabs.has(tab)) return;
  prefetchedMobileTabs.add(tab);
  MOBILE_VIEW_LOADERS[tab]().catch(() => {
    prefetchedMobileTabs.delete(tab);
  });
}

const MobileColonyLedgerView = lazy(loadMobileColonyLedgerView);
const MobileGeyserView = lazy(loadMobileGeyserView);
const MobileNuclearView = lazy(loadMobileNuclearView);
const MobileProductionView = lazy(loadMobileProductionView);
const MobileRanchingView = lazy(loadMobileRanchingView);
const MobileReferenceView = lazy(loadMobileReferenceView);
const MobileWikiGraphView = lazy(loadMobileWikiGraphView);
const MobileBlueprintView = lazy(loadMobileBlueprintView);

const MobileTabFallback: React.FC = () => (
  <div className="flex items-center justify-center min-h-[240px] text-xs text-oni-text-muted">
    <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-oni-border bg-oni-surface/80">
      <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-oni-oxygen/30 border-t-oni-oxygen animate-spin" />
      <span>正在加载模块…</span>
    </div>
  </div>
);

export interface MobileWorkspaceProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  hostSubtitle?: string;
  /** Optional controlled state for the slide-up config drawer (e.g. Android back-button handling) */
  configOpen?: boolean;
  onConfigOpenChange?: (open: boolean) => void;

  // Global config
  enabledDlcs: DlcId[];
  onToggleDlc: (dlc: DlcId) => void;
  timeUnit: TimeUnit;
  onChangeTimeUnit: (unit: TimeUnit) => void;
  stochasticYieldMode?: StochasticYieldMode;
  onChangeStochasticYieldMode?: (mode: StochasticYieldMode) => void;
  themePref: ThemePreference;
  onChangeThemePref: (pref: ThemePreference) => void;
  maps: ColonyMapProfile[];
  activeMapId: string;
  activeMapName: string;
  onSwitchMap: (mapId: string) => void;
  onCreateMap: (name: string) => void;
  onRenameMap: (mapId: string, newName: string) => void;
  onDeleteMap: (mapId: string) => void;
  onOpenExportModal: (tab: 'markdown' | 'json') => void;

  // Graph & Modules
  wikiGraphDataset: WikiGraphDataset | null;
  customModules: UserCustomModule[];
  activeCustomModuleId: string;
  activeCustomModuleName: string;
  onChangeCustomModules: (next: UserCustomModule[]) => void;
  onSelectCustomModule: (id: string) => void;
  canUndoModules?: boolean;
  canRedoModules?: boolean;
  onUndoModules?: () => void;
  onRedoModules?: () => void;
  contentPackVersion?: number;
  irPackStatus?: ContentPackState;
  onRetryLoadContentPack?: (packId: string) => void;
  onImportModuleToColony: (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => void;
  onLinkModuleToColony?: (
    moduleId: string,
    requiredDlcs: DlcId[],
  ) => LinkModuleToColonyResult | null;
  onClearLedger?: () => void;
  onOpenModuleInGraph?: (moduleId: string) => void;
  designerSeed?: { nodeId: string; amount: number; direction: 'upstream' | 'downstream'; nonce: number } | null;

  // Ranching draft
  plannerRanches: RanchEntry[];
  onChangePlannerRanches: (next: RanchEntry[]) => void;
  plannerPlants: PlantEntry[];
  onChangePlannerPlants: (next: PlantEntry[]) => void;
  onMergeDraftToLedger: (
    draftRanches: RanchEntry[],
    draftPlants: PlantEntry[],
  ) => {
    ranchesAdded: number;
    ranchesUpdated: number;
    plantsAdded: number;
    plantsUpdated: number;
  };
  onLoadDraftFromLedger: () => { ranchCount: number; plantCount: number };
  onPushRanchToCurrentModule: (ranches: RanchEntry[], plants: PlantEntry[]) => string | null;
  onCreateModuleFromRanch?: (ranches: RanchEntry[], plants: PlantEntry[]) => string | null;

  // Colony ledger & geysers
  duplicants: DuplicantConfig;
  onChangeDuplicants: (next: DuplicantConfig) => void;
  buildings: BuildingEntry[];
  onChangeBuildings: React.Dispatch<React.SetStateAction<BuildingEntry[]>>;
  ranches: RanchEntry[];
  onChangeRanches: React.Dispatch<React.SetStateAction<RanchEntry[]>>;
  plants: PlantEntry[];
  onChangePlants: React.Dispatch<React.SetStateAction<PlantEntry[]>>;
  geysers: GeyserInstance[];
  onChangeGeysers: React.Dispatch<React.SetStateAction<GeyserInstance[]>>;
  onDesignModuleFromGeyser: (geyserId: string, count: number) => void;
  includedModules: ColonyModuleLink[];
  onChangeIncludedModules: React.Dispatch<React.SetStateAction<ColonyModuleLink[]>>;
  stockpiles: Record<string, number>;
  onChangeStockpile: (materialId: string, tons: number) => void;
  includeBuildingsInLoop: boolean;
  onToggleIncludeBuildings: (val: boolean) => void;
  includeRanchesInLoop: boolean;
  onToggleIncludeRanches: (val: boolean) => void;
  includePlantsInLoop: boolean;
  onToggleIncludePlants: (val: boolean) => void;
  includeGeysersInLoop: boolean;
  onToggleIncludeGeysers: (val: boolean) => void;
  balance: ColonyBalanceResult;
  // Blueprint viewer
  blueprints?: BlueprintDocument[];
  activeBlueprintId?: string;
  onSelectBlueprint?: (id: string) => void;
  onAddBlueprint?: (bp: BlueprintDocument) => void;
  onUpdateBlueprint?: (bp: BlueprintDocument) => void;
  onSyncBlueprintToModule?: (
    doc: BlueprintDocument,
    targetModuleId: string | null,
    options?: { openWorkbench?: boolean },
  ) => void;
  onOpenWorkbenchModule?: (moduleId: string) => void;
  resolvedTheme?: ResolvedTheme;
  onCopyText?: (text: string) => Promise<boolean>;
  onReadClipboard?: () => Promise<string | null>;
  hideFileDownload?: boolean;
  cloudSync?: CloudSyncUiState;
  onOpenCloudConflict?: () => void;
}

const TAB_TITLE: Record<NavTab, string> = {
  wiki_graph: '关系导图',
  production: '模块工作台',
  blueprint: '蓝图预览',
  ranching: '动植物养殖',
  nuclear_calc: '核电设计',
  material_loop: '基地总账',
  geyser_calc: '间歇泉计算',
  reference: '数据与自检',
};

const PRIMARY_TABS: Array<{
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'wiki_graph', label: '导图', icon: GitFork },
  { id: 'production', label: '工作台', icon: Factory },
  { id: 'ranching', label: '养殖', icon: Bug },
  { id: 'material_loop', label: '总账', icon: Repeat },
];

const QUICK_ASTEROID_NAMES = ['类地主星', '沼泽副星', '油质星', '寒霜星', '水生星'];

export const MobileWorkspace: React.FC<MobileWorkspaceProps> = ({
  activeTab,
  onSelectTab,
  hostSubtitle = '移动端专属工作台',
  configOpen: controlledConfigOpen,
  onConfigOpenChange,
  enabledDlcs,
  onToggleDlc,
  timeUnit,
  onChangeTimeUnit,
  stochasticYieldMode = 'expected',
  onChangeStochasticYieldMode,
  themePref,
  onChangeThemePref,
  maps,
  activeMapId,
  activeMapName,
  onSwitchMap,
  onCreateMap,
  onRenameMap,
  onDeleteMap,
  onOpenExportModal,
  wikiGraphDataset,
  customModules,
  activeCustomModuleId,
  activeCustomModuleName,
  onChangeCustomModules,
  onSelectCustomModule,
  canUndoModules = false,
  canRedoModules = false,
  onUndoModules,
  onRedoModules,
  contentPackVersion = 0,
  irPackStatus,
  onRetryLoadContentPack,
  onImportModuleToColony,
  onLinkModuleToColony,
  onClearLedger,
  onOpenModuleInGraph,
  designerSeed,
  plannerRanches,
  onChangePlannerRanches,
  plannerPlants,
  onChangePlannerPlants,
  onMergeDraftToLedger,
  onLoadDraftFromLedger,
  onPushRanchToCurrentModule,
  onCreateModuleFromRanch,
  duplicants,
  onChangeDuplicants,
  buildings,
  onChangeBuildings,
  ranches,
  onChangeRanches,
  plants,
  onChangePlants,
  geysers,
  onChangeGeysers,
  onDesignModuleFromGeyser,
  includedModules,
  onChangeIncludedModules,
  stockpiles,
  onChangeStockpile,
  includeBuildingsInLoop,
  onToggleIncludeBuildings,
  includeRanchesInLoop,
  onToggleIncludeRanches,
  includePlantsInLoop,
  onToggleIncludePlants,
  includeGeysersInLoop,
  onToggleIncludeGeysers,
  balance,
  blueprints = [],
  activeBlueprintId = '',
  onSelectBlueprint,
  onAddBlueprint,
  onUpdateBlueprint,
  onSyncBlueprintToModule,
  onOpenWorkbenchModule,
  resolvedTheme = 'dark',
  onCopyText,
  onReadClipboard,
  hideFileDownload = false,
  cloudSync,
  onOpenCloudConflict,
}) => {
  const [internalConfigOpen, setInternalConfigOpen] = useState(false);
  const configOpen = controlledConfigOpen ?? internalConfigOpen;
  const setConfigOpen = (next: boolean) => {
    setInternalConfigOpen(next);
    onConfigOpenChange?.(next);
  };
  const [newMapName, setNewMapName] = useState('');
  const [editingMapId, setEditingMapId] = useState<string | null>(null);
  const [editingMapName, setEditingMapName] = useState('');
  const prefs = useDisplayPrefs();

  // On mobile, avoid eagerly fetching all remaining chunks over cellular networks;
  // tabs are prefetched on touch/pointer intent in the bottom bar instead.

  const isSecondaryActive =
    activeTab === 'blueprint' ||
    activeTab === 'nuclear_calc' ||
    activeTab === 'geyser_calc' ||
    activeTab === 'reference';
  const officialDlcs = DLC_LIST.filter((d) => !d.isMod);
  const modPacks = DLC_LIST.filter((d) => d.isMod);

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-oni-bg text-oni-text flex flex-col">
      {/* Compact Mobile Header */}
      <header className="shrink-0 z-20 border-b border-oni-border bg-oni-bg/95 backdrop-blur-sm pt-safe-hb">
        <div className="flex items-center justify-between gap-2 px-3.5 h-12">
          <div className="min-w-0 flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-oni-text-strong truncate">
              {TAB_TITLE[activeTab]}
            </span>
            <span className="text-xs text-oni-text-subtle truncate">
              {activeMapName} · {timeUnit === 'kg_per_cycle' ? 'kg/周期' : 'g/秒'}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {cloudSync && cloudSync.status !== 'disabled' && (
              <button
                type="button"
                disabled={cloudSync.status === 'syncing'}
                onClick={() => {
                  if (cloudSync.status === 'conflict' && onOpenCloudConflict) {
                    onOpenCloudConflict();
                  } else if (
                    cloudSync.status === 'unauthenticated' ||
                    cloudSync.status === 'unsupported'
                  ) {
                    setConfigOpen(true);
                  } else {
                    cloudSync.onSyncNow();
                  }
                }}
                aria-label="黑盒账号云同步"
                className={`relative inline-flex items-center justify-center w-10 h-10 rounded-lg active:bg-oni-surface-hover disabled:opacity-70 ${
                  cloudSync.status === 'conflict'
                    ? 'text-amber-400'
                    : cloudSync.status === 'synced'
                      ? 'text-oni-bio'
                      : cloudSync.status === 'pending' || cloudSync.status === 'error'
                        ? 'text-oni-oxygen'
                        : 'text-oni-text-muted'
                }`}
              >
                {cloudSync.status === 'syncing' ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : cloudSync.status === 'conflict' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : cloudSync.status === 'synced' ? (
                  <Cloud className="w-5 h-5" />
                ) : cloudSync.status === 'pending' || cloudSync.status === 'error' ? (
                  <CloudUpload className="w-5 h-5" />
                ) : (
                  <CloudOff className="w-5 h-5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenExportModal('markdown')}
              aria-label="导出与导入"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-oni-text-muted active:bg-oni-surface-hover active:text-oni-oxygen"
            >
              <Download className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              aria-label="打开全局配置"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-oni-text-muted active:bg-oni-surface-hover active:text-oni-oxygen"
            >
              <SlidersHorizontal className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Mobile Workspace Body (Guaranteed Zero Horizontal Overflow) */}
      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-y-contain px-3 pt-3 pb-4">
        {enabledDlcs.includes('industrial_rev') &&
          irPackStatus &&
          (irPackStatus.status === 'loading' || irPackStatus.status === 'error') && (
            <div className="mb-3 rounded-xl border border-oni-mod/40 bg-oni-mod/10 px-3 py-2 text-xs text-oni-mod flex items-center justify-between gap-2">
              <span className="leading-snug">
                {irPackStatus.status === 'loading'
                  ? '正在加载「工业革命」扩展包…'
                  : `「工业革命」加载失败：${irPackStatus.error || '网络异常'}`}
              </span>
              {irPackStatus.status === 'error' && onRetryLoadContentPack && (
                <button
                  type="button"
                  onClick={() => onRetryLoadContentPack('industrial_rev')}
                  className="px-2.5 py-1 rounded-lg bg-oni-mod text-oni-on-accent font-semibold shrink-0"
                >
                  重试
                </button>
              )}
            </div>
          )}
        <Suspense fallback={<MobileTabFallback />}>
        {activeTab === 'wiki_graph' &&
          (wikiGraphDataset ? (
            <MobileWikiGraphView
              dataset={wikiGraphDataset}
              enabledDlcs={enabledDlcs}
              timeUnit={timeUnit}
              stochasticYieldMode={stochasticYieldMode}
              onChangeStochasticYieldMode={onChangeStochasticYieldMode}
              analyzedGeysers={geysers}
              customModules={customModules}
              activeCustomModuleId={activeCustomModuleId}
              onChangeCustomModules={onChangeCustomModules}
              onSelectCustomModule={onSelectCustomModule}
              onOpenPlannerForModule={(modId) => {
                onSelectCustomModule(modId);
                onSelectTab('production');
              }}
              externalSeed={
                designerSeed
                  ? {
                      nodeId: designerSeed.nodeId,
                      count: designerSeed.amount,
                      nonce: designerSeed.nonce,
                    }
                  : null
              }
            />
          ) : (
            <MobileTabFallback />
          ))}

        {activeTab === 'production' && (
          <MobileProductionView
            enabledDlcs={enabledDlcs}
            timeUnit={timeUnit}
            stochasticYieldMode={stochasticYieldMode}
            onChangeStochasticYieldMode={onChangeStochasticYieldMode}
            analyzedGeysers={geysers}
            customModules={customModules}
            activeCustomModuleId={activeCustomModuleId}
            onChangeCustomModules={onChangeCustomModules}
            onSelectCustomModule={onSelectCustomModule}
            canUndoModules={canUndoModules}
            canRedoModules={canRedoModules}
            onUndoModules={onUndoModules}
            onRedoModules={onRedoModules}
            contentPackVersion={contentPackVersion}
            onImportModuleToColony={onImportModuleToColony}
            includedModules={includedModules}
            onLinkModuleToColony={onLinkModuleToColony}
            onJumpToLedger={() => onSelectTab('material_loop')}
            onOpenModuleInGraph={
              onOpenModuleInGraph ||
              ((modId) => {
                onSelectCustomModule(modId);
                onSelectTab('wiki_graph');
              })
            }
            linkedBlueprint={(() => {
              const bp = blueprints.find((b) => b.linkedModuleId === activeCustomModuleId);
              return bp ? { id: bp.id, name: bp.name, width: bp.width, height: bp.height } : null;
            })()}
            onOpenBlueprint={(bpId) => {
              onSelectBlueprint?.(bpId);
              onSelectTab('blueprint');
            }}
          />
        )}

        {activeTab === 'blueprint' && (
          <MobileBlueprintView
            blueprints={blueprints}
            activeBlueprintId={activeBlueprintId}
            onSelectBlueprint={(id) => onSelectBlueprint?.(id)}
            onAddBlueprint={(bp) => onAddBlueprint?.(bp)}
            onUpdateBlueprint={(bp) => onUpdateBlueprint?.(bp)}
            onSyncBlueprintToModule={onSyncBlueprintToModule}
            onOpenWorkbenchModule={
              onOpenWorkbenchModule ||
              ((modId) => {
                onSelectCustomModule(modId);
                onSelectTab('production');
              })
            }
            timeUnit={timeUnit}
            customModules={customModules}
            globalGeysers={geysers}
            enabledDlcs={enabledDlcs}
            stochasticYieldMode={stochasticYieldMode}
            resolvedTheme={resolvedTheme}
            onCopyText={onCopyText}
            onReadClipboard={onReadClipboard}
            hideFileDownload={hideFileDownload}
          />
        )}

        {activeTab === 'ranching' && (
          <MobileRanchingView
            enabledDlcs={enabledDlcs}
            timeUnit={timeUnit}
            ranches={plannerRanches}
            onChangeRanches={onChangePlannerRanches}
            plants={plannerPlants}
            onChangePlants={onChangePlannerPlants}
            activeMapName={activeMapName}
            ledgerRanchCount={ranches.length}
            ledgerPlantCount={plants.length}
            onMergeDraftToLedger={onMergeDraftToLedger}
            onLoadDraftFromLedger={onLoadDraftFromLedger}
            onJumpToLedger={() => onSelectTab('material_loop')}
            activeCustomModuleName={activeCustomModuleName}
            onPushRanchToCurrentModule={onPushRanchToCurrentModule}
            onCreateModuleFromRanch={onCreateModuleFromRanch}
            onJumpToWorkbench={() => onSelectTab('production')}
          />
        )}

        {activeTab === 'geyser_calc' && (
          <MobileGeyserView
            enabledDlcs={enabledDlcs}
            timeUnit={timeUnit}
            geysers={geysers}
            onChangeGeysers={onChangeGeysers}
            onDesignModuleFromGeyser={onDesignModuleFromGeyser}
          />
        )}

        {activeTab === 'nuclear_calc' && (
          <MobileNuclearView enabledDlcs={enabledDlcs} timeUnit={timeUnit} />
        )}

        {activeTab === 'material_loop' && (
          <MobileColonyLedgerView
            enabledDlcs={enabledDlcs}
            timeUnit={timeUnit}
            stochasticYieldMode={stochasticYieldMode}
            onChangeStochasticYieldMode={onChangeStochasticYieldMode}
            activeMapName={activeMapName}
            duplicants={duplicants}
            onChangeDuplicants={onChangeDuplicants}
            buildings={buildings}
            onChangeBuildings={onChangeBuildings}
            ranches={ranches}
            onChangeRanches={onChangeRanches}
            plants={plants}
            onChangePlants={onChangePlants}
            geysers={geysers}
            onChangeGeysers={onChangeGeysers}
            customModules={customModules}
            includedModules={includedModules}
            onChangeIncludedModules={onChangeIncludedModules}
            onOpenModuleInWorkbench={(modId) => {
              onSelectCustomModule(modId);
              onSelectTab('production');
            }}
            stockpiles={stockpiles}
            onChangeStockpile={onChangeStockpile}
            includeBuildingsInLoop={includeBuildingsInLoop}
            onToggleIncludeBuildings={onToggleIncludeBuildings}
            includeRanchesInLoop={includeRanchesInLoop}
            onToggleIncludeRanches={onToggleIncludeRanches}
            includePlantsInLoop={includePlantsInLoop}
            onToggleIncludePlants={onToggleIncludePlants}
            includeGeysersInLoop={includeGeysersInLoop}
            onToggleIncludeGeysers={onToggleIncludeGeysers}
            balance={balance}
            onNavigateTab={onSelectTab}
            onClearLedger={onClearLedger}
          />
        )}

        {activeTab === 'reference' && <MobileReferenceView enabledDlcs={enabledDlcs} />}
        </Suspense>
      </main>

      {/* Non-Overlapping Flex Footer 5-Tab Navigation Bar */}
      <nav
        aria-label="主导航栏"
        className="shrink-0 z-30 border-t border-oni-border bg-oni-bg/95 backdrop-blur-md pb-safe-hb"
      >
        <div className="grid grid-cols-5 h-[56px]">
          {PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const active = !configOpen && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onTouchStart={() => prefetchMobileTab(item.id)}
                onPointerEnter={() => prefetchMobileTab(item.id)}
                onClick={() => {
                  prefetchMobileTab(item.id);
                  setConfigOpen(false);
                  onSelectTab(item.id);
                }}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
                  active
                    ? 'text-oni-oxygen font-semibold'
                    : 'text-oni-text-muted active:text-oni-text-strong'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                  {item.id === 'material_loop' && balance.deficitCount > 0 && (
                    <span
                      className="absolute -top-1.5 -right-3 text-xs font-mono tabular-nums font-bold text-oni-heat leading-none"
                      aria-label={`${balance.deficitCount} 项赤字`}
                    >
                      {balance.deficitCount > 9 ? '9+' : balance.deficitCount}
                    </span>
                  )}
                </span>
                <span className="text-xs leading-none">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
              configOpen || isSecondaryActive
                ? 'text-oni-oxygen font-semibold'
                : 'text-oni-text-muted active:text-oni-text-strong'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
            <span className="text-xs leading-none">
              {activeTab === 'blueprint'
                ? '蓝图'
                : activeTab === 'nuclear_calc'
                  ? '核电'
                  : activeTab === 'geyser_calc'
                    ? '喷泉'
                    : activeTab === 'reference'
                      ? '速查'
                      : '更多'}
            </span>
          </button>
        </div>
      </nav>

      {/* Slide-Up Global Config & Secondary Modules Sheet */}
      {configOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-[2px]"
          onClick={() => setConfigOpen(false)}
        >
          <div
            className="w-full max-h-[86dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface shadow-2xl flex flex-col overflow-hidden pb-safe-hb"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 pt-2 pb-2.5 px-4 border-b border-oni-border">
              <div className="w-10 h-1 rounded-full bg-oni-border-strong mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-oni-text-strong">更多模块与全局配置</h2>
                  <p className="text-xs text-oni-text-subtle mt-0.5">{hostSubtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  aria-label="关闭配置面板"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-oni-text-muted active:bg-oni-surface-hover"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {/* Cloud Sync Card (Heybox MiniApp cross-device sync) */}
              {cloudSync && cloudSync.status !== 'disabled' && (
                <section className="rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {cloudSync.status === 'syncing' ? (
                        <RefreshCw className="w-4 h-4 text-oni-oxygen animate-spin shrink-0" />
                      ) : cloudSync.status === 'conflict' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : cloudSync.status === 'synced' ? (
                        <Cloud className="w-4 h-4 text-oni-bio shrink-0" />
                      ) : cloudSync.status === 'pending' || cloudSync.status === 'error' ? (
                        <CloudUpload className="w-4 h-4 text-oni-oxygen shrink-0" />
                      ) : (
                        <CloudOff className="w-4 h-4 text-oni-text-muted shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-oni-text-strong truncate">
                          黑盒账号跨端云同步
                        </div>
                        <div className="text-[11px] text-oni-text-subtle truncate">
                          {cloudSync.status === 'syncing'
                            ? '正在与小黑盒云端同步…'
                            : cloudSync.status === 'conflict'
                              ? '手机端与 PC 端存在不同改动，请选择保留版本'
                              : cloudSync.status === 'synced'
                                ? `已同步${
                                    formatSyncClockTime(cloudSync.lastSyncedAt)
                                      ? `（${formatSyncClockTime(cloudSync.lastSyncedAt)}）`
                                      : ''
                                  } · 手机端与 PC 端共享`
                                : cloudSync.errorMessage ||
                                  (cloudSync.status === 'unauthenticated'
                                    ? '登录小黑盒账号后自动跨端同步'
                                    : cloudSync.status === 'unsupported'
                                      ? '当前客户端暂不支持云存储，已保存在本机'
                                      : '本机有待同步改动，稍后自动上传')}
                        </div>
                      </div>
                    </div>

                    {cloudSync.status === 'conflict' && onOpenCloudConflict ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfigOpen(false);
                          onOpenCloudConflict();
                        }}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500 text-xs font-semibold text-slate-950"
                      >
                        处理冲突
                      </button>
                    ) : cloudSync.status !== 'unauthenticated' &&
                      cloudSync.status !== 'unsupported' ? (
                      <button
                        type="button"
                        disabled={cloudSync.status === 'syncing'}
                        onClick={() => cloudSync.onSyncNow()}
                        className="shrink-0 px-3 py-1.5 rounded-lg border border-oni-oxygen/50 bg-oni-oxygen/10 text-xs font-semibold text-oni-oxygen disabled:opacity-50"
                      >
                        {cloudSync.status === 'syncing' ? '同步中' : '立即同步'}
                      </button>
                    ) : null}
                  </div>
                </section>
              )}

              {/* Secondary Modules */}
              <section className="space-y-2.5">
                <div className="text-sm font-semibold text-oni-text-muted">扩展工具模块</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onTouchStart={() => prefetchMobileTab('blueprint')}
                    onPointerEnter={() => prefetchMobileTab('blueprint')}
                    onClick={() => {
                      prefetchMobileTab('blueprint');
                      onSelectTab('blueprint');
                      setConfigOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-3 rounded-xl border text-left min-h-[56px] ${
                      activeTab === 'blueprint'
                        ? 'border-oni-oxygen bg-oni-oxygen/10 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg text-oni-text-strong'
                    }`}
                  >
                    <PencilRuler className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">蓝图预览</div>
                      <div className="text-xs text-oni-text-subtle truncate">7图层 · 房间养殖</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onTouchStart={() => prefetchMobileTab('nuclear_calc')}
                    onPointerEnter={() => prefetchMobileTab('nuclear_calc')}
                    onClick={() => {
                      prefetchMobileTab('nuclear_calc');
                      onSelectTab('nuclear_calc');
                      setConfigOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-3 rounded-xl border text-left min-h-[56px] ${
                      activeTab === 'nuclear_calc'
                        ? 'border-oni-oxygen bg-oni-oxygen/10 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg text-oni-text-strong'
                    }`}
                  >
                    <Atom className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">核电设计</div>
                      <div className="text-xs text-oni-text-subtle truncate">反应堆与燃料循环</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onTouchStart={() => prefetchMobileTab('geyser_calc')}
                    onPointerEnter={() => prefetchMobileTab('geyser_calc')}
                    onClick={() => {
                      prefetchMobileTab('geyser_calc');
                      onSelectTab('geyser_calc');
                      setConfigOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-3 rounded-xl border text-left min-h-[56px] ${
                      activeTab === 'geyser_calc'
                        ? 'border-oni-oxygen bg-oni-oxygen/10 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg text-oni-text-strong'
                    }`}
                  >
                    <Flame className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">间歇泉计算</div>
                      <div className="text-xs text-oni-text-subtle truncate">火山均产与调谐</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onTouchStart={() => prefetchMobileTab('reference')}
                    onPointerEnter={() => prefetchMobileTab('reference')}
                    onClick={() => {
                      prefetchMobileTab('reference');
                      onSelectTab('reference');
                      setConfigOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-3 rounded-xl border text-left min-h-[56px] ${
                      activeTab === 'reference'
                        ? 'border-oni-oxygen bg-oni-oxygen/10 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg text-oni-text-strong'
                    }`}
                  >
                    <BookOpen className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">参数速查库</div>
                      <div className="text-xs text-oni-text-subtle truncate">卡片速查与自检</div>
                    </div>
                  </button>
                </div>
              </section>

              {/* Export / Import */}
              <section className="space-y-2">
                <div className="text-xs font-semibold text-oni-text-muted">报告与配置迁移</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfigOpen(false);
                      onOpenExportModal('markdown');
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl bg-oni-oxygen text-xs font-semibold text-oni-on-accent"
                  >
                    <Download className="w-4 h-4" />
                    导出配比报告
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfigOpen(false);
                      onOpenExportModal('json');
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong"
                  >
                    导入 / 导出 JSON
                  </button>
                </div>
              </section>

              {/* Unit, Theme, Density */}
              <section className="space-y-3">
                <div className="text-xs font-semibold text-oni-text-muted">显示与计量单位</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeTimeUnit('kg_per_cycle')}
                    className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border text-xs font-mono ${
                      timeUnit === 'kg_per_cycle'
                        ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-body'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    kg / 周期
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTimeUnit('g_per_sec')}
                    className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border text-xs font-mono ${
                      timeUnit === 'g_per_sec'
                        ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-body'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    g / 秒
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'system', label: '跟随系统', icon: Monitor },
                      { id: 'light', label: '浅色图纸', icon: Sun },
                      { id: 'dark', label: '深色控制', icon: Moon },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = themePref === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onChangeThemePref(item.id)}
                        className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border text-xs ${
                          active
                            ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                            : 'border-oni-border bg-oni-bg text-oni-text-body'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-oni-text-muted">界面信息密度</span>
                    <span className="font-mono text-oni-oxygen tabular-nums">
                      {prefs.enabledExtraCount === 0
                        ? '精简聚焦'
                        : prefs.enabledExtraCount === prefs.totalExtraCount
                          ? '全量明细'
                          : `已开启 ${prefs.enabledExtraCount}/${prefs.totalExtraCount}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => prefs.applyPreset('focused')}
                      className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border text-xs ${
                        prefs.enabledExtraCount === 0
                          ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                          : 'border-oni-border bg-oni-bg text-oni-text-body'
                      }`}
                    >
                      精简视图（推荐）
                    </button>
                    <button
                      type="button"
                      onClick={() => prefs.applyPreset('detailed')}
                      className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border text-xs ${
                        prefs.enabledExtraCount === prefs.totalExtraCount
                          ? 'border-oni-bio bg-oni-bio/15 text-oni-bio font-semibold'
                          : 'border-oni-border bg-oni-bg text-oni-text-body'
                      }`}
                    >
                      全量参数明细
                    </button>
                  </div>

                  {/* Granular 5 Display Switches (100% Parity with Desktop TopControlBar) */}
                  <div className="rounded-xl border border-oni-border bg-oni-bg divide-y divide-oni-border/70">
                    {[
                      {
                        label: '环境温压与生态说明',
                        desc: '动植物温压介质、间歇泉休眠储量与调谐耗材',
                        checked: prefs.showEnvSpecs,
                        onToggle: () => prefs.setShowEnvSpecs((v) => !v),
                      },
                      {
                        label: '功率波动、热量与高级规则',
                        desc: '展开设备峰谷/产物温度、孵化加速、加工选项与实测参数',
                        checked: prefs.showMachineDetails,
                        onToggle: () => prefs.setShowMachineDetails((v) => !v),
                      },
                      {
                        label: '配套传输机器预估',
                        desc: '模块内气泵、液泵、清扫器数量与运行效率估算',
                        checked: !prefs.hideTransportEstimator,
                        onToggle: () => prefs.setHideTransportEstimator((v) => !v),
                      },
                      {
                        label: '食物后续加工配方',
                        desc: '肉/蛋自动换算烤肉串、煎蛋卷与配料缺口',
                        checked: !prefs.hideFoodProcessing,
                        onToggle: () => prefs.setHideFoodProcessing((v) => !v),
                      },
                      {
                        label: '全链路明细表与建造清单 BOM',
                        desc: '在模块工作台展开完整物料表与建材总量',
                        checked: prefs.showFullIoAndBom,
                        onToggle: () => prefs.setShowFullIoAndBom((v) => !v),
                      },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.onToggle}
                        className="w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left active:bg-oni-surface-hover"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-oni-text-strong">
                            {item.label}
                          </div>
                          <div className="text-xs text-oni-text-subtle leading-snug mt-0.5">
                            {item.desc}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-md border shrink-0 transition-colors ${
                            item.checked
                              ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent'
                              : 'border-oni-border-strong bg-oni-surface text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Multi-Map Switcher */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-oni-text-muted flex items-center gap-1.5">
                    <Globe2 className="w-3.5 h-3.5 text-oni-oxygen" />
                    多地图 / 星球总账
                  </span>
                  <span className="text-xs font-mono tabular-nums text-oni-text-subtle">
                    共 {maps.length} 张地图
                  </span>
                </div>

                <div className="space-y-1.5">
                  {maps.map((m) => {
                    const isCurrent = m.id === activeMapId;
                    const isEditing = editingMapId === m.id;
                    const pop = (m.duplicants?.normalCount || 0) + (m.duplicants?.bionicCount || 0);
                    return (
                      <div
                        key={m.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border ${
                          isCurrent
                            ? 'border-oni-oxygen bg-oni-oxygen/10'
                            : 'border-oni-border bg-oni-bg'
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex-1 flex items-center gap-1.5 min-w-0">
                            <input
                              type="text"
                              value={editingMapName}
                              onChange={(e) => setEditingMapName(e.target.value)}
                              autoFocus
                              className="flex-1 min-w-0 h-9 rounded-lg border border-oni-oxygen bg-oni-surface px-2.5 text-xs text-oni-text-strong focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = editingMapName.trim();
                                if (trimmed) onRenameMap(m.id, trimmed);
                                setEditingMapId(null);
                              }}
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-oni-oxygen text-oni-on-accent shrink-0"
                              aria-label="保存名称"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMapId(null)}
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-oni-border text-oni-text-muted shrink-0"
                              aria-label="取消重命名"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSwitchMap(m.id);
                                setConfigOpen(false);
                              }}
                              className="flex-1 min-w-0 text-left"
                            >
                              <div className="flex items-center gap-1.5">
                                {isCurrent && <Check className="w-3.5 h-3.5 text-oni-oxygen shrink-0" />}
                                <span className="text-xs font-semibold text-oni-text-strong truncate">
                                  {m.name}
                                </span>
                              </div>
                              <div className="text-xs font-mono tabular-nums text-oni-text-subtle mt-0.5">
                                人口 {pop} · 建筑 {m.buildings?.length || 0} · 泉 {m.geysers?.length || 0}
                              </div>
                            </button>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMapId(m.id);
                                  setEditingMapName(m.name);
                                }}
                                aria-label={`重命名 ${m.name}`}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-oni-text-subtle active:text-oni-oxygen"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {maps.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteMap(m.id)}
                                  aria-label={`删除 ${m.name}`}
                                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-oni-text-subtle active:text-oni-heat"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newMapName}
                    onChange={(e) => setNewMapName(e.target.value)}
                    placeholder="输入新星球名..."
                    className="flex-1 min-w-0 h-11 rounded-xl border border-oni-border bg-oni-bg px-3 text-xs text-oni-text-strong placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onCreateMap(newMapName.trim() || `星球 #${maps.length + 1}`);
                      setNewMapName('');
                    }}
                    className="inline-flex items-center gap-1 h-11 px-3.5 rounded-xl bg-oni-oxygen text-xs font-semibold text-oni-on-accent shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    新建
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ASTEROID_NAMES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onCreateMap(preset)}
                      className="px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs text-oni-text-muted active:border-oni-oxygen active:text-oni-text-strong"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </section>

              {/* DLC & Mod Toggles */}
              <section className="space-y-2">
                <div className="text-xs font-semibold text-oni-text-muted">版本 DLC 与扩展模组</div>
                <div className="space-y-1.5">
                  {officialDlcs.map((dlc) => {
                    const active = enabledDlcs.includes(dlc.id);
                    return (
                      <button
                        key={dlc.id}
                        type="button"
                        disabled={dlc.locked}
                        onClick={() => !dlc.locked && onToggleDlc(dlc.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[46px] rounded-xl border text-left ${
                          active
                            ? 'border-oni-border-strong bg-oni-bg text-oni-text-strong'
                            : 'border-oni-border/70 bg-oni-surface text-oni-text-muted'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{
                              backgroundColor: active ? dlc.accentColor : 'var(--oni-text-subtle)',
                            }}
                          />
                          <span className="text-xs font-medium truncate">{dlc.name}</span>
                        </div>
                        <span className="text-xs font-mono shrink-0">
                          {dlc.locked ? (
                            <span className="text-oni-text-subtle">必选</span>
                          ) : active ? (
                            <Check className="w-4 h-4 text-oni-bio" />
                          ) : (
                            <span className="text-oni-text-subtle">关</span>
                          )}
                        </span>
                      </button>
                    );
                  })}

                  {modPacks.map((mod) => {
                    const active = enabledDlcs.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => onToggleDlc(mod.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[48px] rounded-xl border text-left ${
                          active
                            ? 'border-oni-mod/60 bg-oni-mod/12 text-oni-mod'
                            : 'border-oni-border bg-oni-bg text-oni-text-body'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Cog className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-semibold truncate">{mod.name}</span>
                        </div>
                        {active ? (
                          <Check className="w-4 h-4 shrink-0" />
                        ) : (
                          <span className="text-xs text-oni-text-subtle shrink-0">关</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
