import React, { useMemo } from 'react';
import { Crosshair, Link2 } from 'lucide-react';
import { calculateGeyserMetrics, GEYSER_MAP } from '../../data/geysers';
import type { BlueprintBuildingDef, BlueprintBuildingInstance } from '../../types/blueprint';
import type { GeyserInstance, MaterialItem } from '../../types/oni';

const METAL_VOLCANO_IDS = new Set([
  'copper_volcano',
  'iron_volcano',
  'gold_volcano',
  'aluminum_volcano',
  'cobalt_volcano',
  'tungsten_volcano',
  'niobium_volcano',
  'nickel_volcano',
]);

interface BlueprintGeyserBindPanelProps {
  inst: BlueprintBuildingInstance;
  def: BlueprintBuildingDef;
  availableGeysers: Array<{ instance: GeyserInstance; sourceLabel: string }>;
  matMap: Record<string, MaterialItem>;
  onBind: (boundGeyserInstanceId: string | undefined) => void;
}

export const BlueprintGeyserBindPanel: React.FC<BlueprintGeyserBindPanelProps> = ({
  inst,
  def,
  availableGeysers,
  matMap,
  onBind,
}) => {
  const candidates = useMemo(() => {
    if (def.geyserId) {
      return availableGeysers.filter((entry) => entry.instance.geyserId === def.geyserId);
    }
    if (def.id === 'metal_volcano') {
      return availableGeysers.filter((entry) => METAL_VOLCANO_IDS.has(entry.instance.geyserId));
    }
    return [];
  }, [availableGeysers, def]);

  const boundEntry = useMemo(
    () =>
      inst.boundGeyserInstanceId
        ? availableGeysers.find((e) => e.instance.instanceId === inst.boundGeyserInstanceId) ?? null
        : null,
    [availableGeysers, inst.boundGeyserInstanceId],
  );

  const spec = boundEntry
    ? GEYSER_MAP[boundEntry.instance.geyserId]
    : def.geyserId
      ? GEYSER_MAP[def.geyserId]
      : undefined;

  const boundMetrics = useMemo(
    () => (boundEntry ? calculateGeyserMetrics(boundEntry.instance) : null),
    [boundEntry],
  );

  const isOilWellDeposit = def.id === 'oil_well_deposit';

  return (
    <div
      data-testid="bp-geyser-bind-panel"
      className="rounded-lg border border-amber-500/35 bg-amber-500/5 p-2.5 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
          <Crosshair className="w-3.5 h-3.5" />
          <span>{isOilWellDeposit ? '储油石地貌参数' : '间歇泉喷口与实例绑定'}</span>
        </span>
      </div>

      {/* Spout & Pressure facts verified from decompiled ONI source */}
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        {def.eruptionOffset && (
          <div className="rounded border border-oni-border/60 bg-oni-bg/60 px-2 py-1">
            <div className="text-oni-text-subtle">主喷口格 (全局)</div>
            <div className="font-mono font-semibold text-oni-text-strong">
              ({inst.x + def.eruptionOffset.dx}, {inst.y + def.eruptionOffset.dy})
              <span className="text-oni-text-subtle font-normal">
                {' '}
                [+{def.eruptionOffset.dx},+{def.eruptionOffset.dy}]
              </span>
            </div>
          </div>
        )}
        {def.eruptionMaxPressureKg !== undefined && (
          <div
            className="rounded border border-oni-border/60 bg-oni-bg/60 px-2 py-1"
            title="SimDLL 实测机制：emitRange=2 扫描 5 格十字（1中→2下→3左→4右→5上）；主喷口格为固体则被掩埋，5 格内任意非固体格低于阈值即可喷发"
          >
            <div className="text-oni-text-subtle">超压阈值</div>
            <div className="font-mono font-semibold text-amber-300">
              {def.eruptionMaxPressureKg} kg
              {def.emitRange === 2 ? ' · 5格十字' : ''}
            </div>
          </div>
        )}
        {def.emitRange === 2 && (
          <div className="rounded border border-oni-border/50 bg-oni-bg/40 px-2 py-1 col-span-2 text-[10px] text-oni-text-muted">
            喷发优先顺序：<span className="font-mono text-amber-300">1中 → 2下 → 3左 → 4右 → 5上</span>（全满才超压，中心封死则掩埋）
          </div>
        )}
        {spec && (
          <div className="rounded border border-oni-border/60 bg-oni-bg/60 px-2 py-1 col-span-2 flex items-center justify-between gap-2">
            <span className="text-oni-text-subtle">
              产出：{matMap[spec.outputMaterialId]?.name || spec.outputMaterialId}
            </span>
            <span className="font-mono text-oni-text-strong">
              {boundMetrics
                ? `${Math.round(boundMetrics.overallAvgGs)} g/s · ${boundMetrics.tunedTempC}°C`
                : `默认 ${spec.outputTempC}°C`}
            </span>
          </div>
        )}
      </div>

      {!isOilWellDeposit && (
        <div className="space-y-1 pt-0.5">
          <label className="flex items-center gap-1 text-[10px] font-semibold text-oni-text-subtle">
            <Link2 className="w-3 h-3" />
            <span>绑定已添加的实测间歇泉（同步核算与工作台）</span>
          </label>
          <select
            data-testid="bp-geyser-bind-select"
            value={boundEntry ? boundEntry.instance.instanceId : ''}
            onChange={(e) => onBind(e.target.value || undefined)}
            className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
          >
            <option value="">使用默认典型参数</option>
            {candidates.map(({ instance: g, sourceLabel }) => {
              const m = calculateGeyserMetrics(g);
              const avgText = m ? ` · 均${Math.round(m.overallAvgGs)}g/s` : '';
              const tunerText = (g.geotunerCount ?? 0) > 0 ? ` · ${g.geotunerCount}调谐` : '';
              return (
                <option key={g.instanceId} value={g.instanceId}>
                  [{sourceLabel}] {g.customLabel || GEYSER_MAP[g.geyserId]?.name || g.geyserId}
                  {avgText}
                  {tunerText}
                </option>
              );
            })}
          </select>
          {candidates.length === 0 && (
            <div className="text-[10px] text-oni-text-subtle">
              当前间歇泉计算器或关联模块中暂无同类型实例，可前往「间歇泉」页签添加实测数据后在此绑定。
            </div>
          )}
          {inst.boundGeyserInstanceId && !boundEntry && (
            <div className="text-[10px] text-oni-heat">
              原绑定实例已移除，当前自动回退默认参数；请重新选择或切回默认。
            </div>
          )}
          {boundMetrics && (
            <div className="rounded border border-amber-500/30 bg-oni-bg/50 px-2 py-1 text-[10px] text-oni-text-body space-y-0.5 font-mono">
              <div>
                喷发 {boundEntry!.instance.eruptionRateGs} g/s · {boundEntry!.instance.eruptionDurationSec}/
                {boundEntry!.instance.eruptionPeriodSec}s · 活跃 {boundEntry!.instance.activeCycles}/
                {boundEntry!.instance.totalPeriodCycles} 周期
              </div>
              {boundMetrics.phaseChanged && boundMetrics.phaseChangeNote && (
                <div className="text-amber-300 font-sans">{boundMetrics.phaseChangeNote}</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
