import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ALL_MATERIAL_MAP } from '../data/activeCatalog';
import {
  BuildingRecipe,
  ResourceFlow,
  StochasticYieldMode,
  TimeUnit,
} from '../types/oni';
import {
  formatRate,
  getStochasticYieldModeLabel,
  isStochasticBuilding,
  isStochasticFlow,
  resolveStochasticFlowAmount,
} from '../utils/calculations';
import { EntityIcon } from './EntityIcon';

interface BuildingStochasticTableProps {
  /** Raw building recipe carrying stochasticMeta & outputs (expected baseline + bounds) */
  recipe: BuildingRecipe;
  yieldMode: StochasticYieldMode;
  timeUnit: TimeUnit;
  /** Effective throughput multiplier: count * (effectiveDutyPct / 100) * supportMultiplier */
  flowScale?: number;
  /** Optional note when demand auto-duty is locked to expected output of a target material */
  autoDutyTargetMaterialId?: string | null;
  compact?: boolean;
  touchFriendly?: boolean;
}

function getKindLabel(flow: ResourceFlow): string {
  if (!isStochasticFlow(flow)) return '固定';
  if (flow.stochasticKind === 'guaranteed_range') return '必出浮动';
  if (flow.stochasticKind === 'weighted_pool') return '矿池抽取';
  return '概率掉落';
}

function formatChance(flow: ResourceFlow): string {
  if (!isStochasticFlow(flow)) return '100%';
  if (flow.chance === undefined) return '随机';
  return `${Math.round(flow.chance * 100)}%`;
}

function formatBatchRange(flow: ResourceFlow): string {
  if (flow.batchMinKg !== undefined && flow.batchMaxKg !== undefined) {
    return `${flow.batchMinKg}–${flow.batchMaxKg} kg`;
  }
  return '固定配比';
}

/**
 * Read-only collapsible stochastic loot table for Industrial Revolution mining/beneficiation buildings.
 * Displays trigger probability, per-batch mass range, and Conservative / Expected / Optimistic rates
 * with tabular numerals and active-tier highlighting.
 */
