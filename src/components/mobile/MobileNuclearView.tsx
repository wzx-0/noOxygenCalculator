import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  CheckCircle2,
  Droplets,
  Flame,
  Gauge,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Zap,
} from 'lucide-react';
import type { DlcId, TimeUnit } from '../../types/oni';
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
  UraniumSupplyRoute,
  WASTE_BOILING_TEMP_C,
} from '../../utils/nuclearCalc';
import { EntityIcon } from '../EntityIcon';
import { NumericInput } from '../NumericInput';
import { ResponsiveSelect } from '../ResponsiveSelect';

interface MobileNuclearViewProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
}

const TARGET_POWER_CHIPS = [
  { label: '8 kW', watts: 8000 },
  { label: '15 kW', watts: 15000 },
  { label: '22 kW', watts: 22000 },
  { label: '30 kW', watts: 30000 },
];

const COOLANT_ORDER: NuclearCoolantType[] = ['polluted_water', 'nuclear_waste', 'super_coolant'];

function getStabilityStyle(level: NuclearStabilityLevel) {
  switch (level) {
    case 'meltdown':
      return { box: 'border-oni-heat/70 bg-oni-heat/12', text: 'text-oni-heat', Icon: ShieldAlert };
    case 'high_risk':
      return { box: 'border-oni-heat/50 bg-oni-heat/8', text: 'text-oni-heat', Icon: AlertTriangle };
    case 'clrr_optimal':
      return { box: 'border-oni-power/50 bg-oni-power/10', text: 'text-oni-power', Icon: Flame };
    case 'caution':
      return { box: 'border-oni-oxygen/45 bg-oni-oxygen/8', text: 'text-oni-oxygen', Icon: Gauge };
    default:
      return { box: 'border-oni-bio/45 bg-oni-bio/8', text: 'text-oni-bio', Icon: ShieldCheck };
  }
}

