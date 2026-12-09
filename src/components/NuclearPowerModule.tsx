import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  CheckCircle2,
  Droplets,
  Flame,
  Gauge,
  Info,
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
  NuclearTurbineType,
  REACTOR_OVERPRESSURE_KG,
  solveNuclearInputForTargetPower,
  WASTE_BOILING_TEMP_C,
} from '../utils/nuclearCalc';
import { EntityIcon } from './EntityIcon';
import { NumericInput } from './NumericInput';

interface NuclearPowerModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
}

const TARGET_POWER_PRESETS_W = [
  { label: '8 kW', watts: 8000 },
  { label: '15 kW', watts: 15000 },
  { label: '22 kW', watts: 22000 },
  { label: '30 kW', watts: 30000 },
];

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
    waterInletTempC: 30,
    steamRoomTempC: 200,
    turbineType: 'steam_turbine',
    useAquatunerCooling: true,
    coolantType: 'polluted_water',
  });

  const plan = useMemo(() => computeNuclearPlan(input, enabledDlcs), [input, enabledDlcs]);
  const { perReactor, total, uraniumRoutes, curvePoints, wikiCalibrationRows } = plan;
  const activeTurbine = total.selectedTurbine;
  const stabMeta = getStabilityMeta(perReactor.stability);
  const StabIcon = stabMeta.Icon;

  const minWaterGs = input.reactorType === 'ir_abwr_reactor' ? 1200 : 800;
  const maxWaterGs = input.reactorType === 'ir_abwr_reactor' ? 6000 : 5000;

  const formatFlow = (gs: number, kgPerCycle: number) =>
    timeUnit === 'g_per_sec'
      ? `${gs.toFixed(0)} g/s`
      : `${kgPerCycle.toFixed(1)} kg/周期`;

  const handleReactorTypeChange = (nextType: NuclearReactorType) => {
    setInput((prev) => ({
      ...prev,
      reactorType: nextType,
      waterFlowPerReactorGs: nextType === 'ir_abwr_reactor' ? 6000 : 4000,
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
  const svgW = 580;
  const svgH = 225;
  const padL = 52;
  const padR = 54;
  const padT = 18;
  const padB = 34;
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
      {/* Header & Quick Presets */}
      <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-oni-border pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Atom className="w-5 h-5 text-oni-rad shrink-0" />
              <h1 className="text-base font-bold text-oni-text-strong">
                核电模块设计与液冷机带载核算
              </h1>
            </div>
            <p className="text-xs text-oni-text-muted mt-1">
              依据缺氧官方 Wiki 研究性反应堆机制校准（10 kg/周浓缩铀 → 1,000 kg/周液态核废料，闭环净补水 0 g/s），支持限流水 CLRR、蒸汽机液冷配比（1 台液冷负责几台蒸汽机）及浓缩铀 4 路线核算。
            </p>
          </div>
          <div className="text-right font-mono tabular-nums text-xs text-oni-text-subtle shrink-0 space-y-0.5">
            <div>熔毁红线：{MELTDOWN_TEMP_C.toFixed(0)}°C · 超压红线：{REACTOR_OVERPRESSURE_KG} kg/格</div>
            <div>核废料气化点：{WASTE_BOILING_TEMP_C.toFixed(1)}°C · 蒸汽机满发：200°C</div>
          </div>
        </div>

        {/* Preset Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-oni-text-subtle mr-0.5">典型工程预设：</span>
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
                  className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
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

      {/* Main Split Engineering Console: 5 cols Controls | 7 cols Live Readout & Curve */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Parameter Controls */}
        <div className="xl:col-span-5 rounded-md border border-oni-border bg-oni-surface p-4 space-y-4">
          {/* Reactor Type */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-oni-text-strong">
              反应堆型号
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleReactorTypeChange('research_reactor')}
                className={`flex items-center gap-2 p-2.5 rounded border text-left transition-colors ${
                  input.reactorType === 'research_reactor'
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:border-oni-border-strong'
                }`}
              >
                <EntityIcon
                  category="building"
                  entityId="research_reactor"
                  name="研究性反应堆"
                  size={28}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">研究性反应堆</div>
                  <div className="text-[11px] text-oni-text-subtle truncate">
                    眼冒金星 · 1,000kg废料/周
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleReactorTypeChange('ir_abwr_reactor')}
                className={`flex items-center gap-2 p-2.5 rounded border text-left transition-colors ${
                  input.reactorType === 'ir_abwr_reactor'
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:border-oni-border-strong'
                }`}
              >
                <EntityIcon
                  category="building"
                  entityId="ir_abwr_reactor"
                  name="ABWR 沸水堆"
                  size={28}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">ABWR 沸水堆</div>
                  <div className="text-[11px] text-oni-text-subtle truncate">
                    {hasIR ? '工业革命 · 6kg/s 稳态' : '工业革命 DLC'}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Bi-directional Target Net Power Input */}
          <div className="rounded border border-oni-border bg-oni-bg p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-oni-text-strong flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-oni-power" />
                目标净发电量（自动反算堆数与限流水）
              </label>
              <span className="text-[11px] font-mono text-oni-text-subtle tabular-nums">
                当前 {(activeTurbine.netPowerW / 1000).toFixed(2)} kW
              </span>
            </div>
            <div className="flex items-center gap-2">
              <NumericInput
                min={1000}
                max={500000}
                allowDecimal={false}
                defaultValue={15000}
                value={Math.round(activeTurbine.netPowerW)}
                onChange={handleTargetNetPowerChange}
                ariaLabel="目标净发电量(W)"
                className="flex-1 rounded border border-oni-border bg-oni-surface px-2.5 py-1.5 text-sm font-mono font-bold text-oni-power tabular-nums focus:outline-none focus:border-oni-power"
              />
              <span className="text-xs font-mono text-oni-text-muted shrink-0">W</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TARGET_POWER_PRESETS_W.map((p) => (
                <button
                  key={p.watts}
                  type="button"
                  onClick={() => handleTargetNetPowerChange(p.watts)}
                  className="px-2 py-0.5 rounded border border-oni-border bg-oni-surface text-[11px] font-mono text-oni-text-muted hover:text-oni-power hover:border-oni-power/50 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Water Flow Slider + Exact Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-oni-text-strong flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-oni-oxygen" />
                单堆液阀供水设定
              </label>
              <div className="flex items-center gap-1.5">
                <NumericInput
                  min={minWaterGs}
                  max={maxWaterGs}
                  allowDecimal={false}
                  defaultValue={4000}
                  value={Math.round(input.waterFlowPerReactorGs)}
                  onChange={(v) => setInput((prev) => ({ ...prev, waterFlowPerReactorGs: v }))}
                  ariaLabel="单堆供水设定(g/s)"
                  className="w-24 rounded border border-oni-border bg-oni-bg px-2 py-1 text-right text-xs font-mono font-bold text-oni-oxygen tabular-nums focus:outline-none focus:border-oni-oxygen"
                />
                <span className="text-xs font-mono text-oni-text-muted">g/s</span>
              </div>
            </div>
            <input
              type="range"
              min={minWaterGs}
              max={maxWaterGs}
              step={50}
              value={input.waterFlowPerReactorGs}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  waterFlowPerReactorGs: Number(e.target.value),
                }))
              }
              aria-label="单堆供水流速滑块"
              className="w-full accent-oni-oxygen cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono text-oni-text-subtle tabular-nums">
              <span>
                {input.reactorType === 'ir_abwr_reactor'
                  ? '1,200 g/s'
                  : `${minWaterGs} g/s (熔毁区)`}
              </span>
              <span>
                {input.reactorType === 'ir_abwr_reactor'
                  ? '3,600 g/s'
                  : `满水自平衡 ${Math.round(perReactor.fullWaterFlowGs)} g/s`}
              </span>
              <span>{maxWaterGs.toLocaleString('en-US')} g/s</span>
            </div>
            {perReactor.isPipeBackedUp && (
              <div className="text-[11px] text-oni-oxygen bg-oni-oxygen/8 border border-oni-oxygen/25 rounded px-2.5 py-1.5">
                当前 {input.waterInletTempC}°C 进水下，反应堆满水自平衡仅吸收{' '}
                <strong className="font-mono">{Math.round(perReactor.waterInGs)} g/s</strong>（约{' '}
                {perReactor.waterInKgPerCycle.toFixed(0)} kg/周期），超出流速会在水管内背压排队。
              </div>
            )}
          </div>

          {/* Numeric Grid: Reactor Count, Water Inlet Temp, Steam Room Temp */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-oni-text-muted mb-1">反应堆座数</label>
              <NumericInput
                min={1}
                max={20}
                allowDecimal={false}
                defaultValue={1}
                value={input.reactorCount}
                onChange={(v) => setInput((prev) => ({ ...prev, reactorCount: v }))}
                ariaLabel="反应堆座数"
                className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs font-mono font-semibold text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] text-oni-text-muted">进水 (°C)</label>
                <div className="flex gap-1">
                  {[30, 95].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setInput((prev) => ({ ...prev, waterInletTempC: t }))}
                      className={`px-1 rounded text-[10px] font-mono border ${
                        input.waterInletTempC === t
                          ? 'border-oni-oxygen text-oni-oxygen bg-oni-oxygen/12'
                          : 'border-oni-border text-oni-text-subtle'
                      }`}
                    >
                      {t}°
                    </button>
                  ))}
                </div>
              </div>
              <NumericInput
                min={5}
                max={95}
                allowDecimal={false}
                defaultValue={30}
                value={input.waterInletTempC}
                onChange={(v) => setInput((prev) => ({ ...prev, waterInletTempC: v }))}
                ariaLabel="进水温度"
                className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs font-mono font-semibold text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] text-oni-text-muted">蒸汽室 (°C)</label>
                <button
                  type="button"
                  onClick={() => setInput((prev) => ({ ...prev, steamRoomTempC: 200 }))}
                  className={`px-1 rounded text-[10px] font-mono border ${
                    input.steamRoomTempC === 200
                      ? 'border-oni-oxygen text-oni-oxygen bg-oni-oxygen/12'
                      : 'border-oni-border text-oni-text-subtle'
                  }`}
                >
                  200°
                </button>
              </div>
              <NumericInput
                min={125}
                max={350}
                allowDecimal={false}
                defaultValue={200}
                value={input.steamRoomTempC}
                onChange={(v) => setInput((prev) => ({ ...prev, steamRoomTempC: v }))}
                ariaLabel="蒸汽室稳态温度"
                className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs font-mono font-semibold text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
              />
            </div>
          </div>

          {/* Turbine & Aquatuner Cooling Config */}
          <div className="space-y-3 pt-2 border-t border-oni-border">
            <div className="space-y-1">
              <label className="block text-[11px] text-oni-text-muted">主力汽轮机选型</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'steam_turbine', label: '原版蒸汽涡轮机 (850W)' },
                    { id: 'ir_steam_engine_generator', label: '工业革命小型蒸汽机 (283W)' },
                  ] as Array<{ id: NuclearTurbineType; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInput((prev) => ({ ...prev, turbineType: t.id }))}
                    className={`py-1.5 px-2 rounded border text-xs font-medium transition-colors ${
                      input.turbineType === t.id
                        ? 'border-oni-oxygen bg-oni-oxygen/14 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded border border-oni-border bg-oni-bg p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-oni-text-strong flex items-center gap-1.5">
                  <Snowflake className="w-3.5 h-3.5 text-oni-bio" />
                  液冷机冷却蒸汽机（内置蒸汽室闭环）
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInput((prev) => ({
                      ...prev,
                      useAquatunerCooling: !prev.useAquatunerCooling,
                    }))
                  }
                  className={`px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors ${
                    input.useAquatunerCooling
                      ? 'border-oni-bio bg-oni-bio/15 text-oni-bio'
                      : 'border-oni-border bg-oni-surface text-oni-text-muted'
                  }`}
                >
                  {input.useAquatunerCooling ? '已启用液冷闭环' : '关闭（纯 Wiki 裸堆）'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {COOLANT_ORDER.map((cid) => {
                  const meta = COOLANT_META[cid];
                  const aqSpec = activeTurbine.aquatunerMatrix.find((m) => m.id === cid);
                  const selected = input.coolantType === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() =>
                        setInput((prev) => ({
                          ...prev,
                          coolantType: cid,
                          useAquatunerCooling: true,
                        }))
                      }
                      className={`p-1.5 rounded border text-center transition-colors ${
                        selected && input.useAquatunerCooling
                          ? 'border-oni-bio bg-oni-bio/14 text-oni-bio'
                          : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      <div className="text-xs font-semibold">{meta.shortName}</div>
                      <div className="text-[10px] font-mono tabular-nums mt-0.5">
                        1带{aqSpec?.safeTurbinesPerUnit || 1}台 ({aqSpec?.maxTurbinesPerUnit.toFixed(1)})
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live KPI Readouts & Interactive Curve */}
        <div className="xl:col-span-7 space-y-4">
          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">系统净发电量</div>
              <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-xl font-bold text-oni-power">
                  {(activeTurbine.netPowerW / 1000).toFixed(2)}
                </span>
                <span className="text-xs text-oni-text-subtle">kW</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                毛 {(activeTurbine.grossPowerW / 1000).toFixed(2)} kW
                {input.useAquatunerCooling
                  ? ` · 液冷 -${(activeTurbine.aquatunerAvgPowerW / 1000).toFixed(2)} kW`
                  : ' · 无液冷耗电'}
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">反应堆有效发热</div>
              <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-xl font-bold text-oni-oxygen">
                  {(total.totalHeatKdtu / 1000).toFixed(2)}
                </span>
                <span className="text-xs text-oni-text-subtle">MDTU/s</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                蒸汽 {(perReactor.steamHeatKdtu / 1000).toFixed(2)} + 废料{' '}
                {(perReactor.wasteHeatKdtu / 1000).toFixed(2)} /堆
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">稳态堆芯 / 排汽温度</div>
              <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                <span
                  className={`text-xl font-bold ${
                    perReactor.stability === 'meltdown' || perReactor.stability === 'high_risk'
                      ? 'text-oni-heat'
                      : 'text-oni-text-strong'
                  }`}
                >
                  {Math.round(perReactor.coreTempC)}
                </span>
                <span className="text-xs text-oni-text-subtle">°C</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                排汽 {Math.round(perReactor.steamExhaustTempC)}°C · 余量{' '}
                {perReactor.meltdownMarginC >= 0
                  ? `+${Math.round(perReactor.meltdownMarginC)}°`
                  : `${Math.round(perReactor.meltdownMarginC)}°`}
              </div>
            </div>

            <div className="rounded-md border border-oni-border bg-oni-surface p-3">
              <div className="text-[11px] text-oni-text-muted">
                推荐{activeTurbine.turbineId === 'steam_turbine' ? '原版蒸汽机' : '小型蒸汽机'}
              </div>
              <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-xl font-bold text-oni-bio">
                  {activeTurbine.recommendedCount}
                </span>
                <span className="text-xs text-oni-text-subtle">
                  台 (裸堆 {activeTurbine.pureCountByHeat.toFixed(2)})
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-oni-text-subtle tabular-nums">
                {input.useAquatunerCooling
                  ? `液冷 ${activeTurbine.aquatunerCount} 台 (1带${activeTurbine.safeTurbinesPerAquatuner}台)`
                  : '未含液冷热回灌'}
              </div>
            </div>
          </div>

          {/* Explicit Stability Status Banner */}
          <div className={`rounded-md border px-3.5 py-2.5 flex items-start gap-2.5 ${stabMeta.border}`}>
            <StabIcon className={`w-4 h-4 mt-0.5 shrink-0 ${stabMeta.text}`} />
            <div className="min-w-0 text-xs space-y-1">
              <div className={`font-semibold ${stabMeta.text}`}>
                运行状态：{perReactor.stabilityLabel}
                {activeTurbine.wastedHeatPercent > 0.5 && (
                  <span className="ml-2 text-oni-heat font-normal">
                    · 蒸汽室 {input.steamRoomTempC}°C 超过 200°C 上限，约{' '}
                    {activeTurbine.wastedHeatPercent.toFixed(1)}% 热量仅吞热不增发
                  </span>
                )}
              </div>
              <p className="text-oni-text-body leading-relaxed">{perReactor.stabilityAdvice}</p>
              {perReactor.wasteBoilingWarning && (
                <p className="text-[11px] text-oni-heat font-medium">
                  核废料防气化提示：堆芯排出废料 {Math.round(perReactor.coreTempC)}°C 超过液态核废料沸点{' '}
                  {WASTE_BOILING_TEMP_C}°C，请用网格砖悬空让废料液滴直接落入蒸汽室降温（否则气化为放射性尘埃导致比热容从 7.44 暴跌至 0.265）。
                </p>
              )}
            </div>
          </div>

          {/* Interactive SVG Dual-Axis Curve */}
          <div className="rounded-md border border-oni-border bg-oni-surface p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-oni-text-strong">
                单堆供水流速 vs 发热量 &amp; 堆芯温度曲线（点击曲线可快速定位工况）
              </div>
              <div className="flex items-center gap-3 text-[11px] text-oni-text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 bg-oni-oxygen" />
                  发热量 (MDTU/s)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 bg-oni-heat" />
                  堆芯温度 (°C)
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto min-w-[420px] select-none"
                role="img"
                aria-label="核电供水流速与发热量及堆芯温度关系曲线"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + plotH * (1 - t);
                  const heatLabel = ((maxHeatPlot * t) / 1000).toFixed(0);
                  const tempLabel = Math.round(maxTempPlot * t);
                  return (
                    <g key={t}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="var(--oni-border)"
                        strokeDasharray="2 3"
                        strokeWidth={1}
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        fill="var(--oni-oxygen)"
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {heatLabel}M
                      </text>
                      <text
                        x={svgW - padR + 8}
                        y={y + 3}
                        textAnchor="start"
                        fill="var(--oni-heat)"
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {tempLabel}°
                      </text>
                    </g>
                  );
                })}

                {/* Meltdown threshold horizontal line (2727°C) */}
                <line
                  x1={padL}
                  y1={meltdownY}
                  x2={svgW - padR}
                  y2={meltdownY}
                  stroke="var(--oni-heat)"
                  strokeDasharray="5 3"
                  strokeWidth={1.2}
                />
                <text
                  x={padL + 6}
                  y={meltdownY - 4}
                  fill="var(--oni-heat)"
                  fontSize="10"
                  fontWeight="600"
                >
                  熔毁阈值 2,727°C
                </text>

                {/* Full-water self-balance marker for Research Reactor */}
                {input.reactorType === 'research_reactor' &&
                  perReactor.fullWaterFlowGs < maxWaterGs && (
                    <>
                      <line
                        x1={mapX(perReactor.fullWaterFlowGs)}
                        y1={padT}
                        x2={mapX(perReactor.fullWaterFlowGs)}
                        y2={padT + plotH}
                        stroke="var(--oni-bio)"
                        strokeDasharray="2 3"
                        strokeWidth={1}
                      />
                      <text
                        x={mapX(perReactor.fullWaterFlowGs) - 4}
                        y={padT + 11}
                        textAnchor="end"
                        fill="var(--oni-bio)"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        满水平衡 {Math.round(perReactor.fullWaterFlowGs)}g/s
                      </text>
                    </>
                  )}

                {/* Curves */}
                <path
                  d={heatPath}
                  fill="none"
                  stroke="var(--oni-oxygen)"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={tempPath}
                  fill="none"
                  stroke="var(--oni-heat)"
                  strokeWidth={1.8}
                  strokeDasharray="4 2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Current Operating Vertical Guide */}
                <line
                  x1={currentX}
                  y1={padT}
                  x2={currentX}
                  y2={padT + plotH}
                  stroke="var(--oni-power)"
                  strokeDasharray="3 3"
                  strokeWidth={1.2}
                />
                <circle
                  cx={currentX}
                  cy={currentHeatY}
                  r={4.5}
                  fill="var(--oni-oxygen)"
                  stroke="var(--oni-surface)"
                  strokeWidth={1.5}
                />
                <circle
                  cx={currentX}
                  cy={currentTempY}
                  r={4}
                  fill="var(--oni-heat)"
                  stroke="var(--oni-surface)"
                  strokeWidth={1.5}
                />

                {curvePoints.map((pt) => (
                  <circle
                    key={pt.waterFlowGs}
                    cx={mapX(pt.waterFlowGs)}
                    cy={mapYHeat(pt.thermalOutputKdtu)}
                    r={8}
                    fill="transparent"
                    className="cursor-pointer"
                    onClick={() =>
                      setInput((prev) => ({ ...prev, waterFlowPerReactorGs: pt.waterFlowGs }))
                    }
                  >
                    <title>
                      设定 {pt.waterFlowGs} g/s (实耗 {pt.effectiveWaterGs} g/s) · 发热{' '}
                      {(pt.thermalOutputKdtu / 1000).toFixed(2)} MDTU/s · 堆芯{' '}
                      {Math.round(pt.coreTempC)}°C · 裸堆 {pt.vanillaTurbinesPure.toFixed(2)} / 含液冷{' '}
                      {pt.vanillaTurbinesLoop.toFixed(2)} 台蒸汽机
                    </title>
                  </circle>
                ))}

                {[minWaterGs, Math.round((minWaterGs + maxWaterGs) / 2), maxWaterGs].map((w) => (
                  <text
                    key={w}
                    x={mapX(w)}
                    y={svgH - 10}
                    textAnchor="middle"
                    fill="var(--oni-text-subtle)"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {w} g/s
                  </text>
                ))}
              </svg>
            </div>

            {/* Water & Mass Flow Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-oni-border text-xs font-mono tabular-nums">
              <div>
                <div className="text-[11px] font-sans text-oni-text-subtle">实际循环耗水</div>
                <div className="font-semibold text-oni-oxygen">
                  {formatFlow(total.waterInGs, total.waterInKgPerCycle)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-oni-text-subtle">
                  闭环净补水（95°C回水）
                </div>
                <div className="font-semibold text-oni-bio">
                  {total.netWaterMakeupGs <= 0.01
                    ? '0 g/s（完全闭环）'
                    : formatFlow(total.netWaterMakeupGs, total.netWaterMakeupKgPerCycle)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-oni-text-subtle">产出高温蒸汽</div>
                <div className="font-semibold text-oni-text-strong">
                  {formatFlow(total.steamOutGs, total.steamOutKgPerCycle)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-oni-text-subtle">产出液态核废料</div>
                <div className="font-semibold text-oni-rad">
                  {formatFlow(total.nuclearWasteGs, total.nuclearWasteKgPerCycle)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section A: Steam Turbines + Aquatuner Cooling Ratio ("1 台液冷机负责几台蒸汽机") */}
      <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-oni-border pb-2.5">
          <div>
            <h2 className="text-sm font-bold text-oni-text-strong">
              蒸汽机方案对比 &amp; 液冷机冷却带载核算
            </h2>
            <p className="text-xs text-oni-text-muted mt-0.5">
              同步区分「Wiki 裸堆台数」与「含液冷机回灌蒸汽室闭环台数」，并精确核算 1 台液冷机在不同冷却介质下可负责的蒸汽机台数。
            </p>
          </div>
          <span className="text-xs font-mono text-oni-text-subtle tabular-nums">
            蒸汽室稳态 {input.steamRoomTempC}°C · 单台原版蒸汽机自热{' '}
            {total.vanillaTurbine.selfHeatPerUnitKdtu.toFixed(1)} kDTU/s
          </span>
        </div>

        {/* Turbine Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-oni-border text-[11px] text-oni-text-subtle">
                <th className="py-2 pr-3 font-medium">汽轮机型号</th>
                <th className="py-2 px-3 font-medium text-right">单台规格 / 自热</th>
                <th className="py-2 px-3 font-medium text-right">Wiki 裸堆 / 闭环推荐</th>
                <th className="py-2 px-3 font-medium text-right">横向总占宽</th>
                <th className="py-2 px-3 font-medium text-right">毛发电 / 净发电</th>
                <th className="py-2 px-3 font-medium text-right">液冷机带载与台数</th>
                <th className="py-2 pl-3 font-medium text-right">总建造成本</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-oni-border/70 font-mono tabular-nums">
              {[total.vanillaTurbine, total.irSmallTurbine].map((t) => {
                const isSelected = t.turbineId === input.turbineType;
                return (
                  <tr
                    key={t.turbineId}
                    onClick={() => setInput((prev) => ({ ...prev, turbineType: t.turbineId }))}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-oni-oxygen/8' : 'hover:bg-oni-surface-alt/70'
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-sans">
                      <div className="flex items-center gap-2">
                        <EntityIcon
                          category="building"
                          entityId={t.turbineId}
                          name={t.name}
                          size={28}
                        />
                        <div>
                          <div className="font-semibold text-oni-text-strong flex items-center gap-1.5">
                            <span>{t.name}</span>
                            {isSelected && (
                              <span className="text-[11px] text-oni-oxygen font-medium">
                                · 当前选型
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-oni-text-subtle">
                            尺寸 {t.footprint} · 单台吞热 {t.heatDeletionPerUnitKdtu.toFixed(1)} kDTU/s
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-oni-text-body whitespace-nowrap">
                      <div>{Math.round(t.effectivePowerPerUnitW)} W / {t.maxSteamGs.toFixed(0)} g/s</div>
                      <div className="text-[11px] text-oni-heat">
                        自热 {t.selfHeatPerUnitKdtu.toFixed(1)} kDTU/s
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <span className="text-sm font-bold text-oni-bio">{t.recommendedCount} 台</span>
                      <div className="text-[11px] text-oni-text-subtle">
                        裸堆 {t.pureCountByHeat.toFixed(2)} · 闭环 {t.exactCountByHeat.toFixed(2)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <span className="font-semibold text-oni-text-strong">
                        {t.totalWidthTiles} 格
                      </span>
                      {t.turbineId === 'ir_steam_engine_generator' && (
                        <div className="text-[11px] text-oni-bio font-sans">
                          省{' '}
                          {Math.max(
                            0,
                            Math.round(
                              (1 -
                                t.totalWidthTiles /
                                  Math.max(1, total.vanillaTurbine.totalWidthTiles)) *
                                100,
                            ),
                          )}
                          % 横宽
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="font-bold text-oni-power">
                        {(t.netPowerW / 1000).toFixed(2)} kW 净
                      </div>
                      <div className="text-[11px] text-oni-text-subtle">
                        {(t.grossPowerW / 1000).toFixed(2)} kW 毛
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {input.useAquatunerCooling ? (
                        <>
                          <div className="text-oni-bio font-semibold">
                            {t.aquatunerCount} 台液冷（负载 {Math.round(t.aquatunerLoadPercent)}%）
                          </div>
                          <div className="text-[11px] text-oni-text-subtle">
                            1带{t.safeTurbinesPerAquatuner}台 · 均耗 {Math.round(t.aquatunerAvgPowerW)} W
                          </div>
                        </>
                      ) : (
                        <div className="text-oni-text-subtle font-sans">已关闭液冷</div>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap font-sans">
                      <div className="font-mono text-oni-text-strong">
                        {t.refinedMetalKg.toLocaleString('en-US')} kg 精炼金属
                      </div>
                      <div className="text-[11px] text-oni-text-subtle font-mono">
                        {t.secondaryMatKg.toLocaleString('en-US')} kg {t.secondaryMatName}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Dedicated Aquatuner Ratio Matrix: 1 Aquatuner -> How Many Steam Turbines */}
        <div className="rounded-md border border-oni-bio/35 bg-oni-bg p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <EntityIcon
                category="building"
                entityId="liquid_aquatuner"
                name="液温调节器"
                size={24}
              />
              <div>
                <div className="text-xs font-bold text-oni-text-strong">
                  液温调节器（1,200W · -14°C）冷却带载对照：1 台液冷机负责几台蒸汽机？
                </div>
                <div className="text-[11px] text-oni-text-muted">
                  当前蒸汽室 {input.steamRoomTempC}°C：原版蒸汽机自热{' '}
                  <span className="font-mono text-oni-text-strong">
                    {total.vanillaTurbine.selfHeatPerUnitKdtu.toFixed(1)} kDTU/s
                  </span>
                  ，小型蒸汽机自热{' '}
                  <span className="font-mono text-oni-text-strong">
                    {total.irSmallTurbine.selfHeatPerUnitKdtu.toFixed(1)} kDTU/s
                  </span>
                  （蒸汽室温度越低，1 台液冷机可带蒸汽机越多）。
                </div>
              </div>
            </div>
            <span className="text-[11px] font-mono text-oni-bio">
              点击冷媒卡片可直接切换计算
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {COOLANT_ORDER.map((cid) => {
              const vSpec = total.vanillaTurbine.aquatunerMatrix.find((m) => m.id === cid)!;
              const sSpec = total.irSmallTurbine.aquatunerMatrix.find((m) => m.id === cid)!;
              const activeSpec =
                input.turbineType === 'ir_steam_engine_generator' ? sSpec : vSpec;
              const isSelected = input.useAquatunerCooling && input.coolantType === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() =>
                    setInput((prev) => ({
                      ...prev,
                      coolantType: cid,
                      useAquatunerCooling: true,
                    }))
                  }
                  className={`rounded-md border p-3 text-left transition-colors space-y-1.5 ${
                    isSelected
                      ? 'border-oni-bio bg-oni-bio/10'
                      : 'border-oni-border bg-oni-surface hover:border-oni-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-oni-text-strong">{vSpec.name}</span>
                    <span className="text-[11px] font-mono text-oni-oxygen tabular-nums">
                      {vSpec.coolingKdtuPerUnit.toFixed(0)} kDTU/s
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-oni-border/60 font-mono tabular-nums text-xs">
                    <div>
                      <div className="font-sans text-[10px] text-oni-text-subtle">原版蒸汽机</div>
                      <div className="font-bold text-oni-bio">
                        1 带 {vSpec.safeTurbinesPerUnit} 台
                        <span className="text-[10px] font-normal text-oni-text-subtle ml-1">
                          ({vSpec.maxTurbinesPerUnit.toFixed(2)})
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[10px] text-oni-text-subtle">小型蒸汽机</div>
                      <div className="font-bold text-oni-oxygen">
                        1 带 {sSpec.safeTurbinesPerUnit} 台
                        <span className="text-[10px] font-normal text-oni-text-subtle ml-1">
                          ({sSpec.maxTurbinesPerUnit.toFixed(1)})
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-oni-border/50">
                    <span className="text-oni-text-muted">本方案需液冷机</span>
                    <span className="font-mono font-bold text-oni-text-strong tabular-nums">
                      {input.useAquatunerCooling
                        ? `${activeSpec.unitsNeededCeil} 台 (实需 ${activeSpec.unitsNeededExact.toFixed(2)})`
                        : '未启用'}
                    </span>
                  </div>
                  <div className="text-[10px] text-oni-text-subtle">{vSpec.tempRangeNote}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section B: Enriched Uranium Supply Routes Matrix */}
      <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-oni-border pb-2.5">
          <div>
            <h2 className="text-sm font-bold text-oni-text-strong">
              浓缩铀燃料供给方案对比（总需求：{total.enrichedUraniumKgPerCycle.toFixed(1)} kg/周期）
            </h2>
            <p className="text-xs text-oni-text-muted mt-0.5">
              每座反应堆固定消耗 10 kg/周期 浓缩铀（活跃燃料上限 60 kg，存储仓上限 180 kg）；下方对比 4 种提纯路线建筑与耗材。
            </p>
          </div>
          <span className="text-xs font-mono text-oni-rad tabular-nums">
            反应堆自产液态核废料：{total.nuclearWasteKgPerCycle.toLocaleString('en-US')} kg/周期
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {uraniumRoutes.map((route) => (
            <div
              key={route.id}
              className={`rounded-md border p-3.5 space-y-2.5 ${
                route.availableWithDlcs
                  ? 'border-oni-border bg-oni-bg'
                  : 'border-oni-border/60 bg-oni-bg/60 opacity-80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <EntityIcon
                    category={route.primaryBuildingIconCategory}
                    entityId={route.primaryBuildingId}
                    name={route.name}
                    size={32}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-oni-text-strong truncate">
                      {route.name}
                    </div>
                    <div className="text-[11px] text-oni-oxygen font-medium">
                      {route.yieldLabel}
                      {!route.availableWithDlcs && (
                        <span className="text-oni-text-subtle ml-1.5">· 未启用对应 DLC</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums text-[11px] shrink-0">
                  <div className="font-semibold text-oni-text-strong">
                    均耗 {Math.round(route.avgPowerW)} W
                  </div>
                  {route.peakPowerW > 0 && (
                    <div className="text-oni-text-subtle">峰值 {route.peakPowerW} W</div>
                  )}
                </div>
              </div>

              <div className="text-xs font-mono text-oni-bio tabular-nums">
                {route.exactUnitsText}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-oni-border/70">
                <div className="space-y-1">
                  <div className="text-oni-text-subtle font-semibold">原料与辅料投入</div>
                  <div className="font-mono tabular-nums text-oni-heat">
                    铀矿：
                    {route.uraniumOreKgPerCycle > 0
                      ? `${route.uraniumOreKgPerCycle.toFixed(1)} kg/周期`
                      : '0 kg（免采矿）'}
                  </div>
                  {route.extraInputs.map((ei) => (
                    <div key={ei.name} className="text-oni-text-body">
                      {ei.name}：<span className="font-mono tabular-nums">{ei.amountText}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="text-oni-text-subtle font-semibold">副产物 &amp; 建造成本</div>
                  {route.byproducts.map((bp) => (
                    <div key={bp.name} className="text-oni-bio">
                      {bp.name}：<span className="font-mono tabular-nums">{bp.amountText}</span>
                    </div>
                  ))}
                  <div className="text-oni-text-muted">建造：{route.constructionMats}</div>
                </div>
              </div>

              <p className="text-[11px] text-oni-text-muted leading-relaxed pt-1 border-t border-oni-border/50">
                {route.highlights}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Section C: Official Wiki Calibration Table + Nuclear Mechanics Checklist */}
      <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-3">
        <div className="flex items-center gap-2 border-b border-oni-border pb-2">
          <Info className="w-4 h-4 text-oni-oxygen shrink-0" />
          <h2 className="text-sm font-bold text-oni-text-strong">
            官方 Wiki 满水校准基准 &amp; 研究性反应堆稳态核心机制
          </h2>
        </div>

        {/* Official Wiki 4-Temperature Table */}
        <div className="rounded border border-oni-border bg-oni-bg p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-oni-text-strong">
              研究性反应堆 · 30°C 满水 (~3,804 g/s) 官方 Wiki 四档蒸汽室温度基准对照
            </span>
            <span className="text-[11px] text-oni-text-subtle">
              点击任意温度行可直接应用该蒸汽室温度
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-oni-border text-[11px] font-sans text-oni-text-subtle">
                  <th className="py-1.5 pr-3">蒸汽室目标温度</th>
                  <th className="py-1.5 px-3 text-right">单堆有效发热</th>
                  <th className="py-1.5 px-3 text-right">Wiki 裸堆原版蒸汽机</th>
                  <th className="py-1.5 px-3 text-right">含液冷闭环推荐</th>
                  <th className="py-1.5 pl-3 text-right">备注</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oni-border/60">
                {wikiCalibrationRows.map((row) => (
                  <tr
                    key={row.steamTempC}
                    onClick={() =>
                      setInput((prev) => ({ ...prev, steamRoomTempC: row.steamTempC }))
                    }
                    className={`cursor-pointer transition-colors ${
                      input.steamRoomTempC === row.steamTempC
                        ? 'bg-oni-oxygen/10'
                        : 'hover:bg-oni-surface-alt/70'
                    }`}
                  >
                    <td className="py-1.5 pr-3 font-semibold text-oni-oxygen">
                      {row.steamTempC}°C
                    </td>
                    <td className="py-1.5 px-3 text-right text-oni-text-body">
                      {(row.heatKdtu / 1000).toFixed(2)} MDTU/s
                    </td>
                    <td className="py-1.5 px-3 text-right font-bold text-oni-text-strong">
                      {row.pureVanillaTurbines.toFixed(2)} 台
                    </td>
                    <td className="py-1.5 px-3 text-right font-bold text-oni-bio">
                      {row.loopVanillaTurbines.toFixed(2)} 台 (配{' '}
                      {Math.ceil(row.loopVanillaTurbines)} 台)
                    </td>
                    <td className="py-1.5 pl-3 text-right font-sans text-[11px] text-oni-text-muted">
                      {row.steamTempC === 200
                        ? '最佳发电效率（850W 满发不废热）'
                        : row.steamTempC > 200
                          ? `超 200°C 浪费 ${row.wastedHeatPercent.toFixed(0)}% 热量`
                          : '低于 200°C 单台降功率但可排更多蒸汽'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs text-oni-text-body leading-relaxed">
          <div className="rounded border border-oni-border bg-oni-bg p-3 space-y-1.5">
            <div className="font-semibold text-oni-text-strong flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-oni-heat" />
              质量增殖与限流水 (CLRR) 原理
            </div>
            <p>
              单座研究性反应堆每周期固定消耗 <span className="font-mono text-oni-rad">10 kg</span>{' '}
              浓缩铀（16.67 g/s），却以 100 倍质量输出{' '}
              <span className="font-mono text-oni-rad">1,000 kg/周期</span>（1,666.7 g/s，每 100 kg 一包）的高比热容液态核废料（SHC = 7.44）。
            </p>
            <p>
              限流压低供水后，堆芯燃料温度由满水 445°C 飙升至 1,300~2,400°C，1,667 g/s 高温核废料与过热蒸汽携出 20~32 MDTU/s 热量，单堆发电量可突破 20~30 kW。
            </p>
          </div>

          <div className="rounded border border-oni-border bg-oni-bg p-3 space-y-1.5">
            <div className="font-semibold text-oni-text-strong flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-oni-bio" />
              零耗水闭环与液冷机搭配
            </div>
            <p>
              研究性反应堆<strong>不会消耗冷却水质量</strong>，100% 进水转化为蒸汽，蒸汽机 95°C 排回水直接回灌即可实现{' '}
              <span className="font-mono text-oni-bio">0 g/s 净补水闭环</span>（95°C 满水自平衡约 4,615 g/s）。
            </p>
            <p>
              200°C 蒸汽室下，1 台液冷机用<strong>污水/清水可带 6 台</strong>原版蒸汽机；改用本堆免费自产的<strong>液态核废料可直接带 11 台</strong>（接近超冷的 12 台），大幅节省液冷机数量与电耗！
            </p>
          </div>

          <div className="rounded border border-oni-border bg-oni-bg p-3 space-y-1.5">
            <div className="font-semibold text-oni-text-strong flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-oni-power" />
              三大防熔毁与防气化红线
            </div>
            <p>
              ① 反应堆周围气压超过 <span className="font-mono text-oni-heat">150 kg/格</span>{' '}
              将阻止冷却水与废料排出并直接引发熔毁（释放 24,000 rad/周期辐射与堆芯熔融流星）。
            </p>
            <p>
              ② 堆芯温度不可触及 <span className="font-mono text-oni-heat">2,726.85°C (3000K)</span>，限流必须配液库缓冲防断水；③ 底部悬空网格砖确保液态核废料速冷至{' '}
              <span className="font-mono text-oni-oxygen">&lt; 526.85°C</span> 防止气化为放射性尘埃。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
