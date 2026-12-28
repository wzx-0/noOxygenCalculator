import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  type ContentPackState,
  ensureContentPackLoaded,
  getContentPackRegistryVersion,
  getContentPackStatus,
  getRequiredPackIdsForDlcs,
  subscribeContentPacks,
} from '../data/contentPackRegistry';
import { CRITTER_MAP } from '../data/critters';
import { WIKI_PLANT_MAP } from '../data/plants';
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
  StochasticYieldMode,
  ThemePreference,
  TimeUnit,
  UserCustomModule,
  WikiGraphDataset,
} from '../types/oni';
import type { BlueprintDocument } from '../types/blueprint';
import {
  createBlankBlueprintDocument,
  decodeSingleBlueprintShareCodeAsync,
  isSingleBlueprintShareCode,
  sanitizeBlueprintDocument,
} from '../utils/blueprint/shareCode';
import {
  type LinkedModuleContribution,
  computeColonyBalance,
  generateMarkdownReport,
  normalizeLegacyBuildingEntry,
} from '../utils/calculations';
import {
  type LinkModuleToColonyResult,
  sanitizeColonyMapProfile,
  sanitizeIncludedModules,
  sanitizeUniqueInstanceIds,
} from '../utils/ledgerSanitizer';
import {
  clonePlantsForDraft,
  cloneRanchesForDraft,
  mergeDraftIntoColonyLedger,
} from '../utils/ranchDraftMerge';
import { applyResolvedTheme, resolveTheme } from '../utils/theme';
import {
  computeCustomModuleAnalysis,
  createBlankCustomModule,
} from '../utils/workbenchCalc';
import {
  type SavedColonyState,
  PLANNER_JSON_VERSION,
  buildModuleItemsFromRanching,
  createEmptyDuplicants,
  ensureMapsFromState,
  serializeColonyStateJson,
} from './colonyState';
import {
  createInitialModuleHistoryState,
  moduleHistoryReducer,
} from './moduleHistoryReducer';
import {
  encodeBlueprintShareCode,
  encodeBlueprintShareCodeAsync,
  migrateRawColonyPayload,
  parsePlannerImportTextAsync,
} from './stateMigrations';

type WikiGraphModuleExports = typeof import('../data/wikiGraph');

export interface DesignerSeed {
  nodeId: string;
  amount: number;
  direction: 'upstream' | 'downstream';
  nonce: number;
}

export interface PlannerHostAdapter {
  /** Storage isolation key (e.g. 'web-default' on Web, session.accountKey on Heybox) */
  accountKey: string;
  loadState: (accountKey: string) => SavedColonyState;
  saveState: (accountKey: string, payload: SavedColonyState) => void;
  loadTheme: (accountKey: string) => ThemePreference;
  saveTheme: (accountKey: string, pref: ThemePreference) => void;
  onResolvedThemeApplied?: (resolved: 'light' | 'dark') => void;
  initialGraphStandalone?: boolean;
  onGraphStandaloneChange?: (next: boolean) => void;
  onToast?: (message: string, type?: 'success' | 'info') => void;
  /** When true, flushes any pending debounced state persistence immediately (e.g. Heybox background) */
  isBackground?: boolean;
}

