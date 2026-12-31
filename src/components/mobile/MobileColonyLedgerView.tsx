import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Minus,
  Plus,
  Trash2,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  ALL_BUILDING_MAP,
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildingMap,
  getActiveBuildings,
  getBuildingRecipeGroupInfo,
} from '../../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import { SUPPORT_TOOLS } from '../../data/dlcs';
import { isWildOnlyPlant } from '../../data/envSpecs';
import { GEYSERS, GEYSER_MAP, createDefaultGeyserInstance } from '../../data/geysers';
import { WIKI_PLANT_MAP, getPlantMutationSpec } from '../../data/plants';
import type {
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
} from '../../types/oni';
import {
  type ColonyBalanceResult,
  formatFoodDualHint,
  formatRate,
  getSupportMultiplier,
  isStochasticBuilding,
  resolveBuildingEffectiveRecipe,
} from '../../utils/calculations';
import { getBuildingDisplay } from '../../utils/entityDisplay';
import {
  buildBuildingPickerOptions,
  buildColonyPickerContext,
  buildCritterPickerOptions,
  buildGeyserPickerOptions,
  buildPlantPickerOptions,
  resolveEffectivePickerValue,
  resolvePickerAddPlan,
} from '../../utils/entityPickerOptions';
import {
  appendBuildingRecipeSlot,
  getBuildingSlots,
  hasMultipleRecipeSlots,
  pickSmartNextRecipeId,
} from '../../utils/recipeGrouping';
import { makeUniqueInstanceId } from '../../utils/ledgerSanitizer';
import { SapTreeFoodSummaryCard } from '../SapTreeFoodSummaryCard';
import { useDisplayPrefs } from '../../utils/uiPrefs';
import {
  MAX_UNLIMITED_PHASE_DUTY_PCT,
  clampBuildingDutyPct,
  isUnlimitedPhaseChangeRecipe,
} from '../../utils/workbenchCalc';
import { BuildingFuelSelector } from '../BuildingFuelSelector';
import { BuildingMultiRecipePanel } from '../BuildingMultiRecipePanel';
import { BuildingRecipeSelector } from '../BuildingRecipeSelector';
import { PlantMutationSelector } from '../PlantMutationSelector';
import { BuildingStagesToggle } from '../BuildingStagesToggle';
import { BuildingStochasticTable } from '../BuildingStochasticTable';
import { ConfirmActionButton } from '../ConfirmActionButton';
import { EntityIcon } from '../EntityIcon';
import { EntityPicker } from '../EntityPicker';
import { NumericInput } from '../NumericInput';
import { ResponsiveSelect } from '../ResponsiveSelect';
import { StochasticYieldModeSwitch } from '../StochasticYieldModeSwitch';

interface MobileColonyLedgerViewProps {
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
  onNavigateTab?: (tab: NavTab) => void;
  onClearLedger?: () => void;
}

