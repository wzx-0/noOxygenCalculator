import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  Droplets,
  Flame,
  Gauge,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Zap,
} from 'lucide-react';
import { DlcId, TimeUnit } from '../types/oni';
import {
  computeNuclearPlan,
  COOLANT_META,
  MELTDOWN_TEMP_C,
  NUCLEAR_PRESETS,
  NuclearCalcInput,
  NuclearCoolantType,
  NuclearReactorType,
  NuclearStabilityLevel,
  REACTOR_OVERPRESSURE_KG,
  REACTOR_SPEC_META,
  solveNuclearInputForTargetPower,
  UraniumSupplyRoute,
  WASTE_BOILING_TEMP_C,
} from '../utils/nuclearCalc';
import { EntityIcon } from './EntityIcon';
import { NumericInput } from './NumericInput';

interface NuclearPowerModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
}

const TARGET_POWER_PRESETS_W = [
  { label: '9 kW', watts: 9000 },
  { label: '15 kW', watts: 15000 },
  { label: '22 kW', watts: 22000 },
  { label: '30 kW', watts: 30000 },
];

const WATER_QUICK_STEPS = [1050, 1500, 2500, 4000, 5000];
const COOLANT_ORDER: NuclearCoolantType[] = ['polluted_water', 'nuclear_waste', 'super_coolant'];

function getStabilityMeta(level: NuclearStabilityLevel) {
  switch (level) {
    case 'meltdown':
      return {
        border: 'border-oni-heat/70 bg-oni-heat/12',
        text: 'text-oni-heat',
        Icon: ShieldAlert,
      };
    case 'high_risk':
      return {
        border: 'border-oni-heat/50 bg-oni-heat/8',
        text: 'text-oni-heat',
        Icon: AlertTriangle,
      };
    case 'clrr_optimal':
      return {
        border: 'border-oni-power/50 bg-oni-power/10',
        text: 'text-oni-power',
        Icon: Flame,
      };
    case 'caution':
      return {
        border: 'border-oni-oxygen/45 bg-oni-oxygen/8',
        text: 'text-oni-oxygen',
        Icon: Gauge,
      };
    default:
      return {
        border: 'border-oni-bio/45 bg-oni-bio/8',
        text: 'text-oni-bio',
        Icon: ShieldCheck,
      };
  }
}

