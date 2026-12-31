import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Cpu,
  Flame,
  Plus,
  Trash2,
  Users,
  Wrench,
  Zap,
  CheckCircle2,
} from 'lucide-react';
import {
  ALL_BUILDING_MAP,
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildingMap,
  getActiveBuildings,
  getBuildingRecipeGroupInfo,
} from '../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../data/critters';
import { isWildOnlyPlant } from '../data/envSpecs';
import { GEYSERS, GEYSER_MAP, createDefaultGeyserInstance } from '../data/geysers';
import { SUPPORT_TOOLS } from '../data/dlcs';
import { WIKI_PLANT_MAP } from '../data/plants';
import {
  BuildingEntry,
  ColonyModuleLink,
  DlcId,
  DuplicantConfig,
  GeyserInstance,
  MaterialState,
  NavTab,
  PlantEntry,
  RanchEntry,
  StochasticYieldMode,
  TimeUnit,
  UserCustomModule,
} from '../types/oni';
import {
  ColonyBalanceResult,
  formatFoodDualHint,
  formatRate,
  getSupportMultiplier,
  isStochasticBuilding,
  resolveBuildingEffectiveRecipe,
} from '../utils/calculations';
import { getBuildingDisplay } from '../utils/entityDisplay';
import {
  buildBuildingPickerOptions,
  buildColonyPickerContext,
  buildCritterPickerOptions,
  buildGeyserPickerOptions,
  buildPlantPickerOptions,
  resolveEffectivePickerValue,
  resolvePickerAddPlan,
} from '../utils/entityPickerOptions';
import {
  appendBuildingRecipeSlot,
  getBuildingSlots,
  hasMultipleRecipeSlots,
  pickSmartNextRecipeId,
} from '../utils/recipeGrouping';
import { BuildingFuelSelector } from './BuildingFuelSelector';
import { PlantMutationSelector } from './PlantMutationSelector';
import { SapTreeFoodSummaryCard } from './SapTreeFoodSummaryCard';
import { getPlantMutationSpec } from '../data/plants';
import { BuildingMultiRecipePanel } from './BuildingMultiRecipePanel';
import { BuildingRecipeSelector } from './BuildingRecipeSelector';
import { BuildingStagesToggle } from './BuildingStagesToggle';
import { BuildingStochasticTable } from './BuildingStochasticTable';
import { ConfirmActionButton } from './ConfirmActionButton';
import { EntityIcon } from './EntityIcon';
import { EntityLabel } from './EntityLabel';
import { EntityPicker } from './EntityPicker';
import { NumericInput } from './NumericInput';
import { StochasticYieldModeSwitch } from './StochasticYieldModeSwitch';
import { makeUniqueInstanceId } from '../utils/ledgerSanitizer';
import {
  MAX_UNLIMITED_PHASE_DUTY_PCT,
  clampBuildingDutyPct,
  isUnlimitedPhaseChangeRecipe,
} from '../utils/workbenchCalc';

interface MaterialLoopModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  stochasticYieldMode?: StochasticYieldMode;
  onChangeStochasticYieldMode?: (mode: StochasticYieldMode) => void;
  activeMapName: string;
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
  customModules: UserCustomModule[];
  includedModules: ColonyModuleLink[];
  onChangeIncludedModules: React.Dispatch<React.SetStateAction<ColonyModuleLink[]>>;
  onOpenModuleInWorkbench: (moduleId: string) => void;
  stockpiles: Record<string, number>;
  onChangeStockpile: (materialId: string, amount: number) => void;
  includeBuildingsInLoop: boolean;
  onToggleIncludeBuildings: (val: boolean) => void;
  includeRanchesInLoop: boolean;
  onToggleIncludeRanches: (val: boolean) => void;
  includePlantsInLoop: boolean;
  onToggleIncludePlants: (val: boolean) => void;
  ranchCount: number;
  plantCount: number;
  includeGeysersInLoop: boolean;
  onToggleIncludeGeysers: (val: boolean) => void;
  geyserCount: number;
  balance: ColonyBalanceResult;
  onClearLedger?: () => void;
  onNavigateTab: (tab: NavTab) => void;
}