export function usePlannerController(adapter: PlannerHostAdapter) {
  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;

  const loadedAccountRef = useRef<string>(adapter.accountKey);
  const initial = useMemo(() => adapter.loadState(adapter.accountKey), []);

  // Lead with Module Design & Wiki Relationship Graph as primary workspace
  const [activeTab, setActiveTab] = useState<NavTab>('wiki_graph');
  const [graphStandalone, setGraphStandalone] = useState<boolean>(
    Boolean(adapter.initialGraphStandalone),
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [enabledDlcs, setEnabledDlcs] = useState<DlcId[]>(initial.enabledDlcs);
  const [timeUnit, setTimeUnit] = useState<TimeUnit>(initial.timeUnit);
  const [stochasticYieldMode, setStochasticYieldMode] = useState<StochasticYieldMode>(
    initial.stochasticYieldMode ?? 'expected',
  );
  const [duplicants, setDuplicants] = useState<DuplicantConfig>(initial.duplicants);
  const [buildings, setBuildings] = useState<BuildingEntry[]>(initial.buildings);
  const [stockpiles, setStockpiles] = useState<Record<string, number>>(initial.stockpiles);
  const [ranches, setRanches] = useState<RanchEntry[]>(initial.ranches);
  const [plants, setPlants] = useState<PlantEntry[]>(initial.plants);
  const [plannerRanches, setPlannerRanches] = useState<RanchEntry[]>(initial.plannerRanches);
  const [plannerPlants, setPlannerPlants] = useState<PlantEntry[]>(initial.plannerPlants);
  const [geysers, setGeysers] = useState<GeyserInstance[]>(initial.geysers);
  const [moduleHistory, dispatchModuleHistory] = useReducer(
    moduleHistoryReducer,
    undefined,
    () => createInitialModuleHistoryState(initial.customModules, initial.activeCustomModuleId),
  );
  const customModules = moduleHistory.present;
  const activeCustomModuleId = moduleHistory.activeId;

  const setCustomModules = useCallback((updater: React.SetStateAction<UserCustomModule[]>) => {
    dispatchModuleHistory({ type: 'update', updater });
  }, []);

  const setActiveCustomModuleId = useCallback((activeId: string) => {
    dispatchModuleHistory({ type: 'select', activeId });
  }, []);

  const replaceCustomModulesAndResetHistory = useCallback(
    (modules: UserCustomModule[], activeId?: string) => {
      dispatchModuleHistory({ type: 'replace_reset', modules, activeId });
    },
    [],
  );

  const undoModules = useCallback(() => {
    dispatchModuleHistory({ type: 'undo' });
  }, []);

  const redoModules = useCallback(() => {
    dispatchModuleHistory({ type: 'redo' });
  }, []);

  // Reactive ContentPack registry subscription & automatic lazy loading for enabled mod packs
  const [contentPackVersion, setContentPackVersion] = useState<number>(() =>
    getContentPackRegistryVersion(),
  );
  useEffect(() => {
    return subscribeContentPacks(() => {
      setContentPackVersion(getContentPackRegistryVersion());
    });
  }, []);

  useEffect(() => {
    const requiredPacks = getRequiredPackIdsForDlcs(enabledDlcs);
    for (const packId of requiredPacks) {
      void ensureContentPackLoaded(packId);
    }
  }, [enabledDlcs]);

  const irPackStatus: ContentPackState = useMemo(
    () => getContentPackStatus('industrial_rev'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contentPackVersion],
  );

  const retryLoadContentPack = useCallback((packId: string) => {
    void ensureContentPackLoaded(packId);
  }, []);
  const [includedModules, setIncludedModules] = useState<ColonyModuleLink[]>(
    initial.includedModules,
  );
  const [includeBuildingsInLoop, setIncludeBuildingsInLoop] = useState<boolean>(
    initial.includeBuildingsInLoop,
  );
  const [includeRanchesInLoop, setIncludeRanchesInLoop] = useState<boolean>(
    initial.includeRanchesInLoop,
  );
  const [includePlantsInLoop, setIncludePlantsInLoop] = useState<boolean>(
    initial.includePlantsInLoop,
  );
  const [includeGeysersInLoop, setIncludeGeysersInLoop] = useState<boolean>(
    initial.includeGeysersInLoop,
  );
  const [maps, setMaps] = useState<ColonyMapProfile[]>(initial.maps);
  const [activeMapId, setActiveMapId] = useState<string>(initial.activeMapId);
  const [blueprints, setBlueprints] = useState<BlueprintDocument[]>(initial.blueprints || []);
  const [activeBlueprintId, setActiveBlueprintId] = useState<string>(
    initial.activeBlueprintId || initial.blueprints?.[0]?.id || '',
  );

  const [themePref, setThemePref] = useState<ThemePreference>(() =>
    adapter.loadTheme(adapter.accountKey),
  );
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveTheme(adapter.loadTheme(adapter.accountKey)),
  );

  const [designerSeed, setDesignerSeed] = useState<DesignerSeed | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalTab, setExportModalTab] = useState<'markdown' | 'json'>('markdown');
  const [customExternalGraph, setCustomExternalGraph] = useState<WikiGraphDataset | null>(null);

  const pendingPersistRef = useRef<{ accountKey: string; payload: SavedColonyState } | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const skipNextPersistRef = useRef<boolean>(true);

  const flushPendingPersist = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (!pendingPersistRef.current) return;
    const { accountKey, payload } = pendingPersistRef.current;
    pendingPersistRef.current = null;
    adapterRef.current.saveState(accountKey, payload);
  }, []);

  const applySnapshotToMemory = useCallback(
    (next: SavedColonyState, nextTheme?: ThemePreference) => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      pendingPersistRef.current = null;
      skipNextPersistRef.current = true;
      setEnabledDlcs(next.enabledDlcs);
      setTimeUnit(next.timeUnit);
      setStochasticYieldMode(next.stochasticYieldMode ?? 'expected');
      setDuplicants(next.duplicants);
      setBuildings(next.buildings);
      setStockpiles(next.stockpiles);
      setRanches(next.ranches);
      setPlants(next.plants);
      setPlannerRanches(next.plannerRanches);
      setPlannerPlants(next.plannerPlants);
      setGeysers(next.geysers);
      replaceCustomModulesAndResetHistory(next.customModules, next.activeCustomModuleId);
      setIncludedModules(next.includedModules);
      setIncludeBuildingsInLoop(next.includeBuildingsInLoop);
      setIncludeRanchesInLoop(next.includeRanchesInLoop);
      setIncludePlantsInLoop(next.includePlantsInLoop);
      setIncludeGeysersInLoop(next.includeGeysersInLoop);
      setMaps(next.maps);
      setActiveMapId(next.activeMapId);
      setBlueprints(next.blueprints || []);
      setActiveBlueprintId(next.activeBlueprintId || next.blueprints?.[0]?.id || '');
      if (nextTheme) {
        setThemePref(nextTheme);
        setResolvedTheme(resolveTheme(nextTheme));
      }
    },
    [replaceCustomModulesAndResetHistory],
  );

  // Reload isolated colony data whenever the host accountKey changes (e.g. Heybox login switch)
  useEffect(() => {
    if (adapter.accountKey === loadedAccountRef.current) return;
    flushPendingPersist();
    loadedAccountRef.current = adapter.accountKey;
    const next = adapterRef.current.loadState(adapter.accountKey);
    const nextTheme = adapterRef.current.loadTheme(adapter.accountKey);
    applySnapshotToMemory(next, nextTheme);
  }, [adapter.accountKey, flushPendingPersist, applySnapshotToMemory]);

  // Lazily seed built-in demo blueprints only when user enters the Blueprint tab with empty list
  useEffect(() => {
    if (activeTab !== 'blueprint' || blueprints.length > 0) return;
    let cancelled = false;
    void import('../data/blueprintPresets').then((mod) => {
      if (cancelled) return;
      const seeded = mod.createDefaultInitialBlueprints();
      setBlueprints((prev) => (prev.length > 0 ? prev : seeded));
      setActiveBlueprintId((prev) => prev || seeded[0]?.id || '');
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, blueprints.length]);

  // Apply light/dark theme + sync optional host chrome (e.g. Heybox navbar)
  useEffect(() => {
    adapterRef.current.saveTheme(adapter.accountKey, themePref);
    const applyAll = () => {
      const resolved = resolveTheme(themePref);
      setResolvedTheme(resolved);
      applyResolvedTheme(resolved);
      adapterRef.current.onResolvedThemeApplied?.(resolved);
    };
    applyAll();
    if (themePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyAll);
    return () => mq.removeEventListener('change', applyAll);
  }, [themePref, adapter.accountKey]);

  // Lazily load wikiGraph + graph-pack.json only when the graph tab/standalone view is actually entered
  const needWikiGraph = activeTab === 'wiki_graph' || graphStandalone;
  const [wikiGraphMod, setWikiGraphMod] = useState<WikiGraphModuleExports | null>(null);
  useEffect(() => {
    if (!needWikiGraph || wikiGraphMod) return;
    let cancelled = false;
    void import('../data/wikiGraph').then((mod) => {
      if (!cancelled) setWikiGraphMod(mod);
    });
    return () => {
      cancelled = true;
    };
  }, [needWikiGraph, wikiGraphMod]);

  const cachedGraphRef = useRef<{
    geysers: GeyserInstance[];
    enabledDlcs: DlcId[];
    packVersion: number;
    dataset: WikiGraphDataset;
  } | null>(null);
  const builtInGraph = useMemo<WikiGraphDataset | null>(() => {
    const cached = cachedGraphRef.current;
    if (cached) {
      if (!needWikiGraph) return cached.dataset;
      if (
        cached.geysers === geysers &&
        cached.enabledDlcs === enabledDlcs &&
        cached.packVersion === contentPackVersion
      ) {
        return cached.dataset;
      }
    }
    if (!needWikiGraph || !wikiGraphMod) return null;
    const dataset = wikiGraphMod.buildWikiGraphDataset(geysers, enabledDlcs);
    cachedGraphRef.current = { geysers, enabledDlcs, packVersion: contentPackVersion, dataset };
    return dataset;
  }, [needWikiGraph, wikiGraphMod, geysers, enabledDlcs, contentPackVersion]);
  const activeWikiGraph = customExternalGraph || builtInGraph;

  // Cascade-prune orphan module links across active and inactive maps whenever customModules shrinks
  useEffect(() => {
    const validIds = new Set(customModules.map((m) => m.id));
    setIncludedModules((prev) => {
      const filtered = prev.filter((l) => validIds.has(l.moduleId));
      return filtered.length === prev.length ? prev : filtered;
    });
    setMaps((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        const links = m.includedModules || [];
        const filtered = links.filter((l) => validIds.has(l.moduleId));
        if (filtered.length === links.length) return m;
        changed = true;
        return { ...m, includedModules: filtered };
      });
      return changed ? next : prev;
    });
  }, [customModules]);

  const syncedMaps = useMemo(
    () =>
      maps.map((m) =>
        m.id === activeMapId
          ? {
              ...m,
              duplicants,
              buildings,
              stockpiles,
              ranches,
              plants,
              geysers,
              includedModules,
              includeBuildingsInLoop,
              includeRanchesInLoop,
              includePlantsInLoop,
              includeGeysersInLoop,
            }
          : m,
      ),
    [
      maps,
      activeMapId,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      geysers,
      includedModules,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
    ],
  );

  // Debounced persistence (300ms), flushed on pagehide/beforeunload/visibilitychange/background/account-switch
  useEffect(() => {
    if (adapter.accountKey !== loadedAccountRef.current) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    const payload: SavedColonyState = {
      enabledDlcs,
      timeUnit,
      stochasticYieldMode,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      plannerRanches,
      plannerPlants,
      geysers,
      customModules,
      activeCustomModuleId,
      includedModules,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      activeMapId,
      maps: syncedMaps,
      blueprints,
      activeBlueprintId,
    };
    pendingPersistRef.current = { accountKey: adapter.accountKey, payload };
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(flushPendingPersist, 300);
  }, [
    adapter.accountKey,
    enabledDlcs,
    timeUnit,
    stochasticYieldMode,
    duplicants,
    buildings,
    stockpiles,
    ranches,
    plants,
    plannerRanches,
    plannerPlants,
    geysers,
    customModules,
    activeCustomModuleId,
    includedModules,
    includeBuildingsInLoop,
    includeRanchesInLoop,
    includePlantsInLoop,
    includeGeysersInLoop,
    activeMapId,
    syncedMaps,
    blueprints,
    activeBlueprintId,
    flushPendingPersist,
  ]);

  useEffect(() => {
    if (adapter.isBackground) {
      flushPendingPersist();
    }
  }, [adapter.isBackground, flushPendingPersist]);

  useEffect(() => {
    const onHide = () => flushPendingPersist();
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushPendingPersist();
    };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      flushPendingPersist();
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('beforeunload', onHide);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [flushPendingPersist]);

  const handleToggleGraphStandalone = useCallback(() => {
    setGraphStandalone((prev) => {
      const next = !prev;
      if (next) setActiveTab('wiki_graph');
      adapterRef.current.onGraphStandaloneChange?.(next);
      return next;
    });
  }, []);

  const linkedModuleContributions = useMemo<LinkedModuleContribution[]>(() => {
    if (!includedModules || includedModules.length === 0) return [];
    const modMap = new Map(customModules.map((m) => [m.id, m]));
    const list: LinkedModuleContribution[] = [];
    for (const link of includedModules) {
      if (!link.enabled || link.copies <= 0) continue;
      const mod = modMap.get(link.moduleId);
      if (!mod) continue;
      const wb = computeCustomModuleAnalysis(mod, 1.0, enabledDlcs, stochasticYieldMode);
      list.push({
        moduleId: mod.id,
        name: mod.name,
        copies: link.copies,
        powerProducedW: wb.powerProducedW,
        powerConsumedW: wb.powerConsumedW,
        netHeatKdtu: wb.netHeatKdtu,
        rows: wb.allRows.map((r) => ({ materialId: r.materialId, net: r.net })),
        sapTreeFoodConsumptions: wb.sapTreeFoodConsumptions,
      });
    }
    return list;
  }, [includedModules, customModules, enabledDlcs, stochasticYieldMode, contentPackVersion]);

  const balance = useMemo(
    () =>
      computeColonyBalance(
        enabledDlcs,
        duplicants,
        includeBuildingsInLoop ? buildings : [],
        ranches,
        includeRanchesInLoop,
        includeGeysersInLoop ? geysers : [],
        plants,
        WIKI_PLANT_MAP,
        linkedModuleContributions,
        includePlantsInLoop,
        stochasticYieldMode,
      ),
    [
      enabledDlcs,
      duplicants,
      buildings,
      includeBuildingsInLoop,
      ranches,
      plants,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      geysers,
      linkedModuleContributions,
      stochasticYieldMode,
      contentPackVersion,
    ],
  );

  const activeMapName = useMemo(
    () => syncedMaps.find((m) => m.id === activeMapId)?.name || '类地主星',
    [syncedMaps, activeMapId],
  );

  const activeCustomModuleName = useMemo(
    () =>
      customModules.find((m) => m.id === activeCustomModuleId)?.name ||
      customModules[0]?.name ||
      '自定义模块',
    [customModules, activeCustomModuleId],
  );

  const handleToggleDlc = useCallback((dlc: DlcId) => {
    if (dlc === 'base') return;
    setEnabledDlcs((prev) =>
      prev.includes(dlc) ? prev.filter((d) => d !== dlc) : [...prev, dlc],
    );
  }, []);

  const applyMapState = useCallback(
    (target: ColonyMapProfile) => {
      const safeTarget = sanitizeColonyMapProfile(target, customModules);
      setActiveMapId(safeTarget.id);
      setDuplicants(safeTarget.duplicants || createEmptyDuplicants());
      setBuildings(safeTarget.buildings);
      setStockpiles(safeTarget.stockpiles || {});
      setRanches(safeTarget.ranches);
      setPlants(safeTarget.plants);
      setGeysers(safeTarget.geysers);
      setIncludedModules(safeTarget.includedModules || []);
      setIncludeBuildingsInLoop(safeTarget.includeBuildingsInLoop ?? true);
      setIncludeRanchesInLoop(safeTarget.includeRanchesInLoop ?? true);
      setIncludePlantsInLoop(
        safeTarget.includePlantsInLoop ?? safeTarget.includeRanchesInLoop ?? true,
      );
      setIncludeGeysersInLoop(safeTarget.includeGeysersInLoop ?? true);
    },
    [customModules],
  );

  const handleSwitchMap = useCallback(
    (mapId: string) => {
      const target = syncedMaps.find((m) => m.id === mapId);
      if (!target || target.id === activeMapId) return;
      setMaps(syncedMaps);
      applyMapState(target);
    },
    [syncedMaps, activeMapId, applyMapState],
  );

  const handleCreateMap = useCallback(
    (name: string) => {
      const fresh: ColonyMapProfile = {
        id: `map-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || `新地图 #${syncedMaps.length + 1}`,
        worldId: null,
        duplicants: createEmptyDuplicants(),
        buildings: [],
        stockpiles: {},
        ranches: [],
        plants: [],
        geysers: [],
        includedModules: [],
        includeBuildingsInLoop: true,
        includeRanchesInLoop: true,
        includePlantsInLoop: true,
        includeGeysersInLoop: true,
      };
      setMaps([...syncedMaps, fresh]);
      applyMapState(fresh);
      adapterRef.current.onToast?.(`已新建地图：${fresh.name}`, 'success');
    },
    [syncedMaps, applyMapState],
  );

  const handleRenameMap = useCallback(
    (mapId: string, newName: string) => {
      setMaps(syncedMaps.map((m) => (m.id === mapId ? { ...m, name: newName } : m)));
    },
    [syncedMaps],
  );

  const handleDeleteMap = useCallback(
    (mapId: string) => {
      if (syncedMaps.length <= 1) return;
      const remaining = syncedMaps.filter((m) => m.id !== mapId);
      setMaps(remaining);
      if (activeMapId === mapId && remaining[0]) {
        applyMapState(remaining[0]);
      }
    },
    [syncedMaps, activeMapId, applyMapState],
  );

  const handlePushRanchToCurrentModule = useCallback(
    (srcRanches: RanchEntry[], srcPlants: PlantEntry[]): string | null => {
      const { critters, plants: modPlants, requiredDlcs } = buildModuleItemsFromRanching(
        srcRanches,
        srcPlants,
      );
      if (critters.length === 0 && modPlants.length === 0) return null;
      setEnabledDlcs((prev) => Array.from(new Set<DlcId>([...prev, ...requiredDlcs])));
      const targetMod =
        customModules.find((m) => m.id === activeCustomModuleId) || customModules[0];
      if (!targetMod) return null;
      setCustomModules((prev) =>
        prev.map((m) =>
          m.id === targetMod.id
            ? {
                ...m,
                updatedAt: new Date().toISOString(),
                critters: [...m.critters, ...critters],
                plants: [...m.plants, ...modPlants],
              }
            : m,
        ),
      );
      setActiveCustomModuleId(targetMod.id);
      adapterRef.current.onToast?.(`已添加到模块：${targetMod.name}`, 'success');
      return targetMod.name;
    },
    [customModules, activeCustomModuleId],
  );

  const handleCreateModuleFromRanch = useCallback(
    (srcRanches: RanchEntry[], srcPlants: PlantEntry[]): string | null => {
      const { critters, plants: modPlants, requiredDlcs } = buildModuleItemsFromRanching(
        srcRanches,
        srcPlants,
      );
      if (critters.length === 0 && modPlants.length === 0) return null;
      setEnabledDlcs((prev) => Array.from(new Set<DlcId>([...prev, ...requiredDlcs])));
      const domain =
        critters.length > 0 && modPlants.length > 0
          ? 'hybrid'
          : critters.length > 0
            ? 'ranching'
            : 'farming';
      const firstCritterName = critters[0]
        ? CRITTER_MAP[critters[0].critterId]?.name.split('(')[0].trim()
        : '';
      const firstPlantName = modPlants[0]
        ? WIKI_PLANT_MAP[modPlants[0].plantId]?.name.split('(')[0].trim()
        : '';
      const modName =
        firstCritterName && firstPlantName
          ? `${firstCritterName} + ${firstPlantName} 混养模块`
          : firstCritterName
            ? `${firstCritterName} 养殖模块`
            : firstPlantName
              ? `${firstPlantName} 种植模块`
              : '养殖配比模块';
      const fresh = createBlankCustomModule(domain, modName);
      fresh.critters = critters;
      fresh.plants = modPlants;
      fresh.notes =
        '从「养殖消耗与动植物混养配比」按当前规则（食谱、孵化/失活/敲蛋方式、孵化加速、海马抽卵浆及副产物加工）一键生成。';
      setCustomModules((prev) => [fresh, ...prev]);
      setActiveCustomModuleId(fresh.id);
      adapterRef.current.onToast?.(`已创建：${fresh.name}`, 'success');
      return fresh.name;
    },
    [],
  );

  const handleLinkModuleToColony = useCallback(
    (moduleId: string, requiredDlcs: DlcId[]): LinkModuleToColonyResult | null => {
      const mod = customModules.find((m) => m.id === moduleId);
      if (!mod) return null;
      if (requiredDlcs.length > 0) {
        setEnabledDlcs((prev) => {
          const next = Array.from(new Set<DlcId>([...prev, ...requiredDlcs]));
          return next.length === prev.length ? prev : next;
        });
      }
      const existing = includedModules.find((l) => l.moduleId === moduleId);
      if (existing) {
        if (!existing.enabled) {
          setIncludedModules((prev) =>
            prev.map((l) => (l.moduleId === moduleId ? { ...l, enabled: true } : l)),
          );
          adapterRef.current.onToast?.(`已重新启用「${mod.name}」并入总账`, 'success');
          return { status: 'reenabled', copies: existing.copies, moduleName: mod.name };
        }
        adapterRef.current.onToast?.(`「${mod.name}」已在总账中，不会重复累加`, 'info');
        return { status: 'already_linked', copies: existing.copies, moduleName: mod.name };
      }
      setIncludedModules((prev) => {
        if (prev.some((l) => l.moduleId === moduleId)) {
          return prev.map((l) => (l.moduleId === moduleId ? { ...l, enabled: true } : l));
        }
        return [...prev, { moduleId, copies: 1, enabled: true }];
      });
      adapterRef.current.onToast?.(`已按模块关联并入「${activeMapName}」总账`, 'success');
      return { status: 'added', copies: 1, moduleName: mod.name };
    },
    [customModules, includedModules, activeMapName],
  );

  const handleClearCurrentLedger = useCallback(() => {
    setDuplicants((prev) => ({
      ...prev,
      normalCount: 0,
      bionicCount: 0,
      flydoCount: 0,
    }));
    setBuildings([]);
    setRanches([]);
    setPlants([]);
    setGeysers([]);
    setIncludedModules([]);
    setStockpiles({});
    adapterRef.current.onToast?.(`已清空「${activeMapName}」总账`, 'success');
  }, [activeMapName]);

  const handleImportModuleToColony = useCallback(
    (
      entries: BuildingEntry[],
      requiredDlcs: DlcId[],
      extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
    ) => {
      setEnabledDlcs((prev) => Array.from(new Set<DlcId>([...prev, ...requiredDlcs])));
      if (entries.length > 0) {
        setBuildings((prev) => sanitizeUniqueInstanceIds([...entries, ...prev], 'lb'));
      }
      if (extra?.ranches && extra.ranches.length > 0) {
        setRanches((prev) => sanitizeUniqueInstanceIds([...extra.ranches!, ...prev], 'lr'));
        setIncludeRanchesInLoop(true);
      }
      if (extra?.geysers && extra.geysers.length > 0) {
        setGeysers((prev) => sanitizeUniqueInstanceIds([...extra.geysers!, ...prev], 'lg'));
        setIncludeGeysersInLoop(true);
      }
      adapterRef.current.onToast?.('已导入殖民地总账', 'success');
    },
    [],
  );

  const handleDesignModuleFromGeyser = useCallback((geyserId: string, count: number) => {
    setDesignerSeed({
      nodeId: `gey:${geyserId}`,
      amount: Math.max(1, count),
      direction: 'downstream',
      nonce: Date.now(),
    });
    setActiveTab('wiki_graph');
  }, []);

  // Blueprint CRUD & Bidirectional Module Workbench Sync
  const handleUpdateBlueprint = useCallback((nextDoc: BlueprintDocument) => {
    setBlueprints((prev) => {
      const idx = prev.findIndex((b) => b.id === nextDoc.id);
      if (idx === -1) return [nextDoc, ...prev];
      const copy = [...prev];
      copy[idx] = nextDoc;
      return copy;
    });
  }, []);

  const handleAddBlueprint = useCallback((nextDoc: BlueprintDocument) => {
    setBlueprints((prev) => [nextDoc, ...prev]);
    setActiveBlueprintId(nextDoc.id);
  }, []);

  const handleDeleteBlueprint = useCallback((id: string) => {
    setBlueprints((prev) => {
      if (prev.length <= 1) return prev;
      const remaining = prev.filter((b) => b.id !== id);
      setActiveBlueprintId((cur) => (cur === id ? remaining[0]?.id || '' : cur));
      return remaining;
    });
  }, []);

  const handleOpenModuleInBlueprint = useCallback(
    (moduleId: string) => {
      const mod = customModules.find((m) => m.id === moduleId);
      if (!mod) return;
      const existing = blueprints.find((b) => b.linkedModuleId === moduleId);
      if (existing) {
        setActiveBlueprintId(existing.id);
        setGraphStandalone(false);
        setActiveTab('blueprint');
        adapterRef.current.onToast?.(`已跳转至关联蓝图「${existing.name}」`, 'success');
      } else {
        const fresh = createBlankBlueprintDocument(`${mod.name} · 蓝图`, 36, 24, moduleId);
        setBlueprints((prev) => [fresh, ...prev]);
        setActiveBlueprintId(fresh.id);
        setGraphStandalone(false);
        setActiveTab('blueprint');
        adapterRef.current.onToast?.(
          `已新建空白蓝图「${fresh.name}」，左侧待摆清单已关联本模块实体`,
          'success',
        );
      }
    },
    [customModules, blueprints],
  );

  const handleSyncBlueprintToModule = useCallback(
    (
      doc: BlueprintDocument,
      targetModuleId: string | null,
      options?: { openWorkbench?: boolean },
    ) => {
      void import('../utils/blueprint/workbenchSync').then((mod) => {
        const existing = targetModuleId
          ? customModules.find((m) => m.id === targetModuleId) || null
          : null;
        const availableGeysers = [
          ...(existing?.geysers ?? []),
          ...geysers.filter(
            (g) => !(existing?.geysers ?? []).some((eg) => eg.instanceId === g.instanceId),
          ),
        ];
        const synced = mod.buildSyncedWorkbenchModuleFromBlueprint(
          doc,
          enabledDlcs,
          existing,
          availableGeysers,
        );
        const parts: string[] = [];
        const bCount = synced.buildings.reduce((s, b) => s + b.count, 0);
        const cCount = synced.critters.reduce((s, c) => s + c.count, 0);
        const pCount = synced.plants.reduce((s, p) => s + p.count, 0);
        const gCount = synced.geysers.reduce((s, g) => s + g.count, 0);
        if (bCount > 0) parts.push(`${bCount}机`);
        if (cCount > 0) parts.push(`${cCount}兽`);
        if (pCount > 0) parts.push(`${pCount}植`);
        if (gCount > 0) parts.push(`${gCount}泉`);
        const summary = parts.length > 0 ? `（${parts.join(' · ')}）` : '';

        if (existing) {
          setCustomModules((prev) =>
            prev.map((m) => (m.id === existing.id ? synced : m)),
          );
          setActiveCustomModuleId(existing.id);
          adapterRef.current.onToast?.(`已同步蓝图至「${existing.name}」${summary}`, 'success');
        } else {
          setCustomModules((prev) => [synced, ...prev]);
          setActiveCustomModuleId(synced.id);
          handleUpdateBlueprint({ ...doc, linkedModuleId: synced.id, updatedAt: Date.now() });
          adapterRef.current.onToast?.(
            `已存为新工作台模块「${synced.name}」${summary}并完成绑定`,
            'success',
          );
        }

        if (options?.openWorkbench) {
          setGraphStandalone(false);
          setActiveTab('production');
        }
      });
    },
    [
      customModules,
      geysers,
      enabledDlcs,
      setCustomModules,
      setActiveCustomModuleId,
      handleUpdateBlueprint,
    ],
  );

  const handleChangeStockpile = useCallback((materialId: string, amount: number) => {
    setStockpiles((prev) => ({ ...prev, [materialId]: amount }));
  }, []);

  const handleMergeDraftToLedger = useCallback(
    (draftRanches: RanchEntry[], draftPlants: PlantEntry[]) => {
      const res = mergeDraftIntoColonyLedger(ranches, plants, draftRanches, draftPlants);
      if (res.ranchesAdded > 0 || res.ranchesUpdated > 0) {
        setRanches(res.nextRanches);
        setIncludeRanchesInLoop(true);
      }
      if (res.plantsAdded > 0 || res.plantsUpdated > 0) {
        setPlants(res.nextPlants);
        setIncludePlantsInLoop(true);
      }
      const touched =
        res.ranchesAdded + res.ranchesUpdated + res.plantsAdded + res.plantsUpdated;
      if (touched > 0) {
        adapterRef.current.onToast?.(`已合并入「${activeMapName}」总账`, 'success');
      }
      return {
        ranchesAdded: res.ranchesAdded,
        ranchesUpdated: res.ranchesUpdated,
        plantsAdded: res.plantsAdded,
        plantsUpdated: res.plantsUpdated,
      };
    },
    [ranches, plants, activeMapName],
  );

  const handleLoadDraftFromLedger = useCallback(() => {
    const nextRanches = cloneRanchesForDraft(ranches);
    const nextPlants = clonePlantsForDraft(plants);
    setPlannerRanches(nextRanches);
    setPlannerPlants(nextPlants);
    adapterRef.current.onToast?.('已从总账载入草稿副本', 'success');
    return { ranchCount: nextRanches.length, plantCount: nextPlants.length };
  }, [ranches, plants]);

  const markdownReport = useMemo(
    () =>
      exportModalOpen
        ? generateMarkdownReport(
            enabledDlcs,
            timeUnit,
            duplicants,
            buildings,
            ranches,
            balance,
            stockpiles,
          )
        : '',
    [exportModalOpen, enabledDlcs, timeUnit, duplicants, buildings, ranches, balance, stockpiles],
  );

  const jsonConfig = useMemo(
    () =>
      exportModalOpen
        ? serializeColonyStateJson({
            enabledDlcs,
            timeUnit,
            stochasticYieldMode,
            duplicants,
            buildings,
            stockpiles,
            ranches,
            plants,
            plannerRanches,
            plannerPlants,
            geysers,
            customModules,
            activeCustomModuleId,
            includedModules,
            includeBuildingsInLoop,
            includeRanchesInLoop,
            includePlantsInLoop,
            includeGeysersInLoop,
            activeMapId,
            maps: syncedMaps,
            blueprints,
            activeBlueprintId,
          })
        : '',
    [
      exportModalOpen,
      enabledDlcs,
      timeUnit,
      stochasticYieldMode,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      plannerRanches,
      plannerPlants,
      geysers,
      customModules,
      activeCustomModuleId,
      includedModules,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      activeMapId,
      syncedMaps,
      blueprints,
      activeBlueprintId,
    ],
  );

  const shareCodePayload = useMemo(
    () =>
      exportModalOpen
        ? {
            version: PLANNER_JSON_VERSION,
            enabledDlcs,
            timeUnit,
            stochasticYieldMode,
            duplicants,
            buildings,
            stockpiles,
            ranches,
            plants,
            plannerRanches,
            plannerPlants,
            geysers,
            customModules,
            activeCustomModuleId,
            includedModules,
            includeBuildingsInLoop,
            includeRanchesInLoop,
            includePlantsInLoop,
            includeGeysersInLoop,
            activeMapId,
            maps: syncedMaps,
            blueprints,
            activeBlueprintId,
          }
        : null,
    [
      exportModalOpen,
      enabledDlcs,
      timeUnit,
      stochasticYieldMode,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      plannerRanches,
      plannerPlants,
      geysers,
      customModules,
      activeCustomModuleId,
      includedModules,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      activeMapId,
      syncedMaps,
      blueprints,
      activeBlueprintId,
    ],
  );

  const fallbackShareCode = useMemo(
    () => (shareCodePayload ? encodeBlueprintShareCode(shareCodePayload) : ''),
    [shareCodePayload],
  );
  const [compressedShareCode, setCompressedShareCode] = useState<string>('');
  useEffect(() => {
    if (!shareCodePayload) {
      setCompressedShareCode('');
      return;
    }
    let cancelled = false;
    void encodeBlueprintShareCodeAsync(shareCodePayload).then((code) => {
      if (!cancelled) setCompressedShareCode(code);
    });
    return () => {
      cancelled = true;
    };
  }, [shareCodePayload]);
  const blueprintShareCode = compressedShareCode || fallbackShareCode;

  const handleImportJson = useCallback(
    async (raw: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        // Support direct import of standalone ONIBP2: / ONIBP1: blueprint share codes
        if (isSingleBlueprintShareCode(raw)) {
          const bpRes = await decodeSingleBlueprintShareCodeAsync(raw);
          if (!bpRes.ok) return { ok: false, error: bpRes.error };
          setBlueprints((prev) => [bpRes.blueprint, ...prev]);
          setActiveBlueprintId(bpRes.blueprint.id);
          setActiveTab('blueprint');
          adapterRef.current.onToast?.(`已导入单蓝图「${bpRes.blueprint.name}」`, 'success');
          return { ok: true };
        }
        const parsedRes = await parsePlannerImportTextAsync(raw);
        if (!parsedRes.ok) {
          return { ok: false, error: parsedRes.error };
        }
        const rawObj = parsedRes.data;
        // Also support raw single blueprint JSON payloads
        if (rawObj.kind === 'oni_blueprint_v1' && rawObj.blueprint) {
          const bp = sanitizeBlueprintDocument(rawObj.blueprint);
          if (bp) {
            bp.id = `bp-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            setBlueprints((prev) => [bp, ...prev]);
            setActiveBlueprintId(bp.id);
            setActiveTab('blueprint');
            adapterRef.current.onToast?.(`已导入单蓝图「${bp.name}」`, 'success');
            return { ok: true };
          }
        }
        // Also allow importing an external Wiki Graph JSON directly (lazily loads validator)
        if (Array.isArray(rawObj.nodes) && Array.isArray(rawObj.edges)) {
          const wgMod = wikiGraphMod || (await import('../data/wikiGraph'));
          if (!wikiGraphMod) setWikiGraphMod(wgMod);
          const res = wgMod.validateExternalGraphJson(JSON.stringify(rawObj));
          if (res.ok) {
            setCustomExternalGraph(res.dataset);
            setActiveTab('wiki_graph');
            adapterRef.current.onToast?.('已载入外部关系导图', 'success');
            return { ok: true };
          }
        }
        const { payload: parsed } = migrateRawColonyPayload(rawObj);
        if (!parsed.duplicants || !Array.isArray(parsed.buildings)) {
          return { ok: false, error: '缺少必要字段（duplicants 或 buildings）。' };
        }
        const nextDlcs: DlcId[] = Array.isArray(parsed.enabledDlcs)
          ? parsed.enabledDlcs.includes('base')
            ? parsed.enabledDlcs
            : ['base', ...parsed.enabledDlcs]
          : ['base'];
        setEnabledDlcs(nextDlcs);
        if (parsed.timeUnit === 'g_per_sec' || parsed.timeUnit === 'kg_per_cycle') {
          setTimeUnit(parsed.timeUnit);
        }
        if (
          parsed.stochasticYieldMode === 'conservative' ||
          parsed.stochasticYieldMode === 'expected' ||
          parsed.stochasticYieldMode === 'optimistic'
        ) {
          setStochasticYieldMode(parsed.stochasticYieldMode);
        }
        const nextCustomMods: UserCustomModule[] =
          Array.isArray(parsed.customModules) && parsed.customModules.length > 0
            ? parsed.customModules.map((m: UserCustomModule) => ({
                ...m,
                buildings: Array.isArray(m.buildings)
                  ? sanitizeUniqueInstanceIds(m.buildings.map(normalizeLegacyBuildingEntry), 'mb')
                  : [],
              }))
            : customModules;
        const importedBuildings = sanitizeUniqueInstanceIds<BuildingEntry>(
          parsed.buildings.map(normalizeLegacyBuildingEntry),
          'lb',
        );
        const importedRanches = sanitizeUniqueInstanceIds<RanchEntry>(
          Array.isArray(parsed.ranches) ? parsed.ranches : [],
          'lr',
        );
        const importedPlants = sanitizeUniqueInstanceIds<PlantEntry>(
          Array.isArray(parsed.plants) ? parsed.plants : [],
          'lp',
        );
        const importedGeysers = sanitizeUniqueInstanceIds<GeyserInstance>(
          Array.isArray(parsed.geysers) ? parsed.geysers : geysers,
          'lg',
        );
        const importedIncludedMods = sanitizeIncludedModules(
          Array.isArray(parsed.includedModules) ? parsed.includedModules : [],
          nextCustomMods,
        );

        setDuplicants(parsed.duplicants);
        setBuildings(importedBuildings);
        setStockpiles(parsed.stockpiles || {});
        setRanches(importedRanches);
        setPlants(importedPlants);
        setPlannerRanches(
          sanitizeUniqueInstanceIds<RanchEntry>(
            Array.isArray(parsed.plannerRanches)
              ? parsed.plannerRanches
              : cloneRanchesForDraft(importedRanches),
            'draft-rn',
          ),
        );
        setPlannerPlants(
          sanitizeUniqueInstanceIds<PlantEntry>(
            Array.isArray(parsed.plannerPlants)
              ? parsed.plannerPlants
              : clonePlantsForDraft(importedPlants),
            'draft-pl',
          ),
        );
        if (Array.isArray(parsed.geysers)) {
          setGeysers(importedGeysers);
        }
        if (Array.isArray(parsed.customModules) && parsed.customModules.length > 0) {
          replaceCustomModulesAndResetHistory(
            nextCustomMods,
            parsed.activeCustomModuleId || nextCustomMods[0].id,
          );
        }
        if (typeof parsed.includeBuildingsInLoop === 'boolean') {
          setIncludeBuildingsInLoop(parsed.includeBuildingsInLoop);
        }
        if (typeof parsed.includeRanchesInLoop === 'boolean') {
          setIncludeRanchesInLoop(parsed.includeRanchesInLoop);
        }
        if (typeof parsed.includePlantsInLoop === 'boolean') {
          setIncludePlantsInLoop(parsed.includePlantsInLoop);
        }
        if (typeof parsed.includeGeysersInLoop === 'boolean') {
          setIncludeGeysersInLoop(parsed.includeGeysersInLoop);
        }
        if (Array.isArray(parsed.includedModules)) {
          setIncludedModules(importedIncludedMods);
        }
        const importedColony = {
          duplicants: parsed.duplicants,
          buildings: importedBuildings,
          stockpiles: parsed.stockpiles || {},
          ranches: importedRanches,
          plants: importedPlants,
          geysers: importedGeysers,
          includedModules: importedIncludedMods,
          includeBuildingsInLoop:
            typeof parsed.includeBuildingsInLoop === 'boolean'
              ? parsed.includeBuildingsInLoop
              : includeBuildingsInLoop,
          includeRanchesInLoop:
            typeof parsed.includeRanchesInLoop === 'boolean'
              ? parsed.includeRanchesInLoop
              : includeRanchesInLoop,
          includePlantsInLoop:
            typeof parsed.includePlantsInLoop === 'boolean'
              ? parsed.includePlantsInLoop
              : includePlantsInLoop,
          includeGeysersInLoop:
            typeof parsed.includeGeysersInLoop === 'boolean'
              ? parsed.includeGeysersInLoop
              : includeGeysersInLoop,
        };
        const sanitizedImportedMaps = Array.isArray(parsed.maps)
          ? parsed.maps.map((m: ColonyMapProfile) => sanitizeColonyMapProfile(m, nextCustomMods))
          : undefined;
        const importedMaps = ensureMapsFromState(
          sanitizedImportedMaps,
          parsed.activeMapId,
          importedColony,
        );
        setMaps(importedMaps.maps.map((m) => sanitizeColonyMapProfile(m, nextCustomMods)));
        setActiveMapId(importedMaps.activeMapId);
        if (Array.isArray(parsed.blueprints)) {
          const sanitizedBps = parsed.blueprints
            .map((item) => sanitizeBlueprintDocument(item))
            .filter((bp): bp is BlueprintDocument => bp !== null);
          if (sanitizedBps.length > 0) {
            setBlueprints(sanitizedBps);
            setActiveBlueprintId(
              parsed.activeBlueprintId && sanitizedBps.some((b) => b.id === parsed.activeBlueprintId)
                ? parsed.activeBlueprintId
                : sanitizedBps[0].id,
            );
          }
        }
        adapterRef.current.onToast?.('配置已导入', 'success');
        return { ok: true };
      } catch (e) {
        return {
          ok: false,
          error: e instanceof Error ? `解析错误：${e.message}` : 'JSON 语法错误。',
        };
      }
    },
    [
      customModules,
      geysers,
      includeBuildingsInLoop,
      includeRanchesInLoop,
      includePlantsInLoop,
      includeGeysersInLoop,
      replaceCustomModulesAndResetHistory,
      wikiGraphMod,
    ],
  );

  const openExportModal = useCallback((tab: 'markdown' | 'json') => {
    setExportModalTab(tab);
    setExportModalOpen(true);
  }, []);

  const closeExportModal = useCallback(() => {
    setExportModalOpen(false);
  }, []);

  return {
    activeTab,
    setActiveTab,
    graphStandalone,
    setGraphStandalone,
    handleToggleGraphStandalone,
    mobileNavOpen,
    setMobileNavOpen,
    enabledDlcs,
    handleToggleDlc,
    timeUnit,
    setTimeUnit,
    stochasticYieldMode,
    setStochasticYieldMode,
    themePref,
    setThemePref,
    resolvedTheme,
    duplicants,
    setDuplicants,
    buildings,
    setBuildings,
    stockpiles,
    handleChangeStockpile,
    ranches,
    setRanches,
    plants,
    setPlants,
    plannerRanches,
    setPlannerRanches,
    plannerPlants,
    setPlannerPlants,
    geysers,
    setGeysers,
    customModules,
    setCustomModules,
    canUndoModules: moduleHistory.past.length > 0,
    canRedoModules: moduleHistory.future.length > 0,
    undoModules,
    redoModules,
    contentPackVersion,
    irPackStatus,
    retryLoadContentPack,
    activeCustomModuleId,
    setActiveCustomModuleId,
    activeCustomModuleName,
    includedModules,
    setIncludedModules,
    includeBuildingsInLoop,
    setIncludeBuildingsInLoop,
    includeRanchesInLoop,
    setIncludeRanchesInLoop,
    includePlantsInLoop,
    setIncludePlantsInLoop,
    includeGeysersInLoop,
    setIncludeGeysersInLoop,
    syncedMaps,
    activeMapId,
    activeMapName,
    handleSwitchMap,
    handleCreateMap,
    handleRenameMap,
    handleDeleteMap,
    blueprints,
    activeBlueprintId,
    setActiveBlueprintId,
    handleUpdateBlueprint,
    handleAddBlueprint,
    handleDeleteBlueprint,
    handleOpenModuleInBlueprint,
    handleSyncBlueprintToModule,
    activeWikiGraph,
    customExternalGraph,
    setCustomExternalGraph,
    designerSeed,
    handleDesignModuleFromGeyser,
    balance,
    handlePushRanchToCurrentModule,
    handleCreateModuleFromRanch,
    handleLinkModuleToColony,
    handleClearCurrentLedger,
    handleImportModuleToColony,
    handleMergeDraftToLedger,
    handleLoadDraftFromLedger,
    exportModalOpen,
    exportModalTab,
    openExportModal,
    closeExportModal,
    markdownReport,
    jsonConfig,
    blueprintShareCode,
    handleImportJson,
    applyExternalSnapshot: applySnapshotToMemory,
    flushPendingPersist,
  };
}

export type PlannerController = ReturnType<typeof usePlannerController>;
