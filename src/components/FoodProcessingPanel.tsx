import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Flame, Sprout, Utensils } from 'lucide-react';
import { ALL_BUILDING_MAP } from '../data/activeCatalog';
import { FOOD_RECIPES } from '../data/critters';
import { MATERIAL_MAP } from '../data/materials';
import { WIKI_PLANT_MAP } from '../data/wikiGraph';
import { DlcId } from '../types/oni';
import { computeFoodProcessingChain } from '../utils/calculations';
import { useDisplayPrefs } from '../utils/uiPrefs';
import { EntityPicker, EntityPickerOption } from './EntityPicker';

interface FoodProcessingPanelProps {
  enabledDlcs: DlcId[];
  /** Material rates available per cycle in the current ranch/module (including meats, eggs, crops & fuels) */
  availableMaterials: Record<string, number>;
  /** Optional quick action to add missing companion plants directly into the current ranch/module */
  onQuickAddPlant?: (plantId: string, count: number, wild: boolean) => void;
  /** Optional context label (e.g. active module name) */
  contextLabel?: string;
  /** Compact mode for embedding inside Module Workbench summary card */
  compact?: boolean;
}

const ANIMAL_RAW_FOOD_IDS = new Set(['meat', 'pacu_fillet', 'tough_meat', 'raw_egg', 'omelette']);

