import React from 'react';
import { Flame, Plus, Sparkles, Zap } from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../data/activeCatalog';
import { TimeUnit } from '../types/oni';
import { formatRate } from '../utils/calculations';
import type { MineProcessorPlan } from '../utils/workbenchCalc';
import { EntityIcon } from './EntityIcon';

export interface MineProcessorQuickBarProps {
  plan: MineProcessorPlan | null;
  timeUnit: TimeUnit;
  onApply: (plan: MineProcessorPlan) => void;
  touchFriendly?: boolean;
}

export const MineProcessorQuickBar: React.FC<MineProcessorQuickBarProps> = ({
  plan,
  timeUnit,
  onApply,
  touchFriendly = false,
}) => {
  if (!plan || !plan.hasMine) return null;

  const isPlasma = plan.kind === 'plasma_furnace';
  const isAdv = plan.kind === 'adv_metal_refinery';

  const borderTone = isPlasma
    ? 'border-oni-heat/45 bg-oni-heat/8'
    : isAdv
      ? 'border-oni-oxygen/45 bg-oni-oxygen/8'
      : 'border-oni-power/45 bg-oni-power/8';

  const btnTone = isPlasma
    ? 'bg-oni-heat hover:opacity-90 text-oni-on-accent'
    : isAdv
      ? 'bg-oni-oxygen hover:bg-oni-oxygen-hover text-oni-on-accent'
      : 'bg-oni-power hover:opacity-90 text-oni-on-accent';

  const Icon = isPlasma ? Flame : isAdv ? Sparkles : Zap;
  const iconColor = isPlasma ? 'text-oni-heat' : isAdv ? 'text-oni-oxygen' : 'text-oni-power';

  if (plan.blockedByHigherPriority) {
    return (
      <div className={`rounded-md border px-3 py-2 text-xs ${borderTone}`}>
        <div className="flex items-center gap-1.5 text-oni-text-muted">
          <Icon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />
          <span>
            当前矿井可熔炼矿石已由最高优先级的 <strong className="text-oni-text-strong">等离子熔炉</strong> 全部承接；如需改用{plan.label}，请先移除对应等离子熔炉配方。
          </span>
        </div>
      </div>
    );
  }

  if (plan.items.length === 0) {
    return (
      <div className="rounded-md border border-oni-border bg-oni-bg px-3 py-2 text-[11px] text-oni-text-muted">
        当前模块存在矿井，但暂无未处理的 <strong className="text-oni-text">{plan.label}</strong> 可加工矿井产物。
      </div>
    );
  }

  return (
    <div className={`rounded-md border p-2.5 space-y-2 ${borderTone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <Icon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />
            <span className="font-semibold text-oni-text-strong">
              按矿井当前产物自动配置「{plan.label}」
            </span>
            {isPlasma && (
              <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-oni-heat/20 text-oni-heat">
                最高优先
              </span>
            )}
            <span className="text-[11px] font-mono tabular-nums text-oni-text-muted">
              · {plan.items.length} 项 · 等效 {plan.totalExactCount.toFixed(2)} 台（总使用率{' '}
              {plan.totalDutyPct.toFixed(1)}%）
            </span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-oni-text-muted flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span>
              建议 {plan.recommendedTotalCount} 台 · 均耗 {Math.round(plan.avgPowerW)} W
            </span>
            {plan.totalHeatKdtu > 0.1 && (
              <span className="text-oni-heat">
                预计降温排热 +{plan.totalHeatKdtu.toFixed(1)} kDTU/s
              </span>
            )}
            {plan.extraInputs.length > 0 && (
              <span className="text-oni-text-subtle">
                需配套：
                {plan.extraInputs
                  .slice(0, 3)
                  .map(
                    (e) =>
                      `${MATERIAL_MAP[e.materialId]?.name || e.materialId} ${formatRate(e.amountPerCycle, e.materialId, timeUnit)}`,
                  )
                  .join(' + ')}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onApply(plan)}
          className={`inline-flex items-center gap-1.5 rounded text-xs font-semibold transition-opacity whitespace-nowrap shrink-0 ${
            touchFriendly ? 'min-h-[38px] px-3 py-1.5' : 'px-2.5 py-1.5'
          } ${btnTone}`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>一键按矿井配齐 ({plan.items.length}项)</span>
        </button>
      </div>

      {/* Expected yield preview pills */}
      {plan.aggregatedOutputs.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
          <span className="text-[10px] font-sans text-oni-text-muted">预计产量：</span>
          {plan.aggregatedOutputs.slice(0, 6).map((out) => {
            const mat = MATERIAL_MAP[out.materialId];
            return (
              <span
                key={out.materialId}
                className="inline-flex items-center gap-1 rounded border border-oni-border bg-oni-bg px-1.5 py-0.5 text-oni-text-body"
              >
                <EntityIcon
                  category="material"
                  entityId={out.materialId}
                  name={mat?.name || out.materialId}
                  size={20}
                />
                <span className="font-sans text-oni-text-strong">
                  {mat?.name || out.materialId}
                </span>
                <span className="text-oni-bio">
                  +{formatRate(out.amountPerCycle, out.materialId, timeUnit)}
                </span>
              </span>
            );
          })}
          {plan.aggregatedOutputs.length > 6 && (
            <span className="text-[10px] font-sans text-oni-text-subtle">
              +{plan.aggregatedOutputs.length - 6} 项
            </span>
          )}
        </div>
      )}
    </div>
  );
};
