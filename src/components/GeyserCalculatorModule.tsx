import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Database,
  Droplets,
  Flame,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wind,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_COOLING_TARGET_TEMP_C,
  aggregateGeysersCoolingAnalysis,
  calculateGeyserMetrics,
  computeGeyserCoolingLoad,
  createDefaultGeyserInstance,
} from '../data/geysers';
import {
  ALL_GEYSER_MAP as GEYSER_MAP,
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveGeysers,
} from '../data/activeCatalog';
import { DlcId, FissureStageMode, GeyserInstance, TimeUnit } from '../types/oni';
import { formatMassShort, formatRate } from '../utils/calculations';
import { getGeyserDisplay } from '../utils/entityDisplay';
import { buildGeyserPickerOptions } from '../utils/entityPickerOptions';
import { useDisplayPrefs } from '../utils/uiPrefs';
import { CoolingAnalysisCard } from './CoolingAnalysisCard';
import { EntityIcon } from './EntityIcon';
import { EntityLabel } from './EntityLabel';
import { EntityPicker } from './EntityPicker';
import { NumericInput } from './NumericInput';

interface GeyserCalculatorModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  geysers: GeyserInstance[];
  onChangeGeysers: (next: GeyserInstance[]) => void;
  onDesignModuleFromGeyser: (geyserId: string, count: number) => void;
}

const GEYSER_CAT_LABELS: Record<string, string> = {
  water: '水源与蒸汽间歇泉',
  gas: '气体喷孔 (含污氧/液CO2)',
  metal_volcano: '金属火山 (8种)',
  volcano_oil: '岩浆火山 · 油裂缝 · 液硫泉',
};

function getDownstreamReference(outputMaterialId: string, overallKgPerCycle: number): string {
  switch (outputMaterialId) {
    case 'water':
      return `约可满载供应 ${(overallKgPerCycle / 600).toFixed(2)} 台电解器（养活 ${((overallKgPerCycle / 600) * 8.88).toFixed(1)} 名复制人）或 ${(overallKgPerCycle / 600).toFixed(2)} 座油井`;
    case 'steam':
      return `冷凝后得等量清水，约供 ${(overallKgPerCycle / 600).toFixed(2)} 台电解器；高温蒸汽可直接推动蒸汽涡轮发电`;
    case 'salt_water':
      return `经脱盐器可得 ${(overallKgPerCycle * 0.93).toFixed(0)} kg/周期 清水 + ${(overallKgPerCycle * 0.07).toFixed(0)} kg/周期 盐`;
    case 'brine':
      return `经脱盐器可得 ${(overallKgPerCycle * 0.7).toFixed(0)} kg/周期 清水 + ${(overallKgPerCycle * 0.3).toFixed(0)} kg/周期 盐`;
    case 'polluted_water':
      return `经净水器可得 ${overallKgPerCycle.toFixed(0)} kg/周期 清水（耗沙 ${(overallKgPerCycle * 0.2).toFixed(0)} kg），或灌溉 ${(overallKgPerCycle / 160).toFixed(1)} 株顶针芦苇 / ${(overallKgPerCycle / 70).toFixed(1)} 株乔木树`;
    case 'polluted_oxygen':
      return `经空气净化器可得 ${(overallKgPerCycle * 0.9).toFixed(0)} kg/周期 氧气（约养 ${((overallKgPerCycle * 0.9) / 60).toFixed(1)} 人）+ ${(overallKgPerCycle * 1.43).toFixed(0)} kg 粘土烧陶瓷`;
    case 'natural_gas':
      return `休眠缓冲后可全年满载驱动 ${(overallKgPerCycle / 54).toFixed(2)} 台天然气发电机（约 ${((overallKgPerCycle / 54) * 800).toFixed(0)} W 稳定电力）`;
    case 'hydrogen':
      return `可全年驱动 ${(overallKgPerCycle / 60).toFixed(2)} 台氢气发电机（约 ${((overallKgPerCycle / 60) * 800).toFixed(0)} W 电力）或液氢火箭燃料`;
    case 'chlorine':
      return `可供 ${(overallKgPerCycle / 0.5).toFixed(0)} 株释气草（液氯）或大规模盐藤 / 杀菌室 / 洁净飞鱼`;
    case 'carbon_dioxide':
    case 'liquid_co2':
      return `可供 ${(overallKgPerCycle / 20).toFixed(1)} 只熔岩浮油生物产石油，或 ${(overallKgPerCycle / 1.2).toFixed(0)} 株寒霜气囊芦荟产氧石`;
    case 'crude_oil':
      return `经热裂解塔 1:1 产出 ${overallKgPerCycle.toFixed(0)} kg/周期 石油，可满载 ${(overallKgPerCycle / 1200).toFixed(2)} 台石油发电机`;
    case 'petroleum':
      return `相变直出石油，可全年满载 ${(overallKgPerCycle / 1200).toFixed(2)} 台石油发电机（约 ${((overallKgPerCycle / 1200) * 2000).toFixed(0)} W 电力）`;
    case 'sulfur':
      return `冷却后可喂养 ${(overallKgPerCycle / 50).toFixed(1)} 只甜素甲虫产出 ${(overallKgPerCycle * 0.5).toFixed(0)} kg/周期 蔗糖`;
    case 'magma':
      return `固化为 ${overallKgPerCycle.toFixed(0)} kg/周期 火成岩，可喂养 ${(overallKgPerCycle / 140).toFixed(1)} 只石壳哈奇产出 ${(overallKgPerCycle * 0.5).toFixed(0)} kg/周期 煤炭`;
    case 'iron':
      return `全量投入炼钢可稳定产出 ${(overallKgPerCycle / 0.7).toFixed(0)} kg/周期 精钢（需配 ${(overallKgPerCycle * (20 / 70)).toFixed(0)} kg 精炼碳 + ${(overallKgPerCycle * (10 / 70)).toFixed(0)} kg 石灰）`;
    case 'copper':
    case 'gold':
    case 'aluminum':
    case 'cobalt':
    case 'tungsten':
    case 'niobium':
    case 'nickel':
      return `永久可再生精炼金属源：每 100 周期累计产出 ${formatMassShort(overallKgPerCycle * 100)}，建议配合自冷蒸汽室驯服`;
    default:
      return `全周期平均产出 ${overallKgPerCycle.toFixed(1)} kg/周期`;
  }
}