export const MaterialLoopModule: React.FC<MaterialLoopModuleProps> = ({
  enabledDlcs,
  timeUnit,
  stochasticYieldMode = 'expected',
  onChangeStochasticYieldMode,
  activeMapName,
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
  customModules,
  includedModules,
  onChangeIncludedModules,
  onOpenModuleInWorkbench,
  stockpiles,
  onChangeStockpile,
  includeBuildingsInLoop,
  onToggleIncludeBuildings,
  includeRanchesInLoop,
  onToggleIncludeRanches,
  includePlantsInLoop,
  onToggleIncludePlants,
  ranchCount,
  plantCount,
  includeGeysersInLoop,
  onToggleIncludeGeysers,
  geyserCount,
  balance,
  onClearLedger,
  onNavigateTab,
}) => {
  const [selectedBuildingToAdd, setSelectedBuildingToAdd] = useState<string>('electrolyzer');
  const [selectedModuleToAdd, setSelectedModuleToAdd] = useState<string>('');
  const [selectedCritterToAdd, setSelectedCritterToAdd] = useState<string>('stone_hatch');
  const [selectedPlantToAdd, setSelectedPlantToAdd] = useState<string>('bristle_blossom');
  const [selectedGeyserToAdd, setSelectedGeyserToAdd] = useState<string>('cool_steam_vent');
  const [filterMode, setFilterMode] = useState<'all' | 'deficit' | MaterialState>('all');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const availableBuildings = useMemo(
    () => getActiveBuildings(enabledDlcs),
    [enabledDlcs],
  );
  const activeBuildingMap = useMemo(
    () => getActiveBuildingMap(enabledDlcs),
    [enabledDlcs],
  );
  const availableCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcs.includes(c.dlc)),
    [enabledDlcs],
  );
  const availablePlants = useMemo(
    () => Object.values(WIKI_PLANT_MAP).filter((p) => enabledDlcs.includes(p.dlc)),
    [enabledDlcs],
  );
  const availableGeysers = useMemo(
    () => GEYSERS.filter((g) => enabledDlcs.includes(g.dlc)),
    [enabledDlcs],
  );

  const colonyPickerContext = useMemo(
    () =>
      buildColonyPickerContext({
        rows: balance.rows,
        ranches,
        plants,
        enabledDlcs,
      }),
    [balance.rows, ranches, plants, enabledDlcs],
  );

  const buildingPickerOptions = useMemo(
    () => buildBuildingPickerOptions(availableBuildings, true, true, colonyPickerContext),
    [availableBuildings, colonyPickerContext],
  );
  const critterPickerOptions = useMemo(
    () => buildCritterPickerOptions(availableCritters, colonyPickerContext),
    [availableCritters, colonyPickerContext],
  );
  const plantPickerOptions = useMemo(
    () => buildPlantPickerOptions(availablePlants, colonyPickerContext),
    [availablePlants, colonyPickerContext],
  );
  const geyserPickerOptions = useMemo(
    () => buildGeyserPickerOptions(availableGeysers),
    [availableGeysers],
  );

  const effectiveSelectedCritterId = resolveEffectivePickerValue(
    selectedCritterToAdd,
    critterPickerOptions,
    availableCritters[0]?.id || '',
  );
  const effectiveSelectedPlantId = resolveEffectivePickerValue(
    selectedPlantToAdd,
    plantPickerOptions,
    availablePlants[0]?.id || '',
  );
  const effectiveSelectedGeyserId = availableGeysers.some((g) => g.id === selectedGeyserToAdd)
    ? selectedGeyserToAdd
    : availableGeysers[0]?.id || '';

  const handleAddCritter = () => {
    const plan = resolvePickerAddPlan(effectiveSelectedCritterId, critterPickerOptions);
    const spec = CRITTER_MAP[plan.entityId];
    if (!spec) return;
    const matchedDiet =
      plan.matchedDietId && spec.diets.some((d) => d.id === plan.matchedDietId)
        ? plan.matchedDietId
        : spec.diets[0]?.id || '';
    const maxStable = spec.tilesPerCritter > 0 ? Math.max(1, Math.floor(96 / spec.tilesPerCritter)) : 8;
    const fresh: RanchEntry = {
      instanceId: makeUniqueInstanceId('rn-loop'),
      critterId: spec.id,
      dietId: matchedDiet,
      count: plan.autoAlign?.suggestedCount ?? maxStable,
      tameHappy: true,
      aquaticGroomed: spec.isAquatic,
      plantMode: 'domestic',
      eggMode: 'hatch_meat',
      seaquineMilkMode: spec.id === 'seaquine' ? 'sustain_milk' : undefined,
    };
    onChangeRanches((prev) => [fresh, ...prev]);
  };

  const handleAddPlant = () => {
    const plan = resolvePickerAddPlan(effectiveSelectedPlantId, plantPickerOptions);
    const spec = WIKI_PLANT_MAP[plan.entityId];
    if (!spec) return;
    const fresh: PlantEntry = {
      instanceId: makeUniqueInstanceId('pl-loop'),
      plantId: spec.id,
      count: plan.autoAlign?.suggestedCount ?? 4,
      wild: isWildOnlyPlant(spec.id),
      flowerPot: false,
      farmerTouch: false,
    };
    onChangePlants((prev) => [fresh, ...prev]);
  };

  const handleAddGeyser = () => {
    const spec = GEYSER_MAP[effectiveSelectedGeyserId];
    if (!spec) return;
    const countSame = geysers.filter((g) => g.geyserId === spec.id).length;
    const fresh = createDefaultGeyserInstance(
      spec.id,
      `${spec.name.split('(')[0].trim()} #${countSame + 1}`,
    );
    onChangeGeysers((prev) => [fresh, ...prev]);
  };

  // Ensure selectedBuildingToAdd stays valid when DLC changes or recommendation set updates
  const effectiveSelectedId = resolveEffectivePickerValue(
    selectedBuildingToAdd,
    buildingPickerOptions,
    availableBuildings[0]?.id || 'electrolyzer',
  );

  const handleAddBuilding = () => {
    const plan = resolvePickerAddPlan(effectiveSelectedId, buildingPickerOptions);
    const recipe = activeBuildingMap[plan.entityId];
    if (!recipe) return;
    const align = plan.autoAlign;
    const newEntry: BuildingEntry = {
      instanceId: makeUniqueInstanceId('b'),
      buildingId: recipe.id,
      count: align?.suggestedCount ?? 1,
      uptimePercent: align?.suggestedUptimePercent ?? Math.round(recipe.defaultUptime * 100),
      ...(plan.matchedFuelId || align?.matchedFuelId
        ? { selectedFuelId: plan.matchedFuelId || align?.matchedFuelId }
        : {}),
      supportEnabled: false,
      supportStacks: 1,
    };
    onChangeBuildings((prev) => [newEntry, ...prev]);
  };

  const updateBuilding = (instanceId: string, patch: Partial<BuildingEntry>) => {
    onChangeBuildings((prev) =>
      prev.map((b) => (b.instanceId === instanceId ? { ...b, ...patch } : b)),
    );
  };

  const removeBuilding = (instanceId: string) => {
    onChangeBuildings((prev) => prev.filter((b) => b.instanceId !== instanceId));
  };

  const colonySuppliedMaterialIds = useMemo(() => {
    const s = new Set<string>();
    for (const row of balance.rows) {
      if (row.producedPerCycle > 0.001) s.add(row.materialId);
    }
    return s;
  }, [balance.rows]);

  const visibleRows = useMemo(() => {
    return balance.rows.filter((row) => {
      if (filterMode === 'all') return true;
      if (filterMode === 'deficit') return row.netPerCycle < -0.001;
      const mat = MATERIAL_MAP[row.materialId];
      return mat?.state === filterMode;
    });
  }, [balance.rows, filterMode]);

  const maxAbsFlow = useMemo(() => {
    let max = 1;
    for (const r of visibleRows) {
      const m = Math.max(r.producedPerCycle, r.consumedPerCycle);
      if (m > max) max = m;
    }
    return max;
  }, [visibleRows]);

  const bionicEnabled = enabledDlcs.includes('bionic');

  return (
    <div className="space-y-6">
      {/* Page Header & KPI Strip */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-oni-text-strong tracking-tight">
              基地综合收支总账 · <span className="text-oni-oxygen">{activeMapName}</span>
            </h1>
            <p className="text-xs text-oni-text-muted mt-0.5">
              汇总当前地图的复制人、生产建筑、动植物养殖与间歇泉净流量及库存耗尽预警。
            </p>
          </div>

          {onClearLedger && (
            <div className="shrink-0">
              <ConfirmActionButton
                label="清空当前总账"
                confirmLabel="再次点击确认清空"
                variant="danger"
                disabled={
                  duplicants.normalCount === 0 &&
                  duplicants.bionicCount === 0 &&
                  duplicants.flydoCount === 0 &&
                  buildings.length === 0 &&
                  ranches.length === 0 &&
                  plants.length === 0 &&
                  geysers.length === 0 &&
                  includedModules.length === 0
                }
                onConfirm={onClearLedger}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="inline-flex items-center gap-2 text-xs text-oni-text-body cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeBuildingsInLoop}
              onChange={(e) => onToggleIncludeBuildings(e.target.checked)}
              className="accent-[#00D2FF] w-3.5 h-3.5 rounded"
            />
            <span>计入独立建筑 ({buildings.length} 组)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-oni-text-body cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeGeysersInLoop}
              onChange={(e) => onToggleIncludeGeysers(e.target.checked)}
              className="accent-[#A78BFA] w-3.5 h-3.5 rounded"
            />
            <span>计入独立间歇泉 ({geyserCount} 座)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-oni-text-body cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeRanchesInLoop}
              onChange={(e) => onToggleIncludeRanches(e.target.checked)}
              className="accent-[#F59E0B] w-3.5 h-3.5 rounded"
            />
            <span>计入散养动物 ({ranchCount} 组)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-oni-text-body cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includePlantsInLoop}
              onChange={(e) => onToggleIncludePlants(e.target.checked)}
              className="accent-[#00E676] w-3.5 h-3.5 rounded"
            />
            <span>计入散种植物 ({plantCount} 组)</span>
          </label>
          {onChangeStochasticYieldMode &&
            (balance.rows.some((r) => r.hasStochasticSource) ||
              buildings.some(
                (b) =>
                  b.count > 0 &&
                  getBuildingSlots(b).some((s) => isStochasticBuilding(activeBuildingMap[s.buildingId])),
              ) ||
              includedModules.some(
                (l) =>
                  l.enabled &&
                  customModules.some(
                    (m) =>
                      m.id === l.moduleId &&
                      m.buildings.some(
                        (b) =>
                          b.count > 0 &&
                          getBuildingSlots(b).some((s) =>
                            isStochasticBuilding(activeBuildingMap[s.buildingId]),
                          ),
                      ),
                  ),
              )) && (
              <StochasticYieldModeSwitch
                mode={stochasticYieldMode}
                onChange={onChangeStochasticYieldMode}
              />
            )}
        </div>
      </div>

      {/* 4-Column Engineering KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>净电力平衡</span>
            <Zap className="w-3.5 h-3.5 text-oni-power" />
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tabular-nums ${
              balance.netPowerW >= 0 ? 'text-oni-power' : 'text-oni-heat'
            }`}
          >
            {balance.netPowerW >= 0 ? '+' : ''}
            {Math.round(balance.netPowerW).toLocaleString('en-US')}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">W</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-oni-text-subtle">
            发电 {Math.round(balance.powerProducedW)} W · 耗电 {Math.round(balance.powerConsumedW)} W
          </div>
        </div>

        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>总产热通量</span>
            <Flame className="w-3.5 h-3.5 text-oni-heat" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-text-strong">
            {balance.netHeatKdtu >= 0 ? '+' : ''}
            {balance.netHeatKdtu.toFixed(1)}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">kDTU/s</span>
          </div>
          <div className="mt-1 text-xs text-oni-text-subtle">
            折合约 {(balance.netHeatKdtu / 877.6).toFixed(2)} 台满载蒸汽涡轮删热
          </div>
        </div>

        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>殖民地人口与机械</span>
            <Users className="w-3.5 h-3.5 text-oni-oxygen" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-oxygen">
            {duplicants.normalCount + (bionicEnabled ? duplicants.bionicCount : 0)}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">名复制人</span>
          </div>
          <div className="mt-1 text-xs text-oni-text-subtle font-mono tabular-nums">
            普通 {duplicants.normalCount} · 仿生 {bionicEnabled ? duplicants.bionicCount : 0} · 飞度{' '}
            {bionicEnabled ? duplicants.flydoCount : 0}
          </div>
        </div>

        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>物质赤字预警</span>
            {balance.deficitCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-oni-heat" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-oni-bio" />
            )}
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tabular-nums ${
              balance.deficitCount > 0 ? 'text-oni-heat' : 'text-oni-bio'
            }`}
          >
            {balance.deficitCount}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">项赤字</span>
          </div>
          <div className="mt-1 text-xs text-oni-text-subtle">
            共追踪 {balance.rows.length} 种流通物质流
          </div>
        </div>
      </div>

      {/* Main Split: Left Configurator (Population + Buildings) | Right Balance Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column: Population & Production Sources */}
        <div className="xl:col-span-5 space-y-5">
          {/* Population Card */}
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-oni-text-strong">复制人与仿生体配置</h2>
              <span className="text-xs text-oni-text-subtle">
                普通耗氧+食物 · 仿生耗氧罐+能量块+润滑油
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Normal Dupes */}
              <div className="space-y-1.5">
                <label className="block text-xs text-oni-text-muted">普通复制人</label>
                <NumericInput
                  min={0}
                  max={200}
                  defaultValue={0}
                  value={duplicants.normalCount}
                  onChange={(val) =>
                    onChangeDuplicants({
                      ...duplicants,
                      normalCount: val,
                    })
                  }
                  ariaLabel="普通复制人数量"
                  className="w-full h-9 rounded-md border border-oni-border bg-oni-bg px-3 font-mono text-sm text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                />
                <div className="text-xs font-mono text-oni-text-subtle">
                  O2 {formatRate(60 * duplicants.normalOxygenModifier * duplicants.normalCount, 'oxygen', timeUnit)}
                </div>
              </div>

              {/* Bionic Dupes */}
              <div className={`space-y-1.5 ${!bionicEnabled ? 'opacity-45' : ''}`}>
                <label className="flex items-center gap-1 text-xs text-oni-power">
                  <Cpu className="w-3.5 h-3.5" />
                  <span>仿生复制人</span>
                </label>
                <NumericInput
                  min={0}
                  max={200}
                  defaultValue={0}
                  disabled={!bionicEnabled}
                  value={bionicEnabled ? duplicants.bionicCount : 0}
                  onChange={(val) =>
                    onChangeDuplicants({
                      ...duplicants,
                      bionicCount: val,
                    })
                  }
                  ariaLabel="仿生复制人数量"
                  className="w-full h-9 rounded-md border border-oni-border bg-oni-bg px-3 font-mono text-sm text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-power disabled:cursor-not-allowed"
                />
                <div className="text-xs font-mono text-oni-text-subtle">
                  {bionicEnabled
                    ? `${duplicants.bionicCount} 块电 · ${duplicants.bionicCount * 4} kg 润滑`
                    : '需启用仿生 DLC'}
                </div>
              </div>

              {/* Flydo */}
              <div
                className={`space-y-1.5 ${!bionicEnabled ? 'opacity-45' : ''}`}
                title="飞度机器人 (FetchDrone)：仿生增幅包 (DLC3) 的自主飞行搬运无人机，可自动搬运物品，每台消耗 0.5 块移动电源/周期"
              >
                <label className="block text-xs text-oni-text-muted">
                  飞度机器人 <span className="text-oni-text-subtle">(搬运机)</span>
                </label>
                <NumericInput
                  min={0}
                  max={200}
                  defaultValue={0}
                  disabled={!bionicEnabled}
                  value={bionicEnabled ? duplicants.flydoCount : 0}
                  onChange={(val) =>
                    onChangeDuplicants({
                      ...duplicants,
                      flydoCount: val,
                    })
                  }
                  ariaLabel="飞度机器人数量"
                  className="w-full h-9 rounded-md border border-oni-border bg-oni-bg px-3 font-mono text-sm text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-power disabled:cursor-not-allowed"
                />
                <div className="text-xs font-mono text-oni-text-subtle">
                  {bionicEnabled ? `${(duplicants.flydoCount * 0.5).toFixed(1)} 块能量块/周期` : '需启用仿生 DLC'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-oni-border">
              <div className="flex items-center gap-2 text-xs text-oni-text-muted">
                <span>耗氧特质:</span>
                <select
                  value={duplicants.normalOxygenModifier}
                  onChange={(e) =>
                    onChangeDuplicants({
                      ...duplicants,
                      normalOxygenModifier: Number(e.target.value),
                    })
                  }
                  className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                >
                  <option value={1}>标准 (100 g/s)</option>
                  <option value={0.5}>深潜肺 (50 g/s)</option>
                  <option value={1.5}>用嘴呼吸 (150 g/s)</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-oni-text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={duplicants.includeDupeFoodKcal}
                  onChange={(e) =>
                    onChangeDuplicants({
                      ...duplicants,
                      includeDupeFoodKcal: e.target.checked,
                    })
                  }
                  className="accent-[#00D2FF]"
                />
                计入 1,000 kcal/周期 食物需求
              </label>
            </div>
          </section>

          {/* Independent Custom Modules Linked to Colony Loop */}
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-oni-text-strong">
                  独立并入总账的工作台模块 ({includedModules.filter((m) => m.enabled).length}/
                  {includedModules.length})
                </h2>
                <p className="text-xs text-oni-text-subtle mt-0.5">
                  不同模块在此分开管理与独立开关，右侧明细按模块名称单独归因。
                </p>
              </div>
              {includedModules.length > 0 && (
                <ConfirmActionButton
                  label="清空模块"
                  confirmLabel="确认清空"
                  onConfirm={() => onChangeIncludedModules([])}
                />
              )}
            </div>

            {customModules.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  value={
                    selectedModuleToAdd && customModules.some((m) => m.id === selectedModuleToAdd)
                      ? selectedModuleToAdd
                      : customModules[0]?.id || ''
                  }
                  onChange={(e) => setSelectedModuleToAdd(e.target.value)}
                  aria-label="选择要独立并入总账的模块"
                  className="flex-1 min-w-0 h-8 rounded-md border border-oni-border bg-oni-bg px-3 text-ui text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                >
                  {customModules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (建筑{m.buildings.length} · 动物{m.critters.length} · 植物{m.plants.length})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const targetId =
                      selectedModuleToAdd && customModules.some((m) => m.id === selectedModuleToAdd)
                        ? selectedModuleToAdd
                        : customModules[0]?.id;
                    if (!targetId) return;
                    onChangeIncludedModules((prev) => {
                      const exists = prev.find((x) => x.moduleId === targetId);
                      if (exists) {
                        return prev.map((x) =>
                          x.moduleId === targetId ? { ...x, enabled: true } : x,
                        );
                      }
                      return [...prev, { moduleId: targetId, copies: 1, enabled: true }];
                    });
                  }}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  并入总账
                </button>
              </div>
            )}

            {includedModules.length === 0 ? (
              <div className="py-3 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded-md">
                尚未添加工作台模块。选择上方模块点击「并入总账」，各模块将互不混淆、独立统计。
              </div>
            ) : (
              <div className="space-y-2">
                {includedModules.map((link) => {
                  const mod = customModules.find((m) => m.id === link.moduleId);
                  if (!mod) return null;
                  const contentParts: string[] = [];
                  if (mod.buildings.length > 0) {
                    contentParts.push(
                      '建筑: ' +
                        mod.buildings
                          .map((b) => `${(activeBuildingMap[b.buildingId]?.name || b.buildingId).split('(')[0].trim()}×${Number((b.count * link.copies).toFixed(1))}`)
                          .join('、'),
                    );
                  }
                  if (mod.critters.length > 0) {
                    contentParts.push(
                      '动物: ' +
                        mod.critters
                          .map((c) => `${(CRITTER_MAP[c.critterId]?.name || c.critterId).split('(')[0].trim()}×${Number((c.count * link.copies).toFixed(1))}`)
                          .join('、'),
                    );
                  }
                  if (mod.plants.length > 0) {
                    contentParts.push(
                      '植物: ' +
                        mod.plants
                          .map((p) => `${(WIKI_PLANT_MAP[p.plantId]?.name || p.plantId).split('(')[0].trim()}×${Number((p.count * link.copies).toFixed(1))}`)
                          .join('、'),
                    );
                  }
                  if (mod.geysers.length > 0) {
                    contentParts.push(
                      '泉: ' +
                        mod.geysers
                          .map((g) => `${(g.customLabel || GEYSER_MAP[g.geyserId]?.name || g.geyserId).split('(')[0].trim()}×${Number((g.count * link.copies).toFixed(1))}`)
                          .join('、'),
                    );
                  }
                  return (
                    <div
                      key={link.moduleId}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-md border text-xs ${
                        link.enabled
                          ? 'border-oni-oxygen/40 bg-oni-oxygen/5'
                          : 'border-oni-border bg-oni-bg/40 opacity-60'
                      }`}
                    >
                      <label className="inline-flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={link.enabled}
                          onChange={(e) =>
                            onChangeIncludedModules((prev) =>
                              prev.map((x) =>
                                x.moduleId === link.moduleId
                                  ? { ...x, enabled: e.target.checked }
                                  : x,
                              ),
                            )
                          }
                          className="accent-[#00D2FF]"
                        />
                        <div className="min-w-0">
                          <div className="text-ui font-semibold text-oni-text-strong truncate">
                            <span className="text-xs font-normal text-oni-oxygen mr-1">模块 ·</span>
                            {mod.name}
                            {link.copies > 1 && (
                              <span className="ml-1.5 text-xs font-mono text-oni-power">
                                ×{Number(link.copies.toFixed(1))}套
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-oni-text-subtle leading-snug mt-0.5">
                            {contentParts.length > 0 ? `内含：${contentParts.join(' | ')}` : '空模块'}
                          </div>
                        </div>
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeIncludedModules((prev) =>
                              prev.map((x) =>
                                x.moduleId === link.moduleId
                                  ? { ...x, copies: Math.max(0.1, Number((x.copies - 1).toFixed(1))) }
                                  : x,
                              ),
                            )
                          }
                          aria-label={`减少${mod.name}套数`}
                          className="w-7 h-7 rounded-md border border-oni-border bg-oni-bg hover:border-oni-oxygen text-xs font-mono text-oni-text-strong"
                        >
                          -
                        </button>
                        <NumericInput
                          min={0.1}
                          max={99}
                          step={1}
                          defaultValue={1}
                          allowDecimal
                          value={link.copies}
                          onChange={(val) =>
                            onChangeIncludedModules((prev) =>
                              prev.map((x) =>
                                x.moduleId === link.moduleId ? { ...x, copies: val } : x,
                              ),
                            )
                          }
                          ariaLabel={`${mod.name}套数`}
                          className="w-12 h-7 text-center rounded-md border border-oni-border bg-oni-surface px-1 font-mono text-xs text-oni-text-strong tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onChangeIncludedModules((prev) =>
                              prev.map((x) =>
                                x.moduleId === link.moduleId
                                  ? { ...x, copies: Math.min(99, Number((x.copies + 1).toFixed(1))) }
                                  : x,
                              ),
                            )
                          }
                          aria-label={`增加${mod.name}套数`}
                          className="w-7 h-7 rounded-md border border-oni-border bg-oni-bg hover:border-oni-oxygen text-xs font-mono text-oni-text-strong"
                        >
                          +
                        </button>
                        <span className="text-xs text-oni-text-subtle mr-0.5">套</span>
                        <button
                          type="button"
                          onClick={() => onOpenModuleInWorkbench(mod.id)}
                          className="h-7 px-2 rounded-md border border-oni-border bg-oni-bg hover:border-oni-oxygen text-xs text-oni-oxygen"
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeIncludedModules((prev) =>
                              prev.filter((x) => x.moduleId !== link.moduleId),
                            )
                          }
                          className="p-1.5 text-oni-text-subtle hover:text-oni-heat"
                          title="从总账移出此模块"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Production & Consumption Buildings (hidden & excluded when includeBuildingsInLoop is OFF) */}
          {includeBuildingsInLoop && (
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-semibold text-oni-text-strong">独立建筑·未编入模块</h2>
                <span className="text-xs font-mono text-oni-text-subtle">
                  共 {buildings.filter((b) => enabledDlcs.includes((activeBuildingMap[b.buildingId] || ALL_BUILDING_MAP[b.buildingId])?.dlc || 'base')).length} 组启用
                </span>
              </div>
              {buildings.length > 0 && (
                <ConfirmActionButton
                  label="清空建筑"
                  confirmLabel="确认清空"
                  onConfirm={() => onChangeBuildings([])}
                />
              )}
            </div>

            {/* Add Building Bar */}
            <div className="flex items-center gap-2">
              <EntityPicker
                mode="desktop"
                options={buildingPickerOptions}
                value={effectiveSelectedId}
                onChange={setSelectedBuildingToAdd}
                title="选择要添加的独立建筑"
                searchPlaceholder="搜建筑名称或原料/产出..."
                ariaLabel="选择要添加的建筑"
                accentClass="focus:border-oni-oxygen"
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddBuilding}
                className="inline-flex items-center gap-1 h-9 px-3 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                添加建筑
              </button>
            </div>

            {/* Active Buildings List */}
            {buildings.length === 0 ? (
              <div className="py-8 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded-md">
                尚未添加生产建筑。请从上方下拉框添加建筑，或在「模块工作台」点击并入总账。
              </div>
            ) : (
              <div className="divide-y divide-oni-border max-h-[600px] overflow-y-auto pr-1">
                {buildings.map((entry) => {
                  const rawRecipe =
                    activeBuildingMap[entry.buildingId] || ALL_BUILDING_MAP[entry.buildingId];
                  if (!rawRecipe) {
                    return (
                      <div
                        key={entry.instanceId}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs opacity-70"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-oni-text-strong">{entry.buildingId}</span>
                          <span className="ml-2 text-oni-heat">（已失效或未知配方）</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeBuilding(entry.instanceId)}
                          aria-label={`移除 ${entry.buildingId}`}
                          className="p-1.5 text-oni-text-subtle hover:text-oni-heat transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  }
                  const recipe =
                    resolveBuildingEffectiveRecipe(rawRecipe, entry, stochasticYieldMode) ||
                    rawRecipe;
                  const dlcActive = Boolean(activeBuildingMap[entry.buildingId]) && enabledDlcs.includes(recipe.dlc);
                  const supportInfo = recipe.supportCategory
                    ? SUPPORT_TOOLS[recipe.supportCategory]
                    : null;
                  const mult = getSupportMultiplier(entry);
                  const recipeGroup = getBuildingRecipeGroupInfo(entry.buildingId, enabledDlcs);
                  const isMultiRecipe = Boolean(recipeGroup && hasMultipleRecipeSlots(entry));
                  const slots = isMultiRecipe ? getBuildingSlots(entry) : [];
                  const isUnlimitedPhase = isUnlimitedPhaseChangeRecipe(recipe);
                  const allSlotsUnlimited = isMultiRecipe
                    ? slots.every((s) => {
                        const sr = activeBuildingMap[s.buildingId];
                        return isUnlimitedPhaseChangeRecipe(sr);
                      })
                    : isUnlimitedPhase;
                  const manualSumPct = isMultiRecipe
                    ? slots.reduce(
                        (acc, s) =>
                          acc + clampBuildingDutyPct(s.uptimePercent, activeBuildingMap[s.buildingId]),
                        0,
                      )
                    : entry.uptimePercent;
                  const handleAddExtra =
                    recipeGroup && !recipe.logisticsSpec
                      ? () => {
                          const existingIds = getBuildingSlots(entry).map((s) => s.buildingId);
                          const nextId = pickSmartNextRecipeId(
                            recipeGroup,
                            existingIds,
                            colonySuppliedMaterialIds,
                          );
                          if (!nextId) return;
                          const remPct = Math.max(10, Math.min(50, Math.round(100 - entry.uptimePercent)));
                          onChangeBuildings((prev) =>
                            prev.map((b) =>
                              b.instanceId === entry.instanceId
                                ? appendBuildingRecipeSlot(b, {
                                    buildingId: nextId,
                                    uptimePercent: remPct,
                                    autoDutyFromFlow: false,
                                  })
                                : b,
                            ),
                          );
                        }
                      : undefined;

                  return (
                    <div
                      key={entry.instanceId}
                      className={`py-3 space-y-2 ${!dlcActive ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <EntityLabel display={getBuildingDisplay(recipe)} size="sm" />
                            {isMultiRecipe && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-oxygen/12 text-xs font-medium text-oni-oxygen tabular-nums leading-none">
                                多配方并行 ({slots.length})
                              </span>
                            )}
                            {recipe.u60Highlight && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-oxygen/10 text-xs font-medium text-oni-oxygen leading-none">
                                {recipe.u60Highlight}
                              </span>
                            )}
                            {!dlcActive && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-heat/10 text-xs font-medium text-oni-heat leading-none">
                                所属 DLC 未启用
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-oni-text-subtle mt-0.5 tabular-nums">
                            {recipe.powerW < 0
                              ? `发电 +${Math.abs(recipe.powerW)} W`
                              : `耗电 ${recipe.powerW} W`}{' '}
                            · 产热 {recipe.heatKdtu} kDTU/s
                            {isMultiRecipe && (
                              <span
                                className={
                                  !allSlotsUnlimited && manualSumPct > 100.5
                                    ? 'text-oni-heat'
                                    : 'text-oni-oxygen'
                                }
                              >
                                {' '}
                                · 合计效率 {Math.round(manualSumPct)}%
                                {!allSlotsUnlimited && manualSumPct > 100.5
                                  ? '（超载限产至100%）'
                                  : ''}
                              </span>
                            )}
                            {mult > 1 && (
                              <span className="text-oni-bio">
                                {' '}
                                · 实际吞吐倍率 ×{mult.toFixed(2)}
                              </span>
                            )}
                          </div>
                          {!isMultiRecipe && recipeGroup && (
                            <BuildingRecipeSelector
                              mode="desktop"
                              compact
                              recipeGroup={recipeGroup}
                              value={entry.buildingId}
                              availableInputIds={colonySuppliedMaterialIds}
                              timeUnit={timeUnit}
                              onChange={(nextId) =>
                                updateBuilding(entry.instanceId, {
                                  buildingId: nextId,
                                  enabledStages: undefined,
                                  stageConfigs: undefined,
                                })
                              }
                              onAddExtraRecipe={handleAddExtra}
                              className="mt-1"
                            />
                          )}
                          {!isMultiRecipe && rawRecipe.fuelOptions && rawRecipe.fuelOptions.length > 1 && (
                            <BuildingFuelSelector
                              recipe={rawRecipe}
                              selectedFuelId={entry.selectedFuelId}
                              onChange={(nextFuelId) =>
                                updateBuilding(entry.instanceId, { selectedFuelId: nextFuelId })
                              }
                              className="mt-1.5"
                            />
                          )}
                          {!isMultiRecipe && rawRecipe.stages && rawRecipe.stages.length > 0 && (
                            <BuildingStagesToggle
                              recipe={rawRecipe}
                              enabledStages={entry.enabledStages}
                              entry={entry}
                              enableAutoDuty={false}
                              onChange={(nextStages) =>
                                updateBuilding(entry.instanceId, { enabledStages: nextStages })
                              }
                              onChangeStageConfigs={(nextStageConfigs, nextEnabledStages) =>
                                updateBuilding(entry.instanceId, {
                                  stageConfigs: nextStageConfigs,
                                  enabledStages: nextEnabledStages,
                                  autoDutyFromFlow: false,
                                })
                              }
                            />
                          )}
                          {!isMultiRecipe && (
                            <BuildingStochasticTable
                              recipe={rawRecipe}
                              yieldMode={stochasticYieldMode}
                              timeUnit={timeUnit}
                              flowScale={entry.count * (entry.uptimePercent / 100) * mult}
                            />
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeBuilding(entry.instanceId)}
                          aria-label={`移除 ${recipe.name}`}
                          className="p-1 text-oni-text-subtle hover:text-oni-heat transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Controls Row: Count + Uptime + Support Building */}
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="text-oni-text-muted">数量</span>
                          <NumericInput
                            min={1}
                            max={200}
                            defaultValue={1}
                            value={entry.count}
                            onChange={(val) => updateBuilding(entry.instanceId, { count: val })}
                            ariaLabel={`${recipe.name}数量`}
                            className="w-16 h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                          />
                        </div>

                        {!isMultiRecipe && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-oni-text-muted">
                              {isUnlimitedPhase ? '相变倍率' : '运行效率'}
                            </span>
                            <NumericInput
                              min={0}
                              max={isUnlimitedPhase ? MAX_UNLIMITED_PHASE_DUTY_PCT : 100}
                              step={5}
                              defaultValue={100}
                              allowDecimal
                              value={entry.uptimePercent}
                              onChange={(val) =>
                                updateBuilding(entry.instanceId, { uptimePercent: val })
                              }
                              ariaLabel={isUnlimitedPhase ? `${recipe.name}相变倍率` : `${recipe.name}运行效率`}
                              className="w-16 h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                            />
                            <span className="text-oni-text-subtle font-mono">%</span>
                          </div>
                        )}

                        {supportInfo && (
                          <div className="flex items-center gap-2 ml-auto">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-oni-bio">
                              <input
                                type="checkbox"
                                checked={entry.supportEnabled}
                                onChange={(e) =>
                                  updateBuilding(entry.instanceId, {
                                    supportEnabled: e.target.checked,
                                  })
                                }
                                className="accent-[#00E676]"
                              />
                              <Wrench className="w-3.5 h-3.5" />
                              <span>
                                {supportInfo.name} (+{Math.round(supportInfo.speedBonusPerUnit * 100)}%)
                              </span>
                            </label>

                            {supportInfo.stackable && entry.supportEnabled && (
                              <select
                                value={entry.supportStacks}
                                aria-label="研究工具叠加数量"
                                onChange={(e) =>
                                  updateBuilding(entry.instanceId, {
                                    supportStacks: Number(e.target.value),
                                  })
                                }
                                className="h-8 rounded-md border border-oni-bio/50 bg-oni-bg px-2 font-mono text-xs text-oni-bio focus:outline-none"
                              >
                                {[1, 2, 3, 4].map((n) => (
                                  <option key={n} value={n}>
                                    叠加×{n} (+{n * 20}%)
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}
                      </div>

                      {isMultiRecipe && recipeGroup && (
                        <BuildingMultiRecipePanel
                          entry={entry}
                          recipeGroup={recipeGroup}
                          activeBuildingMap={activeBuildingMap}
                          availableInputIds={colonySuppliedMaterialIds}
                          timeUnit={timeUnit}
                          stochasticYieldMode={stochasticYieldMode}
                          supportMultiplier={mult}
                          enableAutoDuty={false}
                          mode="desktop"
                          onUpdateEntry={(updater) =>
                            onChangeBuildings((prev) =>
                              prev.map((b) =>
                                b.instanceId === entry.instanceId ? updater(b) : b,
                              ),
                            )
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}

          {/* Synced Critters & Plants Section in Colony Loop (hidden when both toggles are OFF) */}
          {(includeRanchesInLoop || includePlantsInLoop) && (
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-oni-text-strong">
                  散养动植物清单·总账独立管理 (
                  {includeRanchesInLoop ? `${ranches.length} 动物` : ''}
                  {includeRanchesInLoop && includePlantsInLoop ? ' · ' : ''}
                  {includePlantsInLoop ? `${plants.length} 植物` : ''})
                </h2>
                <p className="text-xs text-oni-text-subtle mt-0.5">
                  与「动植物养殖」草稿区隔离，可在本页直接维护，或在养殖草稿区点击「并入总账」导入。
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                {includeRanchesInLoop && ranches.length > 0 && (
                  <ConfirmActionButton
                    label="清空动物"
                    confirmLabel="确认清空"
                    onConfirm={() => onChangeRanches([])}
                  />
                )}
                {includePlantsInLoop && plants.length > 0 && (
                  <ConfirmActionButton
                    label="清空植物"
                    confirmLabel="确认清空"
                    onConfirm={() => onChangePlants([])}
                  />
                )}
                <button
                  type="button"
                  onClick={() => onNavigateTab('ranching')}
                  className="h-8 px-2.5 rounded-md border border-oni-border bg-oni-bg hover:border-oni-oxygen text-xs text-oni-oxygen shrink-0 transition-colors"
                >
                  打开养殖草稿区 →
                </button>
              </div>
            </div>

            {includeRanchesInLoop && availableCritters.length > 0 && (
              <div className="flex items-center gap-2">
                <EntityPicker
                  mode="desktop"
                  options={critterPickerOptions}
                  value={effectiveSelectedCritterId}
                  onChange={setSelectedCritterToAdd}
                  title="选择要添加的散养小动物"
                  searchPlaceholder="搜动物名称或产出..."
                  ariaLabel="选择要添加的散养小动物"
                  accentClass="focus:border-oni-power"
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={handleAddCritter}
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-md bg-oni-power/20 hover:bg-oni-power/30 border border-oni-power/40 text-xs font-semibold text-oni-power whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  添加动物
                </button>
              </div>
            )}

            {includePlantsInLoop && availablePlants.length > 0 && (
              <div className="flex items-center gap-2">
                <EntityPicker
                  mode="desktop"
                  options={plantPickerOptions}
                  value={effectiveSelectedPlantId}
                  onChange={setSelectedPlantToAdd}
                  title="选择要添加的散种植物"
                  searchPlaceholder="搜植物名称或产出..."
                  ariaLabel="选择要添加的散种植物"
                  accentClass="focus:border-oni-bio"
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={handleAddPlant}
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-md bg-oni-bio/20 hover:bg-oni-bio/30 border border-oni-bio/40 text-xs font-semibold text-oni-bio whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  添加植物
                </button>
              </div>
            )}

            {(!includeRanchesInLoop || ranches.length === 0) &&
            (!includePlantsInLoop || plants.length === 0) ? (
              <div className="py-4 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded-md">
                当前地图暂无已开启的散养小动物或农作物。请点击右上角「前往种养页细调」。
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {includeRanchesInLoop &&
                  ranches.map((r) => {
                  const spec = CRITTER_MAP[r.critterId];
                  const diet = spec?.diets.find((d) => d.id === r.dietId) || spec?.diets[0];
                  return (
                    <div
                      key={r.instanceId}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-oni-border bg-oni-bg/60 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <EntityIcon
                          category="critter"
                          entityId={r.critterId}
                          iconKey={spec?.iconKey}
                          name={spec?.name || r.critterId}
                          accentColor="var(--oni-bio)"
                          size={32}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-ui font-medium text-oni-text-strong truncate">
                            <span className="text-xs text-oni-power mr-1">动物 ·</span>
                            {spec?.name || r.critterId}
                            <span className="ml-1.5 text-xs text-oni-text-subtle font-normal">
                              {r.tameHappy ? '驯化' : '野生'}
                            </span>
                          </div>
                          {diet && (
                            <div className="text-xs text-oni-text-subtle truncate">
                              食谱：{diet.label}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <NumericInput
                          min={0}
                          max={500}
                          defaultValue={1}
                          value={r.count}
                          onChange={(val) =>
                            onChangeRanches((prev) =>
                              prev.map((item) =>
                                item.instanceId === r.instanceId ? { ...item, count: val } : item,
                              ),
                            )
                          }
                          ariaLabel={`${spec?.name || r.critterId}数量`}
                          className="w-14 h-7 rounded-md border border-oni-border bg-oni-surface px-2 font-mono text-xs text-oni-text-strong tabular-nums"
                        />
                        <span className="text-xs text-oni-text-subtle">只</span>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeRanches((prev) =>
                              prev.filter((item) => item.instanceId !== r.instanceId),
                            )
                          }
                          className="p-1 text-oni-text-subtle hover:text-oni-heat"
                          title="移除此动物"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {includePlantsInLoop &&
                  plants.map((p) => {
                  const spec = WIKI_PLANT_MAP[p.plantId];
                  const spacedOutEnabled = enabledDlcs.includes('spaced_out');
                  const modeLabel = p.wild ? '野生' : p.flowerPot ? '花盆' : '培育';
                  const activeMut =
                    spacedOutEnabled && p.mutation && p.mutation !== 'original'
                      ? getPlantMutationSpec(p.mutation)
                      : null;
                  return (
                    <div
                      key={p.instanceId}
                      className="flex flex-col gap-2 px-3 py-2 rounded-md border border-oni-border bg-oni-bg/60 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <EntityIcon
                            category="plant"
                            entityId={p.plantId}
                            iconKey={spec?.iconKey}
                            name={spec?.name || p.plantId}
                            accentColor="var(--oni-teal)"
                            size={32}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-ui font-medium text-oni-text-strong truncate">
                              <span className="text-xs text-oni-bio mr-1">植物 ·</span>
                              {spec?.name || p.plantId}
                              <span className="ml-1.5 text-xs text-oni-text-subtle font-normal">
                                {modeLabel}
                              </span>
                              {activeMut && activeMut.id !== 'original' && (
                                <span className="ml-1.5 text-xs text-oni-rad font-medium">
                                  · 变异·{activeMut.name}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <NumericInput
                            min={0}
                            max={500}
                            defaultValue={1}
                            value={p.count}
                            onChange={(val) =>
                              onChangePlants((prev) =>
                                prev.map((item) =>
                                  item.instanceId === p.instanceId ? { ...item, count: val } : item,
                                ),
                              )
                            }
                            ariaLabel={`${spec?.name || p.plantId}株数`}
                            className="w-14 h-7 rounded-md border border-oni-border bg-oni-surface px-2 font-mono text-xs text-oni-text-strong tabular-nums"
                          />
                          <span className="text-xs text-oni-text-subtle">株</span>
                          <button
                            type="button"
                            onClick={() =>
                              onChangePlants((prev) =>
                                prev.filter((item) => item.instanceId !== p.instanceId),
                              )
                            }
                            className="p-1 text-oni-text-subtle hover:text-oni-heat"
                            title="移除此植物"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <PlantMutationSelector
                        plantId={p.plantId}
                        mutation={p.mutation}
                        enabledDlcs={enabledDlcs}
                        onChange={(nextMutation) =>
                          onChangePlants((prev) =>
                            prev.map((item) =>
                              item.instanceId === p.instanceId
                                ? { ...item, mutation: nextMutation }
                                : item,
                            ),
                          )
                        }
                        compact
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}

          {includeGeysersInLoop && (
            <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-oni-text-strong">
                    独立间歇泉·未编入模块 ({geysers.reduce((s, g) => s + g.count, 0)} 座)
                  </h2>
                  <p className="text-xs text-oni-text-subtle mt-0.5">
                    可直接添加标准参数间歇泉/火山，或前往间歇泉专页填写实测喷发参数。
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {geysers.length > 0 && (
                    <ConfirmActionButton
                      label="清空泉源"
                      confirmLabel="确认清空"
                      onConfirm={() => onChangeGeysers([])}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigateTab('geyser_calc')}
                    className="h-8 px-2.5 rounded-md border border-oni-border bg-oni-bg hover:border-oni-oxygen text-xs text-oni-oxygen shrink-0 transition-colors"
                  >
                    管理间歇泉 →
                  </button>
                </div>
              </div>

              {availableGeysers.length > 0 && (
                <div className="flex items-center gap-2">
                  <EntityPicker
                    mode="desktop"
                    options={geyserPickerOptions}
                    value={effectiveSelectedGeyserId}
                    onChange={setSelectedGeyserToAdd}
                    title="选择要添加的独立间歇泉"
                    searchPlaceholder="搜间歇泉或产出物质..."
                    ariaLabel="选择要添加的独立间歇泉"
                    accentClass="focus:border-oni-oxygen"
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={handleAddGeyser}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-md bg-oni-oxygen/20 hover:bg-oni-oxygen/30 border border-oni-oxygen/40 text-xs font-semibold text-oni-oxygen whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加间歇泉
                  </button>
                </div>
              )}

              {geysers.length === 0 ? (
                <div className="py-3 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded-md">
                  当前地图暂无独立间歇泉，可从上方添加或前往「间歇泉计算」页配置。
                </div>
              ) : (
                <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                  {geysers.map((g) => {
                    const spec = GEYSER_MAP[g.geyserId];
                    return (
                      <div
                        key={g.instanceId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-oni-border bg-oni-bg/60 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <EntityIcon
                            category="geyser"
                            entityId={g.geyserId}
                            iconKey={spec?.iconKey}
                            name={g.customLabel || spec?.name || g.geyserId}
                            accentColor="var(--oni-mod)"
                            size={32}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-ui font-medium text-oni-text-strong truncate">
                              <span className="text-xs text-[#A78BFA] mr-1">泉 ·</span>
                              {g.customLabel || spec?.name || g.geyserId}
                            </div>
                            <div className="text-xs text-oni-text-subtle truncate">
                              喷发 {g.eruptionRateGs} g/s · 调谐×{g.geotunerCount || 0}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <NumericInput
                            min={1}
                            max={20}
                            defaultValue={1}
                            value={g.count}
                            onChange={(val) =>
                              onChangeGeysers((prev) =>
                                prev.map((item) =>
                                  item.instanceId === g.instanceId ? { ...item, count: val } : item,
                                ),
                              )
                            }
                            ariaLabel={`${g.customLabel || spec?.name || g.geyserId}座数`}
                            className="w-12 h-7 rounded-md border border-oni-border bg-oni-surface px-2 font-mono text-xs text-oni-text-strong tabular-nums"
                          />
                          <span className="text-xs text-oni-text-subtle">座</span>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeGeysers((prev) =>
                                prev.filter((item) => item.instanceId !== g.instanceId),
                              )
                            }
                            className="p-1 text-oni-text-subtle hover:text-oni-heat"
                            title="移除此间歇泉"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Real-Time Balance Chart & Deficit Stockpile Countdown */}
        <section className="xl:col-span-7 rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
          <div className="p-4 border-b border-oni-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-oni-text-strong">
                实时物质净收支与耗尽预警
              </h2>
              <p className="text-xs text-oni-text-subtle mt-0.5">
                输入赤字资源的当前库存（kg 或原生单位），自动推算距离耗尽的剩余周期。点击行可查看产出/消耗明细。
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="inline-flex items-center gap-1 rounded-md border border-oni-border bg-oni-bg p-0.5 overflow-x-auto">
              {(
                [
                  ['all', '全部'],
                  ['deficit', `赤字 (${balance.deficitCount})`],
                  ['gas', '气体'],
                  ['liquid', '液体'],
                  ['solid', '固体'],
                  ['special', '能量/辐射'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterMode(id)}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === id
                      ? id === 'deficit'
                        ? 'bg-oni-heat/20 text-oni-heat'
                        : 'bg-oni-oxygen/15 text-oni-oxygen'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {balance.sapTreeFoodConsumptions.length > 0 && (
            <div className="p-3 border-b border-oni-border bg-oni-bg/40">
              <SapTreeFoodSummaryCard
                rows={balance.sapTreeFoodConsumptions}
                timeUnit={timeUnit}
              />
            </div>
          )}

          {visibleRows.length === 0 ? (
            <div className="p-10 text-center text-xs text-oni-text-subtle">
              当前筛选条件下无物质收支记录。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-oni-border bg-oni-surface-alt text-xs font-medium text-oni-text-muted">
                    <th className="py-2.5 px-4">物质名称</th>
                    <th className="py-2.5 px-3 text-right">总产出</th>
                    <th className="py-2.5 px-3 text-right">总消耗</th>
                    <th className="py-2.5 px-3 min-w-[140px]">双向收支条</th>
                    <th className="py-2.5 px-3 text-right">净收支</th>
                    <th className="py-2.5 px-4 text-right">库存 / 剩余周期</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-oni-border text-xs">
                  {visibleRows.map((row) => {
                    const mat = MATERIAL_MAP[row.materialId];
                    const isDeficit = row.netPerCycle < -0.001;
                    const isBalanced = Math.abs(row.netPerCycle) <= 0.001;
                    const isExpanded = expandedRow === row.materialId;

                    // Bidirectional bar ratio (0..100%)
                    const prodPct = Math.min(100, (row.producedPerCycle / maxAbsFlow) * 100);
                    const consPct = Math.min(100, (row.consumedPerCycle / maxAbsFlow) * 100);

                    const stockVal = stockpiles[row.materialId] ?? 0;
                    const cyclesRemaining =
                      isDeficit && stockVal > 0
                        ? stockVal / Math.abs(row.netPerCycle)
                        : null;

                    return (
                      <React.Fragment key={row.materialId}>
                        <tr
                          onClick={() =>
                            setExpandedRow(isExpanded ? null : row.materialId)
                          }
                          className={`cursor-pointer transition-colors ${
                            isDeficit
                              ? 'bg-oni-heat/[0.05] hover:bg-oni-heat/[0.09]'
                              : 'hover:bg-oni-surface-hover'
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-oni-text-subtle shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-oni-text-subtle shrink-0" />
                              )}
                              <EntityIcon
                                category="material"
                                entityId={row.materialId}
                                iconKey={mat?.iconKey}
                                name={mat?.name || row.materialId}
                                size={32}
                              />
                              <div>
                                <div className="text-ui font-medium text-oni-text-strong whitespace-nowrap">
                                  {mat?.name || row.materialId}
                                </div>
                                <div className="text-xs text-oni-text-subtle">
                                  {mat?.category || '物质'}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-oni-bio whitespace-nowrap">
                            <div>
                              {row.producedPerCycle > 0
                                ? formatRate(row.producedPerCycle, row.materialId, timeUnit)
                                : '—'}
                            </div>
                            {row.hasStochasticSource &&
                              row.minProducedPerCycle !== undefined &&
                              row.maxProducedPerCycle !== undefined && (
                                <div className="text-xs text-oni-text-subtle">
                                  {formatRate(row.minProducedPerCycle, row.materialId, timeUnit)}~
                                  {formatRate(row.maxProducedPerCycle, row.materialId, timeUnit)}
                                </div>
                              )}
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-oni-text-body whitespace-nowrap">
                            <div>
                              {row.consumedPerCycle > 0
                                ? formatRate(row.consumedPerCycle, row.materialId, timeUnit)
                                : '—'}
                            </div>
                            {row.consumedPerCycle > 0 && (() => {
                              const dualHint = formatFoodDualHint(
                                row.materialId,
                                row.consumedPerCycle,
                                timeUnit,
                                balance.sapTreeFoodConsumptions,
                              );
                              return dualHint ? (
                                <div className="text-[11px] text-oni-text-subtle">{dualHint}</div>
                              ) : null;
                            })()}
                          </td>

                          {/* Bidirectional Bar */}
                          <td className="py-2.5 px-3">
                            <div className="grid grid-cols-2 items-center gap-1 h-3">
                              {/* Left: Consumption (grows right-to-left) */}
                              <div className="flex justify-end bg-oni-bg h-2 rounded-xs overflow-hidden">
                                <div
                                  className="h-full bg-oni-heat/75"
                                  style={{ width: `${consPct}%` }}
                                />
                              </div>
                              {/* Right: Production (grows left-to-right) */}
                              <div className="flex justify-start bg-oni-bg h-2 rounded-xs overflow-hidden">
                                <div
                                  className="h-full bg-oni-bio/80"
                                  style={{ width: `${prodPct}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td
                            className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                              isDeficit
                                ? 'text-oni-heat'
                                : isBalanced
                                  ? 'text-oni-text-muted'
                                  : 'text-oni-bio'
                            }`}
                          >
                            <div>
                              {isDeficit && '▼ '}
                              {!isDeficit && !isBalanced && '▲ '}
                              {formatRate(row.netPerCycle, row.materialId, timeUnit, true)}
                            </div>
                            {!isBalanced && (() => {
                              const dualHint = formatFoodDualHint(
                                row.materialId,
                                row.netPerCycle,
                                timeUnit,
                                balance.sapTreeFoodConsumptions,
                              );
                              return dualHint ? (
                                <div className="text-[11px] font-normal text-oni-text-subtle">
                                  {dualHint}
                                </div>
                              ) : null;
                            })()}
                          </td>

                          <td
                            className="py-2.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isDeficit ? (
                              <div className="flex items-center justify-end gap-2">
                                <NumericInput
                                  min={0}
                                  max={1000000000}
                                  defaultValue={0}
                                  allowDecimal
                                  placeholder="库存"
                                  value={stockVal}
                                  onChange={(val) => onChangeStockpile(row.materialId, val)}
                                  ariaLabel={`${mat?.name || row.materialId} 初始库存`}
                                  className="w-20 h-8 rounded-md border border-oni-heat/50 bg-oni-bg px-2 text-right font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-heat"
                                />
                                <span
                                  className={`font-mono text-xs font-semibold tabular-nums min-w-[74px] text-right ${
                                    cyclesRemaining !== null && cyclesRemaining < 20
                                      ? 'text-oni-heat'
                                      : 'text-oni-power'
                                  }`}
                                >
                                  {cyclesRemaining !== null
                                    ? `余 ${cyclesRemaining.toFixed(1)} 周期`
                                    : '缺库存'}
                                </span>
                              </div>
                            ) : isBalanced ? (
                              <span className="text-xs font-mono text-oni-text-muted">
                                收支平衡
                              </span>
                            ) : (
                              <span className="text-xs font-mono text-oni-bio">
                                可持续盈余
                              </span>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-oni-surface-alt">
                            <td colSpan={6} className="px-6 py-3">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                <div>
                                  <div className="text-xs font-semibold text-oni-bio mb-1.5">
                                    产出源 ({row.sources.length})
                                  </div>
                                  {row.sources.length === 0 ? (
                                    <div className="text-oni-text-subtle">无产出源</div>
                                  ) : (
                                    <ul className="space-y-1 font-mono tabular-nums">
                                      {row.sources.map((s, idx) => (
                                        <li
                                          key={idx}
                                          className="flex items-center justify-between text-oni-text-body"
                                        >
                                          <span className="font-sans">{s.label}</span>
                                          <span className="text-oni-bio">
                                            +{formatRate(s.amountPerCycle, row.materialId, timeUnit)}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                                <div>
                                  <div className="text-xs font-semibold text-oni-heat mb-1.5">
                                    消耗源 ({row.sinks.length})
                                  </div>
                                  {row.sinks.length === 0 ? (
                                    <div className="text-oni-text-subtle">无消耗源</div>
                                  ) : (
                                    <ul className="space-y-1 font-mono tabular-nums">
                                      {row.sinks.map((s, idx) => (
                                        <li
                                          key={idx}
                                          className="flex items-center justify-between text-oni-text-body"
                                        >
                                          <span className="font-sans">{s.label}</span>
                                          <span className="text-oni-heat">
                                            -{formatRate(s.amountPerCycle, row.materialId, timeUnit)}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
