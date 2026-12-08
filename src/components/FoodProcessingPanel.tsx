import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Flame, Plus, Utensils } from 'lucide-react';
import { FOOD_RECIPES } from '../data/critters';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../data/activeCatalog';
import { WIKI_PLANT_MAP } from '../data/wikiGraph';
import { DlcId } from '../types/oni';
import { computeFoodProcessingChain } from '../utils/calculations';
import { UI_PREF_KEYS, usePersistedBoolean } from '../utils/uiPrefs';
import { ResponsiveSelect, ResponsiveSelectOption } from './ResponsiveSelect';

interface FoodProcessingPanelProps {
  enabledDlcs: DlcId[];
  /** Produced quantities per cycle of all materials from the current ranch or custom module */
  availableMaterials: Record<string, number>;
  /** Optional callback to 1-click add a missing secondary crop plant */
  onQuickAddPlant?: (plantId: string, count: number, wild: boolean) => void;
  /** Compact heading context label */
  contextLabel?: string;
}

function formatQty(val: number, unit: string): string {
  if (unit === 'kg') {
    if (val >= 100) return `${val.toFixed(1)} kg`;
    return `${val.toFixed(2)} kg`;
  }
  return `${val.toFixed(2)} ${unit}`;
}

export const FoodProcessingPanel: React.FC<FoodProcessingPanelProps> = ({
  enabledDlcs,
  availableMaterials,
  onQuickAddPlant,
  contextLabel,
}) => {
  const availableRecipes = useMemo(
    () => FOOD_RECIPES.filter((r) => enabledDlcs.includes(r.dlc)),
    [enabledDlcs],
  );

  // Pick a sensible default recipe matching whatever primary animal material is actually being produced
  const autoRecipeId = useMemo(() => {
    const meat = availableMaterials.meat || 0;
    const rawEgg = availableMaterials.raw_egg || 0;
    const fillet = availableMaterials.pacu_fillet || 0;
    const tough = availableMaterials.tough_meat || 0;

    const findIfEnabled = (id: string) =>
      availableRecipes.some((r) => r.id === id) ? id : null;

    if (rawEgg > 0.001 && rawEgg >= meat && rawEgg >= fillet && rawEgg >= tough) {
      return findIfEnabled('mushroom_quiche') || findIfEnabled('omelette') || availableRecipes[0]?.id || 'barbeque';
    }
    if (tough > 0.001 && tough >= meat && tough >= fillet) {
      return findIfEnabled('smoked_dino_meat') || availableRecipes[0]?.id || 'barbeque';
    }
    if (fillet > 0.001 && fillet > meat) {
      return (
        findIfEnabled('aquatic_sushi_roll') ||
        findIfEnabled('cooked_fish') ||
        availableRecipes[0]?.id ||
        'barbeque'
      );
    }
    if (meat > 0.001 && fillet > 0.001) {
      return findIfEnabled('surf_and_turf') || findIfEnabled('barbeque') || availableRecipes[0]?.id || 'barbeque';
    }
    return findIfEnabled('frost_burger') || findIfEnabled('barbeque') || availableRecipes[0]?.id || 'barbeque';
  }, [availableMaterials, availableRecipes]);

  const [manualRecipeId, setManualRecipeId] = useState<string | null>(null);
  const [isHidden, setIsHidden] = usePersistedBoolean(UI_PREF_KEYS.HIDE_FOOD_PROCESSING, false);
  const selectedRecipeId =
    manualRecipeId && availableRecipes.some((r) => r.id === manualRecipeId)
      ? manualRecipeId
      : autoRecipeId;

  const selectedRecipe = useMemo(
    () => availableRecipes.find((r) => r.id === selectedRecipeId) || availableRecipes[0],
    [availableRecipes, selectedRecipeId],
  );

  const recipeSelectOptions = useMemo<ResponsiveSelectOption[]>(
    () =>
      availableRecipes.map((r) => {
        const pAvail = availableMaterials[r.primaryMaterialId] || 0;
        const mark = pAvail > 0.001 ? '● ' : '';
        return {
          value: r.id,
          label: `${mark}${r.name} (+${r.quality} · ${r.kcalPerUnit.toLocaleString('en-US')} kcal · ${r.cookedIn})`,
          description: r.ingredientsSummary,
        };
      }),
    [availableRecipes, availableMaterials],
  );

  const chain = useMemo(() => {
    if (!selectedRecipe) return null;
    return computeFoodProcessingChain(selectedRecipe, availableMaterials, WIKI_PLANT_MAP);
  }, [selectedRecipe, availableMaterials]);

  const meatKg = availableMaterials.meat || 0;
  const filletKg = availableMaterials.pacu_fillet || 0;
  const toughKg = availableMaterials.tough_meat || 0;
  const rawEggKg = availableMaterials.raw_egg || 0;
  const shellKg = availableMaterials.egg_shell || 0;
  const hasAnyAnimalFood = meatKg + filletKg + toughKg + rawEggKg > 0.001;

  if (!selectedRecipe || !chain) return null;

  const primaryMatName =
    MATERIAL_MAP[selectedRecipe.primaryMaterialId]?.name || selectedRecipe.primaryMaterialId;

  const missingCount = chain.otherRequirements.filter((r) => r.deficitPerCycle > 0.001).length;

  return (
    <div className="bg-oni-surface border border-oni-border rounded-lg p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Utensils className="w-4 h-4 text-oni-power shrink-0" />
            <h3 className="text-sm font-semibold text-oni-text-strong">
              食物后续配方加工与最终产出
            </h3>
            {contextLabel && (
              <span className="text-[11px] text-oni-text-subtle">· {contextLabel}</span>
            )}
            {isHidden && (
              <span className="text-[11px] font-mono tabular-nums text-oni-text-muted">
                · {selectedRecipe.name} · 可养活 <strong className="text-oni-bio">{chain.potentialDupesFed.toFixed(1)}</strong> 人 ({Math.round(chain.potentialKcalPerCycle).toLocaleString('en-US')} kcal · {availableRecipes.length} 种食谱)
              </span>
            )}
          </div>
          {!isHidden && (
            <p className="text-[11px] text-oni-text-subtle mt-0.5">
              按当前动物肉类 / 生蛋产量，自动换算下游料理总热量及所需配套农作物与燃料缺口
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 max-w-full w-full sm:w-auto">
          {!isHidden && (
            <ResponsiveSelect
              title="选择后续食物加工配方"
              ariaLabel="选择后续食物加工配方"
              options={recipeSelectOptions}
              value={selectedRecipe.id}
              onChange={(val) => setManualRecipeId(val)}
              className="flex-1 sm:flex-initial rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-power sm:max-w-xs"
            />
          )}
          <button
            type="button"
            onClick={() => setIsHidden((v) => !v)}
            title={isHidden ? '展开食物后续加工配方' : '隐藏食物后续加工配方'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors whitespace-nowrap shrink-0"
          >
            {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{isHidden ? '展开' : '折叠'}</span>
          </button>
        </div>
      </div>

      {!isHidden && (
        <>
          {/* Raw animal outputs strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-oni-text-muted border-t border-oni-border pt-2.5">
            <span className="text-oni-text-subtle">当前原始动物产出:</span>
            {meatKg > 0.001 && (
              <span className="font-mono tabular-nums text-oni-text">
                肉 <strong className="text-oni-power">{meatKg.toFixed(2)}</strong> kg/周期
              </span>
            )}
            {filletKg > 0.001 && (
              <span className="font-mono tabular-nums text-oni-text">
                鱼片 <strong className="text-oni-oxygen">{filletKg.toFixed(2)}</strong> kg/周期
              </span>
            )}
            {toughKg > 0.001 && (
              <span className="font-mono tabular-nums text-oni-text">
                硬肉 <strong className="text-oni-power">{toughKg.toFixed(2)}</strong> kg/周期
              </span>
            )}
            {rawEggKg > 0.001 && (
              <span className="font-mono tabular-nums text-oni-text">
                生蛋 <strong className="text-oni-bio">{rawEggKg.toFixed(2)}</strong> kg/周期
              </span>
            )}
            {shellKg > 0.001 && (
              <span className="font-mono tabular-nums text-oni-text-muted">
                蛋壳 {shellKg.toFixed(2)} kg/周期
              </span>
            )}
            {!hasAnyAnimalFood && (
              <span className="text-oni-text-subtle">暂无肉类或生蛋产出（请先添加产蛋小动物或切换打蛋/孵化模式）</span>
            )}
          </div>

          {/* Final product summary metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-oni-border pt-3">
            <div>
              <div className="text-[11px] text-oni-text-subtle">
                最终成品产出 ({selectedRecipe.cookedIn})
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-oni-text-strong mt-0.5">
                {chain.potentialPortionsPerCycle.toFixed(2)}{' '}
                <span className="text-xs font-normal text-oni-text-muted">份/周期</span>
              </div>
              <div className="text-[11px] text-oni-text-subtle mt-0.5">
                主料: {primaryMatName} {chain.primaryAvailable.toFixed(2)} kg ({selectedRecipe.primaryAmountPerUnit} kg/份 · 品质 +{selectedRecipe.quality})
              </div>
            </div>

            <div>
              <div className="text-[11px] text-oni-text-subtle">最终料理总热量</div>
              <div className="text-lg font-bold font-mono tabular-nums text-oni-power mt-0.5">
                {Math.round(chain.potentialKcalPerCycle).toLocaleString('en-US')}{' '}
                <span className="text-xs font-normal text-oni-text-muted">kcal/周期</span>
              </div>
              {!chain.allSupplied && chain.potentialPortionsPerCycle > 0.001 ? (
                <div className="text-[11px] text-oni-heat font-mono tabular-nums mt-0.5">
                  按当前配料上限实际可产 {Math.round(chain.constrainedKcalPerCycle).toLocaleString('en-US')} kcal
                </div>
              ) : (
                <div className="text-[11px] text-oni-text-subtle mt-0.5">
                  每份 {selectedRecipe.kcalPerUnit.toLocaleString('en-US')} kcal
                </div>
              )}
            </div>

            <div>
              <div className="text-[11px] text-oni-text-subtle">可稳定养活复制人</div>
              <div className="text-lg font-bold font-mono tabular-nums text-oni-bio mt-0.5">
                {chain.potentialDupesFed.toFixed(1)}{' '}
                <span className="text-xs font-normal text-oni-text-muted">人</span>
              </div>
              <div className="text-[11px] mt-0.5">
                {chain.potentialPortionsPerCycle <= 0.001 ? (
                  <span className="text-oni-heat">
                    当前无 {primaryMatName} 产出（{selectedRecipe.primaryMaterialId === 'raw_egg' ? '请将动物切为「直接打蛋」' : '请切换对应动物或切回「孵化产肉」'}）
                  </span>
                ) : missingCount === 0 ? (
                  <span className="text-oni-bio">所有后续配料已满足</span>
                ) : (
                  <span className="text-oni-power">需额外补齐 {missingCount} 项配料 / 燃料</span>
                )}
              </div>
            </div>
          </div>

          {/* Other required materials */}
          {chain.otherRequirements.length > 0 ? (
            <div className="border-t border-oni-border pt-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-oni-text-body">
                  <Flame className="w-3.5 h-3.5 text-oni-oxygen shrink-0" />
                  <span>后续配方所需其他材料与燃料（按全量加工 {chain.potentialPortionsPerCycle.toFixed(2)} 份/周期）</span>
                </div>
              </div>

              {/* Mobile Card List */}
              <div className="sm:hidden space-y-2">
                {chain.otherRequirements.map((req) => {
                  const matName =
                    MATERIAL_MAP[req.ingredient.materialId]?.name || req.ingredient.materialId;
                  const unit = req.ingredient.unitLabel;
                  const satisfied = req.deficitPerCycle <= 0.001;
                  return (
                    <div
                      key={req.ingredient.materialId}
                      className="rounded-lg border border-oni-border bg-oni-bg/60 p-2.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-oni-text-strong min-w-0 truncate">
                          {matName}
                          <span className="text-[11px] font-normal text-oni-text-subtle ml-1.5">
                            {req.ingredient.role === 'fuel' ? '烹饪燃料' : '配套食材'}
                          </span>
                        </div>
                        {satisfied ? (
                          <span className="font-mono text-oni-bio shrink-0">已满足</span>
                        ) : (
                          <span className="font-mono tabular-nums text-oni-heat shrink-0">
                            缺 {formatQty(req.deficitPerCycle, unit)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-oni-text-muted">
                        <span>需 {formatQty(req.requiredPerCycle, unit)}</span>
                        <span>已供 {formatQty(req.availablePerCycle, unit)}</span>
                      </div>
                      {(req.ingredient.intermediateLabel || req.ingredient.note) && (
                        <div className="text-[11px] text-oni-text-subtle">
                          {req.ingredient.intermediateLabel || req.ingredient.note}
                        </div>
                      )}
                      {!satisfied && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-oni-border/60">
                          {req.suggestedPlantName && req.suggestedPlantDomesticCount !== null ? (
                            <span className="text-[11px] text-oni-teal">
                              需 {req.suggestedPlantDomesticCount} 株培育{req.suggestedPlantName}
                              {req.suggestedPlantWildCount !== null
                                ? ` (野生 ${req.suggestedPlantWildCount} 株)`
                                : ''}
                            </span>
                          ) : req.suggestedCritterName ? (
                            <span className="text-[11px] text-oni-power">
                              配套 {req.suggestedCritterName}
                            </span>
                          ) : (
                            <span />
                          )}
                          {onQuickAddPlant &&
                            req.suggestedPlantId &&
                            req.suggestedPlantDomesticCount !== null &&
                            req.suggestedPlantDomesticCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickAddPlant(
                                    req.suggestedPlantId!,
                                    req.suggestedPlantDomesticCount!,
                                    false,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-oni-teal/50 bg-oni-teal/10 text-oni-teal active:bg-oni-teal/20 text-xs font-medium whitespace-nowrap shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                补种 {req.suggestedPlantDomesticCount} 株
                              </button>
                            )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-oni-border text-oni-text-subtle text-[11px] text-left">
                      <th className="py-1.5 pr-2 font-medium">原料 / 燃料</th>
                      <th className="py-1.5 px-2 font-medium text-right">每周期需求</th>
                      <th className="py-1.5 px-2 font-medium text-right">当前已供</th>
                      <th className="py-1.5 pl-2 font-medium text-right">缺口与配套建议</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-oni-border/60">
                    {chain.otherRequirements.map((req) => {
                      const matName =
                        MATERIAL_MAP[req.ingredient.materialId]?.name || req.ingredient.materialId;
                      const unit = req.ingredient.unitLabel;
                      const satisfied = req.deficitPerCycle <= 0.001;
                      return (
                        <tr key={req.ingredient.materialId}>
                          <td className="py-2 pr-2">
                            <div className="font-medium text-oni-text-strong">
                              {matName}
                              <span className="text-[11px] font-normal text-oni-text-subtle ml-1.5">
                                {req.ingredient.role === 'fuel' ? '烹饪燃料' : '配套食材'} · {req.ingredient.amountPerUnit} {unit}/份
                              </span>
                            </div>
                            {(req.ingredient.intermediateLabel || req.ingredient.note) && (
                              <div className="text-[11px] text-oni-text-subtle">
                                {req.ingredient.intermediateLabel || req.ingredient.note}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-oni-text whitespace-nowrap">
                            {formatQty(req.requiredPerCycle, unit)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-oni-text-muted whitespace-nowrap">
                            {formatQty(req.availablePerCycle, unit)}
                          </td>
                          <td className="py-2 pl-2 text-right">
                            {satisfied ? (
                              <span className="font-mono text-oni-bio">已满足</span>
                            ) : (
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <span className="font-mono tabular-nums text-oni-heat">
                                  缺 {formatQty(req.deficitPerCycle, unit)}
                                </span>
                                {req.suggestedPlantName && req.suggestedPlantDomesticCount !== null && (
                                  <span className="text-[11px] text-oni-teal">
                                    · 需 {req.suggestedPlantDomesticCount} 株培育{req.suggestedPlantName}
                                    {req.suggestedPlantWildCount !== null
                                      ? ` (野生 ${req.suggestedPlantWildCount} 株)`
                                      : ''}
                                  </span>
                                )}
                                {!req.suggestedPlantName && req.suggestedCritterName && (
                                  <span className="text-[11px] text-oni-power">
                                    · 配套 {req.suggestedCritterName}
                                  </span>
                                )}
                                {onQuickAddPlant &&
                                  req.suggestedPlantId &&
                                  req.suggestedPlantDomesticCount !== null &&
                                  req.suggestedPlantDomesticCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onQuickAddPlant(
                                          req.suggestedPlantId!,
                                          req.suggestedPlantDomesticCount!,
                                          false,
                                        )
                                      }
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-oni-teal/50 bg-oni-teal/10 text-oni-teal hover:bg-oni-teal/20 text-[11px] whitespace-nowrap shrink-0"
                                    >
                                      <Plus className="w-3 h-3" />
                                      补种 {req.suggestedPlantDomesticCount} 株
                                    </button>
                                  )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="border-t border-oni-border pt-2.5 text-[11px] text-oni-text-subtle">
              配方说明：{selectedRecipe.ingredientsSummary}（{selectedRecipe.cookedIn} 直接烹制，无需其他农作物配料或燃气燃料）。
            </div>
          )}
        </>
      )}
    </div>
  );
};
