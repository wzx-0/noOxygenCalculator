import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Flame,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import { ALL_BUILDING_MAP, getActiveMaterialMap } from '../data/activeCatalog';
import { FOOD_RECIPES } from '../data/critters';
import {
  BuildingEntry,
  DlcId,
  ModuleCritterItem,
  ModulePlantItem,
  TimeUnit,
} from '../types/oni';
import {
  LIVE_PREY_GROUP_META,
  formatRate,
  getLivePreyVirtualLabel,
  parseLivePreyGroupFromMaterialId,
} from '../utils/calculations';
import {
  buildModuleEntitiesFromReverseResult,
  getFoodEnergySpec,
  getProducibleMaterialIds,
  getProducerSearchIndex,
  ReverseChainStep,
  solveReverseProductionChain,
} from '../utils/reverseBalance';
import { EntityIcon } from './EntityIcon';
import { EntityPicker, EntityPickerOption } from './EntityPicker';
import { NumericInput } from './NumericInput';

interface ReverseBalancerPanelProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  onApplyToModule: (
    mode: 'replace' | 'append',
    payload: {
      buildings: BuildingEntry[];
      critters: ModuleCritterItem[];
      plants: ModulePlantItem[];
      summaryNote: string;
    },
  ) => void;
  onClose?: () => void;
}

const QUICK_TARGETS: Array<{
  targetKey: string;
  materialId: string;
  dishId?: string;
  label: string;
  defaultPerCycle: number;
  dlc?: DlcId;
}> = [
  { targetKey: 'oxygen', materialId: 'oxygen', label: '氧气', defaultPerCycle: 600 },
  {
    targetKey: 'dish:berry_sludge',
    materialId: 'food_kcal',
    dishId: 'berry_sludge',
    label: '浆果糕 (kcal)',
    defaultPerCycle: 8000,
  },
  { targetKey: 'steel', materialId: 'steel', label: '钢', defaultPerCycle: 1200 },
  { targetKey: 'plastic', materialId: 'plastic', label: '塑料', defaultPerCycle: 300 },
  { targetKey: 'petroleum', materialId: 'petroleum', label: '石油', defaultPerCycle: 3000 },
  {
    targetKey: 'sulfuric_acid',
    materialId: 'sulfuric_acid',
    label: '硫酸',
    defaultPerCycle: 1200,
    dlc: 'industrial_rev',
  },
];

const DUPLICANT_KCAL_PRESETS = [
  { dupes: 4, kcal: 4000 },
  { dupes: 8, kcal: 8000 },
  { dupes: 12, kcal: 12000 },
  { dupes: 16, kcal: 16000 },
  { dupes: 24, kcal: 24000 },
];