export const MobileColonyLedgerView: React.FC<MobileColonyLedgerViewProps> = ({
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
  includeGeysersInLoop,
  onToggleIncludeGeysers,
  balance,
  onNavigateTab,
  onClearLedger,
}) => {
  const { showEnvSpecs, showMachineDetails } = useDisplayPrefs();
  const [subTab, setSubTab] = useState<'overview' | 'population' | 'assets'>('overview');
  const [filterMode, setFilterMode] = useState<'all' | 'deficit' | MaterialState>('all');
  const [matOverrides, setMatOverrides] = useState<Record<string, boolean>>({});
  const [bldExpanded, setBldExpanded] = useState<Record<string, boolean>>({});

  const [addModuleId, setAddModuleId] = useState('');
  const [addBuildingId, setAddBuildingId] = useState('electrolyzer');
  const [addCritterId, setAddCritterId] = useState('stone_hatch');
  const [addPlantId, setAddPlantId] = useState('plant_mealwood');
  const [addGeyserId, setAddGeyserId] = useState('cool_steam_vent');

  const availableBuildings = useMemo(() => getActiveBuildings(enabledDlcs), [enabledDlcs]);
  const activeBuildingMap = useMemo(() => getActiveBuildingMap(enabledDlcs), [enabledDlcs]);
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

  const buildingOptions = useMemo(
    () => buildBuildingPickerOptions(availableBuildings, true, true, colonyPickerContext),
    [availableBuildings, colonyPickerContext],
  );
  const critterOptions = useMemo(
    () => buildCritterPickerOptions(availableCritters, colonyPickerContext),
    [availableCritters, colonyPickerContext],
  );
  const plantOptions = useMemo(
    () => buildPlantPickerOptions(availablePlants, colonyPickerContext),
    [availablePlants, colonyPickerContext],
  );
  const geyserOptions = useMemo(
    () => buildGeyserPickerOptions(availableGeysers),
    [availableGeysers],
  );

  const filteredRows = useMemo(() => {
    return balance.rows.filter((r) => {
      if (filterMode === 'deficit') return r.netPerCycle < -0.01;
      if (filterMode === 'all') return true;
      return MATERIAL_MAP[r.materialId]?.state === filterMode;
    });
  }, [balance.rows, filterMode]);

  const unlinkedModules = useMemo(
    () => customModules.filter((m) => !includedModules.some((l) => l.moduleId === m.id)),
    [customModules, includedModules],
  );

  const effectiveAddModuleId = unlinkedModules.some((m) => m.id === addModuleId)
    ? addModuleId
    : unlinkedModules[0]?.id || '';
  const effectiveAddBuildingId = resolveEffectivePickerValue(
    addBuildingId,
    buildingOptions,
    availableBuildings[0]?.id || 'electrolyzer',
  );
  const effectiveAddCritterId = resolveEffectivePickerValue(
    addCritterId,
    critterOptions,
    availableCritters[0]?.id || 'stone_hatch',
  );
  const effectiveAddPlantId = resolveEffectivePickerValue(
    addPlantId,
    plantOptions,
    availablePlants[0]?.id || 'plant_mealwood',
  );

  const totalDupes = duplicants.normalCount + duplicants.bionicCount;
  const hasAnyLedgerItems =
    buildings.length > 0 ||
    ranches.length > 0 ||
    plants.length > 0 ||
    geysers.length > 0 ||
    includedModules.length > 0 ||
    totalDupes > 0 ||
    duplicants.flydoCount > 0;

  return (
    <div className="space-y-3 pb-4">
      {/* 2x2 Colony KPI Dashboard */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
          <div className="text-xs text-oni-text-subtle flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-oni-power" />
            {activeMapName} · 净电力
          </div>
          <div
            className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${
              balance.netPowerW >= 0 ? 'text-oni-bio' : 'text-oni-heat'
            }`}
          >
            {balance.netPowerW >= 0 ? '+' : ''}
            {Math.round(balance.netPowerW)} W
          </div>
          {showMachineDetails && (
            <div className="text-xs font-mono text-oni-text-subtle tabular-nums mt-0.5">
              发 +{Math.round(balance.powerProducedW)} / 耗 -{Math.round(balance.powerConsumedW)}W
            </div>
          )}
        </div>
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
          <div className="text-xs text-oni-text-subtle flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-oni-heat" />
            净热量 / 缺口
          </div>
          <div className="text-sm font-mono font-bold tabular-nums mt-1 flex items-center gap-2">
            <span className={balance.netHeatKdtu > 0 ? 'text-oni-heat' : 'text-oni-oxygen'}>
              {balance.netHeatKdtu >= 0 ? '+' : ''}
              {balance.netHeatKdtu.toFixed(1)}k
            </span>
            <span className={balance.deficitCount > 0 ? 'text-oni-heat' : 'text-oni-bio'}>
              · {balance.deficitCount} 缺口
            </span>
          </div>
        </div>
      </div>

      {onClearLedger && (
        <div className="rounded-xl border border-oni-border bg-oni-surface px-3 py-2 flex items-center justify-between gap-2">
          <div className="text-xs text-oni-text-subtle min-w-0 truncate">
            {includedModules.length} 模块 · {buildings.length} 建筑 · {ranches.length + plants.length} 种养 · {geysers.length} 泉
          </div>
          <ConfirmActionButton
            label="清空当前总账"
            confirmLabel="确认清空？"
            onConfirm={onClearLedger}
            disabled={!hasAnyLedgerItems}
            variant="danger"
            touchFriendly
            ariaLabel="一键清空当前地图总账"
          />
        </div>
      )}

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
          <div className="rounded-xl border border-oni-border bg-oni-surface px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-oni-text-muted whitespace-nowrap">
              随机矿业产出
            </span>
            <StochasticYieldModeSwitch
              mode={stochasticYieldMode}
              onChange={onChangeStochasticYieldMode}
              compact
              touchFriendly
            />
          </div>
        )}

      {/* 3-Segment Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-oni-border bg-oni-surface">
        {[
          { id: 'overview' as const, label: `收支 (${balance.rows.length})` },
          { id: 'population' as const, label: `人口/模块 (${totalDupes})` },
          { id: 'assets' as const, label: '散件台账' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              subTab === t.id ? 'bg-oni-oxygen text-oni-on-accent' : 'text-oni-text-muted'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Balance Overview */}
      {subTab === 'overview' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { id: 'all' as const, label: '全部' },
              { id: 'deficit' as const, label: `仅缺口 (${balance.deficitCount})` },
              { id: 'gas' as const, label: '气体' },
              { id: 'liquid' as const, label: '液体' },
              { id: 'solid' as const, label: '固体' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
                  filterMode === f.id
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                    : 'border-oni-border bg-oni-surface text-oni-text-muted'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {balance.sapTreeFoodConsumptions.length > 0 && (
            <SapTreeFoodSummaryCard
              rows={balance.sapTreeFoodConsumptions}
              timeUnit={timeUnit}
              compact
            />
          )}

          {filteredRows.length === 0 ? (
            <div className="rounded-xl border border-oni-border bg-oni-surface p-6 text-center space-y-1">
              <CheckCircle2 className="w-7 h-7 text-oni-bio mx-auto" />
              <div className="text-sm font-semibold text-oni-text-strong">当前筛选下无物质记录</div>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredRows.map((row) => {
                const mat = MATERIAL_MAP[row.materialId];
                const isDeficit = row.netPerCycle < -0.01;
                const isBalanced = Math.abs(row.netPerCycle) <= 0.01;
                const open = matOverrides[row.materialId] ?? showMachineDetails;
                const stockVal = stockpiles[row.materialId] || 0;
                const daysLeft =
                  isDeficit && stockVal > 0
                    ? Math.floor(stockVal / Math.abs(row.netPerCycle))
                    : null;

                return (
                  <div
                    key={row.materialId}
                    className={`rounded-xl border bg-oni-surface overflow-hidden ${
                      isDeficit ? 'border-oni-heat/40' : 'border-oni-border'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setMatOverrides((prev) => ({ ...prev, [row.materialId]: !open }))
                      }
                      className="w-full p-3 flex items-center gap-2.5 text-left"
                    >
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={mat?.iconKey}
                        name={mat?.name || row.materialId}
                        size={36}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-oni-text-strong truncate">
                            {mat?.name || row.materialId}
                          </span>
                          {isDeficit && (
                            <AlertTriangle className="w-3.5 h-3.5 text-oni-heat shrink-0" />
                          )}
                        </div>
                        <div className="text-xs font-mono text-oni-text-subtle tabular-nums mt-0.5">
                          产 {formatRate(row.producedPerCycle, row.materialId, timeUnit)} · 耗{' '}
                          {formatRate(row.consumedPerCycle, row.materialId, timeUnit)}
                        </div>
                        {row.hasStochasticSource &&
                          row.minProducedPerCycle !== undefined &&
                          row.maxProducedPerCycle !== undefined &&
                          Math.abs(row.maxProducedPerCycle - row.minProducedPerCycle) > 0.001 && (
                            <div className="text-xs font-mono text-oni-text-subtle/90 tabular-nums mt-0.5">
                              产区间 {formatRate(row.minProducedPerCycle, row.materialId, timeUnit)}~
                              {formatRate(row.maxProducedPerCycle, row.materialId, timeUnit)}
                            </div>
                          )}
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-sm font-mono font-bold tabular-nums ${
                            isDeficit
                              ? 'text-oni-heat'
                              : isBalanced
                                ? 'text-oni-text-muted'
                                : 'text-oni-bio'
                          }`}
                        >
                          {formatRate(row.netPerCycle, row.materialId, timeUnit, true)}
                        </div>
                        {(() => {
                          const dualAmount =
                            !isBalanced
                              ? row.netPerCycle
                              : row.materialId === 'food_kcal'
                                ? row.consumedPerCycle
                                : 0;
                          const dualHint = formatFoodDualHint(
                            row.materialId,
                            dualAmount,
                            timeUnit,
                            balance.sapTreeFoodConsumptions,
                          );
                          return dualHint ? (
                            <div className="text-[11px] font-mono text-oni-text-subtle tabular-nums">
                              {dualHint}
                            </div>
                          ) : null;
                        })()}
                        {daysLeft !== null && (
                          <div className="text-xs font-mono text-oni-power tabular-nums">
                            库存约 {daysLeft} 周期
                          </div>
                        )}
                      </div>
                      {open ? (
                        <ChevronUp className="w-4 h-4 text-oni-text-subtle shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-oni-text-subtle shrink-0" />
                      )}
                    </button>

                    {open && (
                      <div className="px-3 pb-3 pt-2 border-t border-oni-border/70 bg-oni-bg/60 space-y-2 text-xs">
                        {isDeficit && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-oni-text-muted">当前库存（kg/原生单位）</span>
                            <NumericInput
                              min={0}
                              max={1000000000}
                              allowDecimal
                              defaultValue={0}
                              value={stockVal}
                              onChange={(val) => onChangeStockpile(row.materialId, val)}
                              ariaLabel={`${mat?.name || row.materialId} 初始库存`}
                              className="w-28 h-8 rounded-lg border border-oni-border bg-oni-surface px-2 text-right font-mono text-xs text-oni-text-strong tabular-nums"
                            />
                          </div>
                        )}
                        {row.sources.length > 0 && (
                          <div className="space-y-1">
                            <div className="font-semibold text-oni-bio">产出明细</div>
                            {row.sources.map((s, i) => (
                              <div key={i} className="flex justify-between gap-2 text-oni-text-body">
                                <span className="truncate">{s.label}</span>
                                <span className="font-mono tabular-nums shrink-0">
                                  +{formatRate(s.amountPerCycle, row.materialId, timeUnit)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {row.sinks.length > 0 && (
                          <div className="space-y-1">
                            <div className="font-semibold text-oni-heat">消耗明细</div>
                            {row.sinks.map((s, i) => (
                              <div key={i} className="flex justify-between gap-2 text-oni-text-body">
                                <span className="truncate">{s.label}</span>
                                <span className="font-mono tabular-nums shrink-0">
                                  -{formatRate(s.amountPerCycle, row.materialId, timeUnit)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Population & Linked Modules */}
      {subTab === 'population' && (
        <div className="space-y-3">
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3">
            <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
              <Users className="w-4 h-4 text-oni-oxygen" />
              殖民地人口配置
            </h3>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="rounded-lg border border-oni-border bg-oni-bg p-2.5 space-y-1">
                <div className="text-oni-text-subtle">普通复制人</div>
                <NumericInput
                  min={0}
                  max={200}
                  defaultValue={0}
                  value={duplicants.normalCount}
                  onChange={(v) => onChangeDuplicants({ ...duplicants, normalCount: v })}
                  ariaLabel="普通复制人"
                  className="w-full font-mono text-base font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                />
              </label>
              <label className="rounded-lg border border-oni-border bg-oni-bg p-2.5 space-y-1">
                <div className="text-oni-text-subtle">仿生复制人</div>
                <NumericInput
                  min={0}
                  max={200}
                  defaultValue={0}
                  value={duplicants.bionicCount}
                  onChange={(v) => onChangeDuplicants({ ...duplicants, bionicCount: v })}
                  ariaLabel="仿生复制人"
                  className="w-full font-mono text-base font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                />
              </label>
              <label className="rounded-lg border border-oni-border bg-oni-bg p-2.5 space-y-1">
                <div className="text-oni-text-subtle">飞行无人机</div>
                <NumericInput
                  min={0}
                  max={200}
                  defaultValue={0}
                  value={duplicants.flydoCount}
                  onChange={(v) => onChangeDuplicants({ ...duplicants, flydoCount: v })}
                  ariaLabel="飞行无人机"
                  className="w-full font-mono text-base font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                />
              </label>
            </div>

            <ResponsiveSelect
              mode="mobile"
              title="耗氧特质系数"
              value={String(duplicants.normalOxygenModifier)}
              options={[
                { value: '1', label: '标准耗氧 (100 g/s)' },
                { value: '0.5', label: '潜水员之肺 (50 g/s)' },
                { value: '1.5', label: '用嘴呼吸 (150 g/s)' },
              ]}
              onChange={(v) =>
                onChangeDuplicants({ ...duplicants, normalOxygenModifier: Number(v) })
              }
              className="w-full"
            />

            <button
              type="button"
              onClick={() =>
                onChangeDuplicants({
                  ...duplicants,
                  includeDupeFoodKcal: !duplicants.includeDupeFoodKcal,
                })
              }
              className={`w-full min-h-[40px] rounded-lg border text-xs font-semibold px-3 flex items-center justify-between ${
                duplicants.includeDupeFoodKcal
                  ? 'border-oni-bio bg-oni-bio/12 text-oni-bio'
                  : 'border-oni-border bg-oni-bg text-oni-text-muted'
              }`}
            >
              <span>计入复制人每日卡路里消耗 (1000 kcal/人)</span>
              <span>{duplicants.includeDupeFoodKcal ? '已计入' : '未计入'}</span>
            </button>
          </section>

          {/* Linked Custom Modules */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-oni-text-strong">
                已并入的自定义模块 ({includedModules.length})
              </h3>
              {includedModules.length > 0 && (
                <ConfirmActionButton
                  label="清空模块"
                  confirmLabel="确认清空"
                  onConfirm={() => onChangeIncludedModules([])}
                  touchFriendly
                  ariaLabel="清空所有已并入模块"
                />
              )}
            </div>

            {unlinkedModules.length > 0 && (
              <div className="flex items-center gap-2">
                <ResponsiveSelect
                  mode="mobile"
                  title="选择要并入总账的模块"
                  value={effectiveAddModuleId}
                  options={unlinkedModules.map((m) => ({ value: m.id, label: m.name }))}
                  onChange={setAddModuleId}
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!effectiveAddModuleId) return;
                    onChangeIncludedModules((prev) =>
                      prev.some((x) => x.moduleId === effectiveAddModuleId)
                        ? prev
                        : [...prev, { moduleId: effectiveAddModuleId, copies: 1, enabled: true }],
                    );
                  }}
                  className="min-h-[44px] px-3.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold shrink-0 flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  并入
                </button>
              </div>
            )}

            {includedModules.length === 0 ? (
              <div className="text-xs text-oni-text-subtle py-2">
                暂未关联模块，可从上方选择或在「模块工作台」点击「并入总账」
              </div>
            ) : (
              <div className="divide-y divide-oni-border/70">
                {includedModules.map((link) => {
                  const mod = customModules.find((m) => m.id === link.moduleId);
                  if (!mod) {
                    return (
                      <div key={link.moduleId} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-oni-text-muted truncate">
                            已失效模块引用
                          </div>
                          <div className="text-xs text-oni-text-subtle font-mono truncate">
                            {link.moduleId}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeIncludedModules((prev) =>
                              prev.filter((x) => x.moduleId !== link.moduleId),
                            )
                          }
                          aria-label="移除失效模块引用"
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-oni-text-subtle active:bg-oni-heat/15 active:text-oni-heat shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={link.moduleId}
                      className={`py-2.5 space-y-2 ${link.enabled ? '' : 'opacity-65'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenModuleInWorkbench(mod.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="text-sm font-semibold text-oni-oxygen truncate">
                            {mod.name}
                          </div>
                          <div className="text-xs text-oni-text-subtle mt-0.5">
                            {mod.buildings.length}机 · {mod.critters.length}养 · {mod.plants.length}植 · {mod.geysers.length}泉 · 点此去编辑
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeIncludedModules((prev) =>
                              prev.filter((x) => x.moduleId !== link.moduleId),
                            )
                          }
                          aria-label={`移除模块 ${mod.name}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-oni-text-subtle active:bg-oni-heat/15 active:text-oni-heat shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeIncludedModules((prev) =>
                              prev.map((x) =>
                                x.moduleId === link.moduleId ? { ...x, enabled: !x.enabled } : x,
                              ),
                            )
                          }
                          className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                            link.enabled
                              ? 'border-oni-bio/50 bg-oni-bio/12 text-oni-bio'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          {link.enabled ? '已并入总账' : '已暂停并入'}
                        </button>

                        <div className="flex items-center gap-1.5">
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
                            aria-label="减少套数"
                            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-oni-border bg-oni-bg text-oni-text-body active:bg-oni-surface-hover"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <NumericInput
                            min={0.1}
                            max={99}
                            allowDecimal
                            defaultValue={1}
                            value={link.copies}
                            onChange={(v) =>
                              onChangeIncludedModules((prev) =>
                                prev.map((x) =>
                                  x.moduleId === link.moduleId ? { ...x, copies: v } : x,
                                ),
                              )
                            }
                            ariaLabel="模块套数"
                            className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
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
                            aria-label="增加套数"
                            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-oni-border bg-oni-bg text-oni-text-body active:bg-oni-surface-hover"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs text-oni-text-subtle">套</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: Independent Assets */}
      {subTab === 'assets' && (
        <div className="space-y-3">
          {/* Source Toggle Bar */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 grid grid-cols-2 gap-2 text-xs">
            {[
              { label: `独立建筑 (${buildings.length})`, on: includeBuildingsInLoop, toggle: () => onToggleIncludeBuildings(!includeBuildingsInLoop) },
              { label: `散养动物 (${ranches.length})`, on: includeRanchesInLoop, toggle: () => onToggleIncludeRanches(!includeRanchesInLoop) },
              { label: `散种植物 (${plants.length})`, on: includePlantsInLoop, toggle: () => onToggleIncludePlants(!includePlantsInLoop) },
              { label: `独立间歇泉 (${geysers.length})`, on: includeGeysersInLoop, toggle: () => onToggleIncludeGeysers(!includeGeysersInLoop) },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.toggle}
                className={`min-h-[38px] rounded-lg border font-semibold px-2.5 ${
                  item.on
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                    : 'border-oni-border bg-oni-bg text-oni-text-subtle'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Independent Buildings */}
          {includeBuildingsInLoop && (
            <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-oni-text-strong">
                  独立建筑 ({buildings.length})
                </div>
                {buildings.length > 0 && (
                  <ConfirmActionButton
                    label="清空建筑"
                    confirmLabel="确认清空"
                    onConfirm={() => onChangeBuildings([])}
                    touchFriendly
                    ariaLabel="清空所有独立建筑"
                  />
                )}
              </div>
              <div className="flex items-center gap-2">
                <EntityPicker
                  mode="mobile"
                  options={buildingOptions}
                  value={effectiveAddBuildingId}
                  onChange={setAddBuildingId}
                  title="添加独立建筑到总账"
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={() => {
                    const plan = resolvePickerAddPlan(effectiveAddBuildingId, buildingOptions);
                    const spec = activeBuildingMap[plan.entityId] || availableBuildings[0];
                    if (!spec) return;
                    const align = plan.autoAlign;
                    onChangeBuildings((prev) => [
                      {
                        instanceId: makeUniqueInstanceId('lb'),
                        buildingId: spec.id,
                        count: align?.suggestedCount ?? 1,
                        uptimePercent: align?.suggestedUptimePercent ?? Math.round((spec.defaultUptime || 1) * 100),
                        ...(plan.matchedFuelId || align?.matchedFuelId
                          ? { selectedFuelId: plan.matchedFuelId || align?.matchedFuelId }
                          : {}),
                        supportEnabled: false,
                        supportStacks: 1,
                      },
                      ...prev,
                    ]);
                  }}
                  className="min-h-[44px] px-3 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold shrink-0"
                >
                  + 添加
                </button>
              </div>
              {onNavigateTab && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { tab: 'production' as const, label: '去模块工作台' },
                    { tab: 'ranching' as const, label: '去动植物养殖' },
                    { tab: 'geyser_calc' as const, label: '去间歇泉计算' },
                  ].map((nav) => (
                    <button
                      key={nav.tab}
                      type="button"
                      onClick={() => onNavigateTab(nav.tab)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs font-medium text-oni-oxygen"
                    >
                      {nav.label}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}

              {(() => {
                const colonySuppliedIds = new Set<string>();
                for (const row of balance.rows) {
                  if (row.producedPerCycle > 0.001) colonySuppliedIds.add(row.materialId);
                }
                return buildings.map((b) => {
                  const activeSpec = activeBuildingMap[b.buildingId];
                  const spec = activeSpec || ALL_BUILDING_MAP[b.buildingId];
                  const isDlcDisabled = Boolean(spec && !activeSpec);
                  const effSpec = spec
                    ? resolveBuildingEffectiveRecipe(spec, b, stochasticYieldMode)
                    : undefined;
                  const name = spec ? getBuildingDisplay(spec).name : b.buildingId;
                  const recipeGroup = activeSpec
                    ? getBuildingRecipeGroupInfo(b.buildingId, enabledDlcs)
                    : undefined;
                  const supportTool = spec?.supportCategory
                    ? SUPPORT_TOOLS[spec.supportCategory]
                    : undefined;
                  const expanded = bldExpanded[b.instanceId] ?? showMachineDetails;
                  const isMultiRecipe = Boolean(recipeGroup && hasMultipleRecipeSlots(b));
                  const slots = isMultiRecipe ? getBuildingSlots(b) : [];
                  const isUnlimitedPhase = isUnlimitedPhaseChangeRecipe(effSpec);
                  const allSlotsUnlimited = isMultiRecipe
                    ? slots.every((s) => isUnlimitedPhaseChangeRecipe(activeBuildingMap[s.buildingId]))
                    : isUnlimitedPhase;
                  const manualSumPct = isMultiRecipe
                    ? slots.reduce(
                        (acc, s) =>
                          acc + clampBuildingDutyPct(s.uptimePercent, activeBuildingMap[s.buildingId]),
                        0,
                      )
                    : b.uptimePercent;
                  const handleAddExtra =
                    recipeGroup && !spec?.logisticsSpec
                      ? () => {
                          const existingIds = getBuildingSlots(b).map((s) => s.buildingId);
                          const nextId = pickSmartNextRecipeId(
                            recipeGroup,
                            existingIds,
                            colonySuppliedIds,
                          );
                          if (!nextId) return;
                          const remPct = Math.max(10, Math.min(50, Math.round(100 - b.uptimePercent)));
                          onChangeBuildings((prev) =>
                            prev.map((x) =>
                              x.instanceId === b.instanceId
                                ? appendBuildingRecipeSlot(x, {
                                    buildingId: nextId,
                                    uptimePercent: remPct,
                                    autoDutyFromFlow: false,
                                  })
                                : x,
                            ),
                          );
                        }
                      : undefined;
                  return (
                    <div
                      key={b.instanceId}
                      className={`pt-2.5 border-t border-oni-border/60 space-y-2 ${isDlcDisabled ? 'opacity-75' : ''}`}
                    >
                      <div className="flex items-center gap-2">
                        <EntityIcon
                          category="building"
                          entityId={spec?.machineGroup || b.buildingId}
                          iconKey={spec?.iconKey}
                          name={name}
                          size={32}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setBldExpanded((prev) => ({ ...prev, [b.instanceId]: !expanded }))
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="text-sm font-medium text-oni-text-strong truncate flex items-center gap-1.5">
                            <span className="truncate">{name}</span>
                            {isMultiRecipe && (
                              <span className="text-xs font-mono text-oni-oxygen shrink-0">
                                · {slots.length}配方
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-oni-text-subtle tabular-nums flex items-center flex-wrap gap-x-1.5">
                            {isDlcDisabled && (
                              <span className="text-oni-power font-sans">所属 DLC 未启用</span>
                            )}
                            {!spec && (
                              <span className="text-oni-heat font-sans">未知建筑条目</span>
                            )}
                            <span>
                              {isMultiRecipe
                                ? `合计 ${Math.round(manualSumPct)}%${
                                    !allSlotsUnlimited && manualSumPct > 100.5 ? ' 超载' : ''
                                  }`
                                : `${b.uptimePercent}% ${isUnlimitedPhase ? '倍率' : '运行'}`}
                              {effSpec
                                ? ` · ${effSpec.powerW < 0 ? `+${Math.abs(effSpec.powerW)}` : `-${effSpec.powerW}`}W`
                                : ''}
                              {b.supportEnabled && supportTool ? ` · ${supportTool.name}` : ''}
                            </span>
                          </div>
                        </button>
                        <NumericInput
                          min={1}
                          max={200}
                          defaultValue={1}
                          value={b.count}
                          onChange={(v) =>
                            onChangeBuildings((prev) =>
                              prev.map((x) =>
                                x.instanceId === b.instanceId ? { ...x, count: v } : x,
                              ),
                            )
                          }
                          ariaLabel="数量"
                          className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg font-mono text-xs text-center tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onChangeBuildings((prev) =>
                              prev.filter((x) => x.instanceId !== b.instanceId),
                            )
                          }
                          aria-label={`删除 ${name}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-oni-text-subtle active:bg-oni-heat/15 active:text-oni-heat shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {!isMultiRecipe && recipeGroup && recipeGroup.options.length > 1 && (
                        <BuildingRecipeSelector
                          mode="mobile"
                          compact
                          recipeGroup={recipeGroup}
                          value={b.buildingId}
                          availableInputIds={colonySuppliedIds}
                          timeUnit={timeUnit}
                          onChange={(nextId) =>
                            onChangeBuildings((prev) =>
                              prev.map((x) =>
                                x.instanceId === b.instanceId
                                  ? {
                                      ...x,
                                      buildingId: nextId,
                                      enabledStages: undefined,
                                      stageConfigs: undefined,
                                    }
                                  : x,
                              ),
                            )
                          }
                          onAddExtraRecipe={handleAddExtra}
                          className="w-full"
                        />
                      )}

                      {isMultiRecipe && recipeGroup && (
                        <BuildingMultiRecipePanel
                          entry={b}
                          recipeGroup={recipeGroup}
                          activeBuildingMap={activeBuildingMap}
                          availableInputIds={colonySuppliedIds}
                          timeUnit={timeUnit}
                          stochasticYieldMode={stochasticYieldMode}
                          supportMultiplier={getSupportMultiplier(b)}
                          enableAutoDuty={false}
                          mode="mobile"
                          onUpdateEntry={(updater) =>
                            onChangeBuildings((prev) =>
                              prev.map((x) =>
                                x.instanceId === b.instanceId ? updater(x) : x,
                              ),
                            )
                          }
                        />
                      )}

                      {!isMultiRecipe && spec?.fuelOptions && spec.fuelOptions.length > 1 && (
                        <BuildingFuelSelector
                          recipe={spec}
                          selectedFuelId={b.selectedFuelId}
                          touchFriendly
                          onChange={(nextFuelId) =>
                            onChangeBuildings((prev) =>
                              prev.map((x) =>
                                x.instanceId === b.instanceId
                                  ? { ...x, selectedFuelId: nextFuelId }
                                  : x,
                              ),
                            )
                          }
                        />
                      )}

                      {!isMultiRecipe && spec?.stages && spec.stages.length > 0 && (
                        <BuildingStagesToggle
                          recipe={spec}
                          entry={b}
                          enabledStages={b.enabledStages}
                          enableAutoDuty={false}
                          touchFriendly
                          onChange={(nextStages) =>
                            onChangeBuildings((prev) =>
                              prev.map((x) =>
                                x.instanceId === b.instanceId
                                  ? { ...x, enabledStages: nextStages }
                                  : x,
                              ),
                            )
                          }
                          onChangeStageConfigs={(nextConfigs, nextEnabled) =>
                            onChangeBuildings((prev) =>
                              prev.map((x) =>
                                x.instanceId === b.instanceId
                                  ? {
                                      ...x,
                                      stageConfigs: nextConfigs,
                                      enabledStages: nextEnabled,
                                      autoDutyFromFlow: false,
                                    }
                                  : x,
                              ),
                            )
                          }
                        />
                      )}

                      {!isMultiRecipe && spec && isStochasticBuilding(spec) && (
                        <BuildingStochasticTable
                          recipe={spec}
                          yieldMode={stochasticYieldMode}
                          timeUnit={timeUnit}
                          flowScale={b.count * (b.uptimePercent / 100) * getSupportMultiplier(b)}
                          touchFriendly
                        />
                      )}

                      {expanded && (
                        <div className="rounded-lg border border-oni-border/70 bg-oni-bg p-2.5 space-y-2 text-xs">
                          {!isMultiRecipe && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-oni-text-muted">
                                {isUnlimitedPhase ? '相变倍率 (%)' : '运行时间占比 (%)'}
                              </span>
                              <NumericInput
                                min={0}
                                max={isUnlimitedPhase ? MAX_UNLIMITED_PHASE_DUTY_PCT : 100}
                                defaultValue={100}
                                allowDecimal
                                value={b.uptimePercent}
                                onChange={(v) =>
                                  onChangeBuildings((prev) =>
                                    prev.map((x) =>
                                      x.instanceId === b.instanceId ? { ...x, uptimePercent: v } : x,
                                    ),
                                  )
                                }
                                ariaLabel={isUnlimitedPhase ? '相变倍率' : '运行时间占比'}
                                className="w-16 h-8 rounded-lg border border-oni-border bg-oni-surface px-2 font-mono text-xs text-center tabular-nums"
                              />
                            </div>
                          )}
                          {supportTool && (
                            <button
                              type="button"
                              onClick={() =>
                                onChangeBuildings((prev) =>
                                  prev.map((x) =>
                                    x.instanceId === b.instanceId
                                      ? { ...x, supportEnabled: !x.supportEnabled }
                                      : x,
                                  ),
                                )
                              }
                              className={`w-full min-h-[36px] rounded-lg border px-2.5 flex items-center justify-between text-xs font-medium ${
                                b.supportEnabled
                                  ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                  : 'border-oni-border bg-oni-surface text-oni-text-muted'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1">
                                <Wrench className="w-3.5 h-3.5" />
                                {supportTool.name}（+{Math.round(supportTool.speedBonusPerUnit * 100)}%）
                              </span>
                              <span>{b.supportEnabled ? '已启用' : '未启用'}</span>
                            </button>
                          )}
                          {showEnvSpecs && spec?.note && (
                            <div className="text-xs text-oni-text-subtle leading-relaxed">
                              {spec.note}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </section>
          )}

          {/* Independent Ranches & Plants */}
          {(includeRanchesInLoop || includePlantsInLoop) && (
            <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-sm font-bold text-oni-text-strong">散养动植物</div>
                <div className="flex items-center gap-1.5">
                  {includeRanchesInLoop && ranches.length > 0 && (
                    <ConfirmActionButton
                      label="清空动物"
                      confirmLabel="确认清空"
                      onConfirm={() => onChangeRanches([])}
                      touchFriendly
                      ariaLabel="清空所有散养动物"
                    />
                  )}
                  {includePlantsInLoop && plants.length > 0 && (
                    <ConfirmActionButton
                      label="清空植物"
                      confirmLabel="确认清空"
                      onConfirm={() => onChangePlants([])}
                      touchFriendly
                      ariaLabel="清空所有散种植物"
                    />
                  )}
                </div>
              </div>
              {includeRanchesInLoop && (
                <div className="flex items-center gap-2">
                  <EntityPicker
                    mode="mobile"
                    options={critterOptions}
                    value={effectiveAddCritterId}
                    onChange={setAddCritterId}
                    title="添加散养小动物"
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const plan = resolvePickerAddPlan(effectiveAddCritterId, critterOptions);
                      const spec = CRITTER_MAP[plan.entityId] || availableCritters[0];
                      if (!spec) return;
                      const matchedDiet =
                        plan.matchedDietId && spec.diets.some((d) => d.id === plan.matchedDietId)
                          ? plan.matchedDietId
                          : spec.diets[0]?.id || '';
                      onChangeRanches((prev) => [
                        {
                          instanceId: makeUniqueInstanceId('lr'),
                          critterId: spec.id,
                          dietId: matchedDiet,
                          count: plan.autoAlign?.suggestedCount ?? 8,
                          tameHappy: true,
                          aquaticGroomed: spec.isAquatic,
                          plantMode: 'domestic',
                        },
                        ...prev,
                      ]);
                    }}
                    className="min-h-[44px] px-3 rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold shrink-0"
                  >
                    + 动物
                  </button>
                </div>
              )}
              {includePlantsInLoop && (
                <div className="flex items-center gap-2">
                  <EntityPicker
                    mode="mobile"
                    options={plantOptions}
                    value={effectiveAddPlantId}
                    onChange={setAddPlantId}
                    title="添加散种植物"
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const plan = resolvePickerAddPlan(effectiveAddPlantId, plantOptions);
                      const spec = WIKI_PLANT_MAP[plan.entityId] || availablePlants[0];
                      if (!spec) return;
                      onChangePlants((prev) => [
                        {
                          instanceId: makeUniqueInstanceId('lp'),
                          plantId: spec.id,
                          count: plan.autoAlign?.suggestedCount ?? 4,
                          wild: isWildOnlyPlant(spec.id),
                        },
                        ...prev,
                      ]);
                    }}
                    className="min-h-[44px] px-3 rounded-lg bg-oni-teal text-oni-on-accent text-xs font-semibold shrink-0"
                  >
                    + 植物
                  </button>
                </div>
              )}
              {includeRanchesInLoop &&
                ranches.map((r) => {
                  const spec = CRITTER_MAP[r.critterId];
                  const label = spec?.name || r.critterId;
                  return (
                    <div key={r.instanceId} className="flex items-center gap-2 pt-2 border-t border-oni-border/60">
                      <EntityIcon category="critter" entityId={r.critterId} iconKey={spec?.iconKey} name={label} size={32} />
                      <span className="text-sm font-medium text-oni-text-strong truncate flex-1">{label}</span>
                      <NumericInput
                        min={0}
                        max={500}
                        defaultValue={1}
                        value={r.count}
                        onChange={(v) =>
                          onChangeRanches((prev) =>
                            prev.map((x) => (x.instanceId === r.instanceId ? { ...x, count: v } : x)),
                          )
                        }
                        ariaLabel="只数"
                        className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg font-mono text-xs text-center tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangeRanches((prev) => prev.filter((x) => x.instanceId !== r.instanceId))
                        }
                        aria-label={`删除 ${label}`}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-oni-text-subtle active:bg-oni-heat/15 active:text-oni-heat shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              {includePlantsInLoop &&
                plants.map((p) => {
                  const spec = WIKI_PLANT_MAP[p.plantId];
                  const label = spec?.name || p.plantId;
                  const mutSpec =
                    enabledDlcs.includes('spaced_out') && p.mutation && p.mutation !== 'original'
                      ? getPlantMutationSpec(p.mutation)
                      : null;
                  return (
                    <div key={p.instanceId} className="pt-2 border-t border-oni-border/60 space-y-2">
                      <div className="flex items-center gap-2">
                        <EntityIcon category="plant" entityId={p.plantId} iconKey={spec?.iconKey} name={label} size={32} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-oni-text-strong truncate">{label}</div>
                          {mutSpec && (
                            <div className="text-[11px] text-oni-power truncate">
                              变异·{mutSpec.name}
                            </div>
                          )}
                        </div>
                        <NumericInput
                          min={0}
                          max={500}
                          defaultValue={1}
                          value={p.count}
                          onChange={(v) =>
                            onChangePlants((prev) =>
                              prev.map((x) => (x.instanceId === p.instanceId ? { ...x, count: v } : x)),
                            )
                          }
                          ariaLabel="株数"
                          className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg font-mono text-xs text-center tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onChangePlants((prev) => prev.filter((x) => x.instanceId !== p.instanceId))
                          }
                          aria-label={`删除 ${label}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-oni-text-subtle active:bg-oni-heat/15 active:text-oni-heat shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <PlantMutationSelector
                        mode="mobile"
                        plantId={p.plantId}
                        mutation={p.mutation}
                        enabledDlcs={enabledDlcs}
                        onChange={(nextMutation) =>
                          onChangePlants((prev) =>
                            prev.map((x) =>
                              x.instanceId === p.instanceId ? { ...x, mutation: nextMutation } : x,
                            ),
                          )
                        }
                        className="w-full"
                      />
                    </div>
                  );
                })}
            </section>
          )}

          {/* Independent Geysers */}
          {includeGeysersInLoop && (
            <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-oni-text-strong">
                  独立间歇泉 ({geysers.length})
                </div>
                {geysers.length > 0 && (
                  <ConfirmActionButton
                    label="清空喷泉"
                    confirmLabel="确认清空"
                    onConfirm={() => onChangeGeysers([])}
                    touchFriendly
                    ariaLabel="清空所有独立间歇泉"
                  />
                )}
              </div>
              <div className="flex items-center gap-2">
                <EntityPicker
                  mode="mobile"
                  options={geyserOptions}
                  value={addGeyserId}
                  onChange={setAddGeyserId}
                  title="添加独立间歇泉"
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={() => {
                    const spec = GEYSER_MAP[addGeyserId] || availableGeysers[0];
                    if (!spec) return;
                    const created = createDefaultGeyserInstance(spec.id);
                    onChangeGeysers((prev) => [
                      { ...created, instanceId: makeUniqueInstanceId('lg') },
                      ...prev,
                    ]);
                  }}
                  className="min-h-[44px] px-3 rounded-lg bg-oni-mod text-oni-on-accent text-xs font-semibold shrink-0"
                >
                  + 添加
                </button>
              </div>
              {geysers.map((g) => {
                const spec = GEYSER_MAP[g.geyserId];
                const label = g.customLabel || spec?.name || g.geyserId;
                return (
                  <div key={g.instanceId} className="flex items-center gap-2 pt-2 border-t border-oni-border/60">
                    <EntityIcon category="geyser" entityId={g.geyserId} iconKey={spec?.iconKey} name={label} size={32} />
                    <span className="text-sm font-medium text-oni-text-strong truncate flex-1">
                      {label}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeGeysers((prev) => prev.filter((x) => x.instanceId !== g.instanceId))
                      }
                      aria-label={`删除 ${label}`}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-oni-text-subtle active:bg-oni-heat/15 active:text-oni-heat shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