export const MobileNuclearView: React.FC<MobileNuclearViewProps> = ({
  enabledDlcs,
  timeUnit,
}) => {
  const hasIR = enabledDlcs.includes('industrial_rev');
  const [subTab, setSubTab] = useState<'calc' | 'turbines' | 'uranium' | 'guide'>('calc');
  const [selectedRouteId, setSelectedRouteId] = useState<UraniumSupplyRoute['id']>(
    hasIR ? 'ir_hybrid_loop' : 'beeta',
  );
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

  const plan = useMemo(() => computeNuclearPlan(input, enabledDlcs), [input, enabledDlcs]);
  const { perReactor, total, uraniumRoutes, curvePoints, wikiCalibrationRows } = plan;
  const activeTurbine = total.selectedTurbine;
  const availableRoutes = useMemo(
    () => uraniumRoutes.filter((r) => r.availableWithDlcs),
    [uraniumRoutes],
  );
  const activeRoute =
    availableRoutes.find((r) => r.id === selectedRouteId) ||
    availableRoutes[0] ||
    uraniumRoutes[0];
  const stab = getStabilityStyle(perReactor.stability);
  const StabIcon = stab.Icon;

  const minWaterGs = 800;
  const maxWaterGs = 5000;

  const formatFlow = (gs: number, kgCycle: number) =>
    timeUnit === 'g_per_sec' ? `${gs.toFixed(0)} g/s` : `${kgCycle.toFixed(1)} kg/周`;

  const handleTargetPower = (w: number) => {
    if (!Number.isFinite(w) || w <= 0) return;
    setInput((prev) => solveNuclearInputForTargetPower(w, prev, enabledDlcs));
  };

  // Compact responsive SVG geometry
  const svgW = 340;
  const svgH = 165;
  const padL = 36;
  const padR = 38;
  const padT = 14;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxHeatPlot = Math.max(
    24000,
    Math.ceil(Math.max(...curvePoints.map((p) => p.thermalOutputKdtu)) / 4000) * 4000,
  );
  const maxTempPlot = 3000;
  const mapX = (w: number) => padL + ((w - minWaterGs) / Math.max(1, maxWaterGs - minWaterGs)) * plotW;
  const mapYH = (q: number) => padT + plotH - (Math.min(maxHeatPlot, Math.max(0, q)) / maxHeatPlot) * plotH;
  const mapYT = (t: number) => padT + plotH - (Math.min(maxTempPlot, Math.max(0, t)) / maxTempPlot) * plotH;

  const heatPath = curvePoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.waterFlowGs).toFixed(1)} ${mapYH(p.thermalOutputKdtu).toFixed(1)}`)
    .join(' ');
  const tempPath = curvePoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.waterFlowGs).toFixed(1)} ${mapYT(p.coreTempC).toFixed(1)}`)
    .join(' ');
  const curX = mapX(Math.max(minWaterGs, Math.min(maxWaterGs, perReactor.waterSetGs)));

  return (
    <div className="space-y-3 pb-2">
      {/* Live 4-Card KPI Grid (Aligned with Desktop NuclearPowerModule) */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-oni-border bg-oni-surface p-2.5">
          <div className="text-[11px] text-oni-text-muted">系统净发电（扣液冷）</div>
          <div className="mt-0.5 text-lg font-mono font-bold text-oni-power tabular-nums">
            {(activeTurbine.netPowerW / 1000).toFixed(2)}{' '}
            <span className="text-xs font-normal text-oni-text-subtle">kW</span>
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-oni-text-subtle tabular-nums leading-snug">
            毛发 {(activeTurbine.grossPowerW / 1000).toFixed(2)} kW · 液冷 -
            {(activeTurbine.aquatunerAvgPowerW / 1000).toFixed(2)} kW
          </div>
        </div>

        <div className="rounded-xl border border-oni-border bg-oni-surface p-2.5">
          <div className="text-[11px] text-oni-text-muted">
            推荐{activeTurbine.turbineId === 'steam_turbine' ? '原版蒸汽机' : '小型蒸汽机'}
          </div>
          <div className="mt-0.5 text-lg font-mono font-bold text-oni-bio tabular-nums">
            {activeTurbine.recommendedCount}{' '}
            <span className="text-[11px] font-normal text-oni-text-subtle">
              台 (裸堆 {activeTurbine.pureCountByHeat.toFixed(1)})
            </span>
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-oni-text-subtle tabular-nums leading-snug">
            {input.useAquatunerCooling
              ? `液冷 ${activeTurbine.aquatunerCount} 台 (1带${activeTurbine.safeTurbinesPerAquatuner}台)`
              : '未含液冷热回灌'}
          </div>
        </div>

        <div className="rounded-xl border border-oni-border bg-oni-surface p-2.5">
          <div className="text-[11px] text-oni-text-muted">堆芯温度 / 总发热</div>
          <div className={`mt-0.5 text-lg font-mono font-bold tabular-nums ${stab.text}`}>
            {Math.round(perReactor.coreTempC)}°C
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-oni-text-subtle tabular-nums leading-snug">
            总热 {(total.totalHeatKdtu / 1000).toFixed(2)} MDTU/s · 裕度{' '}
            {Math.round(perReactor.meltdownMarginC)}°C
          </div>
        </div>

        <div className="rounded-xl border border-oni-border bg-oni-surface p-2.5">
          <div className="text-[11px] text-oni-text-muted">实际进水 / 断水缓冲</div>
          <div className="mt-0.5 text-lg font-mono font-bold text-oni-oxygen tabular-nums">
            {formatFlow(total.waterInGs, total.waterInKgPerCycle)}
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-oni-text-subtle tabular-nums leading-snug">
            缓冲 {perReactor.coolantBufferSeconds.toFixed(1)}s · 排气 {perReactor.ventCellCount}格 ·{' '}
            {perReactor.emissionRads} rads
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-oni-border bg-oni-surface p-1">
        {(
          [
            { id: 'calc', label: '热电反算' },
            { id: 'turbines', label: '蒸汽/液冷' },
            { id: 'uranium', label: '浓缩铀' },
            { id: 'guide', label: 'Wiki机制' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              subTab === tab.id
                ? 'bg-oni-oxygen/15 text-oni-oxygen'
                : 'text-oni-text-muted active:text-oni-text-strong'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SUBTAB 1: Thermal-Electric Calculator */}
      {subTab === 'calc' && (
        <div className="space-y-3">
          {/* Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {NUCLEAR_PRESETS.filter((p) => p.reactorType !== 'ir_abwr_reactor' || hasIR).map(
              (preset) => {
                const active =
                  input.reactorType === preset.reactorType &&
                  input.reactorCount === preset.reactorCount &&
                  Math.abs(input.waterFlowPerReactorGs - preset.waterFlowPerReactorGs) < 25 &&
                  Math.abs(input.waterInletTempC - preset.waterInletTempC) < 5;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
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
                      }))
                    }
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-oni-oxygen bg-oni-oxygen/14 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-surface text-oni-text-body'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              },
            )}
          </div>

          {/* Stability Status Banner */}
          <div className={`rounded-xl border px-3 py-2.5 flex items-start gap-2 ${stab.box}`}>
            <StabIcon className={`w-4 h-4 mt-0.5 shrink-0 ${stab.text}`} />
            <div className="text-xs min-w-0 space-y-0.5">
              <div className={`font-semibold ${stab.text}`}>{perReactor.stabilityLabel}</div>
              <p className="text-oni-text-body leading-relaxed text-[11px]">
                {perReactor.stabilityAdvice}
              </p>
              {perReactor.wasteBoilingWarning && (
                <p className="text-[11px] text-oni-heat font-medium">
                  废料温度超过 {WASTE_BOILING_TEMP_C}°C 沸点，须网格砖悬空滴入蒸汽室防气化。
                </p>
              )}
            </div>
          </div>

          {/* Parameter Card */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3.5">
            {/* Reactor Selector */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'research_reactor', name: '研究性反应堆', sub: '5×5 · 水箱90kg' },
                  { id: 'ir_abwr_reactor', name: 'ABWR 沸水堆', sub: '工业革命 · 水箱180kg' },
                ] as Array<{ id: NuclearReactorType; name: string; sub: string }>
              ).map((r) => {
                const disabled = r.id === 'ir_abwr_reactor' && !hasIR;
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setInput((prev) => ({
                        ...prev,
                        reactorType: r.id,
                      }))
                    }
                    className={`flex items-center gap-2 p-2.5 min-h-[50px] rounded-xl border text-left ${
                      input.reactorType === r.id
                        ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted'
                    } ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
                  >
                    <EntityIcon category="building" entityId={r.id} name={r.name} size={28} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{r.name}</div>
                      <div className="text-[10px] text-oni-text-subtle truncate">{r.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Target Power Bi-directional */}
            <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-oni-text-strong flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-oni-power" />
                  目标净发电量（自动反算）
                </span>
                <span className="font-mono text-oni-power font-bold tabular-nums">
                  {Math.round(activeTurbine.netPowerW)} W
                </span>
              </div>
              <NumericInput
                min={1000}
                max={500000}
                allowDecimal={false}
                defaultValue={15000}
                value={Math.round(activeTurbine.netPowerW)}
                onChange={handleTargetPower}
                ariaLabel="目标净发电量(W)"
                className="w-full h-10 rounded-lg border border-oni-border bg-oni-surface px-3 text-sm font-mono font-bold text-oni-power tabular-nums focus:outline-none focus:border-oni-power"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {TARGET_POWER_CHIPS.map((c) => (
                  <button
                    key={c.watts}
                    type="button"
                    onClick={() => handleTargetPower(c.watts)}
                    className="min-h-[34px] rounded-md border border-oni-border bg-oni-surface text-xs font-mono text-oni-text-body"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Water Flow Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-oni-text-strong flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-oni-oxygen" />
                  单堆液阀供水
                </span>
                <div className="flex items-center gap-1">
                  <NumericInput
                    min={minWaterGs}
                    max={maxWaterGs}
                    allowDecimal={false}
                    defaultValue={4000}
                    value={Math.round(input.waterFlowPerReactorGs)}
                    onChange={(v) => setInput((prev) => ({ ...prev, waterFlowPerReactorGs: v }))}
                    ariaLabel="单堆冷却水流速"
                    className="w-20 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 text-right text-xs font-mono font-bold text-oni-oxygen tabular-nums"
                  />
                  <span className="text-xs font-mono text-oni-text-subtle">g/s</span>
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
                className="w-full h-7 accent-oni-oxygen"
              />
              {perReactor.isPipeBackedUp && (
                <div className="text-[11px] text-oni-oxygen">
                  当前 {input.waterInletTempC}°C 进水满水自平衡仅吸收{' '}
                  <strong className="font-mono">{Math.round(perReactor.waterInGs)} g/s</strong>
                </div>
              )}
            </div>

            {/* 3 Numeric Params */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-oni-text-muted mb-1">反应堆(座)</label>
                <NumericInput
                  min={1}
                  max={20}
                  allowDecimal={false}
                  defaultValue={1}
                  value={input.reactorCount}
                  onChange={(v) => setInput((prev) => ({ ...prev, reactorCount: v }))}
                  className="w-full h-10 rounded-lg border border-oni-border bg-oni-bg px-2.5 text-sm font-mono font-bold text-oni-text-strong tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-oni-text-muted mb-1">进水(°C)</label>
                <NumericInput
                  min={5}
                  max={95}
                  allowDecimal={false}
                  defaultValue={95}
                  value={input.waterInletTempC}
                  onChange={(v) => setInput((prev) => ({ ...prev, waterInletTempC: v }))}
                  className="w-full h-10 rounded-lg border border-oni-border bg-oni-bg px-2.5 text-sm font-mono font-bold text-oni-text-strong tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-oni-text-muted mb-1">蒸汽室(°C)</label>
                <NumericInput
                  min={125}
                  max={350}
                  allowDecimal={false}
                  defaultValue={200}
                  value={input.steamRoomTempC}
                  onChange={(v) => setInput((prev) => ({ ...prev, steamRoomTempC: v }))}
                  className="w-full h-10 rounded-lg border border-oni-border bg-oni-bg px-2.5 text-sm font-mono font-bold text-oni-text-strong tabular-nums"
                />
              </div>
            </div>

            {/* Turbine Selector */}
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-oni-border bg-oni-bg p-1">
              {(
                [
                  { id: 'steam_turbine', label: '原版蒸汽涡轮机' },
                  { id: 'ir_steam_engine_generator', label: '工业革命小型机' },
                ] as Array<{ id: NuclearTurbineType; label: string }>
              ).map((t) => {
                const disabled = t.id === 'ir_steam_engine_generator' && !hasIR;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setInput((prev) => ({ ...prev, turbineType: t.id }))}
                    className={`min-h-[36px] rounded text-xs font-semibold ${
                      input.turbineType === t.id
                        ? 'bg-oni-oxygen/15 text-oni-oxygen'
                        : 'text-oni-text-muted'
                    } ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Aquatuner Cooling Toggle & 3 Coolants */}
            <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-oni-text-strong flex items-center gap-1">
                  <Snowflake className="w-3.5 h-3.5 text-oni-bio" />
                  液冷机冷却蒸汽机
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInput((prev) => ({
                      ...prev,
                      useAquatunerCooling: !prev.useAquatunerCooling,
                    }))
                  }
                  className={`min-h-[32px] px-2.5 rounded-md border text-[11px] font-semibold ${
                    input.useAquatunerCooling
                      ? 'border-oni-bio bg-oni-bio/15 text-oni-bio'
                      : 'border-oni-border bg-oni-surface text-oni-text-muted'
                  }`}
                >
                  {input.useAquatunerCooling ? '液冷闭环中' : '仅裸堆'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {COOLANT_ORDER.map((cid) => {
                  const meta = COOLANT_META[cid];
                  const spec = activeTurbine.aquatunerMatrix.find((m) => m.id === cid)!;
                  const selected = input.useAquatunerCooling && input.coolantType === cid;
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
                      className={`min-h-[42px] rounded-md border p-1 text-center ${
                        selected
                          ? 'border-oni-bio bg-oni-bio/15 text-oni-bio'
                          : 'border-oni-border bg-oni-surface text-oni-text-muted'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{meta.shortName}</div>
                      <div className="text-[10px] font-mono">1带{spec.safeTurbinesPerUnit}台</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Compact Curve + Mass Balance */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
            <div className="text-xs font-semibold text-oni-text-strong">
              限流水热电曲线（左蓝：发热 MDTU/s · 右红：堆芯 °C）
            </div>
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto select-none">
              {[0, 0.5, 1].map((r) => {
                const y = padT + plotH * (1 - r);
                return (
                  <g key={r}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="var(--oni-border)"
                      strokeDasharray="2 3"
                    />
                    <text x={padL - 4} y={y + 3} textAnchor="end" fill="var(--oni-oxygen)" fontSize="9" fontFamily="monospace">
                      {((maxHeatPlot * r) / 1000).toFixed(0)}M
                    </text>
                    <text x={svgW - padR + 4} y={y + 3} textAnchor="start" fill="var(--oni-heat)" fontSize="9" fontFamily="monospace">
                      {Math.round(maxTempPlot * r)}°
                    </text>
                  </g>
                );
              })}
              <line
                x1={padL}
                y1={mapYT(MELTDOWN_TEMP_C)}
                x2={svgW - padR}
                y2={mapYT(MELTDOWN_TEMP_C)}
                stroke="var(--oni-heat)"
                strokeDasharray="4 2"
              />
              <path d={heatPath} fill="none" stroke="var(--oni-oxygen)" strokeWidth={2} />
              <path d={tempPath} fill="none" stroke="var(--oni-heat)" strokeWidth={1.6} strokeDasharray="3 2" />
              <line x1={curX} y1={padT} x2={curX} y2={padT + plotH} stroke="var(--oni-power)" strokeDasharray="3 2" />
              <circle cx={curX} cy={mapYH(perReactor.totalHeatKdtu)} r={4} fill="var(--oni-oxygen)" />
              <circle cx={curX} cy={mapYT(perReactor.coreTempC)} r={3.5} fill="var(--oni-heat)" />
              <text x={padL} y={svgH - 6} fill="var(--oni-text-subtle)" fontSize="9" fontFamily="monospace">
                {minWaterGs} g/s
              </text>
              <text x={svgW - padR} y={svgH - 6} textAnchor="end" fill="var(--oni-text-subtle)" fontSize="9" fontFamily="monospace">
                {maxWaterGs} g/s
              </text>
            </svg>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-oni-border text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="font-sans text-oni-text-subtle">实际耗水</span>
                <span className="text-oni-oxygen font-semibold">
                  {formatFlow(total.waterInGs, total.waterInKgPerCycle)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-oni-text-subtle">闭环净补水</span>
                <span className="text-oni-bio font-semibold">
                  {total.netWaterMakeupGs <= 0.01
                    ? '0 g/s'
                    : formatFlow(total.netWaterMakeupGs, total.netWaterMakeupKgPerCycle)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-oni-text-subtle">产蒸汽</span>
                <span className="text-oni-text-strong font-semibold">
                  {formatFlow(total.steamOutGs, total.steamOutKgPerCycle)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-oni-text-subtle">核废料</span>
                <span className="text-oni-rad font-semibold">
                  {formatFlow(total.nuclearWasteGs, total.nuclearWasteKgPerCycle)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: Vanilla vs IR Small Steam Turbine + Aquatuner Ratio */}
      {subTab === 'turbines' && (
        <div className="space-y-3">
          {[total.vanillaTurbine, total.irSmallTurbine].map((t) => {
            const isSelected = t.turbineId === input.turbineType;
            return (
              <div
                key={t.turbineId}
                onClick={() => setInput((prev) => ({ ...prev, turbineType: t.turbineId }))}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  isSelected
                    ? 'border-oni-oxygen bg-oni-oxygen/8'
                    : 'border-oni-border bg-oni-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <EntityIcon category="building" entityId={t.turbineId} name={t.name} size={32} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-oni-text-strong truncate">
                        {t.name}
                      </div>
                      <div className="text-[11px] text-oni-text-subtle">
                        {t.footprint} · 单台自热 {t.selfHeatPerUnitKdtu.toFixed(1)} kDTU/s
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-base font-bold text-oni-bio">{t.recommendedCount} 台</div>
                    <div className="text-[10px] text-oni-text-subtle">
                      裸堆 {t.pureCountByHeat.toFixed(2)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-oni-border/70 text-xs font-mono tabular-nums">
                  <div>
                    <div className="font-sans text-[11px] text-oni-text-subtle">净发电 / 毛发电</div>
                    <div className="font-bold text-oni-power">
                      {(t.netPowerW / 1000).toFixed(2)} / {(t.grossPowerW / 1000).toFixed(2)} kW
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-oni-text-subtle">横向总宽度</div>
                    <div className="font-semibold text-oni-text-strong">
                      {t.totalWidthTiles} 格
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-oni-text-subtle">液冷机带载</div>
                    <div className="text-oni-bio font-semibold">
                      {input.useAquatunerCooling
                        ? `${t.aquatunerCount} 台 (1带${t.safeTurbinesPerAquatuner})`
                        : '未启用液冷'}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-oni-text-subtle">建造成本</div>
                    <div className="text-oni-text-body">
                      {t.refinedMetalKg.toLocaleString('en-US')}kg金属+{t.secondaryMatKg}kg
                      {t.secondaryMatName}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* 1 Aquatuner -> N Turbines Card */}
          <div className="rounded-xl border border-oni-bio/40 bg-oni-surface p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <EntityIcon category="building" entityId="liquid_aquatuner" name="液温调节器" size={24} />
              <div>
                <div className="text-xs font-bold text-oni-text-strong">
                  1 台液冷机（1,200W）负责几台蒸汽机？
                </div>
                <div className="text-[11px] text-oni-text-muted">
                  当前蒸汽室 {input.steamRoomTempC}°C 实时核算（点击可切换冷媒）
                </div>
              </div>
            </div>
            <div className="space-y-2">
              {COOLANT_ORDER.map((cid) => {
                const vSpec = total.vanillaTurbine.aquatunerMatrix.find((m) => m.id === cid)!;
                const sSpec = total.irSmallTurbine.aquatunerMatrix.find((m) => m.id === cid)!;
                const selected = input.useAquatunerCooling && input.coolantType === cid;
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
                    className={`w-full rounded-lg border p-2.5 text-left space-y-1 ${
                      selected
                        ? 'border-oni-bio bg-oni-bio/10'
                        : 'border-oni-border bg-oni-bg'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-oni-text-strong">{vSpec.name}</span>
                      <span className="font-mono text-oni-oxygen tabular-nums">
                        {vSpec.coolingKdtuPerUnit.toFixed(0)} kDTU/s
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-oni-bio font-bold">
                        原版 1带{vSpec.safeTurbinesPerUnit}台 ({vSpec.maxTurbinesPerUnit.toFixed(2)})
                      </span>
                      <span className="text-oni-oxygen font-bold">
                        小型 1带{sSpec.safeTurbinesPerUnit}台 ({sSpec.maxTurbinesPerUnit.toFixed(1)})
                      </span>
                    </div>
                    <div className="text-[10px] text-oni-text-subtle">{vSpec.tempRangeNote}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: Enriched Uranium Supply Selector & Machine Efficiency (Aligned with Web) */}
      {subTab === 'uranium' && (
        <div className="space-y-3">
          {/* Header & Route Dropdown */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-oni-text-strong flex items-center gap-1.5">
                <Atom className="w-4 h-4 text-oni-rad" />
                浓缩铀供给方案
              </span>
              <span className="font-mono font-bold text-oni-rad tabular-nums">
                需 {total.enrichedUraniumKgPerCycle.toFixed(1)} kg/周
              </span>
            </div>

            <ResponsiveSelect
              mode="mobile"
              title="选择浓缩铀供给方案"
              ariaLabel="选择浓缩铀燃料供给方案"
              value={activeRoute.id}
              onChange={(val) => setSelectedRouteId(val as UraniumSupplyRoute['id'])}
              options={availableRoutes.map((route) => ({
                value: route.id,
                label: route.name,
                description: `${route.yieldLabel} · 铀矿 ${route.uraniumOreKgPerCycle.toFixed(1)} kg/周 · 平均 ${Math.round(route.avgPowerW)} W`,
              }))}
              className="w-full h-11 text-xs font-semibold"
            />

            {/* 4-cell Summary Strip */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5">
                <div className="text-[11px] text-oni-text-muted">铀矿净消耗</div>
                <div className="font-mono font-bold text-oni-text-strong mt-0.5 tabular-nums">
                  {activeRoute.uraniumOreKgPerCycle.toFixed(2)} kg/周
                </div>
              </div>
              <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5">
                <div className="text-[11px] text-oni-text-muted">黄饼总吞吐</div>
                <div className="font-mono font-bold text-oni-oxygen mt-0.5 tabular-nums">
                  {activeRoute.yellowcakeKgPerCycle > 0
                    ? `${activeRoute.yellowcakeKgPerCycle.toFixed(2)} kg/周`
                    : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5">
                <div className="text-[11px] text-oni-text-muted">贫铀内部循环</div>
                <div className="font-mono font-bold text-oni-bio mt-0.5 tabular-nums">
                  {activeRoute.recycledDepletedKgPerCycle > 0
                    ? `${activeRoute.recycledDepletedKgPerCycle.toFixed(2)} kg/周`
                    : '未循环'}
                </div>
              </div>
              <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5">
                <div className="text-[11px] text-oni-text-muted">平均 / 峰值功耗</div>
                <div className="font-mono font-bold text-oni-power mt-0.5 tabular-nums">
                  {Math.round(activeRoute.avgPowerW)} / {Math.round(activeRoute.peakPowerW)} W
                </div>
              </div>
            </div>
          </div>

          {/* Machine Efficiency / Duty Cycle Cards */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-oni-text-strong">
              机器配置与工作效率（稼动率）
            </div>
            {activeRoute.machines.map((m) => (
              <div
                key={m.name}
                className="rounded-lg border border-oni-border bg-oni-bg p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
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
                      <div className="text-[11px] text-oni-text-subtle leading-snug">
                        {m.recipeNote}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-bold text-oni-oxygen">
                      建 {m.count} 台 · {m.dutyCyclePercent.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-oni-text-subtle">
                      实需 {m.exactUnits.toFixed(2)} 台 · {Math.round(m.avgPowerW)} W
                    </div>
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-oni-surface overflow-hidden">
                  <div
                    className="h-full bg-oni-oxygen rounded-full"
                    style={{ width: `${Math.max(2, Math.min(100, m.dutyCyclePercent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Material Loop Flow */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-1.5">
            <div className="text-xs font-bold text-oni-text-strong">物料流向与闭环说明</div>
            {activeRoute.flowSteps.map((step, idx) => (
              <div key={idx} className="text-xs text-oni-text-body font-mono leading-relaxed">
                {step}
              </div>
            ))}
            <p className="text-[11px] text-oni-text-subtle pt-1.5 border-t border-oni-border/60 leading-relaxed">
              {activeRoute.highlights}
            </p>
          </div>

          {/* Extra Inputs & Byproducts */}
          {(activeRoute.extraInputs.length > 0 || activeRoute.byproducts.length > 0) && (
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2 text-xs">
              {activeRoute.extraInputs.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-oni-text-muted">其他投入</div>
                  {activeRoute.extraInputs.map((item) => (
                    <div key={item.name} className="flex justify-between gap-2">
                      <span className="text-oni-text-muted">{item.name}</span>
                      <span className="font-mono text-oni-text-strong tabular-nums">
                        {item.amountText}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {activeRoute.byproducts.length > 0 && (
                <div className="space-y-1 pt-1.5 border-t border-oni-border/60">
                  <div className="text-[11px] font-semibold text-oni-text-muted">副产物 / 结余</div>
                  {activeRoute.byproducts.map((item) => (
                    <div key={item.name} className="flex justify-between gap-2">
                      <span className="text-oni-text-muted">{item.name}</span>
                      <span className="font-mono text-oni-bio tabular-nums">
                        {item.amountText}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: Official Wiki Calibration & Mechanics */}
      {subTab === 'guide' && (
        <div className="space-y-2.5 text-xs text-oni-text-body leading-relaxed">
          {/* Wiki 4-temp reference */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2">
            <div className="font-bold text-oni-text-strong">
              官方 Wiki 30°C 满水基准 (~3,804 g/s)
            </div>
            <div className="divide-y divide-oni-border/60 font-mono tabular-nums text-xs">
              {wikiCalibrationRows.map((row) => (
                <div key={row.steamTempC} className="py-1.5 flex items-center justify-between">
                  <span className="text-oni-oxygen font-bold">{row.steamTempC}°C</span>
                  <span className="text-oni-text-muted">{(row.heatKdtu / 1000).toFixed(2)} M</span>
                  <span className="text-oni-text-strong font-bold">
                    裸堆 {row.pureVanillaTurbines.toFixed(2)}台
                  </span>
                  <span className="text-oni-bio font-bold">
                    闭环 {Math.ceil(row.loopVanillaTurbines)}台
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-1.5">
            <div className="font-bold text-oni-text-strong flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-oni-heat" />
              100 倍核废料质量与限流倍增
            </div>
            <p>
              单座研究性反应堆每周期固定烧 10 kg 浓缩铀，产出 1,000 kg/周期（1,666.7 g/s，SHC 7.44）液态核废料。冷却水 100% 变蒸汽，95°C 蒸汽机回水闭环净补水为 0 g/s。
            </p>
          </div>
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-1.5">
            <div className="font-bold text-oni-text-strong flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-oni-bio" />
              液冷机带载与核废料冷却优势
            </div>
            <p>
              200°C 蒸汽室下，1 台液冷机用污/清水可负责 6 台原版蒸汽机，直接用本堆自产液态核废料可负责 11 台（超冷 12 台），大幅省电省空间。
            </p>
          </div>
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-1.5">
            <div className="font-bold text-oni-text-strong flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-oni-power" />
              防熔毁与防气化红线
            </div>
            <p>
              ① 反应堆周围气压严禁超过 {REACTOR_OVERPRESSURE_KG} kg/格（会阻止排水排废引发熔毁）；② 堆芯不可达 2,726.85°C (3000K)；③ 底部用网格砖悬空，使高温核废料滴入蒸汽室速冷至 &lt;{WASTE_BOILING_TEMP_C}°C 避免气化为放射性尘埃。
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
