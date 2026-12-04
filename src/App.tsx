import { useEffect, useMemo, useState } from 'react';
import { ExportImportModal } from './components/ExportImportModal';
import { GeyserCalculatorModule } from './components/GeyserCalculatorModule';
import { MaterialLoopModule } from './components/MaterialLoopModule';
import { MaterialReferenceModule } from './components/MaterialReferenceModule';
import { ProductionPlannerModule } from './components/ProductionPlannerModule';
import { RanchingModule } from './components/RanchingModule';
import { Sidebar } from './components/Sidebar';
import { TopControlBar } from './components/TopControlBar';
import { WikiGraphModule } from './components/WikiGraphModule';
import { CRITTER_MAP } from './data/critters';
import { createDefaultGeyserInstance } from './data/geysers';
import { COLONY_PRESETS } from './data/presets';
import {
  WIKI_PLANT_MAP,
  buildWikiGraphDataset,
  validateExternalGraphJson,
} from './data/wikiGraph';
import {
  BuildingEntry,
  ColonyPreset,
  DlcId,
  DuplicantConfig,
  GeyserInstance,
  ModuleCritterItem,
  ModulePlantItem,
  NavTab,
  PlantEntry,
  RanchEntry,
  ThemePreference,
  TimeUnit,
  UserCustomModule,
  WikiGraphDataset,
} from './types/oni';
import { computeColonyBalance, generateMarkdownReport } from './utils/calculations';
import {
  applyResolvedTheme,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
} from './utils/theme';
import { createBlankCustomModule } from './utils/workbenchCalc';

const STORAGE_KEY = 'oni_u60_planner_state_v2';

interface SavedColonyState {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  duplicants: DuplicantConfig;
  buildings: BuildingEntry[];
  stockpiles: Record<string, number>;
  ranches: RanchEntry[];
  plants: PlantEntry[];
  geysers: GeyserInstance[];
  customModules: UserCustomModule[];
  activeCustomModuleId: string;
  includeRanchesInLoop: boolean;
  includeGeysersInLoop: boolean;
  activePresetName: string | null;
}

const DEFAULT_PRESET = COLONY_PRESETS[0];

function defaultInitialGeysers(): GeyserInstance[] {
  return [
    createDefaultGeyserInstance('salt_water_geyser', '盐水泉 #1'),
    createDefaultGeyserInstance('iron_volcano', '铁火山 #1'),
  ];
}

function defaultInitialCustomModules(): UserCustomModule[] {
  return [createBlankCustomModule('industrial', '我的自定义模块 #1')];
}

function loadInitialState(): SavedColonyState {
  const fallbackMods = defaultInitialCustomModules();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedColonyState>;
      if (
        Array.isArray(parsed.enabledDlcs) &&
        parsed.duplicants &&
        Array.isArray(parsed.buildings)
      ) {
        const dlcs: DlcId[] = parsed.enabledDlcs.includes('base')
          ? parsed.enabledDlcs
          : ['base', ...parsed.enabledDlcs];
        const loadedMods =
          Array.isArray(parsed.customModules) && parsed.customModules.length > 0
            ? parsed.customModules
            : fallbackMods;
        const activeModId =
          parsed.activeCustomModuleId &&
          loadedMods.some((m) => m.id === parsed.activeCustomModuleId)
            ? parsed.activeCustomModuleId
            : loadedMods[0].id;
        return {
          enabledDlcs: dlcs,
          timeUnit: parsed.timeUnit === 'g_per_sec' ? 'g_per_sec' : 'kg_per_cycle',
          duplicants: parsed.duplicants,
          buildings: parsed.buildings,
          stockpiles: parsed.stockpiles || {},
          ranches: Array.isArray(parsed.ranches) ? parsed.ranches : [],
          plants: Array.isArray(parsed.plants) ? parsed.plants : [],
          geysers: Array.isArray(parsed.geysers) ? parsed.geysers : defaultInitialGeysers(),
          customModules: loadedMods,
          activeCustomModuleId: activeModId,
          includeRanchesInLoop:
            typeof parsed.includeRanchesInLoop === 'boolean'
              ? parsed.includeRanchesInLoop
              : false,
          includeGeysersInLoop:
            typeof parsed.includeGeysersInLoop === 'boolean'
              ? parsed.includeGeysersInLoop
              : true,
          activePresetName: parsed.activePresetName ?? null,
        };
      }
    }
  } catch {
    // Fallback to default preset
  }

  return {
    enabledDlcs: ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'],
    timeUnit: 'kg_per_cycle',
    duplicants: { ...DEFAULT_PRESET.duplicants },
    buildings: DEFAULT_PRESET.buildings.map((b) => ({ ...b })),
    stockpiles: { ...DEFAULT_PRESET.stockpiles },
    ranches: DEFAULT_PRESET.ranches.map((r) => ({ ...r })),
    plants: [],
    geysers: defaultInitialGeysers(),
    customModules: fallbackMods,
    activeCustomModuleId: fallbackMods[0].id,
    includeRanchesInLoop: false,
    includeGeysersInLoop: true,
    activePresetName: DEFAULT_PRESET.name,
  };
}

function isGraphStandaloneFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('view') === 'graph';
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const initialStandalone = useMemo(() => isGraphStandaloneFromUrl(), []);

  // Lead with Module Design & Wiki Relationship Graph as primary workspace
  const [activeTab, setActiveTab] = useState<NavTab>('wiki_graph');
  const [graphStandalone, setGraphStandalone] = useState<boolean>(initialStandalone);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [enabledDlcs, setEnabledDlcs] = useState<DlcId[]>(initial.enabledDlcs);
  const [timeUnit, setTimeUnit] = useState<TimeUnit>(initial.timeUnit);
  const [duplicants, setDuplicants] = useState<DuplicantConfig>(initial.duplicants);
  const [buildings, setBuildings] = useState<BuildingEntry[]>(initial.buildings);
  const [stockpiles, setStockpiles] = useState<Record<string, number>>(initial.stockpiles);
  const [ranches, setRanches] = useState<RanchEntry[]>(initial.ranches);
  const [plants, setPlants] = useState<PlantEntry[]>(initial.plants);
  const [geysers, setGeysers] = useState<GeyserInstance[]>(initial.geysers);
  const [customModules, setCustomModules] = useState<UserCustomModule[]>(initial.customModules);
  const [activeCustomModuleId, setActiveCustomModuleId] = useState<string>(
    initial.activeCustomModuleId,
  );
  const [includeRanchesInLoop, setIncludeRanchesInLoop] = useState<boolean>(
    initial.includeRanchesInLoop,
  );
  const [includeGeysersInLoop, setIncludeGeysersInLoop] = useState<boolean>(
    initial.includeGeysersInLoop,
  );
  const [activePresetName, setActivePresetName] = useState<string | null>(
    initial.activePresetName,
  );

  const [themePref, setThemePref] = useState<ThemePreference>(() => loadThemePreference());

  useEffect(() => {
    saveThemePreference(themePref);
    applyResolvedTheme(resolveTheme(themePref));
    if (themePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyResolvedTheme(resolveTheme('system'));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [themePref]);

  // Dynamically reflect user's analyzed geysers & enabled DLCs/Mods inside the compiled Wiki Graph
  const builtInGraph = useMemo(
    () => buildWikiGraphDataset(geysers, enabledDlcs),
    [geysers, enabledDlcs],
  );
  const [customExternalGraph, setCustomExternalGraph] = useState<WikiGraphDataset | null>(null);
  const activeWikiGraph = customExternalGraph || builtInGraph;

  // Cross-module handoff from Geyser Calculator -> Wiki Module Designer
  const [designerSeed, setDesignerSeed] = useState<{
    nodeId: string;
    amount: number;
    direction: 'upstream' | 'downstream';
    nonce: number;
  } | null>(null);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalTab, setExportModalTab] = useState<'markdown' | 'json'>('markdown');

  useEffect(() => {
    try {
      const payload: SavedColonyState = {
        enabledDlcs,
        timeUnit,
        duplicants,
        buildings,
        stockpiles,
        ranches,
        plants,
        geysers,
        customModules,
        activeCustomModuleId,
        includeRanchesInLoop,
        includeGeysersInLoop,
        activePresetName,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    enabledDlcs,
    timeUnit,
    duplicants,
    buildings,
    stockpiles,
    ranches,
    plants,
    geysers,
    customModules,
    activeCustomModuleId,
    includeRanchesInLoop,
    includeGeysersInLoop,
    activePresetName,
  ]);

  const handleToggleGraphStandalone = () => {
    setGraphStandalone((prev) => {
      const next = !prev;
      if (next) setActiveTab('wiki_graph');
      try {
        const url = new URL(window.location.href);
        if (next) url.searchParams.set('view', 'graph');
        else url.searchParams.delete('view');
        window.history.replaceState({}, '', url.toString());
      } catch {
        // Ignore history restrictions
      }
      return next;
    });
  };

  const balance = useMemo(
    () =>
      computeColonyBalance(
        enabledDlcs,
        duplicants,
        buildings,
        ranches,
        includeRanchesInLoop,
        includeGeysersInLoop ? geysers : [],
        plants,
        WIKI_PLANT_MAP,
      ),
    [
      enabledDlcs,
      duplicants,
      buildings,
      ranches,
      plants,
      includeRanchesInLoop,
      includeGeysersInLoop,
      geysers,
    ],
  );

  const handleToggleDlc = (dlc: DlcId) => {
    if (dlc === 'base') return;
    setEnabledDlcs((prev) =>
      prev.includes(dlc) ? prev.filter((d) => d !== dlc) : [...prev, dlc],
    );
    setActivePresetName(null);
  };

  const handleLoadPreset = (preset: ColonyPreset) => {
    const mergedDlcs: DlcId[] = preset.dlcs.includes('base')
      ? [...preset.dlcs]
      : ['base', ...preset.dlcs];
    setEnabledDlcs(mergedDlcs);
    setDuplicants({ ...preset.duplicants });
    setBuildings(preset.buildings.map((b) => ({ ...b })));
    setStockpiles({ ...preset.stockpiles });
    setRanches(preset.ranches.map((r) => ({ ...r })));
    setActivePresetName(preset.name);
  };

  const buildModuleItemsFromRanching = (
    srcRanches: RanchEntry[],
    srcPlants: PlantEntry[],
  ): { critters: ModuleCritterItem[]; plants: ModulePlantItem[]; requiredDlcs: DlcId[] } => {
    const ts = Date.now();
    const dlcSet = new Set<DlcId>(['base']);
    const critters: ModuleCritterItem[] = srcRanches
      .filter((r) => r.count > 0 && CRITTER_MAP[r.critterId])
      .map((r, idx) => {
        const spec = CRITTER_MAP[r.critterId];
        if (spec) dlcSet.add(spec.dlc);
        return {
          uid: `uc-ranch-${ts}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          critterId: r.critterId,
          dietId: r.dietId,
          count: r.count,
          tameHappy: r.tameHappy,
          aquaticGroomed: r.aquaticGroomed,
          happinessBonus: r.happinessBonus,
          eggMode: r.eggMode,
          incubationBoost: r.incubationBoost,
          seaquineMilkMode: r.seaquineMilkMode,
          processingOptions: r.processingOptions ? { ...r.processingOptions } : undefined,
        };
      });
    const modPlants: ModulePlantItem[] = srcPlants
      .filter((p) => p.count > 0 && WIKI_PLANT_MAP[p.plantId])
      .map((p, idx) => {
        const spec = WIKI_PLANT_MAP[p.plantId];
        if (spec) dlcSet.add(spec.dlc);
        return {
          uid: `up-ranch-${ts}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          plantId: p.plantId,
          count: p.count,
          wild: p.wild,
          flowerPot: p.flowerPot,
          critterBoost: p.critterBoost,
          farmerTouch: p.farmerTouch,
        };
      });
    return { critters, plants: modPlants, requiredDlcs: Array.from(dlcSet) };
  };

  const handlePushRanchToCurrentModule = (
    srcRanches: RanchEntry[],
    srcPlants: PlantEntry[],
  ): string | null => {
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
    return targetMod.name;
  };

  const handleCreateModuleFromRanch = (
    srcRanches: RanchEntry[],
    srcPlants: PlantEntry[],
  ): string | null => {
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
    fresh.notes = '从「养殖消耗与动植物混养配比」按当前规则（食谱、孵化/失活/敲蛋方式、孵化加速、海马抽卵浆及副产物加工）一键生成。';
    setCustomModules((prev) => [fresh, ...prev]);
    setActiveCustomModuleId(fresh.id);
    return fresh.name;
  };

  const handleImportModuleToColony = (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => {
    setEnabledDlcs((prev) => {
      const set = new Set<DlcId>(prev);
      for (const d of requiredDlcs) set.add(d);
      return Array.from(set);
    });
    if (entries.length > 0) {
      setBuildings((prev) => [...entries, ...prev]);
    }
    if (extra?.ranches && extra.ranches.length > 0) {
      setRanches((prev) => [...extra.ranches!, ...prev]);
      setIncludeRanchesInLoop(true);
    }
    if (extra?.geysers && extra.geysers.length > 0) {
      setGeysers((prev) => [...extra.geysers!, ...prev]);
      setIncludeGeysersInLoop(true);
    }
    setActivePresetName(null);
  };

  const handleDesignModuleFromGeyser = (geyserId: string, count: number) => {
    setDesignerSeed({
      nodeId: `gey:${geyserId}`,
      amount: Math.max(1, count),
      direction: 'downstream',
      nonce: Date.now(),
    });
    setActiveTab('wiki_graph');
  };

  const handleChangeStockpile = (materialId: string, amount: number) => {
    setStockpiles((prev) => ({ ...prev, [materialId]: amount }));
  };

  const activeCustomModuleName =
    customModules.find((m) => m.id === activeCustomModuleId)?.name ||
    customModules[0]?.name ||
    '自定义模块';

  const markdownReport = useMemo(
    () =>
      generateMarkdownReport(
        enabledDlcs,
        timeUnit,
        duplicants,
        buildings,
        ranches,
        balance,
        stockpiles,
      ),
    [enabledDlcs, timeUnit, duplicants, buildings, ranches, balance, stockpiles],
  );

  const jsonConfig = useMemo(
    () =>
      JSON.stringify(
        {
          version: 'ONI-U60-Planner-1.1',
          enabledDlcs,
          timeUnit,
          duplicants,
          buildings,
          stockpiles,
          ranches,
          plants,
          geysers,
          customModules,
          activeCustomModuleId,
          includeRanchesInLoop,
          includeGeysersInLoop,
        },
        null,
        2,
      ),
    [
      enabledDlcs,
      timeUnit,
      duplicants,
      buildings,
      stockpiles,
      ranches,
      plants,
      geysers,
      customModules,
      activeCustomModuleId,
      includeRanchesInLoop,
      includeGeysersInLoop,
    ],
  );

  const handleImportJson = (raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: '配置必须为合法的 JSON 对象。' };
      }
      // Also allow importing an external Wiki Graph JSON directly if user pastes it here
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
        const res = validateExternalGraphJson(raw);
        if (res.ok) {
          setCustomExternalGraph(res.dataset);
          setActiveTab('wiki_graph');
          return { ok: true };
        }
      }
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
      setDuplicants(parsed.duplicants);
      setBuildings(parsed.buildings);
      setStockpiles(parsed.stockpiles || {});
      setRanches(Array.isArray(parsed.ranches) ? parsed.ranches : []);
      setPlants(Array.isArray(parsed.plants) ? parsed.plants : []);
      if (Array.isArray(parsed.geysers)) {
        setGeysers(parsed.geysers);
      }
      if (Array.isArray(parsed.customModules) && parsed.customModules.length > 0) {
        setCustomModules(parsed.customModules);
        setActiveCustomModuleId(
          parsed.activeCustomModuleId || parsed.customModules[0].id,
        );
      }
      if (typeof parsed.includeRanchesInLoop === 'boolean') {
        setIncludeRanchesInLoop(parsed.includeRanchesInLoop);
      }
      if (typeof parsed.includeGeysersInLoop === 'boolean') {
        setIncludeGeysersInLoop(parsed.includeGeysersInLoop);
      }
      setActivePresetName('已导入自定义配置');
      return { ok: true };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? `解析错误：${e.message}` : 'JSON 语法错误。',
      };
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-oni-bg text-oni-text flex flex-col">
      <TopControlBar
        enabledDlcs={enabledDlcs}
        onToggleDlc={handleToggleDlc}
        timeUnit={timeUnit}
        onChangeTimeUnit={setTimeUnit}
        themePref={themePref}
        onChangeThemePref={setThemePref}
        onLoadPreset={handleLoadPreset}
        onOpenExportModal={(tab) => {
          setExportModalTab(tab);
          setExportModalOpen(true);
        }}
        onToggleMobileNav={() => setMobileNavOpen((o) => !o)}
        activePresetName={activePresetName}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {!graphStandalone && (
          <Sidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            netPowerW={balance.netPowerW}
            netHeatKdtu={balance.netHeatKdtu}
            deficitCount={balance.deficitCount}
            enabledDlcCount={enabledDlcs.filter((d) => d !== 'industrial_rev').length}
            industrialRevEnabled={enabledDlcs.includes('industrial_rev')}
            mobileOpen={mobileNavOpen}
            onCloseMobile={() => setMobileNavOpen(false)}
          />
        )}

        <main className="flex-1 min-w-0 h-full p-4 sm:p-6 lg:p-7 overflow-y-auto">
          <div className={graphStandalone ? 'max-w-[1720px] mx-auto' : 'max-w-[1440px] mx-auto'}>
            {(activeTab === 'wiki_graph' || graphStandalone) && (
              <WikiGraphModule
                dataset={activeWikiGraph}
                isExternalDataset={Boolean(customExternalGraph)}
                onLoadExternalDataset={(ds) => setCustomExternalGraph(ds)}
                onResetDataset={() => setCustomExternalGraph(null)}
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                analyzedGeysers={geysers}
                customModules={customModules}
                activeCustomModuleId={activeCustomModuleId}
                onChangeCustomModules={setCustomModules}
                onSelectCustomModule={setActiveCustomModuleId}
                onOpenPlannerForModule={(modId) => {
                  setActiveCustomModuleId(modId);
                  setGraphStandalone(false);
                  setActiveTab('production');
                }}
                standaloneMode={graphStandalone}
                onToggleStandalone={handleToggleGraphStandalone}
                onImportBuildingsToColony={handleImportModuleToColony}
                externalSeed={designerSeed}
              />
            )}

            {activeTab === 'production' && !graphStandalone && (
              <ProductionPlannerModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                analyzedGeysers={geysers}
                customModules={customModules}
                activeCustomModuleId={activeCustomModuleId}
                onChangeCustomModules={setCustomModules}
                onSelectCustomModule={setActiveCustomModuleId}
                onOpenModuleInGraph={(modId) => {
                  setActiveCustomModuleId(modId);
                  setActiveTab('wiki_graph');
                }}
                onImportModuleToColony={handleImportModuleToColony}
              />
            )}

            {activeTab === 'geyser_calc' && !graphStandalone && (
              <GeyserCalculatorModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                geysers={geysers}
                onChangeGeysers={setGeysers}
                onDesignModuleFromGeyser={handleDesignModuleFromGeyser}
              />
            )}

            {activeTab === 'ranching' && !graphStandalone && (
              <RanchingModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                ranches={ranches}
                onChangeRanches={(next) => {
                  setRanches(next);
                  setActivePresetName(null);
                }}
                plants={plants}
                onChangePlants={(next) => {
                  setPlants(next);
                  setActivePresetName(null);
                }}
                includeRanchesInLoop={includeRanchesInLoop}
                onToggleIncludeRanches={setIncludeRanchesInLoop}
                activeCustomModuleName={activeCustomModuleName}
                onPushRanchToCurrentModule={handlePushRanchToCurrentModule}
                onCreateModuleFromRanch={handleCreateModuleFromRanch}
                onJumpToWorkbench={() => setActiveTab('production')}
              />
            )}

            {activeTab === 'material_loop' && !graphStandalone && (
              <MaterialLoopModule
                enabledDlcs={enabledDlcs}
                timeUnit={timeUnit}
                duplicants={duplicants}
                onChangeDuplicants={(next) => {
                  setDuplicants(next);
                  setActivePresetName(null);
                }}
                buildings={buildings}
                onChangeBuildings={(next) => {
                  setBuildings(next);
                  setActivePresetName(null);
                }}
                stockpiles={stockpiles}
                onChangeStockpile={handleChangeStockpile}
                includeRanchesInLoop={includeRanchesInLoop}
                onToggleIncludeRanches={setIncludeRanchesInLoop}
                ranchCount={ranches.length + plants.length}
                includeGeysersInLoop={includeGeysersInLoop}
                onToggleIncludeGeysers={setIncludeGeysersInLoop}
                geyserCount={geysers.reduce((sum, g) => sum + g.count, 0)}
                balance={balance}
              />
            )}

            {activeTab === 'reference' && !graphStandalone && (
              <MaterialReferenceModule enabledDlcs={enabledDlcs} />
            )}
          </div>
        </main>
      </div>

      <ExportImportModal
        open={exportModalOpen}
        initialTab={exportModalTab}
        markdownReport={markdownReport}
        jsonConfig={jsonConfig}
        onImportJson={handleImportJson}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}