export const GeyserCalculatorModule: React.FC<GeyserCalculatorModuleProps> = ({
  enabledDlcs,
  timeUnit,
  geysers,
  onChangeGeysers,
  onDesignModuleFromGeyser,
}) => {
  const [selectedAddId, setSelectedAddId] = useState<string>('water_geyser');
  const [catFilter, setCatFilter] = useState<'all' | 'water' | 'gas' | 'metal_volcano' | 'volcano_oil'>('all');
  const [expandedParamsById, setExpandedParamsById] = useState<Record<string, boolean>>({});
  const [coolingTargetTempC, setCoolingTargetTempC] = useState<number>(DEFAULT_COOLING_TARGET_TEMP_C);
  const [hideCoolingCard, setHideCoolingCard] = useState<boolean>(false);
  const { showEnvSpecs, showMachineDetails } = useDisplayPrefs();

  const availableSpecs = useMemo(
    () => getActiveGeysers(enabledDlcs),
    [enabledDlcs],
  );

  const effectiveAddId = availableSpecs.some((g) => g.id === selectedAddId)
    ? selectedAddId
    : availableSpecs[0]?.id || 'water_geyser';

  const handleAddGeyser = () => {
    const inst = createDefaultGeyserInstance(effectiveAddId);
    onChangeGeysers([inst, ...geysers]);
  };

  const handleUpdate = (instanceId: string, patch: Partial<GeyserInstance>) => {
    onChangeGeysers(
      geysers.map((g) => (g.instanceId === instanceId ? { ...g, ...patch } : g)),
    );
  };

  const handleResetToWikiDefault = (inst: GeyserInstance) => {
    const spec = GEYSER_MAP[inst.geyserId];
    if (!spec) return;
    handleUpdate(inst.instanceId, {
      eruptionRateGs: spec.defaultEruptionRateGs,
      eruptionDurationSec: spec.defaultEruptionDurationSec,
      eruptionPeriodSec: spec.defaultEruptionPeriodSec,
      activeCycles: spec.defaultActiveCycles,
      totalPeriodCycles: spec.defaultTotalPeriodCycles,
      geotunerCount: 0,
    });
  };

  const handleRemove = (instanceId: string) => {
    onChangeGeysers(geysers.filter((g) => g.instanceId !== instanceId));
  };

  // Aggregate summary across all active geysers
  const summary = useMemo(() => {
    const outputTotals = new Map<string, number>();
    let totalHeatKdtu = 0;
    let totalTurbineW = 0;
    let totalGeotunerW = 0;
    let totalGeotuners = 0;
    let activeCount = 0;

    for (const inst of geysers) {
      const spec = GEYSER_MAP[inst.geyserId];
      if (!spec || !enabledDlcs.includes(spec.dlc)) continue;
      const m = calculateGeyserMetrics(inst);
      if (!m) continue;
      activeCount += inst.count;
      totalGeotuners += m.geotunerCount * inst.count;
      totalGeotunerW += m.geotunerPowerW + m.drillAvgPowerW;
      if (m.effectiveOutputs && m.effectiveOutputs.length > 0) {
        for (const eff of m.effectiveOutputs) {
          if (eff.amountPerCycle > 0) {
            outputTotals.set(
              eff.materialId,
              (outputTotals.get(eff.materialId) || 0) + eff.amountPerCycle,
            );
          }
        }
      } else if (m.overallKgPerCycle > 0) {
        outputTotals.set(
          spec.outputMaterialId,
          (outputTotals.get(spec.outputMaterialId) || 0) + m.overallKgPerCycle,
        );
      }
      if (m.secondaryOutputMaterialId && m.secondaryOutputKgPerCycle > 0) {
        outputTotals.set(
          m.secondaryOutputMaterialId,
          (outputTotals.get(m.secondaryOutputMaterialId) || 0) + m.secondaryOutputKgPerCycle,
        );
      }
      totalHeatKdtu += m.extractableHeatKdtu;
      totalTurbineW += m.estimatedTurbineW;
    }

    const outputs = Array.from(outputTotals.entries())
      .map(([materialId, kgPerCycle]) => ({ materialId, kgPerCycle }))
      .sort((a, b) => b.kgPerCycle - a.kgPerCycle);

    return { outputs, totalHeatKdtu, totalTurbineW, totalGeotunerW, totalGeotuners, activeCount };
  }, [geysers, enabledDlcs]);

  const geysersCoolingAnalysis = useMemo(() => {
    const activeList = geysers.filter((inst) => {
      const spec = GEYSER_MAP[inst.geyserId];
      return Boolean(spec && enabledDlcs.includes(spec.dlc));
    });
    return aggregateGeysersCoolingAnalysis(activeList, coolingTargetTempC);
  }, [geysers, enabledDlcs, coolingTargetTempC]);

  const filteredGeysers = useMemo(() => {
    return geysers.filter((inst) => {
      const spec = GEYSER_MAP[inst.geyserId];
      if (!spec) return false;
      if (catFilter !== 'all' && spec.category !== catFilter) return false;
      return true;
    });
  }, [geysers, catFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-oni-text-strong tracking-tight">
            间歇泉与火山计算器
          </h1>
          <p className="text-xs text-oni-text-muted mt-0.5">
            核算全周期真实均值、休眠缓冲与涡轮潜能，自动同步到关系导图与基地总账。
          </p>
        </div>

        {/* Add Geyser Bar */}
        <div className="flex items-center gap-2 shrink-0 w-full md:w-auto md:min-w-[360px]">
          <EntityPicker
            mode="desktop"
            options={buildGeyserPickerOptions(availableSpecs)}
            value={effectiveAddId}
            onChange={setSelectedAddId}
            title="选择要添加的间歇泉或火山"
            searchPlaceholder="搜间歇泉、火山或产出物质..."
            ariaLabel="选择要添加的间歇泉或火山"
            accentClass="focus:border-oni-mod"
            className="flex-1 min-w-0 bg-oni-surface"
          />
          <button
            type="button"
            onClick={handleAddGeyser}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-oni-mod hover:bg-oni-mod/90 text-ui font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            添加间歇泉 / 火山
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>已接入间歇泉 / 火山</span>
            <Droplets className="w-3.5 h-3.5 text-oni-mod" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-mod">
            {summary.activeCount}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">座</span>
          </div>
          <div className="mt-1 text-xs text-oni-text-subtle">
            自动同步至 Wiki 导图节点与综合收支表
          </div>
        </div>

        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>高温可提取热通量 (&gt;125°C)</span>
            <Flame className="w-3.5 h-3.5 text-oni-heat" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-text-strong">
            {summary.totalHeatKdtu.toFixed(1)}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">kDTU/s</span>
          </div>
          <div className="mt-1 text-xs text-oni-text-subtle">
            按比热容冷却至 125°C 蒸汽室折算
          </div>
        </div>

        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>地热 / 火山涡轮发电潜能</span>
            <Zap className="w-3.5 h-3.5 text-oni-power" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-power">
            +{Math.round(summary.totalTurbineW).toLocaleString('en-US')}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">W</span>
          </div>
          <div className="mt-1 text-xs text-oni-text-subtle">
            约合 {(summary.totalTurbineW / 850).toFixed(2)} 台涡轮
            {summary.totalGeotuners > 0
              ? ` · 调谐器 ${summary.totalGeotuners} 台 (-${summary.totalGeotunerW}W)`
              : ' · 可开启地热调谐增产'}
          </div>
        </div>

        <div className="rounded-lg border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>永续产出物质种类</span>
            <Database className="w-3.5 h-3.5 text-oni-bio" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-bio">
            {summary.outputs.length}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">种</span>
          </div>
          <div className="mt-1 text-xs text-oni-text-subtle truncate">
            {summary.outputs.length > 0
              ? summary.outputs
                  .slice(0, 3)
                  .map((o) => MATERIAL_MAP[o.materialId]?.name || o.materialId)
                  .join(' · ')
              : '请先添加间歇泉'}
          </div>
        </div>
      </div>

      {/* High-Temperature Volcano & Geyser Steam Chamber Cooling Analysis */}
      {geysersCoolingAnalysis.hasHotSources && (
        <CoolingAnalysisCard
          analysis={geysersCoolingAnalysis}
          timeUnit={timeUnit}
          onChangeTargetTempC={(next) => setCoolingTargetTempC(Math.max(0, Math.min(300, next)))}
          hidden={hideCoolingCard}
          onToggleHidden={() => setHideCoolingCard((v) => !v)}
          title="高温火山 / 间歇泉蒸汽室降温分析"
          subtitle="汇总当前已接入高温间歇泉与火山的全周期平均喷发排热量（含地质调谐升温与相变产物），估算冷却至目标使用温度所需蒸汽机与低温段液冷机。"
        />
      )}

      {/* Category Filter + Output Totals Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-md border border-oni-border bg-oni-surface p-0.5 overflow-x-auto">
          {(
            [
              ['all', `全部 (${geysers.length})`],
              ['water', '水源/蒸汽'],
              ['gas', '气体喷孔'],
              ['metal_volcano', '金属火山'],
              ['volcano_oil', '岩浆/油/硫'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCatFilter(id)}
              className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                catFilter === id
                  ? 'bg-oni-mod/20 text-oni-mod'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {summary.outputs.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
            <span className="font-sans text-oni-text-muted">总永续产能：</span>
            {summary.outputs.map((o) => (
              <span key={o.materialId} className="inline-flex items-center gap-1.5 text-oni-bio">
                <EntityIcon
                  category="material"
                  entityId={o.materialId}
                  name={MATERIAL_MAP[o.materialId]?.name || o.materialId}
                  size={24}
                />
                <span>
                  {MATERIAL_MAP[o.materialId]?.name || o.materialId}{' '}
                  +{formatRate(o.kgPerCycle, o.materialId, timeUnit)}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Geyser Cards */}
      {filteredGeysers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-oni-border bg-oni-surface/40 py-12 text-center text-ui text-oni-text-subtle">
          当前分类下暂无间歇泉记录。点击右上角选择任意水源泉、气体喷孔或金属火山即可添加并实时分析。
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredGeysers.map((inst) => {
            const spec = GEYSER_MAP[inst.geyserId];
            if (!spec) return null;
            const metrics = calculateGeyserMetrics(inst);
            if (!metrics) return null;
            const mat = MATERIAL_MAP[spec.outputMaterialId];
            const dlcActive = enabledDlcs.includes(spec.dlc);

            return (
              <section
                key={inst.instanceId}
                className={`rounded-lg border border-oni-border bg-oni-surface p-4 space-y-4 ${
                  !dlcActive ? 'opacity-45' : ''
                }`}
              >
                {/* Top Row: Title + Temp + Actions */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <EntityLabel display={getGeyserDisplay(spec)} hidePurpose size="md" />
                      <input
                        type="text"
                        value={inst.customLabel}
                        onChange={(e) =>
                          handleUpdate(inst.instanceId, { customLabel: e.target.value })
                        }
                        aria-label="自定义间歇泉备注名"
                        title="点击可自定义备注名称"
                        className="bg-transparent text-ui text-oni-text-body border-b border-dashed border-oni-border hover:border-oni-border-strong focus:border-oni-mod focus:outline-none max-w-[160px]"
                      />
                      <span className="text-xs font-mono text-oni-heat">
                        ·{' '}
                        {metrics.geotunerCount > 0
                          ? `${spec.outputTempC}°C → ${metrics.tunedTempC}°C`
                          : `${spec.outputTempC}°C`}
                      </span>
                      {metrics.geotunerCount > 0 && (
                        <span className="text-xs font-mono text-oni-power">
                          · 调谐×{metrics.geotunerCount} (+{Math.round((metrics.boostMultiplier - 1) * 100)}%)
                        </span>
                      )}
                      {!dlcActive && (
                        <span className="text-xs text-oni-power">· 所属 DLC 未启用</span>
                      )}
                    </div>
                    {showEnvSpecs && (
                      <p className="text-xs text-oni-text-muted mt-1 leading-relaxed">
                        {spec.note}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!showMachineDetails && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedParamsById((prev) => ({
                            ...prev,
                            [inst.instanceId]: !prev[inst.instanceId],
                          }))
                        }
                        title="展开或收起喷发实测参数录入"
                        className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-md border text-xs transition-colors whitespace-nowrap ${
                          expandedParamsById[inst.instanceId]
                            ? 'border-oni-mod bg-oni-mod/15 text-oni-mod'
                            : 'border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{expandedParamsById[inst.instanceId] ? '收起参数' : '调参'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleResetToWikiDefault(inst)}
                      title="恢复 Wiki 标准均值参数"
                      className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-oni-border text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(inst.instanceId)}
                      title="移除此间歇泉"
                      className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-oni-border text-oni-text-muted hover:text-oni-heat hover:border-oni-heat/50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* In-Game Analyzed Parameter Inputs (shown when detailed mode or toggled open) */}
                {(showMachineDetails || expandedParamsById[inst.instanceId]) && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                  <div>
                    <label className="block text-xs text-oni-text-muted mb-1">同型数量</label>
                    <NumericInput
                      min={1}
                      max={20}
                      defaultValue={1}
                      value={inst.count}
                      onChange={(val) => handleUpdate(inst.instanceId, { count: val })}
                      ariaLabel="同型数量"
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-mod"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-oni-text-muted mb-1">喷发速率 (g/s)</label>
                    <NumericInput
                      min={1}
                      max={2400000}
                      step={10}
                      allowDecimal
                      defaultValue={spec.defaultEruptionRateGs}
                      value={inst.eruptionRateGs}
                      onChange={(val) => handleUpdate(inst.instanceId, { eruptionRateGs: val })}
                      ariaLabel="喷发速率"
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-mod"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-oni-text-muted mb-1">喷发持续 (秒)</label>
                    <NumericInput
                      min={1}
                      max={10000}
                      allowDecimal
                      defaultValue={spec.defaultEruptionDurationSec}
                      value={inst.eruptionDurationSec}
                      onChange={(val) =>
                        handleUpdate(inst.instanceId, { eruptionDurationSec: val })
                      }
                      ariaLabel="喷发持续秒数"
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-mod"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-oni-text-muted mb-1">喷发周期 (秒)</label>
                    <NumericInput
                      min={1}
                      max={40000}
                      allowDecimal
                      defaultValue={spec.defaultEruptionPeriodSec}
                      value={inst.eruptionPeriodSec}
                      onChange={(val) =>
                        handleUpdate(inst.instanceId, { eruptionPeriodSec: val })
                      }
                      ariaLabel="喷发周期秒数"
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-mod"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-oni-text-muted mb-1">活跃期 (周期)</label>
                    <NumericInput
                      min={1}
                      max={1000}
                      allowDecimal
                      defaultValue={spec.defaultActiveCycles}
                      value={inst.activeCycles}
                      onChange={(val) => handleUpdate(inst.instanceId, { activeCycles: val })}
                      ariaLabel="活跃期周期"
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-mod"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-oni-text-muted mb-1">总周期 (含休眠)</label>
                    <NumericInput
                      min={1}
                      max={1000}
                      allowDecimal
                      defaultValue={spec.defaultTotalPeriodCycles}
                      value={inst.totalPeriodCycles}
                      onChange={(val) =>
                        handleUpdate(inst.instanceId, { totalPeriodCycles: val })
                      }
                      ariaLabel="总周期"
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-mod"
                    />
                  </div>
                </div>
                )}

                {/* Geotuner Amplification Bar (0..5 Tuners) */}
                <div className="rounded-md border border-oni-border bg-oni-surface-alt px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-oni-power whitespace-nowrap">
                      地质调谐仪 (Geotuner)
                    </span>
                    <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg-deep p-0.5 font-mono">
                      {[0, 1, 2, 3, 4, 5].map((n) => {
                        const active = (inst.geotunerCount || 0) === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleUpdate(inst.instanceId, { geotunerCount: n })}
                            className={`h-7 px-2 rounded text-xs transition-colors ${
                              active
                                ? 'bg-oni-power text-oni-on-accent font-bold'
                                : 'text-oni-text-muted hover:text-oni-text-strong'
                            }`}
                          >
                            {n === 0 ? '关闭' : `${n}台`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="font-mono text-xs tabular-nums text-oni-text-body">
                    {metrics.geotunerCount > 0 ? (
                      <span>
                        产能 <strong className="text-oni-bio">×{metrics.boostMultiplier.toFixed(1)}</strong> ·{' '}
                        温度 <strong className="text-oni-heat">{metrics.tunedTempC}°C</strong> · 耗{' '}
                        <strong className="text-oni-oxygen">
                          {MATERIAL_MAP[metrics.geotunerMaterialId]?.name || metrics.geotunerMaterialId}{' '}
                          {formatRate(metrics.geotunerConsumedKgPerCycle, metrics.geotunerMaterialId, timeUnit)}
                        </strong>{' '}
                        · -{metrics.geotunerPowerW}W
                      </span>
                    ) : (
                      <span className="text-oni-text-subtle">
                        每台 +20% 产出并升温（最多 5 台翻倍 200%，如 5 调谐盐水泉 195°C 直接自沸腾发电）
                      </span>
                    )}
                  </div>
                </div>

                {/* Geotuned Phase-Change Output Banner (e.g. 5-tuner Salt Water Geyser -> Steam + Salt) */}
                {metrics.phaseChanged && metrics.effectiveOutputs.length > 0 && (
                  <div className="rounded-md border border-oni-heat/50 bg-oni-heat/10 px-3 py-2 space-y-1 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-oni-heat">
                        调谐后已发生相变直出（{metrics.tunedTempC}°C）
                      </span>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-oni-bio">
                        {metrics.effectiveOutputs.map((eff) => (
                          <span key={eff.materialId}>
                            {MATERIAL_MAP[eff.materialId]?.name || eff.materialId}{' '}
                            +{formatRate(eff.amountPerCycle, eff.materialId, timeUnit)}
                          </span>
                        ))}
                      </div>
                    </div>
                    {metrics.phaseChangeNote && (
                      <div className="text-xs text-oni-text-body leading-relaxed">
                        {metrics.phaseChangeNote}
                      </div>
                    )}
                  </div>
                )}

                {/* Two-Stage Drill Switcher for Thermal Gas Fissure (Stage 1 Natural Gas + Stage 2 Marine Drill Sulfur) */}
                {spec.twoStageDrill && (
                  <div className="rounded-md border border-oni-bio/35 bg-oni-surface-alt px-3 py-2.5 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-oni-bio">
                        两段式产出模式（喷发天然气 + {spec.twoStageDrill.drillBuildingName}破除硫堵塞）
                      </span>
                      <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg-deep p-0.5 text-xs">
                        {(
                          [
                            ['dual_cycle', '两段完整循环'],
                            ['gas_only', '仅第1段：天然气'],
                            ['drill_sulfur_only', '仅第2段：钻破产硫'],
                          ] as Array<[FissureStageMode, string]>
                        ).map(([modeId, modeLabel]) => {
                          const active = (metrics.fissureStageMode || 'dual_cycle') === modeId;
                          return (
                            <button
                              key={modeId}
                              type="button"
                              onClick={() =>
                                handleUpdate(inst.instanceId, { fissureStageMode: modeId })
                              }
                              className={`h-7 px-2 rounded transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-oni-bio text-oni-on-accent font-bold'
                                  : 'text-oni-text-muted hover:text-oni-text-strong'
                              }`}
                            >
                              {modeLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md border border-oni-border bg-oni-bg px-2.5 py-2 space-y-1">
                        <div className="text-oni-text-body font-medium">
                          {spec.twoStageDrill.stage1Label}
                        </div>
                        <div className="font-mono tabular-nums text-oni-bio">
                          {metrics.overallKgPerCycle > 0
                            ? `+${formatRate(metrics.overallKgPerCycle, spec.outputMaterialId, timeUnit)} (${metrics.overallAvgGs.toFixed(1)} g/s)`
                            : '当前模式未计入喷发段'}
                        </div>
                      </div>

                      <div className="rounded-md border border-oni-border bg-oni-bg px-2.5 py-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-oni-power font-medium">
                            {spec.twoStageDrill.stage2Label}
                          </span>
                          {metrics.drillPeakPowerW > 0 && (
                            <span className="font-mono text-xs text-oni-text-muted">
                              钻机均 -{metrics.drillAvgPowerW}W / 峰 {metrics.drillPeakPowerW}W
                            </span>
                          )}
                        </div>
                        {metrics.fissureStageMode === 'gas_only' ? (
                          <div className="text-oni-text-muted">
                            未计入钻机段（实际喷发满后会因硫堵塞停喷，需建{spec.twoStageDrill.drillBuildingName}破除）
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                            <label className="inline-flex items-center gap-1 text-oni-power">
                              <span>产{MATERIAL_MAP[spec.twoStageDrill.drillOutputMaterialId]?.name}</span>
                              <NumericInput
                                min={0}
                                step={10}
                                allowDecimal
                                defaultValue={spec.twoStageDrill.defaultDrillOutputKgPerCycle}
                                value={
                                  inst.drillOutputKgPerCycle ??
                                  spec.twoStageDrill.defaultDrillOutputKgPerCycle
                                }
                                onChange={(val) =>
                                  handleUpdate(inst.instanceId, {
                                    drillOutputKgPerCycle: val,
                                  })
                                }
                                ariaLabel="钻破产出kg每周期"
                                className="w-16 h-7 rounded-md border border-oni-border bg-oni-bg-deep px-1.5 text-oni-text-strong"
                              />
                              <span className="text-oni-text-subtle">kg/周期/座</span>
                            </label>
                            <label className="inline-flex items-center gap-1 text-oni-warm">
                              <span>耗{MATERIAL_MAP[spec.twoStageDrill.drillInputMaterialId]?.name}</span>
                              <NumericInput
                                min={0}
                                step={1}
                                allowDecimal
                                defaultValue={spec.twoStageDrill.defaultDrillInputKgPerCycle}
                                value={
                                  inst.drillInputKgPerCycle ??
                                  spec.twoStageDrill.defaultDrillInputKgPerCycle
                                }
                                onChange={(val) =>
                                  handleUpdate(inst.instanceId, {
                                    drillInputKgPerCycle: val,
                                  })
                                }
                                ariaLabel="钻破耗料kg每周期"
                                className="w-14 h-7 rounded-md border border-oni-border bg-oni-bg-deep px-1.5 text-oni-text-strong"
                              />
                              <span className="text-oni-text-subtle">kg/周期</span>
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Calculated Output Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-md border border-oni-border bg-oni-bg p-3 font-mono tabular-nums">
                  <div>
                    <div className="text-xs font-sans text-oni-text-subtle">
                      {spec.twoStageDrill ? '第1段 · 气体均值' : '全周期真实均值'}
                    </div>
                    <div className="text-sm font-bold text-oni-bio mt-0.5">
                      {metrics.overallKgPerCycle > 0
                        ? formatRate(metrics.overallKgPerCycle, spec.outputMaterialId, timeUnit)
                        : '0 (仅第2段)'}
                    </div>
                    <div className="text-xs text-oni-text-subtle">
                      {metrics.overallKgPerCycle > 0
                        ? timeUnit === 'kg_per_cycle'
                          ? `${metrics.overallAvgGs.toFixed(1)} g/s`
                          : `${metrics.overallKgPerCycle.toFixed(1)} kg/周期`
                        : `产出：${mat?.name || spec.outputMaterialId}`}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-sans text-oni-text-subtle">
                      {spec.twoStageDrill ? '第2段 · 钻破产硫' : '活跃期均值'}
                    </div>
                    {spec.twoStageDrill ? (
                      <>
                        <div className="text-sm font-semibold text-oni-power mt-0.5">
                          {metrics.secondaryOutputKgPerCycle > 0 && metrics.secondaryOutputMaterialId
                            ? `+${formatRate(metrics.secondaryOutputKgPerCycle, metrics.secondaryOutputMaterialId, timeUnit)}`
                            : '未启用钻机'}
                        </div>
                        <div className="text-xs text-oni-text-subtle">
                          {metrics.drillInputKgPerCycle > 0 && metrics.drillInputMaterialId
                            ? `耗${MATERIAL_MAP[metrics.drillInputMaterialId]?.name} ${metrics.drillInputKgPerCycle.toFixed(1)} kg`
                            : '需海洋钻机清理堵塞'}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-sm font-semibold text-oni-oxygen mt-0.5">
                          {metrics.activeAvgGs.toFixed(1)} g/s
                        </div>
                        <div className="text-xs text-oni-text-subtle">
                          产出：{mat?.name || spec.outputMaterialId}
                        </div>
                      </>
                    )}
                  </div>

                  <div>
                    <div className="text-xs font-sans text-oni-text-subtle">
                      休眠缓冲 ({metrics.dormantCycles.toFixed(0)} 周期)
                    </div>
                    <div className="text-sm font-semibold text-oni-text-strong mt-0.5">
                      {formatMassShort(metrics.dormancyBufferKg)}
                    </div>
                    <div className="text-xs text-oni-text-muted">
                      约 {metrics.reservoirsNeeded} 座 {metrics.reservoirTypeLabel}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-sans text-oni-text-subtle">
                      热量 / 降温至 {coolingTargetTempC}°C
                    </div>
                    {(() => {
                      const singleCool = computeGeyserCoolingLoad(metrics, coolingTargetTempC);
                      if (singleCool.totalHeatKdtu > 0.5) {
                        return (
                          <>
                            <div className="text-sm font-semibold text-oni-heat mt-0.5">
                              {singleCool.totalHeatKdtu.toFixed(1)} kDTU/s
                            </div>
                            <div className="text-xs text-oni-text-subtle">
                              建议 {singleCool.recommendedTurbines} 台蒸汽机
                              {metrics.estimatedTurbineW > 5
                                ? ` · 潜能 +${Math.round(metrics.estimatedTurbineW)}W`
                                : ''}
                            </div>
                          </>
                        );
                      }
                      return (
                        <>
                          <div className="text-sm font-semibold text-oni-power mt-0.5">
                            {metrics.estimatedTurbineW > 5
                              ? `+${Math.round(metrics.estimatedTurbineW)} W`
                              : '低温冷源'}
                          </div>
                          <div className="text-xs text-oni-text-subtle">
                            {metrics.extractableHeatKdtu > 0
                              ? `${metrics.extractableHeatKdtu.toFixed(1)} kDTU/s`
                              : `${metrics.tunedTempC}°C 无需删热`}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Downstream Engineering Advice + Jump to Module Designer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <div className="flex items-start gap-1.5 text-oni-text-body min-w-0 flex-1">
                    <Wind className="w-3.5 h-3.5 text-oni-oxygen shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      {spec.twoStageDrill
                        ? [
                            metrics.overallKgPerCycle > 0
                              ? `第1段：${getDownstreamReference(spec.outputMaterialId, metrics.overallKgPerCycle)}`
                              : null,
                            metrics.secondaryOutputKgPerCycle > 0 && metrics.secondaryOutputMaterialId
                              ? `第2段钻破硫：可供 ${(metrics.secondaryOutputKgPerCycle / 20).toFixed(1)} 株粘胶棕榈/管虫 或 ${(metrics.secondaryOutputKgPerCycle / 50).toFixed(1)} 只甜素甲虫`
                              : null,
                          ]
                            .filter(Boolean)
                            .join('；')
                        : metrics.phaseChanged && metrics.phaseChangeNote
                          ? `${metrics.phaseChangeNote}；${getDownstreamReference(metrics.effectiveOutputs[0]?.materialId || spec.outputMaterialId, metrics.effectiveOutputs[0]?.amountPerCycle || metrics.overallKgPerCycle)}`
                          : getDownstreamReference(spec.outputMaterialId, metrics.overallKgPerCycle)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDesignModuleFromGeyser(spec.id, inst.count)}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span>用此泉设计下游模块</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
