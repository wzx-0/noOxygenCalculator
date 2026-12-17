import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flame,
  Plus,
  Snowflake,
  Thermometer,
  Zap,
} from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../data/activeCatalog';
import {
  COOLING_TARGET_PRESETS,
  ModuleCoolingAnalysis,
} from '../data/geysers';
import { TimeUnit } from '../types/oni';
import { formatRate } from '../utils/calculations';
import type { PlasmaSmeltPlan } from '../utils/workbenchCalc';
import { EntityIcon } from './EntityIcon';
import { NumericInput } from './NumericInput';

export interface CoolingAnalysisCardProps {
  analysis: ModuleCoolingAnalysis;
  timeUnit: TimeUnit;
  onChangeTargetTempC: (nextTempC: number) => void;
  onAddTurbines?: (targetCount: number, exactCount: number) => void;
  onAddAquatuners?: (targetCount: number, exactCount: number) => void;
  plasmaSmeltPlan?: PlasmaSmeltPlan | null;
  onApplyPlasmaSmelt?: (plan: PlasmaSmeltPlan) => void;
  hidden: boolean;
  onToggleHidden: () => void;
  title?: string;
  subtitle?: string;
  touchFriendly?: boolean;
}

const PRESET_HINTS: Record<number, string> = {
  30: '30°C 基地常温',
  45: '45°C 工业区',
  95: '95°C 涡轮排水',
  125: '125°C 蒸汽室直出',
};