export const ReverseBalancerPanel: React.FC<ReverseBalancerPanelProps> = ({
  enabledDlcs,
  timeUnit,
  onApplyToModule,
  onClose,
}) => {
  const activeMaterialMap = useMemo(() => getActiveMaterialMap(enabledDlcs), [enabledDlcs]);
  const producibleIds = useMemo(() => getProducibleMaterialIds(enabledDlcs), [enabledDlcs]);
  const producerSearchIndex = useMemo(() => getProducerSearchIndex(enabledDlcs), [enabledDlcs]);
  const [targetMaterialId, setTargetMaterialId] = useState<string>('oxygen');
  const [selectedDishId, setSelectedDishId] = useState<string | null>(null);
  /** Target rate in kg/cycle (or unit/cycle for non-food, or kcal/cycle when target is food) */
  const [targetAmountPerCycle, setTargetAmountPerCycle] = useState<number>(600);
  const [maxDepth, setMaxDepth] = useState<number>(2);
  const [roundUp, setRoundUp] = useState<boolean>(true);
  const [expandMode, setExpandMode] = useState<'primary_only' | 'all'>('primary_only');
  const [producerOverrides, setProducerOverrides] = useState<Record<string, string>>({});
  const [autoHeatOmelette, setAutoHeatOmelette] = useState<boolean>(false);
  const [amplifyClosedLoop, setAmplifyClosedLoop] = useState<boolean>(false);
  const [appliedToast, setAppliedToast] = useState<string | null>(null);

  const activeFoodRecipes = useMemo(
    () => FOOD_RECIPES.filter((r) => enabledDlcs.includes(r.dlc)),
    [enabledDlcs],
  );

  const effectiveTarget = producibleIds.includes(targetMaterialId)
    ? targetMaterialId
    : producibleIds[0] || 'oxygen';

  const activeDish = useMemo(
    () => (selectedDishId ? activeFoodRecipes.find((r) => r.id === selectedDishId) || null : null),
    [selectedDishId, activeFoodRecipes],
  );

  const pickerValue = activeDish ? `dish:${activeDish.id}` : effectiveTarget;
  const targetMat = activeMaterialMap[effectiveTarget];
  const foodEnergySpec = useMemo(() => getFoodEnergySpec(effectiveTarget), [effectiveTarget]);
  const isFoodEnergyMode = Boolean(foodEnergySpec);

  const targetPickerOptions = useMemo<EntityPickerOption[]>(() => {
    const stateLabel: Record<string, string> = {
      gas: '气体',
      liquid: '液体',
      solid: '固体/矿石',
      special: '能量/特殊',
    };
    // 1. Direct selectable finished dishes (39 ONI food recipes — Berry Sludge, Pepper Bread, Squash Fries, etc.)
    const dishOptions: EntityPickerOption[] = activeFoodRecipes
      .filter((r) => (r.buildingId ? producibleIds.includes('food_kcal') : producibleIds.includes(r.primaryMaterialId)))
      .map((r) => {
        const pMat = activeMaterialMap[r.primaryMaterialId];
        const bSpec = r.buildingId ? ALL_BUILDING_MAP[r.buildingId] : undefined;
        const qStr = r.quality >= 0 ? `+${r.quality}` : `${r.quality}`;
        return {
          value: `dish:${r.id}`,
          label: `${r.name} (${qStr})`,
          subtitle: `${r.kcalPerUnit} kcal/份 · ${r.cookedIn} · ${r.ingredientsSummary}`,
          badge: 'kcal 食谱',
          group: '成品食谱 (kcal/周期 逆向)',
          iconCategory: (r.iconKey || pMat ? 'material' : 'building') as 'material' | 'building',
          iconEntityId: r.iconKey ? r.id : pMat ? r.primaryMaterialId : r.buildingId || 'electric_grill',
          iconKey: r.iconKey || pMat?.iconKey || bSpec?.iconKey,
          keywords: `${r.enName || ''} ${r.cookedIn} ${r.ingredientsSummary} ${pMat?.name || ''} 食物 料理 食谱 kcal`,
        };
      });

    // 2. All producible materials (gases, liquids, solids, raw edible foods, generic food_kcal)
    const matOptions: EntityPickerOption[] = producibleIds.map((id) => {
      const m = activeMaterialMap[id];
      const foodSpec = getFoodEnergySpec(id);
      const group = foodSpec
        ? '生食材与通用热量 (kcal 逆向)'
        : stateLabel[m?.state || 'solid'] || '其他物质';
      return {
        value: id,
        label: m?.name || id,
        subtitle: foodSpec
          ? `${foodSpec.basisLabel} · ${m?.enName || id}`
          : m?.enName || undefined,
        badge: foodSpec ? 'kcal' : m?.category,
        group,
        iconCategory: 'material' as const,
        iconEntityId: id,
        iconKey: m?.iconKey,
        keywords: `${m?.enName || ''} ${m?.category || ''} ${producerSearchIndex[id] || ''}`,
      };
    });

    return [...dishOptions, ...matOptions];
  }, [activeFoodRecipes, producibleIds, activeMaterialMap, producerSearchIndex]);

  const isMassUnit =
    !isFoodEnergyMode && (!targetMat?.unitType || targetMat.unitType === 'mass');

  // Display input value according to active unit (kcal/cycle for food, g/s or kg/cycle for mass)
  const displayTargetValue = useMemo(() => {
    if (isFoodEnergyMode) {
      return Math.round(targetAmountPerCycle);
    }
    if (isMassUnit && timeUnit === 'g_per_sec') {
      return Number(((targetAmountPerCycle * 1000) / 600).toFixed(1));
    }
    return Number(targetAmountPerCycle.toFixed(2));
  }, [targetAmountPerCycle, isFoodEnergyMode, isMassUnit, timeUnit]);

  const handleTargetValueChange = (val: number) => {
    if (!Number.isFinite(val) || val <= 0) return;
    if (isFoodEnergyMode) {
      setTargetAmountPerCycle(val);
    } else if (isMassUnit && timeUnit === 'g_per_sec') {
      setTargetAmountPerCycle((val * 600) / 1000);
    } else {
      setTargetAmountPerCycle(val);
    }
  };

  const handleSelectTargetMaterial = (nextKey: string) => {
    const prevWasFood = Boolean(getFoodEnergySpec(effectiveTarget));
    if (nextKey.startsWith('dish:')) {
      const dishId = nextKey.slice(5);
      const recipe = activeFoodRecipes.find((r) => r.id === dishId);
      if (recipe) {
        setSelectedDishId(recipe.id);
        if (recipe.id !== 'omelette') {
          setAutoHeatOmelette(false);
        }
        if (recipe.buildingId) {
          setTargetMaterialId('food_kcal');
          setProducerOverrides({ food_kcal: `bld:${recipe.buildingId}` });
        } else {
          setTargetMaterialId(recipe.primaryMaterialId);
          setProducerOverrides({});
        }
        if (!prevWasFood) {
          setTargetAmountPerCycle(8000);
        }
        return;
      }
    }
    const nextFood = getFoodEnergySpec(nextKey);
    setSelectedDishId(null);
    setAutoHeatOmelette(false);
    setTargetMaterialId(nextKey);
    setProducerOverrides({});
    if (nextFood && !prevWasFood) {
      setTargetAmountPerCycle(8000);
    } else if (!nextFood && prevWasFood) {
      const quick = QUICK_TARGETS.find((q) => q.materialId === nextKey);
      setTargetAmountPerCycle(quick ? quick.defaultPerCycle : 600);
    }
  };

  const targetUnitLabel = isFoodEnergyMode
    ? 'kcal/周期'
    : targetMat?.unitType === 'power_bank'
      ? '块/周期'
      : targetMat?.unitType === 'radbolt'
        ? '颗/周期'
        : targetMat?.unitType === 'unit'
          ? '份/周期'
          : timeUnit === 'g_per_sec'
            ? 'g/秒'
            : 'kg/周期';

  // When target is a food material, convert target kcal/cycle into the material's native unit/cycle
  const solverTargetAmount = useMemo(() => {
    if (!foodEnergySpec) return targetAmountPerCycle;
    return targetAmountPerCycle / Math.max(1e-6, foodEnergySpec.kcalPerUnit);
  }, [foodEnergySpec, targetAmountPerCycle]);

  const isOmeletteTarget =
    activeDish?.id === 'omelette' ||
    (effectiveTarget === 'food_kcal' &&
      (producerOverrides.food_kcal === 'bld:electric_grill_omelette' ||
        Boolean(producerOverrides.food_kcal?.endsWith(':auto_omelette'))));

  const effectiveAutoHeatOmelette = isOmeletteTarget && autoHeatOmelette;

  const result = useMemo(
    () =>
      solveReverseProductionChain({
        targetMaterialId: effectiveTarget,
        targetAmountPerCycle: solverTargetAmount,
        maxDepth,
        enabledDlcs,
        producerOverrides,
        roundUp,
        expandMode,
        autoHeatOmelette: effectiveAutoHeatOmelette,
        amplifyClosedLoop,
      }),
    [
      effectiveTarget,
      solverTargetAmount,
      maxDepth,
      enabledDlcs,
      producerOverrides,
      roundUp,
      expandMode,
      effectiveAutoHeatOmelette,
      amplifyClosedLoop,
    ],
  );

  const visibleQuickTargets = useMemo(
    () =>
      QUICK_TARGETS.filter(
        (q) =>
          (!q.dlc || enabledDlcs.includes(q.dlc)) && producibleIds.includes(q.materialId),
      ),
    [enabledDlcs, producibleIds],
  );

  const getMaterialLabel = (materialId: string): string => {
    const lpLabel = getLivePreyVirtualLabel(materialId);
    if (lpLabel) return lpLabel;
    return activeMaterialMap[materialId]?.name || materialId;
  };

  const formatStepRate = (amountPerCycle: number, materialId: string): string => {
    const lpGroup = parseLivePreyGroupFromMaterialId(materialId);
    if (lpGroup) {
      const meta = LIVE_PREY_GROUP_META[lpGroup];
      return meta.consumptionUnit === 'kcal'
        ? `${Math.round(amountPerCycle).toLocaleString('en-US')} kcal/周期`
        : `${amountPerCycle.toFixed(2)} 只/周期`;
    }
    const fSpec = getFoodEnergySpec(materialId);
    if (fSpec && materialId === effectiveTarget && !fSpec.isCookedEnergy) {
      const kcal = Math.round(amountPerCycle * fSpec.kcalPerUnit);
      return `${kcal.toLocaleString('en-US')} kcal/周期 (${amountPerCycle.toFixed(2)} ${fSpec.unitLabel})`;
    }
    return formatRate(amountPerCycle, materialId, timeUnit);
  };

  const buildStepPickerOptions = (step: ReverseChainStep): EntityPickerOption[] => {
    const mat = activeMaterialMap[step.materialId];
    const opts: EntityPickerOption[] = [];
    if (step.depth > 1) {
      opts.push({
        value: '__external__',
        label: '外部原料直接供给',
        badge: '不反推',
        subtitle: '由外部管道、储存或间歇泉直接供应此项',
        group: '外部供给',
        iconCategory: 'material',
        iconEntityId: step.materialId,
        iconKey: mat?.iconKey,
        searchText: `外部供给 ${mat?.name || step.materialId} external`,
      });
    }
    for (const c of step.candidates) {
      const fSpec = getFoodEnergySpec(step.materialId);
      const lpGroup = parseLivePreyGroupFromMaterialId(step.materialId);
      const rateDesc = lpGroup
        ? `单${c.unitLabel} ${formatStepRate(c.outputPerUnitPerCycle, step.materialId)}`
        : fSpec && !fSpec.isCookedEnergy && step.materialId === effectiveTarget
          ? `单${c.unitLabel} ${Math.round(c.outputPerUnitPerCycle * fSpec.kcalPerUnit).toLocaleString('en-US')} kcal/周期 (${c.outputPerUnitPerCycle.toFixed(2)} ${fSpec.unitLabel})`
          : `单${c.unitLabel} ${formatRate(c.outputPerUnitPerCycle, step.materialId, timeUnit)}`;
      const powerPart =
        c.kind === 'building' && c.powerW !== 0
          ? ` · ${c.powerW > 0 ? `-${c.powerW}W` : `+${Math.abs(c.powerW)}W`}`
          : '';
      const cleanName = c.displayName || c.label.replace(/^\[[^\]]+\]\s*/, '');
      const kindBadge =
        c.kind === 'building'
          ? '建筑'
          : c.kind === 'plant'
            ? c.isWildOnly
              ? '野生植物'
              : '植物'
            : c.eggMode === 'hatch_live_prey'
              ? '活体饲料'
              : c.eggMode === 'bin_heat_omelette'
                ? '热室煎蛋'
                : c.eggMode === 'crack_grill_omelette'
                  ? '动物产蛋'
                  : '动物';
      const groupLabel =
        c.kind === 'building'
          ? '建筑生产'
          : c.kind === 'plant'
            ? '植物种植'
            : c.eggMode === 'hatch_live_prey'
              ? '活体饲料孵化 (供捕食)'
              : c.eggMode === 'bin_heat_omelette'
                ? '热室自动煎蛋 (0W)'
                : c.eggMode === 'crack_grill_omelette'
                  ? '动物产蛋'
                  : '动物养殖';
      opts.push({
        value: c.key,
        label: cleanName,
        badge: kindBadge,
        subtitle: `${c.routeTag ? `${c.routeTag} · ` : ''}${rateDesc}${powerPart}`,
        group: groupLabel,
        iconCategory: c.kind,
        iconEntityId: c.entityId,
        iconKey: c.iconKey,
        searchText: `${cleanName} ${c.label} ${c.routeTag || ''} ${c.entityId} ${kindBadge}`,
      });
    }
    return opts;
  };

  const handleStepProducerChange = (step: ReverseChainStep, nextVal: string) => {
    if (step.materialId === 'food_kcal') {
      if (nextVal.endsWith(':auto_omelette')) {
        setSelectedDishId('omelette');
        setAutoHeatOmelette(true);
      } else {
        const matched = nextVal.startsWith('bld:')
          ? activeFoodRecipes.find(
              (r) =>
                `bld:${r.buildingId}` === nextVal ||
                (r.altBuildingIds || []).some((bid) => `bld:${bid}` === nextVal),
            )
          : undefined;
        setSelectedDishId(matched ? matched.id : null);
        if (matched?.id !== 'omelette') {
          setAutoHeatOmelette(false);
        } else if (nextVal === 'bld:electric_grill_omelette') {
          setAutoHeatOmelette(false);
        }
      }
    }
    setProducerOverrides((prev) => ({
      ...prev,
      [step.materialId]: nextVal,
    }));
  };

  const handleApply = (mode: 'replace' | 'append') => {
    const entities = buildModuleEntitiesFromReverseResult(result);
    const matName = activeDish ? activeDish.name : targetMat?.name || effectiveTarget;
    const rateText = isFoodEnergyMode
      ? `${Math.round(targetAmountPerCycle).toLocaleString('en-US')} kcal/周期 (约 ${(targetAmountPerCycle / 1000).toFixed(1)} 人)`
      : formatRate(targetAmountPerCycle, effectiveTarget, timeUnit);
    const summaryNote = `逆向自动配平：目标产出 ${matName} ${rateText}（反推 ${maxDepth} 层，${roundUp ? '向上取整' : '精确小数'}）。`;
    onApplyToModule(mode, {
      ...entities,
      summaryNote,
    });
    setAppliedToast(
      mode === 'replace'
        ? `已生成并覆盖模块：${entities.buildings.length} 建筑 / ${entities.critters.length} 动物 / ${entities.plants.length} 植物`
        : `已追加并入当前模块：+${entities.buildings.length} 建筑 / +${entities.critters.length} 动物 / +${entities.plants.length} 植物`,
    );
    window.setTimeout(() => setAppliedToast(null), 3500);
  };

  const defaultDishLockKey = activeDish?.buildingId ? `bld:${activeDish.buildingId}` : null;
  const hasOverrides = Object.entries(producerOverrides).some(
    ([matId, key]) => !(matId === 'food_kcal' && defaultDishLockKey && key === defaultDishLockKey),
  );
  const approxDupes = isFoodEnergyMode ? targetAmountPerCycle / 1000 : 0;

  return (
    <div className="rounded-lg border border-oni-oxygen/40 bg-oni-surface p-3.5 sm:p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-oni-border pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-oni-oxygen" />
            <h2 className="text-sm font-bold text-oni-text-strong">
              逆向产能与整线配平引擎
            </h2>
          </div>
          <p className="text-xs text-oni-text-muted mt-0.5">
            可直接搜索选择任意菜品（如浆果糕、火椒面包、炸薯条）或工业物质，食物自动按 kcal/周期 与实际运行效率精确反推。
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {hasOverrides && (
            <button
              type="button"
              onClick={() =>
                setProducerOverrides(
                  defaultDishLockKey ? { food_kcal: defaultDishLockKey } : {},
                )
              }
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重置路线
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              收起
            </button>
          )}
        </div>
      </div>

      {/* Concise Quick Target Presets */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-xs text-oni-text-subtle mr-0.5">常用目标：</span>
        {visibleQuickTargets.map((q) => {
          const active = pickerValue === q.targetKey;
          return (
            <button
              key={q.targetKey}
              type="button"
              onClick={() => {
                handleSelectTargetMaterial(q.targetKey);
                setTargetAmountPerCycle(q.defaultPerCycle);
              }}
              className={`h-7 px-2.5 rounded-md text-xs font-medium border transition-colors ${
                active
                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                  : 'border-oni-border bg-oni-bg text-oni-text-body hover:border-oni-border-strong'
              }`}
            >
              {q.label}
            </button>
          );
        })}
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs text-oni-text-muted mb-1">
            目标产出菜品 / 物质
          </label>
          <EntityPicker
            value={pickerValue}
            options={targetPickerOptions}
            onChange={handleSelectTargetMaterial}
            title="选择目标菜品或物质"
            searchPlaceholder="搜索浆果糕、火椒面包、炸薯条、氧气、钢、塑料..."
            ariaLabel="目标产出菜品或物质"
            className="w-full"
          />
          {selectedDishId && (() => {
              const selectedDish = activeFoodRecipes.find((r) => r.id === selectedDishId);
              if (!selectedDish?.buildingId) return null;
              if (selectedDish.id === 'omelette') {
                return (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span className="text-xs text-oni-text-subtle mr-0.5">配方原料:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAutoHeatOmelette(false);
                        setProducerOverrides((prev) => ({
                          ...prev,
                          food_kcal: 'bld:electric_grill_omelette',
                        }));
                      }}
                      className={`h-7 px-2 rounded-md text-xs border transition-colors ${
                        !effectiveAutoHeatOmelette
                          ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                          : 'bg-oni-bg border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      生蛋 (敲蛋 → 电动烤炉)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAutoHeatOmelette(true);
                        setProducerOverrides((prev) => {
                          const copy = { ...prev };
                          if (copy.food_kcal === 'bld:electric_grill_omelette') {
                            delete copy.food_kcal;
                          }
                          return copy;
                        });
                      }}
                      className={`h-7 px-2 rounded-md text-xs border transition-colors ${
                        effectiveAutoHeatOmelette
                          ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                          : 'bg-oni-bg border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      煎蛋卷 (动物产蛋失活加热 · 0W)
                    </button>
                  </div>
                );
              }
              if (!selectedDish.altBuildingIds?.length) return null;
              const variantIds = [selectedDish.buildingId, ...selectedDish.altBuildingIds].filter(
                (bid) => {
                  const spec = ALL_BUILDING_MAP[bid];
                  return spec && enabledDlcs.includes(spec.dlc);
                },
              );
              if (variantIds.length <= 1) return null;
              const activeKey = producerOverrides.food_kcal || `bld:${selectedDish.buildingId}`;
              return (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className="text-xs text-oni-text-subtle mr-0.5">配方原料:</span>
                  {variantIds.map((bid) => {
                    const spec = ALL_BUILDING_MAP[bid];
                    const key = `bld:${bid}`;
                    const isActive = activeKey === key;
                    const inputNames = (spec?.inputs || [])
                      .filter((i) => i.materialId !== 'natural_gas')
                      .map((i) => activeMaterialMap[i.materialId]?.name || i.materialId)
                      .join(' + ');
                    return (
                      <button
                        key={bid}
                        type="button"
                        onClick={() => setProducerOverrides((prev) => ({ ...prev, food_kcal: key }))}
                        className={`h-7 px-2 rounded-md text-xs border transition-colors ${
                          isActive
                            ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                            : 'bg-oni-bg border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        {inputNames || spec?.name || bid}
                      </button>
                    );
                  })}
                </div>
              );
            })()}
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs text-oni-text-muted mb-1">
            目标{isFoodEnergyMode ? '能量' : '速率'} ({targetUnitLabel})
          </label>
          <NumericInput
            min={isFoodEnergyMode ? 100 : 0.1}
            max={1000000}
            allowDecimal={!isFoodEnergyMode}
            defaultValue={isFoodEnergyMode ? 8000 : 600}
            value={displayTargetValue}
            onChange={handleTargetValueChange}
            ariaLabel={`目标速率(${targetUnitLabel})`}
            className="w-full h-9 rounded-md border border-oni-border bg-oni-bg px-2.5 text-ui font-mono font-semibold text-oni-oxygen tabular-nums focus:outline-none focus:border-oni-oxygen"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs text-oni-text-muted mb-1">
            反推深度 ({maxDepth} 层)
          </label>
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setMaxDepth(d)}
                className={`h-9 rounded-md text-ui font-mono font-semibold border transition-colors ${
                  maxDepth === d
                    ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs text-oni-text-muted mb-1">配比策略</label>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setRoundUp((v) => !v)}
              className={`w-full h-8 px-2.5 rounded-md text-xs font-medium border transition-colors ${
                roundUp
                  ? 'border-oni-bio/50 bg-oni-bio/10 text-oni-bio'
                  : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              {roundUp ? '向上取整台/只' : '保留精确小数'}
            </button>
            <button
              type="button"
              onClick={() => {
                setExpandMode((m) => (m === 'primary_only' ? 'all' : 'primary_only'));
                setProducerOverrides({});
              }}
              title="仅主链内部：每步仅自动反推1项主原料，其余辅助原料默认外部供给（可逐项切换为内部生产）"
              className={`w-full h-7 px-2 rounded-md text-xs font-medium border transition-colors ${
                expandMode === 'primary_only'
                  ? 'border-oni-oxygen/40 bg-oni-oxygen/10 text-oni-oxygen'
                  : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              {expandMode === 'primary_only' ? '仅主链内部展开' : '全原料递归展开'}
            </button>
          </div>
        </div>
      </div>

      {/* Food Energy Helper Bar (kcal/cycle <-> Duplicant count) */}
      {isFoodEnergyMode && foodEnergySpec && (
        <div className="rounded-lg border border-oni-bio/35 bg-oni-bio/8 px-3 py-2.5 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-oni-text-strong font-medium text-ui">
              <Utensils className="w-3.5 h-3.5 text-oni-bio shrink-0" />
              <span>
                食物能量逆向：约供养{' '}
                <strong className="font-mono text-oni-bio tabular-nums">
                  {approxDupes.toFixed(1)} 名
                </strong>
                普通复制人（1,000 kcal/人/周期）
              </span>
            </div>
            {!foodEnergySpec.isCookedEnergy && (
              <button
                type="button"
                onClick={() => {
                  setTargetMaterialId('food_kcal');
                  setProducerOverrides({});
                }}
                className="h-7 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/12 text-xs font-semibold text-oni-oxygen hover:bg-oni-oxygen/20 transition-colors"
              >
                改按成品料理（浆果糕/烤肉串等）逆向 →
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-oni-text-muted">按人口快选：</span>
            {DUPLICANT_KCAL_PRESETS.map((p) => {
              const active = Math.abs(targetAmountPerCycle - p.kcal) < 1;
              return (
                <button
                  key={p.dupes}
                  type="button"
                  onClick={() => setTargetAmountPerCycle(p.kcal)}
                  className={`h-7 px-2 rounded-md text-xs font-mono border transition-colors ${
                    active
                      ? 'border-oni-bio bg-oni-bio/20 text-oni-bio font-semibold'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {p.dupes}人 ({(p.kcal / 1000).toFixed(0)}k)
                </button>
              );
            })}
            {!foodEnergySpec.isCookedEnergy && (
              <span className="text-xs text-oni-text-subtle font-mono tabular-nums ml-auto">
                按 {foodEnergySpec.basisLabel} 折合 {solverTargetAmount.toFixed(2)}{' '}
                {foodEnergySpec.unitLabel}/周期
              </span>
            )}
          </div>
        </div>
      )}

      {/* Multi-tier Dependency Steps: Mobile Card List (< md) + Desktop Table (>= md) */}
      <div className="rounded-md border border-oni-border bg-oni-bg overflow-hidden">
        <div className="px-3 py-2 border-b border-oni-border bg-oni-surface-alt flex items-center justify-between text-xs text-oni-text-muted">
          <span className="inline-flex items-center gap-1.5 font-semibold text-oni-text-strong">
            <Layers className="w-3.5 h-3.5 text-oni-oxygen" />
            多级产线拆解（可逐层切换料理/生产方案）
          </span>
          <span className="font-mono tabular-nums">共 {result.steps.length} 个需求节点</span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-oni-border/70">
          {result.steps.map((step) => {
            const mat = activeMaterialMap[step.materialId];
            const isExternal = !step.selectedProducer;
            const pickerOptions = buildStepPickerOptions(step);
            return (
              <div
                key={`m-${step.stepId}`}
                className={`p-3 space-y-2 ${isExternal ? 'bg-oni-surface/30' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0 px-1.5 py-0.5 rounded bg-oni-surface-alt border border-oni-border text-xs font-mono text-oni-text-subtle">
                      L{step.depth}
                    </span>
                    <EntityIcon
                      category="material"
                      entityId={step.materialId}
                      iconKey={mat?.iconKey}
                      name={getMaterialLabel(step.materialId)}
                      size={24}
                    />
                    <span className="font-semibold text-sm text-oni-text-strong truncate">
                      {getMaterialLabel(step.materialId)}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-oni-oxygen tabular-nums shrink-0">
                    {formatStepRate(step.requiredPerCycle, step.materialId)}
                  </span>
                </div>

                {step.candidates.length > 0 && step.stoppedReason !== 'cycle_guard' ? (
                  <EntityPicker
                    mode="mobile"
                    title={`选择「${getMaterialLabel(step.materialId)}」产出方案`}
                    searchPlaceholder="搜索建筑、动物、植物或食谱..."
                    value={step.selectedKey}
                    options={pickerOptions}
                    onChange={(nextVal) => handleStepProducerChange(step, nextVal)}
                    className="w-full"
                  />
                ) : (
                  <div className="text-xs text-oni-text-subtle px-2.5 py-1.5 rounded-md bg-oni-surface border border-oni-border/60">
                    {step.stoppedReason === 'cycle_guard'
                      ? '循环保护：改为外部供给'
                      : '基础原料（外部供给）'}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-0.5">
                  {step.selectedProducer ? (
                    <>
                      <span className="text-oni-bio font-bold">
                        需 {step.appliedUnits} {step.selectedProducer.unitLabel}
                        {step.suggestedUptimePercent !== undefined &&
                          step.suggestedUptimePercent < 100 && (
                            <span className="text-xs font-normal text-oni-power ml-1">
                              ({step.suggestedUptimePercent}% 稼动)
                            </span>
                          )}
                        {roundUp &&
                          step.selectedProducer.kind !== 'building' &&
                          Math.abs(step.appliedUnits - step.exactUnits) > 0.02 && (
                            <span className="text-xs font-normal text-oni-text-subtle ml-1">
                              (精确 {step.exactUnits.toFixed(2)})
                            </span>
                          )}
                      </span>
                      <span className="text-oni-text-muted">
                        实产 {formatStepRate(step.actualOutputPerCycle, step.materialId)}
                      </span>
                    </>
                  ) : (
                    <span className="text-oni-power">
                      {step.stoppedReason === 'max_depth'
                        ? '已达展开深度 · 可点上方切换为内部自产'
                        : '外部供给'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-ui border-collapse">
            <thead>
              <tr className="border-b border-oni-border text-xs text-oni-text-subtle">
                <th className="py-2 px-3 font-medium">层级 / 需求物质</th>
                <th className="py-2 px-3 font-medium text-right">需求速率</th>
                <th className="py-2 px-3 font-medium">产出方案（可逐层切换）</th>
                <th className="py-2 px-3 font-medium text-right">所需数量</th>
                <th className="py-2 px-3 font-medium text-right">实际产出</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-oni-border/60">
              {result.steps.map((step) => {
                const mat = activeMaterialMap[step.materialId];
                const isExternal = !step.selectedProducer;
                const pickerOptions = buildStepPickerOptions(step);
                return (
                  <tr
                    key={step.stepId}
                    className={isExternal ? 'bg-oni-surface/40' : 'hover:bg-oni-surface/50'}
                  >
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div
                        className="flex items-center gap-1.5"
                        style={{ paddingLeft: `${(step.depth - 1) * 16}px` }}
                      >
                        <span className="text-xs font-mono text-oni-text-subtle">
                          L{step.depth}
                        </span>
                        {step.depth > 1 && (
                          <ArrowRight className="w-3.5 h-3.5 text-oni-text-subtle shrink-0" />
                        )}
                        <EntityIcon
                          category="material"
                          entityId={step.materialId}
                          iconKey={mat?.iconKey}
                          name={getMaterialLabel(step.materialId)}
                          size={20}
                        />
                        <span className="font-semibold text-oni-text-strong">
                          {getMaterialLabel(step.materialId)}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right text-xs font-mono tabular-nums text-oni-text-body whitespace-nowrap">
                      {formatStepRate(step.requiredPerCycle, step.materialId)}
                    </td>
                    <td className="py-2 px-3 min-w-[280px] max-w-[380px]">
                      {step.candidates.length > 0 && step.stoppedReason !== 'cycle_guard' ? (
                        <EntityPicker
                          mode="desktop"
                          compact
                          title={`选择「${getMaterialLabel(step.materialId)}」产出方案`}
                          searchPlaceholder="搜索建筑、动物、植物或食谱..."
                          value={step.selectedKey}
                          options={pickerOptions}
                          onChange={(nextVal) => handleStepProducerChange(step, nextVal)}
                          className="w-full"
                        />
                      ) : (
                        <span className="text-xs text-oni-text-subtle">
                          {step.stoppedReason === 'cycle_guard'
                            ? '循环保护：改为外部供给'
                            : '基础原料（外部供给）'}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right text-xs font-mono tabular-nums whitespace-nowrap">
                      {step.selectedProducer ? (
                        <div>
                          <span className="font-bold text-oni-bio">
                            {step.appliedUnits} {step.selectedProducer.unitLabel}
                          </span>
                          {step.suggestedUptimePercent !== undefined &&
                            step.suggestedUptimePercent < 100 && (
                              <span className="text-xs text-oni-power ml-1">
                                ({step.suggestedUptimePercent}% 稼动)
                              </span>
                            )}
                          {roundUp &&
                            step.selectedProducer.kind !== 'building' &&
                            Math.abs(step.appliedUnits - step.exactUnits) > 0.02 && (
                              <span className="text-xs text-oni-text-subtle ml-1">
                                (精确 {step.exactUnits.toFixed(2)})
                              </span>
                            )}
                        </div>
                      ) : (
                        <span className="text-xs text-oni-power">
                          {step.stoppedReason === 'max_depth' ? '达展开深度' : '外部供给'}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right text-xs font-mono tabular-nums text-oni-text-muted whitespace-nowrap">
                      {step.selectedProducer
                        ? formatStepRate(step.actualOutputPerCycle, step.materialId)
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {result.loopFeedbackRows.length > 0 && (
        <div className="rounded-md border border-oni-power/40 bg-oni-power/10 px-3 py-2 text-xs text-oni-power space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold inline-flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>
                {amplifyClosedLoop && (result.closedLoopMultiplier || 1) > 1.001
                  ? `已启用净产自循环放大 (×${(result.closedLoopMultiplier || 1).toFixed(2)})`
                  : '检测到闭环反馈物质（默认按毛产反推，可切换按净产自循环放大）'}
              </span>
            </div>
            {result.loopFeedbackRows.some(
              (r) => r.materialId === effectiveTarget && !r.selfSustaining && r.feedbackRatio < 0.98,
            ) && (
              <button
                type="button"
                onClick={() => setAmplifyClosedLoop((v) => !v)}
                className={`h-6 px-2 rounded border text-xs font-medium transition-colors ${
                  amplifyClosedLoop
                    ? 'border-oni-bio bg-oni-bio/20 text-oni-bio'
                    : 'border-oni-power/50 bg-oni-bg text-oni-power hover:bg-oni-power/15'
                }`}
              >
                {amplifyClosedLoop ? '✓ 已按净产放大 ×1/(1-r)' : '开启按净产自循环放大'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums text-oni-text-body">
            {result.loopFeedbackRows.map((row) => (
              <span key={row.materialId}>
                {getMaterialLabel(row.materialId)}：回流比{' '}
                <strong>{(row.feedbackRatio * 100).toFixed(1)}%</strong>
                {row.selfSustaining
                  ? '（自持或超产）'
                  : ` · 闭环放缩 ×${row.amplificationFactor.toFixed(2)}`}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Aggregated Balance Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
        <div className="lg:col-span-5 rounded-md border border-oni-border bg-oni-bg p-3 space-y-2">
          <div className="text-xs font-semibold text-oni-text-muted">
            汇总所需单元 ({result.aggregatedUnits.length} 类)
          </div>
          {result.aggregatedUnits.length === 0 ? (
            <div className="text-xs text-oni-text-subtle">暂无可生成的生产单元</div>
          ) : (
            <div className="space-y-1.5">
              {result.aggregatedUnits.map((u) => (
                <div
                  key={u.candidate.key}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <EntityIcon
                      category={u.candidate.kind}
                      entityId={u.candidate.entityId}
                      iconKey={u.candidate.iconKey}
                      name={u.candidate.displayName || u.candidate.label}
                      size={20}
                    />
                    <span className="text-oni-text-strong truncate">
                      {u.candidate.displayName || u.candidate.label}
                      {u.candidate.routeTag && (
                        <span className="text-oni-text-subtle font-normal ml-1">
                          · {u.candidate.routeTag}
                        </span>
                      )}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-oni-oxygen tabular-nums shrink-0">
                    ×{Math.max(1, Math.ceil(u.appliedUnits))} {u.candidate.unitLabel}
                    {u.suggestedUptimePercent !== undefined && u.suggestedUptimePercent < 100 && (
                      <span className="text-oni-power font-normal ml-1">
                        ({u.suggestedUptimePercent}% 稼动)
                      </span>
                    )}
                    {!roundUp && u.candidate.kind !== 'building' && (
                      <span className="text-oni-text-subtle font-normal ml-1">
                        (实需 {u.exactUnits.toFixed(2)})
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="pt-2 border-t border-oni-border flex flex-wrap gap-3 text-xs font-mono tabular-nums">
            <span
              className={`inline-flex items-center gap-1 ${
                result.netPowerW >= 0 ? 'text-oni-power' : 'text-oni-heat'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              {result.netPowerW >= 0 ? '+' : ''}
              {Math.round(result.netPowerW)} W
            </span>
            <span
              className={`inline-flex items-center gap-1 ${
                result.netHeatKdtu > 0 ? 'text-oni-heat' : 'text-oni-oxygen'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              {result.netHeatKdtu >= 0 ? '+' : ''}
              {result.netHeatKdtu.toFixed(1)} kDTU/s
            </span>
            {result.totalCritterTiles > 0 && (
              <span className="text-oni-bio">畜舍 {result.totalCritterTiles} 格</span>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-md border border-oni-border bg-oni-bg p-3 space-y-1.5">
            <div className="text-xs font-semibold text-oni-heat">
              净外部原料投入 ({result.externalInputs.length})
            </div>
            {result.externalInputs.length === 0 ? (
              <div className="text-xs text-oni-bio">完全内部闭环，无外部消耗</div>
            ) : (
              <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                {result.externalInputs.map((row) => (
                  <div
                    key={row.materialId}
                    className="flex items-center justify-between text-xs font-mono tabular-nums"
                  >
                    <span className="font-sans text-oni-text-body truncate">
                      {getMaterialLabel(row.materialId)}
                    </span>
                    <span className="text-oni-heat shrink-0 ml-2">
                      -{formatStepRate(row.amountPerCycle, row.materialId)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-md border border-oni-border bg-oni-bg p-3 space-y-1.5">
            <div className="text-xs font-semibold text-oni-bio">
              净主产物与副产物 ({result.netOutputs.length})
            </div>
            {result.netOutputs.length === 0 ? (
              <div className="text-xs text-oni-text-subtle">暂无净产出</div>
            ) : (
              <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                {result.netOutputs.map((row) => (
                  <div
                    key={row.materialId}
                    className="flex items-center justify-between text-xs font-mono tabular-nums"
                  >
                    <span className="font-sans text-oni-text-body truncate">
                      {getMaterialLabel(row.materialId)}
                    </span>
                    <span className="text-oni-bio shrink-0 ml-2">
                      +{formatStepRate(row.amountPerCycle, row.materialId)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-oni-border">
        <div className="text-xs text-oni-text-subtle">
          {appliedToast ? (
            <span className="inline-flex items-center gap-1 text-oni-bio font-medium">
              <Check className="w-3.5 h-3.5" />
              {appliedToast}
            </span>
          ) : (
            '点击下方按钮可直接将配平好的建筑、小动物与植物写入当前模块，继续微调运行效率与热力。'
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={result.aggregatedUnits.length === 0}
            onClick={() => handleApply('append')}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 hover:bg-oni-oxygen/20 disabled:opacity-40 text-xs font-semibold text-oni-oxygen transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            追加到当前模块
          </button>
          <button
            type="button"
            disabled={result.aggregatedUnits.length === 0}
            onClick={() => handleApply('replace')}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover disabled:opacity-40 text-xs font-semibold text-oni-on-accent transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            覆盖写入当前模块
          </button>
        </div>
      </div>
    </div>
  );
};