export const NuclearPowerModule: React.FC<NuclearPowerModuleProps> = ({
  enabledDlcs,
  timeUnit,
}) => {
  const hasIR = enabledDlcs.includes('industrial_rev');

  const [input, setInput] = useState<NuclearCalcInput>({
    reactorType: 'research_reactor',
    reactorCount: 1,
    waterFlowPerReactorGs: 4000,
    waterInletTempC: 95,
    steamRoomTempC: 200,
    turbineType: 'steam_turbine',
    useAquatunerCooling: true,
    coolantType: 'nuclear_waste',
  });

  const [selectedRouteId, setSelectedRouteId] = useState<UraniumSupplyRoute['id']>(
    hasIR ? 'ir_hybrid_loop' : 'beeta',
  );
  const [isDraggingChart, setIsDraggingChart] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const plan = useMemo(() => computeNuclearPlan(input, enabledDlcs), [input, enabledDlcs]);
  const { perReactor, total, uraniumRoutes, curvePoints } = plan;
  const activeTurbine = total.selectedTurbine;
  const stabMeta = getStabilityMeta(perReactor.stability);
  const StabIcon = stabMeta.Icon;

  const availableRoutes = useMemo(
    () => uraniumRoutes.filter((r) => r.availableWithDlcs),
    [uraniumRoutes],
  );
  const activeRoute =
    availableRoutes.find((r) => r.id === selectedRouteId) ||
    availableRoutes[0] ||
    uraniumRoutes[0];

  const minWaterGs = 800;
  const maxWaterGs = 5000;

  const formatFlow = (gs: number, kgPerCycle: number) =>
    timeUnit === 'g_per_sec' ? `${gs.toFixed(0)} g/s` : `${kgPerCycle.toFixed(1)} kg/周`;

  const handleReactorTypeChange = (nextType: NuclearReactorType) => {
    setInput((prev) => ({
      ...prev,
      reactorType: nextType,
    }));
  };

  const handleTargetNetPowerChange = (targetW: number) => {
    if (!Number.isFinite(targetW) || targetW <= 0) return;
    setInput((prev) => solveNuclearInputForTargetPower(targetW, prev, enabledDlcs));
  };

  const applyPreset = (preset: (typeof NUCLEAR_PRESETS)[number]) => {
    setInput((prev) => ({
      ...prev,
      reactorType: preset.reactorType,
      reactorCount: preset.reactorCount,
      waterFlowPerReactorGs: preset.waterFlowPerReactorGs,
      waterInletTempC: preset.waterInletTempC,
      steamRoomTempC: preset.steamRoomTempC,
      useAquatunerCooling: preset.useAquatunerCooling ?? prev.useAquatunerCooling,
      coolantType: preset.coolantType ?? prev.coolantType,
      turbineType: preset.turbineType || prev.turbineType,
    }));
  };

  // Interactive SVG chart geometry
  const svgW = 680;
  const svgH = 210;
  const padL = 48;
  const padR = 50;
  const padT = 22;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxHeatPlot = Math.max(
    24000,
    Math.ceil(Math.max(...curvePoints.map((p) => p.thermalOutputKdtu)) / 4000) * 4000,
  );
  const maxTempPlot = 3000;

  const mapX = (wGs: number) =>
    padL + ((wGs - minWaterGs) / Math.max(1, maxWaterGs - minWaterGs)) * plotW;
  const mapYHeat = (kdtu: number) =>
    padT + plotH - (Math.min(maxHeatPlot, Math.max(0, kdtu)) / maxHeatPlot) * plotH;
  const mapYTemp = (tempC: number) =>
    padT + plotH - (Math.min(maxTempPlot, Math.max(0, tempC)) / maxTempPlot) * plotH;

  const updateWaterFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * svgW;
    const ratio = Math.max(0, Math.min(1, (svgX - padL) / plotW));
    const nextWater = Math.round((minWaterGs + ratio * (maxWaterGs - minWaterGs)) / 10) * 10;
    setInput((prev) =>
      prev.waterFlowPerReactorGs === nextWater
        ? prev
        : { ...prev, waterFlowPerReactorGs: nextWater },
    );
  };

  const handleChartPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingChart(true);
    updateWaterFromClientX(e.clientX);
  };

  const handleChartPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDraggingChart) return;
    updateWaterFromClientX(e.clientX);
  };

  const handleChartPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDraggingChart) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDraggingChart(false);
  };

  const heatPath = curvePoints
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapX(p.waterFlowGs).toFixed(1)} ${mapYHeat(p.thermalOutputKdtu).toFixed(1)}`,
    )
    .join(' ');
  const tempPath = curvePoints
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapX(p.waterFlowGs).toFixed(1)} ${mapYTemp(p.coreTempC).toFixed(1)}`,
    )
    .join(' ');
  const meltdownY = mapYTemp(MELTDOWN_TEMP_C);
  const currentX = mapX(Math.max(minWaterGs, Math.min(maxWaterGs, perReactor.waterSetGs)));
  const currentHeatY = mapYHeat(perReactor.totalHeatKdtu);
  const currentTempY = mapYTemp(perReactor.coreTempC);

  return (
    <div className="space-y-4">
      {/* Header & Presets */}
      <div className="rounded-md border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Atom className="w-5 h-5 text-oni-rad shrink-0" />
            <h1 className="text-base font-bold text-oni-text-strong">核电模块设计与燃料循环核算</h1>
            <span className="text-[11px] px-2 py-0.5 rounded bg-oni-bg border border-oni-border text-oni-text-muted">
              对齐游戏源码 Reactor.cs · 5,975 kDTU/s
            </span>
          </div>
          <div className="font-mono tabular-nums text-[11px] text-oni-text-subtle">
            熔毁 {MELTDOWN_TEMP_C.toFixed(0)}°C · 超压 {REACTOR_OVERPRESSURE_KG} kg/格 · 废料气化 {WASTE_BOILING_TEMP_C.toFixed(1)}°C
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-oni-text-subtle mr-1">快捷预设：</span>
          {NUCLEAR_PRESETS.filter((p) => p.reactorType !== 'ir_abwr_reactor' || hasIR).map(
            (preset) => {
              const isActive =
                input.reactorType === preset.reactorType &&
                input.reactorCount === preset.reactorCount &&
                Math.abs(input.waterFlowPerReactorGs - preset.waterFlowPerReactorGs) < 25 &&
                Math.abs(input.waterInletTempC - preset.waterInletTempC) < 5;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  title={preset.subtitle}
                  className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors ${
                    isActive
                      ? 'border-oni-oxygen bg-oni-oxygen/14 text-oni-oxygen font-semibold'
                      : 'border-oni-border bg-oni-bg text-oni-text-body hover:border-oni-border-strong'
                  }`}
                >
                  {preset.label}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Main Engineering Dashboard: 5 cols Left (Controls + Aquatuner) | 7 cols Right (KPI + Curve + Fuel) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Column: Controls + Aquatuner Matrix */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-md border border-oni-border bg-oni-surface p-3.5 space-y-3.5">
          {/* Reactor Type */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-oni-text-strong">反应堆型号</label>
            <div className="grid grid-cols-2 gap-2">
              {(['research_reactor', 'ir_abwr_reactor'] as NuclearReactorType[]).map((rType) => {
                const meta = REACTOR_SPEC_META[rType];
                const disabled = rType === 'ir_abwr_reactor' && !hasIR;
                const active = input.reactorType === rType;
                return (
                  <button
                    key={rType}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleReactorTypeChange(rType)}
                    className={`flex items-center gap-2 p-2 rounded border text-left transition-colors ${
                      active
                        ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted hover:border-oni-border-strong'
                    } ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
                  >
                    <EntityIcon category="building" entityId={rType} name={meta.name} size={28} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {rType === 'research_reactor' ? '研究性反应堆' : 'ABWR 沸水堆'}
                      </div>
                      <div className="text-[10px] text-oni-text-subtle truncate">
                        {meta.footprint} · 水箱{meta.coolantCapacityKg}kg
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Net Power Solver */}
          <div className="rounded border border-oni-border bg-oni-bg p-2.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-oni-text-strong flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-oni-power" />
                目标净发电反算
              </span>
              <span className="font-mono text-[11px] text-oni-power tabular-nums">
                当前 {(activeTurbine.netPowerW / 1000).toFixed(2)} kW
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <NumericInput
                value={Math.round(activeTurbine.netPowerW)}
                onChange={handleTargetNetPowerChange}
                min={1000}
                max={600000}
                step={500}
                className="w-24 px-2 py-1 text-xs font-mono rounded border border-oni-border bg-oni-surface text-oni-text-strong"
              />
              <span className="text-[11px] text-oni-text-subtle mr-1">W</span>
              <div className="flex flex-wrap gap-1">
                {TARGET_POWER_PRESETS_W.map((p) => (
                  <button
                    key={p.watts}
                    type="button"
                    onClick={() => handleTargetNetPowerChange(p.watts)}
                    className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-surface text-[11px] font-mono text-oni-text-body hover:border-oni-oxygen"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Core Numeric Inputs */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-oni-text-muted mb-1">反应堆数量</label>
              <NumericInput
                value={input.reactorCount}
                onChange={(v) => setInput((prev) => ({ ...prev, reactorCount: Math.max(1, Math.min(20, Math.round(v))) }))}
                min={1}
                max={20}
                step={1}
                className="w-full px-2 py-1 text-xs font-mono rounded border border-oni-border bg-oni-bg text-oni-text-strong"
              />
            </div>
            <div>
              <label className="block text-[11px] text-oni-text-muted mb-1">进水温度 (°C)</label>
              <NumericInput
                value={input.waterInletTempC}
                onChange={(v) => setInput((prev) => ({ ...prev, waterInletTempC: v }))}
                min={5}
                max={95}
                step={5}
                className="w-full px-2 py-1 text-xs font-mono rounded border border-oni-border bg-oni-bg text-oni-text-strong"
              />
            </div>
            <div>
              <label className="block text-[11px] text-oni-text-muted mb-1">蒸汽室 (°C)</label>
              <NumericInput
                value={input.steamRoomTempC}
                onChange={(v) => setInput((prev) => ({ ...prev, steamRoomTempC: v }))}
                min={125}
                max={300}
                step={5}
                className="w-full px-2 py-1 text-xs font-mono rounded border border-oni-border bg-oni-bg text-oni-text-strong"
              />
            </div>
          </div>

          {/* Water Flow Control */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-oni-text-strong flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-oni-oxygen" />
                单堆供水流速
              </label>
              <div className="flex items-center gap-1">
                <NumericInput
                  value={Math.round(input.waterFlowPerReactorGs)}
                  onChange={(v) => setInput((prev) => ({ ...prev, waterFlowPerReactorGs: v }))}
                  min={minWaterGs}
                  max={maxWaterGs}
                  step={50}
                  className="w-20 px-2 py-0.5 text-xs font-mono text-right rounded border border-oni-border bg-oni-bg text-oni-text-strong"
                />
                <span className="text-[11px] text-oni-text-subtle">g/s</span>
              </div>
            </div>
            <input
              type="range"
              min={minWaterGs}
              max={maxWaterGs}
              step={10}
              value={Math.round(input.waterFlowPerReactorGs)}
              onChange={(e) =>
                setInput((prev) => ({ ...prev, waterFlowPerReactorGs: Number(e.target.value) }))
              }
              className="w-full accent-oni-oxygen cursor-pointer"
            />
            <div className="flex flex-wrap gap-1">
              {WATER_QUICK_STEPS.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setInput((prev) => ({ ...prev, waterFlowPerReactorGs: w }))}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono ${
                    Math.abs(input.waterFlowPerReactorGs - w) < 20
                      ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:border-oni-border-strong'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          {/* Turbine & Aquatuner Cooling */}
          <div className="pt-2 border-t border-oni-border space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setInput((prev) => ({ ...prev, turbineType: 'steam_turbine' }))}
                className={`px-2 py-1.5 rounded border text-xs font-medium ${
                  input.turbineType === 'steam_turbine'
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted'
                }`}
              >
                原版蒸汽机 (850W)
              </button>
              <button
                type="button"
                disabled={!hasIR}
                onClick={() =>
                  setInput((prev) => ({ ...prev, turbineType: 'ir_steam_engine_generator' }))
                }
                className={`px-2 py-1.5 rounded border text-xs font-medium ${
                  input.turbineType === 'ir_steam_engine_generator'
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted'
                } ${!hasIR ? 'opacity-45 cursor-not-allowed' : ''}`}
              >
                小型蒸汽机 (283W)
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs text-oni-text-body cursor-pointer">
                <input
                  type="checkbox"
                  checked={input.useAquatunerCooling}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, useAquatunerCooling: e.target.checked }))
                  }
                  className="accent-oni-oxygen"
                />
                <Snowflake className="w-3.5 h-3.5 text-oni-oxygen" />
                液冷机内置蒸汽室闭环
              </label>
              {input.useAquatunerCooling && (
                <select
                  value={input.coolantType}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      coolantType: e.target.value as NuclearCoolantType,
                    }))
                  }
                  className="px-2 py-1 text-xs rounded border border-oni-border bg-oni-bg text-oni-text-strong"
                >
                  {COOLANT_ORDER.map((cid) => (
                    <option key={cid} value={cid}>
                      {COOLANT_META[cid].shortName} (SHC {COOLANT_META[cid].shc})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          </div>

          {/* Left Bottom: Aquatuner Cooling Matrix */}
          <div className="rounded-md border border-oni-border bg-oni-surface p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h2 className="text-xs font-bold text-oni-text-strong flex items-center gap-1.5">
                <Snowflake className="w-4 h-4 text-oni-oxygen shrink-0" />
                液冷机带载核算（1 台液冷带{activeTurbine.turbineId === 'steam_turbine' ? '原版' : '小型'}蒸汽机）
              </h2>
              <span className="text-[11px] font-mono text-oni-text-subtle">
                单台自热 {activeTurbine.selfHeatPerUnitKdtu.toFixed(1)} kDTU/s
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-oni-border text-left text-[11px] text-oni-text-muted">
                    <th className="py-1.5 pr-2">冷却液</th>
                    <th className="py-1.5 px-2 text-right">单台制冷</th>
                    <th className="py-1.5 px-2 text-right">1带N台</th>
                    <th className="py-1.5 pl-2 text-right">本案需液冷</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-oni-border/60 font-mono tabular-nums">
                  {activeTurbine.aquatunerMatrix.map((row) => {
                    const isSelected = row.id === input.coolantType;
                    return (
                      <tr
                        key={row.id}
                        onClick={() =>
                          setInput((prev) => ({
                            ...prev,
                            useAquatunerCooling: true,
                            coolantType: row.id,
                          }))
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-oni-oxygen/10 text-oni-text-strong font-semibold' : 'hover:bg-oni-bg'
                        }`}
                      >
                        <td className="py-2 pr-2 font-sans">{row.shortName}</td>
                        <td className="py-2 px-2 text-right">{row.coolingKdtuPerUnit.toFixed(0)} kDTU</td>
                        <td className="py-2 px-2 text-right text-oni-oxygen">
                          {row.safeTurbinesPerUnit} 台 ({row.maxTurbinesPerUnit.toFixed(1)})
                        </td>
                        <td className="py-2 pl-2 text-right">
                          {row.unitsNeededCeil} 台 ({row.unitsNeededExact.toFixed(2)})
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-2 border-t border-oni-border grid grid-cols-2 gap-2 text-xs">
              <div className="rounded border border-oni-border bg-oni-bg p-2">
                <div className="text-[11px] text-oni-text-muted">反应堆总废料产出</div>
                <div className="font-mono font-semibold text-oni-rad mt-0.5">
                  {total.nuclearWasteKgPerCycle.toLocaleString('en-US')} kg/周期
                </div>
              </div>
              <div className="rounded border border-oni-border bg-oni-bg p-2">
                <div className="text-[11px] text-oni-text-muted">95°C 闭环净补水</div>
                <div className="font-mono font-semibold text-oni-bio mt-0.5">
                  0 g/s（100% 蒸汽回水）
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: KPI Strip + Status + Draggable Curve + Fuel Supply */}
        <div className="xl:col-span-7 space-y-4">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">系统净发电（扣液冷）</div>
              <div className="mt-1 font-mono tabular-nums text-xl font-bold text-oni-power">
                {(activeTurbine.netPowerW / 1000).toFixed(2)}{' '}
                <span className="text-xs font-normal text-oni-text-subtle">kW</span>
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                毛发 {(activeTurbine.grossPowerW / 1000).toFixed(2)} kW · 液冷 -
                {(activeTurbine.aquatunerAvgPowerW / 1000).toFixed(2)} kW
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">
                推荐{activeTurbine.turbineId === 'steam_turbine' ? '原版蒸汽机' : '小型蒸汽机'}
              </div>
              <div className="mt-1 font-mono tabular-nums text-xl font-bold text-oni-bio">
                {activeTurbine.recommendedCount}{' '}
                <span className="text-xs font-normal text-oni-text-subtle">
                  台 (裸堆 {activeTurbine.pureCountByHeat.toFixed(1)})
                </span>
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                {input.useAquatunerCooling
                  ? `液冷 ${activeTurbine.aquatunerCount} 台 (1带${activeTurbine.safeTurbinesPerAquatuner}台)`
                  : '未含液冷热回灌'}
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">堆芯温度 / 总发热</div>
              <div className={`mt-1 font-mono tabular-nums text-xl font-bold ${stabMeta.text}`}>
                {Math.round(perReactor.coreTempC)}°C
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                总热 {(total.totalHeatKdtu / 1000).toFixed(2)} MDTU/s · 裕度{' '}
                {Math.round(perReactor.meltdownMarginC)}°C
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">实际进水 / 断水缓冲</div>
              <div className="mt-1 font-mono tabular-nums text-xl font-bold text-oni-oxygen">
                {formatFlow(total.waterInGs, total.waterInKgPerCycle)}
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                缓冲 {perReactor.coolantBufferSeconds.toFixed(1)}s · 排气 {perReactor.ventCellCount}格 · {perReactor.emissionRads} rads
              </div>
            </div>
          </div>

          {/* Stability Banner */}
          <div className={`rounded-md border px-3 py-2 flex items-start gap-2 ${stabMeta.border}`}>
            <StabIcon className={`w-4 h-4 mt-0.5 shrink-0 ${stabMeta.text}`} />
            <div className="text-xs space-y-0.5">
              <div className={`font-semibold ${stabMeta.text}`}>
                {perReactor.stabilityLabel}
                {activeTurbine.wastedHeatPercent > 0.5 && (
                  <span className="ml-2 text-oni-heat font-normal">
                    · 蒸汽室超 200°C，约 {activeTurbine.wastedHeatPercent.toFixed(1)}% 热量不增发
                  </span>
                )}
              </div>
              <p className="text-oni-text-body leading-relaxed">{perReactor.stabilityAdvice}</p>
            </div>
          </div>

          {/* Draggable Dual-Axis Curve (Pointer Capture - Never Loses Focus) */}
          <div className="rounded-md border border-oni-border bg-oni-surface p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-oni-text-strong">
                供水流速 vs 发热量 &amp; 堆芯温度（在图表任意位置点击或按住拖动调节进水量）
              </div>
              <div className="flex items-center gap-3 text-[11px] text-oni-text-muted">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-3 h-0.5 bg-oni-oxygen" />
                  发热量 (MDTU/s)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-3 h-0.5 bg-oni-heat" />
                  堆芯温度 (°C)
                </span>
              </div>
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${svgW} ${svgH}`}
              onPointerDown={handleChartPointerDown}
              onPointerMove={handleChartPointerMove}
              onPointerUp={handleChartPointerUp}
              onPointerCancel={handleChartPointerUp}
              className={`w-full max-h-[250px] h-auto select-none touch-none ${
                isDraggingChart ? 'cursor-grabbing' : 'cursor-crosshair'
              }`}
              role="slider"
              aria-label="拖拽调节单堆供水流速"
              aria-valuemin={minWaterGs}
              aria-valuemax={maxWaterGs}
              aria-valuenow={Math.round(perReactor.waterSetGs)}
            >
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="var(--oni-border)"
                      strokeDasharray="2 3"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--oni-oxygen)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {((maxHeatPlot * t) / 1000).toFixed(0)}M
                    </text>
                    <text
                      x={svgW - padR + 6}
                      y={y + 3}
                      textAnchor="start"
                      fill="var(--oni-heat)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {Math.round(maxTempPlot * t)}°
                    </text>
                  </g>
                );
              })}

              {/* X-axis labels */}
              {[1000, 2000, 3000, 4000, 5000].map((w) => (
                <text
                  key={w}
                  x={mapX(w)}
                  y={svgH - 8}
                  textAnchor="middle"
                  fill="var(--oni-text-subtle)"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {w} g/s
                </text>
              ))}

              {/* Meltdown threshold */}
              <line
                x1={padL}
                y1={meltdownY}
                x2={svgW - padR}
                y2={meltdownY}
                stroke="var(--oni-heat)"
                strokeDasharray="5 3"
                strokeWidth={1.2}
              />
              <text x={padL + 4} y={meltdownY - 4} fill="var(--oni-heat)" fontSize="10" fontWeight="600">
                熔毁 2,727°C
              </text>

              {/* Full-water self-balance vertical line */}
              {perReactor.fullWaterFlowGs < maxWaterGs && (
                <>
                  <line
                    x1={mapX(perReactor.fullWaterFlowGs)}
                    y1={padT}
                    x2={mapX(perReactor.fullWaterFlowGs)}
                    y2={padT + plotH}
                    stroke="var(--oni-bio)"
                    strokeDasharray="2 3"
                  />
                  <text
                    x={mapX(perReactor.fullWaterFlowGs) - 4}
                    y={padT + plotH - 6}
                    textAnchor="end"
                    fill="var(--oni-bio)"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    满水 {Math.round(perReactor.fullWaterFlowGs)}g/s
                  </text>
                </>
              )}

              {/* Curves */}
              <path d={heatPath} fill="none" stroke="var(--oni-oxygen)" strokeWidth={2.2} />
              <path
                d={tempPath}
                fill="none"
                stroke="var(--oni-heat)"
                strokeWidth={1.8}
                strokeDasharray="4 2"
              />

              {/* Active vertical cursor */}
              <line
                x1={currentX}
                y1={padT}
                x2={currentX}
                y2={padT + plotH}
                stroke="var(--oni-power)"
                strokeWidth={1.5}
              />
              <circle
                cx={currentX}
                cy={currentHeatY}
                r={5}
                fill="var(--oni-oxygen)"
                stroke="var(--oni-surface)"
                strokeWidth={1.5}
              />
              <circle
                cx={currentX}
                cy={currentTempY}
                r={4.5}
                fill="var(--oni-heat)"
                stroke="var(--oni-surface)"
                strokeWidth={1.5}
              />
              <rect
                x={Math.min(svgW - padR - 92, Math.max(padL + 4, currentX - 44))}
                y={padT + 2}
                width={88}
                height={18}
                rx={3}
                fill="var(--oni-surface)"
                stroke="var(--oni-power)"
                strokeWidth={1}
              />
              <text
                x={Math.min(svgW - padR - 48, Math.max(padL + 48, currentX))}
                y={padT + 14}
                textAnchor="middle"
                fill="var(--oni-power)"
                fontSize="10"
                fontFamily="monospace"
                fontWeight="600"
              >
                {Math.round(perReactor.waterSetGs)} g/s
              </text>
            </svg>
          </div>

          {/* Right Bottom: Uranium Fuel Supply Selector & Machine Efficiency */}
          <div className="rounded-md border border-oni-border bg-oni-surface p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-oni-text-strong flex items-center gap-1.5">
              <RefreshCw className="w-4 h-4 text-oni-rad" />
              浓缩铀燃料供给方案（总需求：{total.enrichedUraniumKgPerCycle.toFixed(1)} kg/周期）
            </h2>
            <select
              value={activeRoute.id}
              onChange={(e) =>
                setSelectedRouteId(e.target.value as UraniumSupplyRoute['id'])
              }
              className="px-2.5 py-1.5 text-xs font-medium rounded border border-oni-border-strong bg-oni-bg text-oni-text-strong max-w-full"
            >
              {availableRoutes.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.name}
                </option>
              ))}
            </select>
          </div>

          {/* Route Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded border border-oni-border bg-oni-bg p-2">
              <div className="text-[11px] text-oni-text-muted">铀矿净消耗</div>
              <div className="font-mono font-bold text-oni-text-strong mt-0.5">
                {activeRoute.uraniumOreKgPerCycle.toFixed(2)} kg/周
              </div>
            </div>
            <div className="rounded border border-oni-border bg-oni-bg p-2">
              <div className="text-[11px] text-oni-text-muted">黄饼总吞吐</div>
              <div className="font-mono font-bold text-oni-oxygen mt-0.5">
                {activeRoute.yellowcakeKgPerCycle > 0
                  ? `${activeRoute.yellowcakeKgPerCycle.toFixed(2)} kg/周`
                  : '—'}
              </div>
            </div>
            <div className="rounded border border-oni-border bg-oni-bg p-2">
              <div className="text-[11px] text-oni-text-muted">贫铀内部循环</div>
              <div className="font-mono font-bold text-oni-bio mt-0.5">
                {activeRoute.recycledDepletedKgPerCycle > 0
                  ? `${activeRoute.recycledDepletedKgPerCycle.toFixed(2)} kg/周`
                  : '未循环'}
              </div>
            </div>
            <div className="rounded border border-oni-border bg-oni-bg p-2">
              <div className="text-[11px] text-oni-text-muted">平均 / 峰值功耗</div>
              <div className="font-mono font-bold text-oni-power mt-0.5">
                {Math.round(activeRoute.avgPowerW)} / {Math.round(activeRoute.peakPowerW)} W
              </div>
            </div>
          </div>

          {/* Machine Efficiency / Duty Cycle Breakdown */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-oni-text-muted">
              机器配置与工作效率（稼动率）
            </div>
            {activeRoute.machines.map((m) => (
              <div
                key={m.name}
                className="rounded border border-oni-border bg-oni-bg p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <EntityIcon
                      category={m.iconCategory}
                      entityId={m.buildingId}
                      name={m.name}
                      size={24}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-oni-text-strong truncate">
                        {m.name}
                      </div>
                      <div className="text-[11px] text-oni-text-subtle truncate">
                        {m.recipeNote}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-bold text-oni-oxygen">
                      建 {m.count} 台 · 效率 {m.dutyCyclePercent.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-oni-text-subtle">
                      实需 {m.exactUnits.toFixed(3)} 台 · 均耗 {Math.round(m.avgPowerW)} W
                    </div>
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-oni-surface overflow-hidden">
                  <div
                    className="h-full bg-oni-oxygen rounded-full transition-all"
                    style={{ width: `${Math.max(2, Math.min(100, m.dutyCyclePercent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Material Loop Steps */}
          <div className="rounded border border-oni-border bg-oni-bg p-2.5 space-y-1">
            <div className="text-[11px] font-semibold text-oni-text-muted">物料流向与闭环说明</div>
            {activeRoute.flowSteps.map((step, idx) => (
              <div key={idx} className="text-xs text-oni-text-body font-mono leading-relaxed">
                {step}
              </div>
            ))}
            <p className="text-[11px] text-oni-text-subtle pt-1 border-t border-oni-border/60">
              {activeRoute.highlights}
            </p>
          </div>

          {/* Extra Inputs & Byproducts */}
          {(activeRoute.extraInputs.length > 0 || activeRoute.byproducts.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded border border-oni-border bg-oni-bg p-2 space-y-1">
                <div className="text-[11px] font-semibold text-oni-text-muted">其他投入</div>
                {activeRoute.extraInputs.length === 0 ? (
                  <div className="text-oni-text-subtle">无</div>
                ) : (
                  activeRoute.extraInputs.map((item) => (
                    <div key={item.name} className="flex justify-between gap-2">
                      <span className="text-oni-text-muted">{item.name}</span>
                      <span className="font-mono text-oni-text-strong">{item.amountText}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="rounded border border-oni-border bg-oni-bg p-2 space-y-1">
                <div className="text-[11px] font-semibold text-oni-text-muted">副产物 / 结余</div>
                {activeRoute.byproducts.map((item) => (
                  <div key={item.name} className="flex justify-between gap-2">
                    <span className="text-oni-text-muted">{item.name}</span>
                    <span className="font-mono text-oni-bio">{item.amountText}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
