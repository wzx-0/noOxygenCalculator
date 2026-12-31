import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Droplets,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ALL_GEYSER_MAP as GEYSER_MAP,
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveGeysers,
} from '../../data/activeCatalog';
import {
  DEFAULT_COOLING_TARGET_TEMP_C,
  aggregateGeysersCoolingAnalysis,
  calculateGeyserMetrics,
  computeGeyserCoolingLoad,
  createDefaultGeyserInstance,
} from '../../data/geysers';
import type { DlcId, FissureStageMode, GeyserInstance, TimeUnit } from '../../types/oni';
import { formatRate } from '../../utils/calculations';
import { getGeyserDisplay } from '../../utils/entityDisplay';
import { buildGeyserPickerOptions } from '../../utils/entityPickerOptions';
import { useDisplayPrefs } from '../../utils/uiPrefs';
import { CoolingAnalysisCard } from '../CoolingAnalysisCard';
import { EntityIcon } from '../EntityIcon';
import { EntityPicker } from '../EntityPicker';
import { NumericInput } from '../NumericInput';
import { ResponsiveSelect } from '../ResponsiveSelect';

interface MobileGeyserViewProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  geysers: GeyserInstance[];
  onChangeGeysers: (next: GeyserInstance[]) => void;
  onDesignModuleFromGeyser: (geyserId: string, count: number) => void;
}

const CAT_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'water', label: '水源/蒸汽' },
  { id: 'gas', label: '气体喷口' },
  { id: 'metal_volcano', label: '金属火山' },
  { id: 'volcano_oil', label: '岩浆/油/硫' },
] as const;

