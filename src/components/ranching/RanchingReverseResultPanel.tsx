import React from 'react';
import { Plus } from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../../data/activeCatalog';
import { CRITTER_MAP } from '../../data/critters';
import { WIKI_PLANT_MAP } from '../../data/wikiGraph';
import type { TimeUnit } from '../../types/oni';
import { type ReverseRanchPlan, formatRate } from '../../utils/calculations';
import { EntityIcon } from '../EntityIcon';

export interface RanchingReverseResultPanelProps {
  reversePlan: ReverseRanchPlan | null;
  timeUnit: TimeUnit;
  onApplyPlanToDraft: (plan: ReverseRanchPlan) => void;
}

export const RanchingReverseResultPanel: React.FC<RanchingReverseResultPanelProps> = React.memo(
  ({ reversePlan, timeUnit, onApplyPlanToDraft }) => {
    return (
      <div className="lg:col-span-7 rounded-lg border border-oni-border bg-oni-surface p-5 space-y-5">
        {reversePlan ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-oni-border pb-3">
              <div>
                <h2 className="text-base font-bold text-oni-text-strong">
                  逆向推算方案：{reversePlan.recipeName}
                </h2>
                <p className="text-xs text-oni-text-muted mt-0.5">
                  稳定供养 {reversePlan.targetDupes} 名普通复制人（每日需{' '}
                  {reversePlan.totalKcalPerCycle.toLocaleString('en-US')} kcal ·{' '}
                  {reversePlan.portionsPerCycle.toFixed(2)} 份成品 · 需主料{' '}
                  {MATERIAL_MAP[reversePlan.primaryMaterialId]?.name || reversePlan.primaryMaterialId}{' '}
                  {reversePlan.rawMeatKgPerCycle.toFixed(2)} {reversePlan.primaryUnitLabel}/周期）
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onApplyPlanToDraft(reversePlan)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-oni-bio hover:bg-oni-bio-hover text-xs font-semibold text-oni-on-accent transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  一键加入全部动植物
                </button>
              </div>
            </div>

            {/* Required Critters + Plants Unified Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reversePlan.requiredCritters.map((c) => {
                const spec = CRITTER_MAP[c.critterId];
                return (
                  <div
                    key={`rc-${c.critterId}-${c.materialId}`}
                    className="rounded-md border border-oni-border bg-oni-bg p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <EntityIcon
                        category="critter"
                        entityId={c.critterId}
                        iconKey={spec?.iconKey}
                        name={c.critterName}
                        size={32}
                      />
                      <div className="min-w-0">
                        <div className="text-xs text-oni-text-muted">
                          {c.source === 'primary' ? '主料动物' : '配套动物'} · 供{' '}
                          {MATERIAL_MAP[c.materialId]?.name || c.materialId}
                        </div>
                        <div className="text-sm font-bold text-oni-text-strong truncate">
                          {c.critterName}
                        </div>
                        <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                          {c.stablesCount96Tile} 间96格畜舍 · 共 {c.totalTilesNeeded} 格
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xl font-bold text-oni-power">{c.count}</div>
                      <div className="text-xs text-oni-text-subtle">只</div>
                    </div>
                  </div>
                );
              })}

              {reversePlan.requiredPlants.map((p) => {
                const pSpec = WIKI_PLANT_MAP[p.plantId];
                return (
                  <div
                    key={`rp-${p.plantId}-${p.materialId}`}
                    className="rounded-md border border-oni-border bg-oni-bg p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <EntityIcon
                        category="plant"
                        entityId={p.plantId}
                        iconKey={pSpec?.iconKey}
                        name={p.plantName}
                        size={32}
                      />
                      <div className="min-w-0">
                        <div className="text-xs text-oni-text-muted">
                          {p.source === 'primary' ? '主料作物' : '配套作物'} · 供{' '}
                          {MATERIAL_MAP[p.materialId]?.name || p.materialId}
                        </div>
                        <div className="text-sm font-bold text-oni-text-strong truncate">
                          {p.plantName}
                        </div>
                        <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                          需 {p.requiredPerCycle.toFixed(2)} {p.unitLabel}/周期 · 野生{' '}
                          {p.wildCount} 株
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xl font-bold text-oni-bio">{p.domesticCount}</div>
                      <div className="text-xs text-oni-text-subtle">株(培育)</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-oni-border">
                <span className="text-oni-text-muted">
                  {reversePlan.isPlantPrimary ? '主作物肥水投入' : '核心动物饲料需求'}
                </span>
                <span className="font-mono text-oni-text-strong">{reversePlan.feedSummary}</span>
              </div>

              {reversePlan.livePlantName && (
                <div className="flex items-center justify-between py-2 border-b border-oni-border">
                  <span className="text-oni-text-muted">
                    配套活体啃食植物 ({reversePlan.livePlantName})
                  </span>
                  <span className="font-mono text-oni-bio">
                    培育 {reversePlan.livePlantDomestic} 株 / 野生 {reversePlan.livePlantWild} 株
                  </span>
                </div>
              )}

              {reversePlan.otherRecipeIngredients.length > 0 && (
                <div className="pt-1">
                  <div className="text-oni-text-muted mb-2">
                    配方所需全部配料与燃料（供 {reversePlan.portionsPerCycle.toFixed(2)} 份/周期）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono tabular-nums">
                    {reversePlan.otherRecipeIngredients.map((ing) => (
                      <div
                        key={ing.materialId}
                        className="flex items-center justify-between px-3 py-2 rounded-md bg-oni-bg border border-oni-border"
                      >
                        <span className="font-sans text-oni-text-body">
                          {MATERIAL_MAP[ing.materialId]?.name || ing.materialId}
                          {ing.intermediateLabel && (
                            <span className="text-xs text-oni-text-subtle ml-1">
                              ({ing.intermediateLabel})
                            </span>
                          )}
                        </span>
                        <span className="text-oni-power whitespace-nowrap ml-2">
                          -{ing.requiredPerCycle.toFixed(2)} {ing.unitLabel}/周期
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reversePlan.byproducts.length > 0 && (
                <div className="pt-1">
                  <div className="text-oni-text-muted mb-2">同步收获的副产物红利</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono tabular-nums">
                    {reversePlan.byproducts.map((bp) => (
                      <div
                        key={bp.materialId}
                        className="flex items-center justify-between px-3 py-2 rounded-md bg-oni-bg border border-oni-border"
                      >
                        <span className="font-sans text-oni-text-body">
                          {MATERIAL_MAP[bp.materialId]?.name || bp.materialId}
                        </span>
                        <span className="text-oni-bio">
                          +{formatRate(bp.amountPerCycle, bp.materialId, timeUnit)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reversePlan.note && (
                <p className="text-xs text-oni-text-muted pt-2 leading-relaxed">
                  规划建议：{reversePlan.note}
                </p>
              )}
            </div>
          </>
        ) : null}
      </div>
    );
  },
);

RanchingReverseResultPanel.displayName = 'RanchingReverseResultPanel';