export const FoodProcessingPanel: React.FC<FoodProcessingPanelProps> = ({
  enabledDlcs,
  availableMaterials,
  onQuickAddPlant,
  contextLabel: _contextLabel,
  compact = false,
}) => {
  const { hideFoodProcessing, setHideFoodProcessing } = useDisplayPrefs();
  const availableRecipes = useMemo(
    () => FOOD_RECIPES.filter((r) => enabledDlcs.includes(r.dlc)),
    [enabledDlcs],
  );

  // Detect ALL raw food materials currently produced (both meats/eggs AND farm crops!)
  const availablePrimarySummary = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ materialId: string; amount: number; unitLabel: string }> = [];
    for (const r of availableRecipes) {
      const checkMat = (matId: string, unitLabel: string) => {
        if (seen.has(matId)) return;
        seen.add(matId);
        const amt = availableMaterials[matId] || 0;
        if (amt > 0.0001) {
          items.push({ materialId: matId, amount: amt, unitLabel });
        }
      };
      checkMat(r.primaryMaterialId, r.primaryUnitLabel || 'kg');
      if (r.altBuildingIds?.length) {
        for (const bid of r.altBuildingIds) {
          const spec = ALL_BUILDING_MAP[bid];
          const firstIn = spec?.inputs.find((i) => i.materialId !== 'natural_gas');
          if (firstIn) {
            checkMat(firstIn.materialId, firstIn.materialId === 'omelette' ? '份' : r.primaryUnitLabel || '份');
          }
        }
      }
    }
    return items;
  }, [availableRecipes, availableMaterials]);

  const hasAnyFoodMaterial = availablePrimarySummary.length > 0;

  // Smart default recipe: pick the best matching recipe based on whatever crops OR animals exist
  const defaultRecipeId = useMemo(() => {
    const avail = (id: string) => availableMaterials[id] || 0;
    const has = (id: string) => availableRecipes.some((r) => r.id === id);

    // 1. Check multi-ingredient high-value recipes whose primary + secondary are both present
    const fullMatch = availableRecipes
      .filter((r) => {
        if (avail(r.primaryMaterialId) <= 0.0001) return false;
        const secIngs = r.otherIngredients.filter((i) => i.role !== 'fuel');
        return secIngs.length > 0 && secIngs.every((i) => avail(i.materialId) > 0.0001);
      })
      .sort((a, b) => b.quality - a.quality || b.kcalPerUnit - a.kcalPerUnit);
    if (fullMatch.length > 0) return fullMatch[0].id;

    // 2. Check animal raw foods
    const meat = avail('meat');
    const rawEgg = avail('raw_egg');
    const omelette = avail('omelette');
    const eggTotal = rawEgg + omelette;
    const fillet = avail('pacu_fillet');
    const tough = avail('tough_meat');
    if (eggTotal > 0.001 && eggTotal >= meat && eggTotal >= fillet && eggTotal >= tough) {
      if (has('mushroom_quiche') && avail('mushroom') > 0) return 'mushroom_quiche';
      if (omelette > 0.001 && has('mushroom_quiche')) return 'mushroom_quiche';
      if (has('omelette')) return 'omelette';
    }
    if (tough > 0.001 && tough >= meat && tough >= fillet && has('smoked_dino_meat')) {
      return 'smoked_dino_meat';
    }
    if (fillet > 0.001 && fillet > meat) {
      if (has('aquatic_sushi_roll') && avail('nori') > 0) return 'aquatic_sushi_roll';
      if (has('cooked_fish')) return 'cooked_fish';
    }
    if (meat > 0.001 && fillet > 0.001 && has('surf_and_turf')) return 'surf_and_turf';
    if (meat > 0.001 && has('barbeque')) return 'barbeque';

    // 3. Check plant harvests (Berry Sludge, Pepper Bread, Mushroom Wrap, Spicy Tofu, Fried Mushroom, etc.)
    if (avail('bristle_berry') > 0.001) {
      if (avail('grubfruit') > 0.001 && avail('sleet_wheat_grain') > 0.001 && has('mixed_berry_pie')) {
        return 'mixed_berry_pie';
      }
      if (has('berry_sludge')) return 'berry_sludge';
      if (has('gristle_berry')) return 'gristle_berry';
    }
    if (avail('sleet_wheat_grain') > 0.001) {
      if (avail('pincha_peppernut') > 0.001 && has('pepper_bread')) return 'pepper_bread';
      if (has('berry_sludge')) return 'berry_sludge';
      if (has('frost_bun')) return 'frost_bun';
    }
    if (avail('mushroom') > 0.001) {
      if (avail('lettuce') > 0.001 && has('mushroom_wrap')) return 'mushroom_wrap';
      if (has('fried_mushroom')) return 'fried_mushroom';
    }
    if (avail('nosh_bean') > 0.001) {
      if (avail('pincha_peppernut') > 0.001 && has('curried_beans')) return 'curried_beans';
      if (has('tofu')) return 'tofu';
    }

    // 4. Fallback to any recipe whose primary material is available
    const anyMatch = availableRecipes
      .filter((r) => avail(r.primaryMaterialId) > 0.0001)
      .sort((a, b) => b.kcalPerUnit - a.kcalPerUnit);
    if (anyMatch.length > 0) return anyMatch[0].id;

    return availableRecipes[0]?.id || 'berry_sludge';
  }, [availableMaterials, availableRecipes]);

  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const [selectedAltBuildingId, setSelectedAltBuildingId] = useState<string | null>(null);

  const effectiveRecipeId = useMemo(() => {
    if (selectedRecipeId && availableRecipes.some((r) => r.id === selectedRecipeId)) {
      return selectedRecipeId;
    }
    return defaultRecipeId;
  }, [selectedRecipeId, availableRecipes, defaultRecipeId]);

  const baseSelectedRecipe = useMemo(
    () => availableRecipes.find((r) => r.id === effectiveRecipeId) || availableRecipes[0],
    [availableRecipes, effectiveRecipeId],
  );

  // Helper: build a FoodRecipe variant from an alternate building spec (e.g. Pikeapple Berry Sludge)
  const buildVariantRecipe = (r: (typeof availableRecipes)[number], bid: string) => {
    const bSpec = ALL_BUILDING_MAP[bid];
    if (!bSpec || bid === r.buildingId) return r;
    const kcalOut = bSpec.outputs.find((o) => o.materialId === 'food_kcal')?.amountPerCycle || 0;
    const portionsPerCycle = kcalOut > 0 && r.kcalPerUnit > 0 ? kcalOut / r.kcalPerUnit : 10;
    const nonFuelInputs = bSpec.inputs.filter((i) => i.materialId !== 'natural_gas');
    const primaryInput = nonFuelInputs[0];
    if (!primaryInput) return r;
    const primaryAmt = Number((primaryInput.amountPerCycle / portionsPerCycle).toFixed(3));
    const altPlantMap: Record<string, string> = {
      pikeapple: 'plant_pikeapple_bush',
      ovagro_fig: 'plant_ovagro_vine',
      bristle_berry: 'plant_bristle_blossom',
      sweatcorn: 'plant_sweatcorn',
    };
    return {
      ...r,
      buildingId: bid,
      primaryMaterialId: primaryInput.materialId,
      primaryAmountPerUnit: primaryAmt,
      primaryUnitLabel: primaryInput.materialId === 'omelette' ? '份' : r.primaryUnitLabel || '份',
      recommendedPlantId: altPlantMap[primaryInput.materialId] || r.recommendedPlantId,
    };
  };

  // Resolve active recipe variant (auto-pick available alternate primary ingredient if default has 0)
  const selectedRecipe = useMemo(() => {
    if (!baseSelectedRecipe) return baseSelectedRecipe;
    const altIds = (baseSelectedRecipe.altBuildingIds || []).filter((bid) => {
      const spec = ALL_BUILDING_MAP[bid];
      return spec && enabledDlcs.includes(spec.dlc);
    });
    if (altIds.length === 0) return baseSelectedRecipe;
    if (selectedAltBuildingId) {
      if (selectedAltBuildingId === baseSelectedRecipe.buildingId) return baseSelectedRecipe;
      if (altIds.includes(selectedAltBuildingId)) {
        return buildVariantRecipe(baseSelectedRecipe, selectedAltBuildingId);
      }
    }
    const baseAvail = availableMaterials[baseSelectedRecipe.primaryMaterialId] || 0;
    if (baseAvail > 0.0001) return baseSelectedRecipe;
    for (const bid of altIds) {
      const variant = buildVariantRecipe(baseSelectedRecipe, bid);
      if ((availableMaterials[variant.primaryMaterialId] || 0) > 0.0001) {
        return variant;
      }
    }
    return baseSelectedRecipe;
  }, [baseSelectedRecipe, selectedAltBuildingId, availableMaterials, enabledDlcs]);

  // Build searchable EntityPicker options unified with critter/plant/building pickers
  const recipeOptions = useMemo<EntityPickerOption[]>(() => {
    return availableRecipes
      .map((r) => {
        let pAvail = availableMaterials[r.primaryMaterialId] || 0;
        let activePrimaryId = r.primaryMaterialId;
        if (pAvail <= 0.0001 && r.altBuildingIds?.length) {
          for (const bid of r.altBuildingIds) {
            const spec = ALL_BUILDING_MAP[bid];
            if (!spec || !enabledDlcs.includes(spec.dlc)) continue;
            const variant = buildVariantRecipe(r, bid);
            const vAvail = availableMaterials[variant.primaryMaterialId] || 0;
            if (vAvail > 0.0001) {
              pAvail = vAvail;
              activePrimaryId = variant.primaryMaterialId;
              break;
            }
          }
        }
        const pUnit = r.primaryUnitLabel || 'kg';
        const isAnimal = ANIMAL_RAW_FOOD_IDS.has(activePrimaryId);
        const qStr = r.quality >= 0 ? `+${r.quality}` : `${r.quality}`;
        const pMat = MATERIAL_MAP[activePrimaryId];
        const bSpec = r.buildingId ? ALL_BUILDING_MAP[r.buildingId] : undefined;
        return {
          value: r.id,
          label: `${r.name} (${qStr})`,
          subtitle: `${r.kcalPerUnit} kcal · ${r.cookedIn} · ${r.ingredientsSummary}${
            pAvail > 0.0001
              ? ` · 现有主料 ${pMat?.name || activePrimaryId} ${pAvail.toFixed(2)} ${pUnit}`
              : ''
          }`,
          badge: pAvail > 0.0001 ? '可加工' : `${r.kcalPerUnit} kcal`,
          group: pAvail > 0.0001
            ? '当前有主料可加工'
            : isAnimal
              ? '肉蛋与海鲜料理'
              : '植物与素食料理',
          iconCategory: (r.iconKey || pMat ? 'material' : 'building') as 'material' | 'building',
          iconEntityId: r.iconKey ? r.id : pMat ? activePrimaryId : r.buildingId || 'electric_grill',
          iconKey: r.iconKey || pMat?.iconKey || bSpec?.iconKey,
          keywords: `${r.enName || ''} ${r.cookedIn} ${r.ingredientsSummary} ${pMat?.name || ''} ${r.otherIngredients.map((o) => MATERIAL_MAP[o.materialId]?.name || o.materialId).join(' ')}`,
          _hasAvail: pAvail > 0.0001 ? 1 : 0,
          _quality: r.quality,
        };
      })
      .sort((a, b) => b._hasAvail - a._hasAvail || b._quality - a._quality)
      .map(({ _hasAvail: _h, _quality: _q, ...opt }) => opt);
  }, [availableRecipes, availableMaterials, enabledDlcs]);

  const chain = useMemo(() => {
    if (!selectedRecipe) return null;
    return computeFoodProcessingChain(selectedRecipe, availableMaterials, WIKI_PLANT_MAP);
  }, [selectedRecipe, availableMaterials]);

  if (!selectedRecipe || !chain) return null;

  if (hideFoodProcessing) {
    return (
      <div className="rounded-md border border-oni-border bg-oni-surface px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Utensils className="w-4 h-4 text-oni-text-subtle shrink-0" />
          <span className="text-xs font-medium text-oni-text-muted truncate">
            食物后续加工配方与配料需求（已隐藏 · 与全局显示同步）
          </span>
        </div>
        <button
          type="button"
          onClick={() => setHideFoodProcessing(false)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded border border-oni-border bg-oni-bg text-xs font-medium text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
        >
          <Eye className="w-3.5 h-3.5" />
          展开显示
        </button>
      </div>
    );
  }

  const primaryMatName =
    MATERIAL_MAP[selectedRecipe.primaryMaterialId]?.name || selectedRecipe.primaryMaterialId;
  const primaryUnit = selectedRecipe.primaryUnitLabel || 'kg';

  return (
    <div
      className={`rounded-md border border-oni-border bg-oni-surface ${
        compact ? 'p-3.5' : 'p-4'
      } space-y-3`}
    >
      {/* Header + Unified EntityPicker Recipe Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-oni-border pb-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5 min-w-0">
              <Utensils className="w-4 h-4 text-oni-power shrink-0" />
              <span className="truncate">食物后续加工配方与配料需求</span>
            </h3>
            <button
              type="button"
              onClick={() => setHideFoodProcessing(true)}
              title="隐藏此面板（同步更新全局显示设置）"
              className="inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded border border-oni-border bg-oni-bg text-[11px] font-medium text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
            >
              <EyeOff className="w-3.5 h-3.5" />
              隐藏
            </button>
          </div>
          <p className="text-[11px] text-oni-text-muted mt-0.5">
            覆盖本体与全 DLC 共 {availableRecipes.length} 种料理（含浆果糕、烤肉串、火椒面包、炸羽叶薯条等），自动核算配料缺口。
          </p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-[260px] sm:max-w-[360px] shrink-0">
          <EntityPicker
            title="选择目标料理配方"
            searchPlaceholder="搜索料理名、英文名、食材或烹饪设备（如：浆果糕、火椒面包）..."
            value={effectiveRecipeId}
            options={recipeOptions}
            onChange={(val) => {
              setSelectedRecipeId(val);
              setSelectedAltBuildingId(null);
            }}
            className="w-full"
          />
          {baseSelectedRecipe?.buildingId &&
            baseSelectedRecipe.altBuildingIds &&
            baseSelectedRecipe.altBuildingIds.length > 0 && (() => {
              const variantIds = [
                baseSelectedRecipe.buildingId,
                ...baseSelectedRecipe.altBuildingIds,
              ].filter((bid) => {
                const spec = ALL_BUILDING_MAP[bid];
                return spec && enabledDlcs.includes(spec.dlc);
              });
              if (variantIds.length <= 1) return null;
              const activeBid = selectedRecipe.buildingId || baseSelectedRecipe.buildingId;
              return (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-oni-text-subtle mr-0.5">配方原料:</span>
                  {variantIds.map((bid) => {
                    const spec = ALL_BUILDING_MAP[bid];
                    const isActive = activeBid === bid;
                    const inputNames = (spec?.inputs || [])
                      .filter((i) => i.materialId !== 'natural_gas')
                      .map((i) => MATERIAL_MAP[i.materialId]?.name || i.materialId)
                      .join(' + ');
                    return (
                      <button
                        key={bid}
                        type="button"
                        onClick={() => setSelectedAltBuildingId(bid)}
                        className={`px-2 py-0.5 rounded text-[11px] border transition-colors ${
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
      </div>

      {/* Current available raw food ingredients summary */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="text-oni-text-subtle">当前可用食材产出：</span>
        {!hasAnyFoodMaterial ? (
          <span className="text-oni-text-muted">
            暂无肉蛋或农作物产出（添加动植物后自动换算可做份数与供养人数）
          </span>
        ) : (
          availablePrimarySummary.slice(0, 8).map((item) => {
            const mat = MATERIAL_MAP[item.materialId];
            const isPrimary = item.materialId === selectedRecipe.primaryMaterialId;
            return (
              <span
                key={item.materialId}
                className={`px-2 py-0.5 rounded border font-mono tabular-nums ${
                  isPrimary
                    ? 'border-oni-power/60 bg-oni-power/10 text-oni-power font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted'
                }`}
              >
                {mat?.name || item.materialId}: {item.amount.toFixed(2)} {item.unitLabel}/周期
              </span>
            );
          })
        )}
      </div>

      {/* Main Output KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded border border-oni-border bg-oni-bg p-2.5">
          <div className="text-[10px] text-oni-text-muted">目标料理 ({selectedRecipe.cookedIn})</div>
          <div className="mt-1 font-bold text-oni-text-strong truncate">
            {selectedRecipe.name}
          </div>
          <div className="text-[10px] font-mono text-oni-power mt-0.5 tabular-nums">
            {selectedRecipe.quality >= 0 ? `+${selectedRecipe.quality}` : selectedRecipe.quality}{' '}
            品质 · {selectedRecipe.kcalPerUnit} kcal/份
          </div>
        </div>

        <div className="rounded border border-oni-border bg-oni-bg p-2.5">
          <div className="text-[10px] text-oni-text-muted">主料满额可制成品</div>
          <div className="mt-1 text-base font-mono font-bold text-oni-oxygen tabular-nums">
            {chain.potentialPortionsPerCycle.toFixed(2)}
            <span className="text-[10px] font-normal text-oni-text-muted ml-1">份/周期</span>
          </div>
          <div className="text-[10px] text-oni-text-subtle mt-0.5 font-mono tabular-nums">
            主料 {primaryMatName} {chain.primaryAvailable.toFixed(2)} {primaryUnit}
          </div>
        </div>

        <div className="rounded border border-oni-border bg-oni-bg p-2.5">
          <div className="text-[10px] text-oni-text-muted">满额热量 &amp; 供养人数</div>
          <div className="mt-1 text-base font-mono font-bold text-oni-bio tabular-nums">
            {Math.round(chain.potentialKcalPerCycle).toLocaleString('en-US')}
            <span className="text-[10px] font-normal text-oni-text-muted ml-1">kcal</span>
          </div>
          <div className="text-[10px] font-mono text-oni-bio mt-0.5 tabular-nums">
            可养 {chain.potentialDupesFed.toFixed(1)} 名普通复制人
          </div>
        </div>

        <div
          className={`rounded border p-2.5 ${
            chain.potentialPortionsPerCycle <= 0.0001
              ? 'border-oni-border bg-oni-bg'
              : chain.allSupplied
                ? 'border-oni-bio/40 bg-oni-bio/5'
                : 'border-oni-heat/50 bg-oni-heat/5'
          }`}
        >
          <div className="text-[10px] text-oni-text-muted">当前配料实际可做</div>
          <div
            className={`mt-1 text-base font-mono font-bold tabular-nums ${
              chain.potentialPortionsPerCycle <= 0.0001
                ? 'text-oni-text-subtle'
                : chain.allSupplied
                  ? 'text-oni-bio'
                  : 'text-oni-heat'
            }`}
          >
            {Math.round(chain.constrainedKcalPerCycle).toLocaleString('en-US')}
            <span className="text-[10px] font-normal text-oni-text-muted ml-1">kcal</span>
          </div>
          <div className="text-[10px] mt-0.5 flex items-center gap-1">
            {chain.potentialPortionsPerCycle <= 0.0001 ? (
              <span className="text-oni-text-subtle">暂无 {primaryMatName} 产出</span>
            ) : chain.allSupplied ? (
              <span className="text-oni-bio inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                配料齐全 ({chain.constrainedDupesFed.toFixed(1)} 人)
              </span>
            ) : (
              <span className="text-oni-heat inline-flex items-center gap-1 font-medium">
                <AlertTriangle className="w-3 h-3" />
                缺配料 · 仅够 {chain.constrainedDupesFed.toFixed(1)} 人
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Primary + Secondary Ingredients Breakdown */}
      <div className="rounded border border-oni-border bg-oni-bg overflow-hidden">
        <div className="px-3 py-1.5 bg-oni-surface-alt border-b border-oni-border flex items-center justify-between text-[11px] font-semibold text-oni-text-muted">
          <span>
            完整配方原料链（1 份 = {selectedRecipe.primaryAmountPerUnit} {primaryUnit}{' '}
            {primaryMatName}
            {selectedRecipe.otherIngredients.length > 0
              ? ` + ${selectedRecipe.otherIngredients
                  .map(
                    (i) =>
                      `${i.amountPerUnit} ${i.unitLabel} ${
                        MATERIAL_MAP[i.materialId]?.name || i.materialId
                      }`,
                  )
                  .join(' + ')}`
              : ''}
            ）
          </span>
          <span className="font-mono text-[10px] text-oni-text-subtle">
            {selectedRecipe.cookedIn}
          </span>
        </div>

        <div className="divide-y divide-oni-border/60 text-xs">
          {/* Primary Row */}
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-oni-power/15 text-oni-power text-[10px] font-semibold shrink-0">
                主料
              </span>
              <span className="font-medium text-oni-text-strong">{primaryMatName}</span>
              <span className="text-[11px] text-oni-text-subtle font-mono">
                ({selectedRecipe.primaryAmountPerUnit} {primaryUnit}/份)
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
              {chain.primaryAvailable > 0.0001 ? (
                <span className="text-oni-bio">
                  现有 {chain.primaryAvailable.toFixed(2)} {primaryUnit}/周期 → 可做{' '}
                  {chain.potentialPortionsPerCycle.toFixed(2)} 份
                </span>
              ) : (
                <span className="text-oni-text-subtle">
                  当前无 {primaryMatName} 产出（
                  {selectedRecipe.recommendedPlantId
                    ? `需种植 ${WIKI_PLANT_MAP[selectedRecipe.recommendedPlantId]?.name.split('(')[0].trim() || '对应作物'}`
                    : selectedRecipe.primaryMaterialId === 'omelette'
                      ? '请将动物切为「箱子失活+加热煎蛋」'
                      : selectedRecipe.primaryMaterialId === 'raw_egg'
                        ? '请将动物切为「直接打蛋」'
                        : '请添加对应动物或切回「孵化产肉」'}
                  ）
                </span>
              )}
            </div>
          </div>

          {/* Other Ingredients & Fuels */}
          {chain.otherRequirements.length === 0 ? (
            <div className="px-3 py-2 text-[11px] text-oni-bio flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              此配方无需额外农作物配料或燃气，仅需主料即可直接烹饪！
            </div>
          ) : (
            chain.otherRequirements.map((req) => {
              const mat = MATERIAL_MAP[req.ingredient.materialId];
              const isFuel = req.ingredient.role === 'fuel';
              const isShort =
                chain.potentialPortionsPerCycle > 0.0001 && req.deficitPerCycle > 0.0001;

              return (
                <div
                  key={req.ingredient.materialId}
                  className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                    isShort ? 'bg-oni-heat/5' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 inline-flex items-center gap-0.5 ${
                          isFuel
                            ? 'bg-oni-heat/15 text-oni-heat'
                            : 'bg-oni-oxygen/15 text-oni-oxygen'
                        }`}
                      >
                        {isFuel ? (
                          <>
                            <Flame className="w-2.5 h-2.5" />
                            燃料
                          </>
                        ) : (
                          <>
                            <Sprout className="w-2.5 h-2.5" />
                            配料
                          </>
                        )}
                      </span>
                      <span className="font-medium text-oni-text-strong">
                        {mat?.name || req.ingredient.materialId}
                      </span>
                      <span className="text-[11px] text-oni-text-subtle font-mono">
                        ({req.ingredient.amountPerUnit} {req.ingredient.unitLabel}/份)
                      </span>
                      {req.ingredient.intermediateLabel && (
                        <span className="text-[10px] text-oni-text-muted">
                          · {req.ingredient.intermediateLabel}
                        </span>
                      )}
                    </div>
                    {req.ingredient.note && (
                      <div className="text-[10px] text-oni-text-subtle">{req.ingredient.note}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
                    <span className="text-oni-text-body">
                      需{' '}
                      <strong className="text-oni-text-strong">
                        {req.requiredPerCycle.toFixed(2)}
                      </strong>{' '}
                      {req.ingredient.unitLabel}/周期
                    </span>
                    <span className="text-oni-text-subtle">|</span>
                    <span
                      className={
                        req.availablePerCycle >= req.requiredPerCycle - 0.0001 &&
                        chain.potentialPortionsPerCycle > 0.0001
                          ? 'text-oni-bio font-semibold'
                          : isShort
                            ? 'text-oni-heat font-semibold'
                            : 'text-oni-text-muted'
                      }
                    >
                      已有 {req.availablePerCycle.toFixed(2)}
                      {isShort && ` (缺 ${req.deficitPerCycle.toFixed(2)})`}
                    </span>

                    {isShort &&
                      req.suggestedPlantId &&
                      req.suggestedPlantDomesticCount &&
                      onQuickAddPlant && (
                        <div className="flex items-center gap-1 ml-1">
                          <button
                            type="button"
                            onClick={() =>
                              onQuickAddPlant(
                                req.suggestedPlantId!,
                                req.suggestedPlantDomesticCount!,
                                false,
                              )
                            }
                            className="px-2 py-0.5 rounded bg-oni-bio/15 hover:bg-oni-bio/25 border border-oni-bio/40 text-[10px] font-sans font-semibold text-oni-bio transition-colors"
                          >
                            + 补齐培育 {req.suggestedPlantName?.split('(')[0].trim()}{' '}
                            {req.suggestedPlantDomesticCount} 株
                          </button>
                          {req.suggestedPlantWildCount && (
                            <button
                              type="button"
                              onClick={() =>
                                onQuickAddPlant(
                                  req.suggestedPlantId!,
                                  req.suggestedPlantWildCount!,
                                  true,
                                )
                              }
                              className="px-2 py-0.5 rounded bg-oni-oxygen/10 hover:bg-oni-oxygen/20 border border-oni-oxygen/40 text-[10px] font-sans font-semibold text-oni-oxygen transition-colors"
                            >
                              + 野生 {req.suggestedPlantWildCount} 株
                            </button>
                          )}
                        </div>
                      )}

                    {isShort && req.suggestedCritterName && (
                      <span className="text-[10px] font-sans text-oni-power">
                        建议搭配养殖：{req.suggestedCritterName}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {selectedRecipe.plantSupplementNote && (
        <div className="text-[11px] text-oni-text-muted leading-relaxed">
          配方说明：{selectedRecipe.plantSupplementNote}
        </div>
      )}
    </div>
  );
};