export const MobileGeyserView: React.FC<MobileGeyserViewProps> = ({
  enabledDlcs,
  timeUnit,
  geysers,
  onChangeGeysers,
  onDesignModuleFromGeyser,
}) => {
  const { showEnvSpecs, showMachineDetails } = useDisplayPrefs();
  const [selectedAddId, setSelectedAddId] = useState('salt_water_geyser');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [expandedMeasured, setExpandedMeasured] = useState<Record<string, boolean>>({});
  const [coolingTargetTempC, setCoolingTargetTempC] = useState<number>(
    DEFAULT_COOLING_TARGET_TEMP_C,
  );
  const [hideCoolingCard, setHideCoolingCard] = useState<boolean>(false);

  const availableSpecs = useMemo(() => getActiveGeysers(enabledDlcs), [enabledDlcs]);
  const pickerOptions = useMemo(() => buildGeyserPickerOptions(availableSpecs), [availableSpecs]);
  const effectiveAddId = availableSpecs.some((g) => g.id === selectedAddId)
    ? selectedAddId
    : availableSpecs[0]?.id || 'salt_water_geyser';

  const summary = useMemo(() => {
    let totalCount = 0;
    let totalTurbineW = 0;
    let totalHeatKdtu = 0;
    let totalGeotunerW = 0;
    const matMap: Record<string, number> = {};
    for (const g of geysers) {
      const m = calculateGeyserMetrics(g);
      if (!m) continue;
      totalCount += g.count;
      totalTurbineW += m.estimatedTurbineW;
      totalHeatKdtu += m.extractableHeatKdtu;
      totalGeotunerW += m.geotunerPowerW + m.drillAvgPowerW;
      for (const out of m.effectiveOutputs) {
        if (out.amountPerCycle > 0) {
          matMap[out.materialId] = (matMap[out.materialId] || 0) + out.amountPerCycle;
        }
      }
      if (m.secondaryOutputMaterialId && m.secondaryOutputKgPerCycle > 0) {
        matMap[m.secondaryOutputMaterialId] =
          (matMap[m.secondaryOutputMaterialId] || 0) + m.secondaryOutputKgPerCycle;
      }
    }
    const materialTotals = Object.entries(matMap)
      .map(([materialId, amountPerCycle]) => ({ materialId, amountPerCycle }))
      .sort((a, b) => b.amountPerCycle - a.amountPerCycle);
    return { totalCount, totalTurbineW, totalHeatKdtu, totalGeotunerW, materialTotals };
  }, [geysers]);

  const geysersCoolingAnalysis = useMemo(
    () => aggregateGeysersCoolingAnalysis(geysers, coolingTargetTempC),
    [geysers, coolingTargetTempC],
  );

  const filteredGeysers = useMemo(
    () =>
      geysers.filter((g) => {
        if (catFilter === 'all') return true;
        return GEYSER_MAP[g.geyserId]?.category === catFilter;
      }),
    [geysers, catFilter],
  );

  const handleAdd = () => {
    const fresh = createDefaultGeyserInstance(effectiveAddId);
    onChangeGeysers([fresh, ...geysers]);
  };

  const patchGeyser = (instanceId: string, patch: Partial<GeyserInstance>) => {
    onChangeGeysers(
      geysers.map((g) => (g.instanceId === instanceId ? { ...g, ...patch } : g)),
    );
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Add Geyser Bar */}
      <div className="rounded-xl border border-oni-border bg-oni-surface p-3 flex items-center gap-2">
        <EntityPicker
          mode="mobile"
          options={pickerOptions}
          value={effectiveAddId}
          onChange={setSelectedAddId}
          title="选择要添加的间歇泉或火山"
          searchPlaceholder="搜盐水泉、天然气、冷蒸汽、铁火山..."
          className="flex-1 min-w-0"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="min-h-[44px] px-3.5 rounded-lg bg-oni-mod text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
        >
          <Plus className="w-4 h-4" />
          添加
        </button>
      </div>

      {/* 2x2 Summary KPI */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
          <div className="text-xs text-oni-text-subtle flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5 text-oni-mod" />
            已接入泉源
          </div>
          <div className="text-lg font-mono font-bold text-oni-mod tabular-nums mt-0.5">
            {summary.totalCount} 座
          </div>
        </div>
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
          <div className="text-xs text-oni-text-subtle flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-oni-bio" />
            潜能发电 / 调谐耗电
          </div>
          <div className="text-sm font-mono font-bold text-oni-bio tabular-nums mt-1">
            +{Math.round(summary.totalTurbineW)}W
            <span className="text-oni-power ml-1.5">-{Math.round(summary.totalGeotunerW)}W</span>
          </div>
        </div>
      </div>

      {/* Steam Chamber Cooling Analysis Card */}
      {geysersCoolingAnalysis.hasHotSources && (
        <CoolingAnalysisCard
          analysis={geysersCoolingAnalysis}
          timeUnit={timeUnit}
          onChangeTargetTempC={setCoolingTargetTempC}
          hidden={hideCoolingCard}
          onToggleHidden={() => setHideCoolingCard((v) => !v)}
          title="高温泉源 / 火山蒸汽室降温分析"
          touchFriendly
        />
      )}

      {/* Aggregate Produced Materials Strip */}
      {summary.materialTotals.length > 0 && (
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
          <div className="text-xs font-semibold text-oni-text-muted">全部泉源汇总产出（全周期均值）</div>
          <div className="flex flex-wrap gap-1.5">
            {summary.materialTotals.map((item) => {
              const mat = MATERIAL_MAP[item.materialId];
              return (
                <div
                  key={item.materialId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-oni-border bg-oni-bg text-xs"
                >
                  <EntityIcon
                    category="material"
                    entityId={item.materialId}
                    iconKey={mat?.iconKey}
                    name={mat?.name || item.materialId}
                    size={20}
                  />
                  <span className="text-oni-text-strong font-medium">
                    {mat?.name || item.materialId}
                  </span>
                  <span className="font-mono font-semibold text-oni-mod tabular-nums">
                    +{formatRate(item.amountPerCycle, item.materialId, timeUnit)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Category Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {CAT_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setCatFilter(f.id)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
              catFilter === f.id
                ? 'border-oni-mod bg-oni-mod/12 text-oni-mod'
                : 'border-oni-border bg-oni-surface text-oni-text-muted'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Geyser Cards */}
      {filteredGeysers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-oni-border bg-oni-surface p-6 text-center text-xs text-oni-text-subtle">
          暂无间歇泉或火山记录，请从上方添加。
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGeysers.map((g) => {
            const spec = GEYSER_MAP[g.geyserId];
            const m = calculateGeyserMetrics(g);
            if (!spec || !m) return null;
            const disp = getGeyserDisplay(spec);
            const matName = MATERIAL_MAP[spec.outputMaterialId]?.name || spec.outputMaterialId;
            const singleCool = computeGeyserCoolingLoad(
              m,
              coolingTargetTempC,
              g.customLabel || disp.name,
              g.instanceId,
            );

            return (
              <section
                key={g.instanceId}
                className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <EntityIcon
                    category="geyser"
                    entityId={g.geyserId}
                    iconKey={spec.iconKey}
                    name={g.customLabel || disp.name}
                    accentColor={disp.dlcColor}
                    size={44}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <input
                      type="text"
                      value={g.customLabel}
                      onChange={(e) => patchGeyser(g.instanceId, { customLabel: e.target.value })}
                      aria-label="间歇泉自定义名称"
                      className="w-full text-sm font-bold text-oni-text-strong bg-transparent border-b border-transparent focus:border-oni-mod focus:outline-none truncate"
                    />
                    <div className="text-xs text-oni-text-subtle">
                      <span style={{ color: disp.dlcColor }}>{disp.dlcShort}</span> · 产 {matName} · {Math.round(m.tunedTempC)}°C
                    </div>
                  </div>
                  <NumericInput
                    min={1}
                    max={20}
                    defaultValue={1}
                    value={g.count}
                    onChange={(val) => patchGeyser(g.instanceId, { count: val })}
                    ariaLabel="座数"
                    className="w-12 h-9 rounded-lg border border-oni-border bg-oni-bg font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeGeysers(geysers.filter((x) => x.instanceId !== g.instanceId))
                    }
                    aria-label="删除间歇泉"
                    className="p-2 text-oni-text-subtle active:text-oni-heat"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Live Key Metrics */}
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-oni-border bg-oni-bg p-2.5 text-xs">
                  <div>
                    <div className="text-oni-text-subtle">全周期真实均值</div>
                    <div className="text-sm font-mono font-bold text-oni-mod tabular-nums mt-0.5">
                      {formatRate(m.overallKgPerCycle, spec.outputMaterialId, timeUnit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-oni-text-subtle flex items-center gap-1">
                      <Flame className="w-3 h-3 text-oni-warm" />
                      {singleCool.totalHeatKdtu > 0.5
                        ? `降温至 ${Math.round(coolingTargetTempC)}°C`
                        : '可提热 / 涡轮'}
                    </div>
                    {singleCool.totalHeatKdtu > 0.5 ? (
                      <div className="text-sm font-mono font-bold text-oni-heat tabular-nums mt-0.5">
                        {Math.round(singleCool.totalHeatKdtu)} kDTU · {singleCool.recommendedTurbines} 蒸汽机
                      </div>
                    ) : (
                      <div className="text-sm font-mono font-bold text-oni-text-strong tabular-nums mt-0.5">
                        {Math.round(m.extractableHeatKdtu)} kDTU · {Math.round(m.estimatedTurbineW)}W
                      </div>
                    )}
                  </div>
                </div>

                {/* Geotuner 0..5 Stepper */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-oni-text-muted">地质调谐仪</span>
                  <div className="inline-flex items-center gap-1">
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => patchGeyser(g.instanceId, { geotunerCount: n })}
                        className={`w-8 h-8 rounded-lg border font-mono text-xs font-semibold ${
                          (g.geotunerCount || 0) === n
                            ? 'border-oni-mod bg-oni-mod text-oni-on-accent'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                {spec.twoStageDrill && (
                  <ResponsiveSelect
                    mode="mobile"
                    title="两段裂缝运行模式"
                    value={g.fissureStageMode || 'dual_cycle'}
                    options={[
                      { value: 'dual_cycle', label: '完整双段循环（产气 + 钻硫）' },
                      { value: 'gas_only', label: '仅第一阶段喷气' },
                      { value: 'drill_sulfur_only', label: '仅第二阶段钻硫' },
                    ]}
                    onChange={(v) =>
                      patchGeyser(g.instanceId, { fissureStageMode: v as FissureStageMode })
                    }
                    className="w-full"
                  />
                )}

                {m.phaseChanged && m.phaseChangeNote && (
                  <div className="rounded-lg border border-oni-warm/40 bg-oni-warm/10 px-2.5 py-1.5 text-xs text-oni-warm leading-relaxed">
                    {m.phaseChangeNote}
                  </div>
                )}

                {showEnvSpecs && (
                  <div className="rounded-lg border border-oni-border/80 bg-oni-bg/70 px-2.5 py-2 space-y-1 text-xs text-oni-text-muted">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
                      <span>活跃均产 {Math.round(m.activeAvgGs)} g/s</span>
                      <span>休眠 {m.dormantCycles.toFixed(1)} 周期</span>
                      <span>
                        需储 {(m.dormancyBufferKg / 1000).toFixed(1)} t（{m.reservoirsNeeded} {m.reservoirTypeLabel}）
                      </span>
                    </div>
                    {m.geotunerCount > 0 && (
                      <div className="font-mono tabular-nums text-oni-power">
                        调谐耗材：{MATERIAL_MAP[m.geotunerMaterialId]?.name || m.geotunerMaterialId}{' '}
                        -{formatRate(m.geotunerConsumedKgPerCycle, m.geotunerMaterialId, timeUnit)} · 耗电{' '}
                        {Math.round(m.geotunerPowerW)} W
                      </div>
                    )}
                    {spec.note && (
                      <div className="text-xs text-oni-text-subtle leading-relaxed">{spec.note}</div>
                    )}
                  </div>
                )}

                {/* Measured Eruption Params Toggle + Reset */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedMeasured((prev) => ({
                        ...prev,
                        [g.instanceId]: !(prev[g.instanceId] ?? showMachineDetails),
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-oni-text-muted active:text-oni-oxygen"
                  >
                    {(expandedMeasured[g.instanceId] ?? showMachineDetails) ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        收起实测参数
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        修改实测喷发参数
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchGeyser(g.instanceId, {
                        eruptionRateGs: spec.defaultEruptionRateGs,
                        eruptionDurationSec: spec.defaultEruptionDurationSec,
                        eruptionPeriodSec: spec.defaultEruptionPeriodSec,
                        activeCycles: spec.defaultActiveCycles,
                        totalPeriodCycles: spec.defaultTotalPeriodCycles,
                        geotunerCount: 0,
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs text-oni-text-subtle active:text-oni-oxygen"
                  >
                    <RotateCcw className="w-3 h-3" />
                    重置默认
                  </button>
                </div>

                {/* 2x2 Measured Eruption Params */}
                {(expandedMeasured[g.instanceId] ?? showMachineDetails) && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                      <span className="text-oni-text-subtle shrink-0 whitespace-nowrap">喷发 g/s</span>
                      <NumericInput
                        min={1}
                        max={2400000}
                        allowDecimal
                        defaultValue={spec.defaultEruptionRateGs}
                        value={g.eruptionRateGs}
                        onChange={(val) => patchGeyser(g.instanceId, { eruptionRateGs: val })}
                        ariaLabel="喷发率"
                        className="flex-1 min-w-0 w-20 text-right font-mono font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                      />
                    </label>
                    <label className="rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                      <span className="text-oni-text-subtle shrink-0 whitespace-nowrap">喷发秒</span>
                      <NumericInput
                        min={1}
                        max={10000}
                        allowDecimal
                        defaultValue={spec.defaultEruptionDurationSec}
                        value={g.eruptionDurationSec}
                        onChange={(val) => patchGeyser(g.instanceId, { eruptionDurationSec: val })}
                        ariaLabel="喷发持续秒数"
                        className="flex-1 min-w-0 w-16 text-right font-mono font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                      />
                    </label>
                    <label className="rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                      <span className="text-oni-text-subtle shrink-0 whitespace-nowrap">间隔秒</span>
                      <NumericInput
                        min={1}
                        max={40000}
                        allowDecimal
                        defaultValue={spec.defaultEruptionPeriodSec}
                        value={g.eruptionPeriodSec}
                        onChange={(val) => patchGeyser(g.instanceId, { eruptionPeriodSec: val })}
                        ariaLabel="喷发周期秒数"
                        className="flex-1 min-w-0 w-16 text-right font-mono font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                      />
                    </label>
                    <label className="rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 flex items-center justify-between gap-1">
                      <span className="text-oni-text-subtle shrink-0 whitespace-nowrap">活跃/总</span>
                      <div className="flex items-center gap-0.5 font-mono font-bold text-oni-text-strong tabular-nums">
                        <NumericInput
                          min={1}
                          max={1000}
                          allowDecimal
                          defaultValue={spec.defaultActiveCycles}
                          value={g.activeCycles}
                          onChange={(val) => patchGeyser(g.instanceId, { activeCycles: val })}
                          ariaLabel="活跃周期"
                          className="w-11 text-right bg-transparent focus:outline-none"
                        />
                        <span className="text-oni-text-subtle">/</span>
                        <NumericInput
                          min={1}
                          max={1000}
                          allowDecimal
                          defaultValue={spec.defaultTotalPeriodCycles}
                          value={g.totalPeriodCycles}
                          onChange={(val) => patchGeyser(g.instanceId, { totalPeriodCycles: val })}
                          ariaLabel="总周期"
                          className="w-11 text-right bg-transparent focus:outline-none"
                        />
                      </div>
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onDesignModuleFromGeyser(g.geyserId, g.count)}
                  className="w-full min-h-[38px] rounded-lg border border-oni-mod/50 bg-oni-mod/10 text-oni-mod text-xs font-semibold flex items-center justify-center gap-1"
                >
                  去关系导图查看下游利用
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