export const CoolingAnalysisCard: React.FC<CoolingAnalysisCardProps> = ({
  analysis,
  timeUnit,
  onChangeTargetTempC,
  onAddTurbines,
  onAddAquatuners,
  plasmaSmeltPlan,
  onApplyPlasmaSmelt,
  hidden,
  onToggleHidden,
  title = '高温出料与蒸汽室降温分析',
  subtitle,
  touchFriendly = false,
}) => {
  const [showBreakdown, setShowBreakdown] = useState<boolean>(false);

  const hasPlasmaSmelt = Boolean(plasmaSmeltPlan && plasmaSmeltPlan.items.length > 0);
  if (!analysis.hasHotSources && !hasPlasmaSmelt) return null;

  const needAquatuner = analysis.aquatunerLoadKdtu > 0.5;
  const turbineMet =
    analysis.recommendedTurbines > 0 &&
    analysis.existingTurbines >= analysis.recommendedTurbines - 0.01;
  const aquatunerMet =
    analysis.recommendedAquatuners > 0 &&
    analysis.existingAquatuners >= analysis.recommendedAquatuners;

  const btnHeightClass = touchFriendly ? 'min-h-[40px] px-3 py-1.5 text-ui' : 'h-8 px-2.5 text-xs';
  const toggleBtnClass = touchFriendly ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'h-7 px-2.5 text-xs';

  return (
    <section className="rounded-lg border border-oni-border bg-oni-surface p-3.5 space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Thermometer className="w-4 h-4 text-oni-heat shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-oni-text-strong">{title}</h3>
              {hidden && (
                <span className="text-xs font-mono tabular-nums text-oni-text-muted">
                  · 目标 {analysis.targetTempC}°C · 总排热 {analysis.totalHeatKdtu.toFixed(1)} kDTU/s
                  {analysis.recommendedTurbines > 0
                    ? ` · 建议 ${analysis.recommendedTurbines} 台蒸汽机`
                    : ' · 无需额外降温'}
                </span>
              )}
            </div>
            {!hidden && (
              <p className="text-xs text-oni-text-muted">
                {subtitle ||
                  '按各高温产出质量、比热容 (SHC) 与温差核算显热排热，独立于建筑本体散热。'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleHidden}
            className={`inline-flex items-center gap-1 rounded-md border border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0 ${toggleBtnClass}`}
          >
            {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hidden ? '展开' : '隐藏'}</span>
          </button>
        </div>
      </div>

      {!hidden && (
        <>
          {/* Target Temperature Presets + Custom Input */}
          <div className="rounded-md border border-oni-border bg-oni-bg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-xs font-medium text-oni-text-muted whitespace-nowrap">
                降温目标温度：
              </span>
              <div className="inline-flex flex-wrap items-center gap-1">
                {COOLING_TARGET_PRESETS.map((presetTemp) => {
                  const active = Math.abs(analysis.targetTempC - presetTemp) < 0.05;
                  return (
                    <button
                      key={presetTemp}
                      type="button"
                      onClick={() => onChangeTargetTempC(presetTemp)}
                      title={PRESET_HINTS[presetTemp]}
                      className={`rounded-md border text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        touchFriendly ? 'min-h-[38px] px-2.5 py-1' : 'h-7 px-2'
                      } ${
                        active
                          ? 'border-oni-heat bg-oni-heat/15 text-oni-heat font-semibold'
                          : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      {presetTemp}°C
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs text-oni-text-muted whitespace-nowrap">自定义</span>
              <NumericInput
                min={0}
                max={300}
                step={5}
                allowDecimal
                defaultValue={35}
                value={analysis.targetTempC}
                onChange={onChangeTargetTempC}
                ariaLabel="降温目标温度"
                className={`w-16 rounded-md border border-oni-border bg-oni-surface px-2 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-heat ${
                  touchFriendly ? 'min-h-[38px] py-1' : 'h-7'
                }`}
              />
              <span className="text-xs font-mono text-oni-text-muted">°C</span>
            </div>
          </div>

          {/* KPI Summary Grid */}
          <div
            className={`grid gap-2.5 font-mono tabular-nums ${
              needAquatuner
                ? 'grid-cols-2 lg:grid-cols-4'
                : 'grid-cols-1 sm:grid-cols-3'
            }`}
          >
            <div className="rounded-md border border-oni-border bg-oni-bg p-2.5">
              <div className="flex items-center justify-between text-xs font-sans text-oni-text-muted">
                <span>总降温排热量</span>
                <Flame className="w-3.5 h-3.5 text-oni-heat" />
              </div>
              <div className="mt-1 text-base font-bold text-oni-heat">
                {analysis.totalHeatKdtu.toFixed(1)}
                <span className="text-xs font-normal text-oni-text-muted ml-1">kDTU/s</span>
              </div>
              <div className="mt-0.5 text-xs font-sans text-oni-text-subtle">
                {analysis.coolantHeatKdtu > 0.1
                  ? `含冷却液精炼热 ${analysis.coolantHeatKdtu.toFixed(0)} kDTU/s`
                  : analysis.lowTempHeatKdtu > 0.1 && analysis.highTempHeatKdtu > 0.1
                    ? `高温段 ${analysis.highTempHeatKdtu.toFixed(0)} + 低温段 ${analysis.lowTempHeatKdtu.toFixed(0)}`
                    : `冷却至 ${analysis.targetTempC}°C 总热负荷`}
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-bg p-2.5">
              <div className="flex items-center justify-between text-xs font-sans text-oni-text-muted">
                <span>
                  {analysis.hasOpenSteamSource
                    ? '推荐蒸汽机 (吸蒸汽产水)'
                    : '推荐蒸汽机 (200°C 闭环)'}
                </span>
                <Thermometer className="w-3.5 h-3.5 text-oni-oxygen" />
              </div>
              <div className="mt-1 text-base font-bold text-oni-text-strong">
                {analysis.recommendedTurbines}
                <span className="text-xs font-normal text-oni-text-muted ml-1">台</span>
              </div>
              <div className="mt-0.5 text-xs text-oni-text-subtle">
                精确 {analysis.exactTurbines.toFixed(2)} 台
                {onAddTurbines && analysis.existingTurbines > 0
                  ? ` · 已配 ${Number(analysis.existingTurbines.toFixed(1))}`
                  : ' · 净删 785.8 kDTU/s'}
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-bg p-2.5">
              <div className="flex items-center justify-between text-xs font-sans text-oni-text-muted">
                <span>涡轮参考回电</span>
                <Zap className="w-3.5 h-3.5 text-oni-power" />
              </div>
              <div className="mt-1 text-base font-bold text-oni-power">
                +{Math.round(analysis.estimatedTurbinePowerW).toLocaleString('en-US')}
                <span className="text-xs font-normal text-oni-text-muted ml-1">W</span>
              </div>
              <div className="mt-0.5 text-xs font-sans text-oni-text-subtle">
                含自发热回流 +{analysis.turbineSelfHeatKdtu.toFixed(0)} kDTU/s
              </div>
            </div>

            {needAquatuner && (
              <div className="rounded-md border border-oni-border bg-oni-bg p-2.5">
                <div className="flex items-center justify-between text-xs font-sans text-oni-text-muted">
                  <span>液冷机 (低温段+冷涡轮)</span>
                  <Snowflake className="w-3.5 h-3.5 text-oni-oxygen" />
                </div>
                <div className="mt-1 text-base font-bold text-oni-oxygen">
                  {analysis.recommendedAquatuners}
                  <span className="text-xs font-normal text-oni-text-muted ml-1">台</span>
                </div>
                <div className="mt-0.5 text-xs text-oni-text-subtle">
                  精确 {analysis.exactAquatuners.toFixed(2)} 台 · 负荷 {analysis.aquatunerLoadKdtu.toFixed(0)} kDTU/s
                  {onAddAquatuners && analysis.existingAquatuners > 0
                    ? ` · 已配 ${analysis.existingAquatuners}`
                    : ''}
                </div>
              </div>
            )}
          </div>

          {/* Action Row: One-click add cooling equipment + Breakdown toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {onAddTurbines && analysis.recommendedTurbines > 0 && (
                <button
                  type="button"
                  disabled={turbineMet}
                  onClick={() =>
                    onAddTurbines(analysis.recommendedTurbines, analysis.exactTurbines)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${btnHeightClass} ${
                    turbineMet
                      ? 'border border-oni-bio/40 bg-oni-bio/10 text-oni-bio cursor-default'
                      : 'bg-oni-oxygen hover:bg-oni-oxygen-hover text-oni-on-accent'
                  }`}
                >
                  {turbineMet ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        蒸汽机已配齐 ({analysis.existingTurbines}/{analysis.recommendedTurbines})
                      </span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        一键补齐至 {analysis.recommendedTurbines} 台蒸汽机 (
                        {analysis.hasOpenSteamSource ? '吸蒸汽产水' : '闭环'})
                      </span>
                    </>
                  )}
                </button>
              )}

              {onAddAquatuners && needAquatuner && analysis.recommendedAquatuners > 0 && (
                <button
                  type="button"
                  disabled={aquatunerMet}
                  onClick={() =>
                    onAddAquatuners(
                      analysis.recommendedAquatuners,
                      analysis.exactAquatuners,
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors whitespace-nowrap shrink-0 ${btnHeightClass} ${
                    aquatunerMet
                      ? 'border-oni-bio/40 bg-oni-bio/10 text-oni-bio cursor-default'
                      : 'border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20'
                  }`}
                >
                  {aquatunerMet ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        液冷机已配齐 ({analysis.existingAquatuners}/{analysis.recommendedAquatuners})
                      </span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>补齐至 {analysis.recommendedAquatuners} 台液冷机</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {analysis.items.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBreakdown((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0 ${toggleBtnClass}`}
              >
                {showBreakdown ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>
                  {showBreakdown ? '收起高温源明细' : `高温源明细 (${analysis.items.length}项)`}
                </span>
              </button>
            )}
          </div>

          {/* Auto Plasma Smelt Estimation for Available Mine / Module Ores */}
          {plasmaSmeltPlan && plasmaSmeltPlan.items.length > 0 && (
            <div className="rounded-md border border-oni-heat/35 bg-oni-heat/5 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Flame className="w-3.5 h-3.5 text-oni-heat shrink-0" />
                    <span className="text-xs font-semibold text-oni-text-strong">
                      等离子熔炉一键熔炼全部可用矿石（热量预估）
                    </span>
                    <span className="text-xs font-mono tabular-nums text-oni-text-muted">
                      · {plasmaSmeltPlan.items.length} 种矿石 · 合计{' '}
                      {formatRate(plasmaSmeltPlan.totalOreKgPerCycle, 'copper_ore', timeUnit)}
                    </span>
                  </div>
                  <p className="text-xs text-oni-text-muted mt-0.5">
                    自动将当前模块净产出的金属矿石配入等离子熔炉（98% 产率，按供给自动占空比），并估算熔融金属与炉渣降温至 {analysis.targetTempC}°C 的热负荷。
                  </p>
                </div>

                {onApplyPlasmaSmelt && (
                  <button
                    type="button"
                    onClick={() => onApplyPlasmaSmelt(plasmaSmeltPlan)}
                    className={`inline-flex items-center gap-1.5 rounded-md bg-oni-heat hover:opacity-90 text-oni-on-accent text-xs font-semibold transition-opacity whitespace-nowrap shrink-0 ${btnHeightClass}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>一键熔炼全部矿石 ({plasmaSmeltPlan.items.length}项)</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div className="rounded-md border border-oni-border bg-oni-bg/90 px-2.5 py-2">
                  <div className="text-xs font-sans text-oni-text-muted">等效熔炉与耗材</div>
                  <div className="mt-0.5 text-xs font-semibold text-oni-text-strong">
                    {plasmaSmeltPlan.totalExactFurnaces.toFixed(2)} 台（建议 {plasmaSmeltPlan.recommendedFurnaces} 台）
                  </div>
                  <div className="mt-0.5 text-xs font-sans text-oni-text-subtle">
                    均耗 {Math.round(plasmaSmeltPlan.avgPowerW)} W · 沙子{' '}
                    {formatRate(plasmaSmeltPlan.totalSandKgPerCycle, 'sand', timeUnit)} · 氢{' '}
                    {formatRate(plasmaSmeltPlan.totalHydrogenKgPerCycle, 'hydrogen', timeUnit)}
                  </div>
                </div>

                <div className="rounded-md border border-oni-border bg-oni-bg/90 px-2.5 py-2">
                  <div className="text-xs font-sans text-oni-text-muted">熔炼产物新增排热</div>
                  <div className="mt-0.5 text-xs font-semibold text-oni-heat">
                    +{plasmaSmeltPlan.smeltCoolingHeatKdtu.toFixed(1)} kDTU/s
                  </div>
                  <div className="mt-0.5 text-xs font-sans text-oni-text-subtle">
                    {plasmaSmeltPlan.replacedRawOreHeatKdtu > 0.1
                      ? `替代原矿降温 ${plasmaSmeltPlan.replacedRawOreHeatKdtu.toFixed(1)} kDTU/s`
                      : `熔融金属+炉渣降至 ${analysis.targetTempC}°C`}
                  </div>
                </div>

                <div className="rounded-md border border-oni-border bg-oni-bg/90 px-2.5 py-2">
                  <div className="text-xs font-sans text-oni-text-muted">熔炼后预估总降温需求</div>
                  <div className="mt-0.5 text-xs font-semibold text-oni-text-strong">
                    {plasmaSmeltPlan.projectedTotalHeatKdtu.toFixed(1)} kDTU/s ·{' '}
                    <span className="text-oni-oxygen">
                      {plasmaSmeltPlan.projectedRecommendedTurbines} 台蒸汽机
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-sans text-oni-text-subtle">
                    精确 {plasmaSmeltPlan.projectedExactTurbines.toFixed(2)} 台（回电 +
                    {Math.round(plasmaSmeltPlan.projectedTurbinePowerW)} W）
                    {plasmaSmeltPlan.projectedRecommendedAquatuners > 0
                      ? ` · ${plasmaSmeltPlan.projectedRecommendedAquatuners} 台液冷机`
                      : ''}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {plasmaSmeltPlan.items.map((item) => {
                  const ore = MATERIAL_MAP[item.oreId];
                  return (
                    <span
                      key={item.oreId}
                      className="inline-flex items-center gap-1 rounded-md border border-oni-border bg-oni-bg px-2 py-0.5 text-xs font-mono tabular-nums text-oni-text-body"
                      title={`熔炼 ${ore?.name || item.oreId} (${(item.exactFurnaces * 100).toFixed(1)}% 熔炉占空比) → 产热约 ${item.heatKdtu.toFixed(1)} kDTU/s`}
                    >
                      <EntityIcon
                        category="material"
                        entityId={item.oreId}
                        name={ore?.name || item.oreId}
                        size={20}
                      />
                      <span className="font-sans text-oni-text-strong">
                        {ore?.name || item.oreId}
                      </span>
                      <span className="text-oni-text-muted">
                        {formatRate(item.oreKgPerCycle, item.oreId, timeUnit)}
                      </span>
                      <span className="text-oni-heat">+{item.heatKdtu.toFixed(1)}k</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {analysis.items.length === 0 && !hasPlasmaSmelt && (
            <div className="text-xs text-oni-text-subtle">
              当前所有高温出料温度均不高于目标温度 {analysis.targetTempC}°C，无需额外蒸汽室降温。
            </div>
          )}

          {/* Hot Source Breakdown */}
          {showBreakdown && analysis.items.length > 0 && (
            <div className="rounded-md border border-oni-border bg-oni-bg overflow-hidden">
              {touchFriendly ? (
                <div className="divide-y divide-oni-border">
                  {analysis.items.map((item, idx) => {
                    const mat = MATERIAL_MAP[item.materialId];
                    return (
                      <div
                        key={`${item.sourceId}-${item.materialId}-${idx}`}
                        className="px-3 py-2.5 space-y-1 text-ui"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <EntityIcon
                              category="material"
                              entityId={item.materialId}
                              name={mat?.name || item.materialId}
                              size={20}
                            />
                            <span className="font-medium text-oni-text-strong truncate">
                              {mat?.name || item.materialId}
                            </span>
                            <span className="text-xs text-oni-text-muted truncate">
                              · {item.sourceName}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-oni-heat tabular-nums whitespace-nowrap shrink-0">
                            {item.heatKdtu.toFixed(1)} kDTU/s
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-oni-text-muted">
                          <span>{formatRate(item.amountPerCycle, item.materialId, timeUnit)}</span>
                          <span>
                            {item.sourceKind === 'coolant'
                              ? '冷却液直入蒸汽室'
                              : `${Math.round(item.outputTempC)}°C → ${item.targetTempC}°C · SHC ${item.shc.toFixed(2)}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-oni-border text-oni-text-muted bg-oni-surface-alt">
                        <th className="py-2 px-3 font-medium">热源</th>
                        <th className="py-2 px-3 font-medium">高温产物</th>
                        <th className="py-2 px-3 font-medium text-right">流量</th>
                        <th className="py-2 px-3 font-medium text-right">出料 → 目标</th>
                        <th className="py-2 px-3 font-medium text-right">SHC</th>
                        <th className="py-2 px-3 font-medium text-right">排热量</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-oni-border font-mono tabular-nums">
                      {analysis.items.map((item, idx) => {
                        const mat = MATERIAL_MAP[item.materialId];
                        return (
                          <tr
                            key={`${item.sourceId}-${item.materialId}-${idx}`}
                            className="hover:bg-oni-surface/50"
                          >
                            <td className="py-2 px-3 font-sans text-ui text-oni-text-body max-w-[180px] truncate">
                              {item.sourceName}
                            </td>
                            <td className="py-2 px-3 font-sans text-ui">
                              <span className="inline-flex items-center gap-1.5 text-oni-text-strong">
                                <EntityIcon
                                  category="material"
                                  entityId={item.materialId}
                                  name={mat?.name || item.materialId}
                                  size={20}
                                />
                                <span>{mat?.name || item.materialId}</span>
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right text-oni-text-body whitespace-nowrap">
                              {formatRate(item.amountPerCycle, item.materialId, timeUnit)}
                            </td>
                            <td className="py-2 px-3 text-right text-oni-text-muted whitespace-nowrap">
                              {item.sourceKind === 'coolant' ? (
                                <span className="text-oni-heat font-sans">冷却液直入蒸汽室</span>
                              ) : (
                                <>
                                  <span className="text-oni-heat">{Math.round(item.outputTempC)}°C</span>
                                  {' → '}
                                  <span>{item.targetTempC}°C</span>
                                </>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right text-oni-text-subtle">
                              {item.sourceKind === 'coolant' ? '—' : item.shc.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-oni-heat whitespace-nowrap">
                              {item.heatKdtu.toFixed(1)} kDTU/s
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
        </>
      )}
    </section>
  );
};
