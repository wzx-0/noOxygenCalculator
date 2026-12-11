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
import { EntityIcon } from './EntityIcon';
import { NumericInput } from './NumericInput';

export interface CoolingAnalysisCardProps {
  analysis: ModuleCoolingAnalysis;
  timeUnit: TimeUnit;
  onChangeTargetTempC: (nextTempC: number) => void;
  onAddTurbines?: (targetCount: number, exactCount: number) => void;
  onAddAquatuners?: (targetCount: number, exactCount: number) => void;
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
  hidden,
  onToggleHidden,
  title = '高温出料与蒸汽室降温分析',
  subtitle,
  touchFriendly = false,
}) => {
  const [showBreakdown, setShowBreakdown] = useState<boolean>(false);

  if (!analysis.hasHotSources) return null;

  const needLowTempCooling = analysis.targetTempC < 125;
  const turbineMet =
    analysis.recommendedTurbines > 0 &&
    analysis.existingTurbines >= analysis.recommendedTurbines;
  const aquatunerMet =
    analysis.recommendedAquatuners > 0 &&
    analysis.existingAquatuners >= analysis.recommendedAquatuners;

  const btnHeightClass = touchFriendly ? 'min-h-[36px] px-3 py-1.5' : 'px-2.5 py-1';
  const toggleBtnClass = touchFriendly ? 'min-h-[36px] px-2.5 py-1.5' : 'px-2 py-1';

  return (
    <section className="rounded-md border border-oni-border bg-oni-surface p-3.5 space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Thermometer className="w-4 h-4 text-oni-heat shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs font-semibold text-oni-text-strong">{title}</h3>
              {hidden && (
                <span className="text-[11px] font-mono tabular-nums text-oni-text-muted">
                  · 目标 {analysis.targetTempC}°C · 总排热 {analysis.totalHeatKdtu.toFixed(1)} kDTU/s
                  {analysis.recommendedTurbines > 0
                    ? ` · 建议 ${analysis.recommendedTurbines} 台蒸汽机`
                    : ' · 无需额外降温'}
                </span>
              )}
            </div>
            {!hidden && (
              <p className="text-[11px] text-oni-text-muted">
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
            className={`inline-flex items-center gap-1 rounded border border-oni-border bg-oni-bg text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0 ${toggleBtnClass}`}
          >
            {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hidden ? '展开' : '隐藏'}</span>
          </button>
        </div>
      </div>

      {!hidden && (
        <>
          {/* Target Temperature Presets + Custom Input */}
          <div className="rounded border border-oni-border bg-oni-bg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-medium text-oni-text-muted whitespace-nowrap">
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
                      className={`rounded border text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        touchFriendly ? 'min-h-[34px] px-2.5 py-1' : 'px-2 py-0.5'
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
              <span className="text-[11px] text-oni-text-muted whitespace-nowrap">自定义</span>
              <NumericInput
                min={0}
                max={300}
                step={5}
                allowDecimal
                defaultValue={35}
                value={analysis.targetTempC}
                onChange={onChangeTargetTempC}
                ariaLabel="降温目标温度"
                className={`w-16 rounded border border-oni-border bg-oni-surface px-2 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-heat ${
                  touchFriendly ? 'min-h-[34px] py-1' : 'py-0.5'
                }`}
              />
              <span className="text-[11px] font-mono text-oni-text-muted">°C</span>
            </div>
          </div>

          {/* KPI Summary Grid */}
          <div
            className={`grid gap-2.5 font-mono tabular-nums ${
              needLowTempCooling
                ? 'grid-cols-2 lg:grid-cols-4'
                : 'grid-cols-1 sm:grid-cols-3'
            }`}
          >
            <div className="rounded border border-oni-border bg-oni-bg p-2.5">
              <div className="flex items-center justify-between text-[10px] font-sans text-oni-text-muted">
                <span>总降温排热量</span>
                <Flame className="w-3 h-3 text-oni-heat" />
              </div>
              <div className="mt-1 text-base font-bold text-oni-heat">
                {analysis.totalHeatKdtu.toFixed(1)}
                <span className="text-[11px] font-normal text-oni-text-muted ml-1">kDTU/s</span>
              </div>
              <div className="mt-0.5 text-[10px] font-sans text-oni-text-subtle">
                {needLowTempCooling && analysis.highTempHeatKdtu > 0.1
                  ? `高温段 ${analysis.highTempHeatKdtu.toFixed(0)} + 低温段 ${analysis.lowTempHeatKdtu.toFixed(0)}`
                  : `冷却至 ${analysis.targetTempC}°C 总显热`}
              </div>
            </div>

            <div className="rounded border border-oni-border bg-oni-bg p-2.5">
              <div className="flex items-center justify-between text-[10px] font-sans text-oni-text-muted">
                <span>推荐蒸汽机 (200°C)</span>
                <Thermometer className="w-3 h-3 text-oni-oxygen" />
              </div>
              <div className="mt-1 text-base font-bold text-oni-text-strong">
                {analysis.recommendedTurbines}
                <span className="text-[11px] font-normal text-oni-text-muted ml-1">台</span>
              </div>
              <div className="mt-0.5 text-[10px] text-oni-text-subtle">
                精确 {analysis.exactTurbines.toFixed(2)} 台
                {onAddTurbines && analysis.existingTurbines > 0
                  ? ` · 已配 ${analysis.existingTurbines}`
                  : ' · 877.6 kDTU/s'}
              </div>
            </div>

            <div className="rounded border border-oni-border bg-oni-bg p-2.5">
              <div className="flex items-center justify-between text-[10px] font-sans text-oni-text-muted">
                <span>涡轮参考回电</span>
                <Zap className="w-3 h-3 text-oni-power" />
              </div>
              <div className="mt-1 text-base font-bold text-oni-power">
                +{Math.round(analysis.estimatedTurbinePowerW).toLocaleString('en-US')}
                <span className="text-[11px] font-normal text-oni-text-muted ml-1">W</span>
              </div>
              <div className="mt-0.5 text-[10px] font-sans text-oni-text-subtle">
                按单台 850 W 理论回收折算
              </div>
            </div>

            {needLowTempCooling && (
              <div className="rounded border border-oni-border bg-oni-bg p-2.5">
                <div className="flex items-center justify-between text-[10px] font-sans text-oni-text-muted">
                  <span>低温段液冷机 (&lt;125°C)</span>
                  <Snowflake className="w-3 h-3 text-oni-oxygen" />
                </div>
                <div className="mt-1 text-base font-bold text-oni-oxygen">
                  {analysis.recommendedAquatuners}
                  <span className="text-[11px] font-normal text-oni-text-muted ml-1">台</span>
                </div>
                <div className="mt-0.5 text-[10px] text-oni-text-subtle">
                  精确 {analysis.exactAquatuners.toFixed(2)} 台
                  {onAddAquatuners && analysis.existingAquatuners > 0
                    ? ` · 已配 ${analysis.existingAquatuners}`
                    : ' · 污水 585 kDTU/s'}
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
                  className={`inline-flex items-center gap-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${btnHeightClass} ${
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
                        一键补齐至 {analysis.recommendedTurbines} 台蒸汽机 (闭环)
                      </span>
                    </>
                  )}
                </button>
              )}

              {onAddAquatuners && needLowTempCooling && analysis.recommendedAquatuners > 0 && (
                <button
                  type="button"
                  disabled={aquatunerMet}
                  onClick={() =>
                    onAddAquatuners(
                      analysis.recommendedAquatuners,
                      analysis.exactAquatuners,
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${btnHeightClass} ${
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
                className={`inline-flex items-center gap-1 rounded border border-oni-border bg-oni-bg text-[11px] text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0 ${toggleBtnClass}`}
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

          {analysis.items.length === 0 && (
            <div className="text-[11px] text-oni-text-subtle">
              当前所有高温出料温度均不高于目标温度 {analysis.targetTempC}°C，无需额外蒸汽室降温。
            </div>
          )}

          {/* Hot Source Breakdown */}
          {showBreakdown && analysis.items.length > 0 && (
            <div className="rounded border border-oni-border bg-oni-bg overflow-hidden">
              {touchFriendly ? (
                <div className="divide-y divide-oni-border">
                  {analysis.items.map((item, idx) => {
                    const mat = MATERIAL_MAP[item.materialId];
                    return (
                      <div
                        key={`${item.sourceId}-${item.materialId}-${idx}`}
                        className="px-3 py-2 space-y-1 text-xs"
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
                            <span className="text-[11px] text-oni-text-muted truncate">
                              · {item.sourceName}
                            </span>
                          </div>
                          <span className="font-mono font-semibold text-oni-heat tabular-nums whitespace-nowrap shrink-0">
                            {item.heatKdtu.toFixed(1)} kDTU/s
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-oni-text-muted">
                          <span>{formatRate(item.amountPerCycle, item.materialId, timeUnit)}</span>
                          <span>
                            {Math.round(item.outputTempC)}°C → {item.targetTempC}°C · SHC{' '}
                            {item.shc.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead>
                      <tr className="border-b border-oni-border text-oni-text-muted bg-oni-surface-alt">
                        <th className="py-1.5 px-2.5 font-medium">热源</th>
                        <th className="py-1.5 px-2.5 font-medium">高温产物</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">流量</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">出料 → 目标</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">SHC</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">排热量</th>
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
                            <td className="py-1.5 px-2.5 font-sans text-oni-text-body max-w-[180px] truncate">
                              {item.sourceName}
                            </td>
                            <td className="py-1.5 px-2.5 font-sans">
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
                            <td className="py-1.5 px-2.5 text-right text-oni-text-body whitespace-nowrap">
                              {formatRate(item.amountPerCycle, item.materialId, timeUnit)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-oni-text-muted whitespace-nowrap">
                              <span className="text-oni-heat">{Math.round(item.outputTempC)}°C</span>
                              {' → '}
                              <span>{item.targetTempC}°C</span>
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-oni-text-subtle">
                              {item.shc.toFixed(2)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-semibold text-oni-heat whitespace-nowrap">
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
