import React, { useMemo, useState } from 'react';
import { Flame, Plus, Utensils } from 'lucide-react';
import { FOOD_RECIPES } from '../data/critters';
import { MATERIAL_MAP } from '../data/materials';
import { WIKI_PLANT_MAP } from '../data/wikiGraph';
import { DlcId } from '../types/oni';
import { computeFoodProcessingChain } from '../utils/calculations';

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
  const selectedRecipeId =
    manualRecipeId && availableRecipes.some((r) => r.id === manualRecipeId)
      ? manualRecipeId
      : autoRecipeId;

  const selectedRecipe = useMemo(
    () => availableRecipes.find((r) => r.id === selectedRecipeId) || availableRecipes[0],
    [availableRecipes, selectedRecipeId],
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
    <div className="bg-[#1E242E] border border-[#2C3545] rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Utensils className="w-4 h-4 text-[#FFD600] shrink-0" />
            <h3 className="text-sm font-semibold text-white">
              食物后续配方加工与最终产出
            </h3>
            {contextLabel && (
              <span className="text-[11px] text-[#7B8AA3]">· {contextLabel}</span>
            )}
          </div>
          <p className="text-[11px] text-[#7B8AA3] mt-0.5">
            按当前动物肉类 / 生蛋产量，自动换算下游料理总热量及所需配套农作物与燃料缺口
          </p>
        </div>

        <select
          value={selectedRecipe.id}
          onChange={(e) => setManualRecipeId(e.target.value)}
          aria-label="选择后续食物加工配方"
          className="rounded border border-[#2C3545] bg-[#14181F] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FFD600] max-w-full"
        >
          {availableRecipes.map((r) => {
            const pAvail = availableMaterials[r.primaryMaterialId] || 0;
            const mark = pAvail > 0.001 ? '● ' : '';
            return (
              <option key={r.id} value={r.id}>
                {mark}
                {r.name} (+{r.quality} · {r.kcalPerUnit.toLocaleString('en-US')} kcal · {r.cookedIn})
              </option>
            );
          })}
        </select>
      </div>

      {/* Raw animal outputs strip */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#9AA8BE] border-t border-[#2C3545] pt-2.5">
        <span className="text-[#7B8AA3]">当前原始动物产出:</span>
        {meatKg > 0.001 && (
          <span className="font-mono tabular-nums text-[#E6EDF5]">
            生肉 <strong className="text-[#FFD600]">{meatKg.toFixed(2)}</strong> kg/周期
          </span>
        )}
        {filletKg > 0.001 && (
          <span className="font-mono tabular-nums text-[#E6EDF5]">
            帕库鱼片 <strong className="text-[#00D2FF]">{filletKg.toFixed(2)}</strong> kg/周期
          </span>
        )}
        {toughKg > 0.001 && (
          <span className="font-mono tabular-nums text-[#E6EDF5]">
            史前坚韧肉 <strong className="text-[#F59E0B]">{toughKg.toFixed(2)}</strong> kg/周期
          </span>
        )}
        {rawEggKg > 0.001 && (
          <span className="font-mono tabular-nums text-[#E6EDF5]">
            生蛋 <strong className="text-[#00E676]">{rawEggKg.toFixed(2)}</strong> kg/周期
          </span>
        )}
        {shellKg > 0.001 && (
          <span className="font-mono tabular-nums text-[#9AA8BE]">
            蛋壳 {shellKg.toFixed(2)} kg/周期
          </span>
        )}
        {!hasAnyAnimalFood && (
          <span className="text-[#64748B]">暂无肉类或生蛋产出（请先添加产蛋小动物或切换打蛋/孵化模式）</span>
        )}
      </div>

      {/* Final product summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[#2C3545] pt-3">
        <div>
          <div className="text-[11px] text-[#7B8AA3]">
            最终成品产出 ({selectedRecipe.cookedIn})
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
            {chain.potentialPortionsPerCycle.toFixed(2)}{' '}
            <span className="text-xs font-normal text-[#9AA8BE]">份/周期</span>
          </div>
          <div className="text-[11px] text-[#7B8AA3] mt-0.5">
            主料: {primaryMatName} {chain.primaryAvailable.toFixed(2)} kg ({selectedRecipe.primaryAmountPerUnit} kg/份 · 品质 +{selectedRecipe.quality})
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#7B8AA3]">最终料理总热量</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#FFD600] mt-0.5">
            {Math.round(chain.potentialKcalPerCycle).toLocaleString('en-US')}{' '}
            <span className="text-xs font-normal text-[#9AA8BE]">kcal/周期</span>
          </div>
          {!chain.allSupplied && chain.potentialPortionsPerCycle > 0.001 ? (
            <div className="text-[11px] text-[#FF8A80] font-mono tabular-nums mt-0.5">
              按当前配料上限实际可产 {Math.round(chain.constrainedKcalPerCycle).toLocaleString('en-US')} kcal
            </div>
          ) : (
            <div className="text-[11px] text-[#7B8AA3] mt-0.5">
              每份 {selectedRecipe.kcalPerUnit.toLocaleString('en-US')} kcal
            </div>
          )}
        </div>

        <div>
          <div className="text-[11px] text-[#7B8AA3]">可稳定养活复制人</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#00E676] mt-0.5">
            {chain.potentialDupesFed.toFixed(1)}{' '}
            <span className="text-xs font-normal text-[#9AA8BE]">人</span>
          </div>
          <div className="text-[11px] mt-0.5">
            {chain.potentialPortionsPerCycle <= 0.001 ? (
              <span className="text-[#FF8A80]">
                当前无 {primaryMatName} 产出（{selectedRecipe.primaryMaterialId === 'raw_egg' ? '请将动物切为「直接打蛋」' : '请切换对应动物或切回「孵化产肉」'}）
              </span>
            ) : missingCount === 0 ? (
              <span className="text-[#00E676]">所有后续配料已满足</span>
            ) : (
              <span className="text-[#FFD600]">需额外补齐 {missingCount} 项配料 / 燃料</span>
            )}
          </div>
        </div>
      </div>

      {/* Other required materials table */}
      {chain.otherRequirements.length > 0 ? (
        <div className="border-t border-[#2C3545] pt-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C8D3E3]">
              <Flame className="w-3.5 h-3.5 text-[#00D2FF]" />
              后续配方所需其他材料与燃料（按全量加工 {chain.potentialPortionsPerCycle.toFixed(2)} 份/周期）
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#2C3545] text-[#7B8AA3] text-[11px] text-left">
                  <th className="py-1.5 pr-2 font-medium">原料 / 燃料</th>
                  <th className="py-1.5 px-2 font-medium text-right">每周期需求</th>
                  <th className="py-1.5 px-2 font-medium text-right">当前已供</th>
                  <th className="py-1.5 pl-2 font-medium text-right">缺口与配套建议</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2C3545]/60">
                {chain.otherRequirements.map((req) => {
                  const matName =
                    MATERIAL_MAP[req.ingredient.materialId]?.name || req.ingredient.materialId;
                  const unit = req.ingredient.unitLabel;
                  const satisfied = req.deficitPerCycle <= 0.001;
                  return (
                    <tr key={req.ingredient.materialId}>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-white">
                          {matName}
                          <span className="text-[11px] font-normal text-[#7B8AA3] ml-1.5">
                            {req.ingredient.role === 'fuel' ? '烹饪燃料' : '配套食材'} · {req.ingredient.amountPerUnit} {unit}/份
                          </span>
                        </div>
                        {(req.ingredient.intermediateLabel || req.ingredient.note) && (
                          <div className="text-[11px] text-[#7B8AA3]">
                            {req.ingredient.intermediateLabel || req.ingredient.note}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#E6EDF5] whitespace-nowrap">
                        {formatQty(req.requiredPerCycle, unit)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#9AA8BE] whitespace-nowrap">
                        {formatQty(req.availablePerCycle, unit)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        {satisfied ? (
                          <span className="font-mono text-[#00E676]">已满足</span>
                        ) : (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <span className="font-mono tabular-nums text-[#FF8A80]">
                              缺 {formatQty(req.deficitPerCycle, unit)}
                            </span>
                            {req.suggestedPlantName && req.suggestedPlantDomesticCount !== null && (
                              <span className="text-[11px] text-[#2DD4BF]">
                                · 需 {req.suggestedPlantDomesticCount} 株培育{req.suggestedPlantName}
                                {req.suggestedPlantWildCount !== null
                                  ? ` (野生 ${req.suggestedPlantWildCount} 株)`
                                  : ''}
                              </span>
                            )}
                            {!req.suggestedPlantName && req.suggestedCritterName && (
                              <span className="text-[11px] text-[#FFD600]">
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
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#2DD4BF]/50 bg-[#2DD4BF]/10 text-[#2DD4BF] hover:bg-[#2DD4BF]/20 text-[11px] whitespace-nowrap shrink-0"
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
        <div className="border-t border-[#2C3545] pt-2.5 text-[11px] text-[#7B8AA3]">
          配方说明：{selectedRecipe.ingredientsSummary}（{selectedRecipe.cookedIn} 直接烹制，无需其他农作物配料或燃气燃料）。
        </div>
      )}
    </div>
  );
};