export const BuildingStochasticTable: React.FC<BuildingStochasticTableProps> = ({
  recipe,
  yieldMode,
  timeUnit,
  flowScale = 1,
  autoDutyTargetMaterialId,
  compact = false,
  touchFriendly = false,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!isStochasticBuilding(recipe)) return null;

  const stochasticCount = recipe.outputs.filter((o) => isStochasticFlow(o)).length;
  const modeLabel = getStochasticYieldModeLabel(yieldMode);
  const scale = Math.max(0, flowScale);
  const targetMatName = autoDutyTargetMaterialId
    ? ALL_MATERIAL_MAP[autoDutyTargetMaterialId]?.name || autoDutyTargetMaterialId
    : null;

  return (
    <div
      className={`rounded border border-oni-border/75 bg-oni-bg/50 ${
        compact ? 'mt-1.5' : 'mt-2'
      }`}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setExpanded((v) => !v);
        }}
        aria-expanded={expanded}
        className={`w-full flex items-center justify-between gap-2 text-left transition-colors hover:bg-oni-surface-hover/50 ${
          touchFriendly ? 'min-h-[40px] px-3 py-2 text-xs' : 'px-2.5 py-1.5 text-[11px]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 text-oni-text-body">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-oni-text-muted shrink-0" />
          )}
          <span className="font-medium text-oni-text-strong whitespace-nowrap shrink-0">
            随机产出概率表
          </span>
          <span aria-hidden="true" className="text-oni-text-subtle">
            ·
          </span>
          <span className="text-oni-text-muted truncate font-mono tabular-nums">
            {stochasticCount} 项波动 · 当前按「{modeLabel}」汇总
          </span>
        </div>
        <span className="text-[10px] text-oni-text-subtle whitespace-nowrap shrink-0">
          {expanded ? '收起' : '展开详情'}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-oni-border/70 px-2.5 py-2 space-y-2">
          {recipe.stochasticMeta && (
            <div className="space-y-1 text-[11px] leading-relaxed">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-oni-text-muted">
                <span className="font-medium text-oni-text-strong">
                  {recipe.stochasticMeta.modelLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {recipe.stochasticMeta.batchSeconds}s/批 (
                  {(600 / recipe.stochasticMeta.batchSeconds).toFixed(1).replace(/\.0$/, '')} 批/周期)
                </span>
              </div>
              <p className="text-oni-text-subtle">{recipe.stochasticMeta.note}</p>
              {recipe.stochasticMeta.hazardNote && (
                <p className="text-oni-power">{recipe.stochasticMeta.hazardNote}</p>
              )}
            </div>
          )}

          {targetMatName && (
            <div className="text-[11px] text-oni-oxygen">
              按「{targetMatName}」期望产出反推稼动率 · 其余随机产物自动计入盈余
            </div>
          )}

          {touchFriendly ? (
            <div className="divide-y divide-oni-border/60">
              {recipe.outputs.map((out) => {
                const mat = ALL_MATERIAL_MAP[out.materialId];
                const minVal = resolveStochasticFlowAmount(out, 'conservative') * scale;
                const expVal = out.amountPerCycle * scale;
                const maxVal = resolveStochasticFlowAmount(out, 'optimistic') * scale;
                return (
                  <div key={out.materialId} className="py-2 first:pt-0.5 last:pb-0.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <EntityIcon
                          category="material"
                          entityId={out.materialId}
                          iconKey={mat?.iconKey}
                          name={mat?.name || out.materialId}
                          size={20}
                        />
                        <span className="text-xs font-medium text-oni-text-strong truncate">
                          {mat?.name || out.materialId}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-oni-text-muted whitespace-nowrap shrink-0">
                        {getKindLabel(out)} · {formatChance(out)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-oni-text-subtle">
                      <span className="truncate">{out.poolNote || '确定性副产'}</span>
                      <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                        单批 {formatBatchRange(out)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 pt-0.5 font-mono tabular-nums text-[11px]">
                      <div
                        className={`rounded px-1.5 py-1 ${
                          yieldMode === 'conservative'
                            ? 'bg-oni-power/15 text-oni-power font-semibold'
                            : 'bg-oni-surface/70 text-oni-text-muted'
                        }`}
                      >
                        <div className="text-[9px] opacity-80">保守</div>
                        <div className="truncate">{formatRate(minVal, out.materialId, timeUnit)}</div>
                      </div>
                      <div
                        className={`rounded px-1.5 py-1 ${
                          yieldMode === 'expected'
                            ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                            : 'bg-oni-surface/70 text-oni-text-muted'
                        }`}
                      >
                        <div className="text-[9px] opacity-80">期望</div>
                        <div className="truncate">{formatRate(expVal, out.materialId, timeUnit)}</div>
                      </div>
                      <div
                        className={`rounded px-1.5 py-1 ${
                          yieldMode === 'optimistic'
                            ? 'bg-oni-bio/15 text-oni-bio font-semibold'
                            : 'bg-oni-surface/70 text-oni-text-muted'
                        }`}
                      >
                        <div className="text-[9px] opacity-80">乐观</div>
                        <div className="truncate">{formatRate(maxVal, out.materialId, timeUnit)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-oni-border/70 text-oni-text-subtle">
                    <th className="py-1 pr-2 text-left font-medium">产物与定位</th>
                    <th className="py-1 px-2 text-right font-medium whitespace-nowrap">机制 · 概率</th>
                    <th className="py-1 px-2 text-right font-medium whitespace-nowrap">单批区间</th>
                    <th
                      className={`py-1 px-2 text-right font-medium whitespace-nowrap ${
                        yieldMode === 'conservative' ? 'text-oni-power' : ''
                      }`}
                    >
                      保守
                    </th>
                    <th
                      className={`py-1 px-2 text-right font-medium whitespace-nowrap ${
                        yieldMode === 'expected' ? 'text-oni-oxygen' : ''
                      }`}
                    >
                      期望
                    </th>
                    <th
                      className={`py-1 pl-2 text-right font-medium whitespace-nowrap ${
                        yieldMode === 'optimistic' ? 'text-oni-bio' : ''
                      }`}
                    >
                      乐观
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-oni-border/40">
                  {recipe.outputs.map((out) => {
                    const mat = ALL_MATERIAL_MAP[out.materialId];
                    const minVal = resolveStochasticFlowAmount(out, 'conservative') * scale;
                    const expVal = out.amountPerCycle * scale;
                    const maxVal = resolveStochasticFlowAmount(out, 'optimistic') * scale;
                    return (
                      <tr key={out.materialId} className="hover:bg-oni-surface-hover/40">
                        <td className="py-1.5 pr-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <EntityIcon
                              category="material"
                              entityId={out.materialId}
                              iconKey={mat?.iconKey}
                              name={mat?.name || out.materialId}
                              size={20}
                            />
                            <div className="min-w-0">
                              <div className="text-oni-text-strong font-medium truncate">
                                {mat?.name || out.materialId}
                              </div>
                              {out.poolNote && (
                                <div className="text-[10px] text-oni-text-subtle truncate">
                                  {out.poolNote}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-oni-text-muted whitespace-nowrap">
                          {getKindLabel(out)} · {formatChance(out)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-oni-text-subtle whitespace-nowrap">
                          {formatBatchRange(out)}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                            yieldMode === 'conservative'
                              ? 'text-oni-power font-semibold bg-oni-power/10'
                              : 'text-oni-text-muted'
                          }`}
                        >
                          {formatRate(minVal, out.materialId, timeUnit)}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                            yieldMode === 'expected'
                              ? 'text-oni-oxygen font-semibold bg-oni-oxygen/10'
                              : 'text-oni-text-muted'
                          }`}
                        >
                          {formatRate(expVal, out.materialId, timeUnit)}
                        </td>
                        <td
                          className={`py-1.5 pl-2 text-right font-mono tabular-nums whitespace-nowrap ${
                            yieldMode === 'optimistic'
                              ? 'text-oni-bio font-semibold bg-oni-bio/10'
                              : 'text-oni-text-muted'
                          }`}
                        >
                          {formatRate(maxVal, out.materialId, timeUnit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
