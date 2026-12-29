import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Info, Wrench, X, Zap } from 'lucide-react';
import { getActiveBuildingMap, getActiveMaterialMap } from '../../data/activeCatalog';
import {
  ONI_MATERIAL_CATEGORY_META,
  getMaterialBuildBonusInfo,
  getSelectableMaterialsForCategory,
  resolveBuildingConstruction,
  resolveEffectiveSlotMaterialId,
} from '../../data/blueprintConstruction';
import { getBuildingDisplay } from '../../utils/entityDisplay';
import type { BlueprintBuildingDef } from '../../types/blueprint';
import type { DlcId } from '../../types/oni';

const BUILD_RULE_LABEL: Record<string, string> = {
  OnFloor: '落地建造',
  OnCeiling: '吊顶建造',
  OnWall: '贴墙建造',
  OnBackWall: '背景墙建造',
  Tile: '砖块 / 门',
  Backwall: '背景砖',
  Anywhere: '任意位置',
  InCorner: '角落建造',
  OnFloorOrWall: '贴地 / 贴墙',
  OnFoundationRotatable: '贴地 / 墙可旋',
  BuildingAttachPoint: '附着点',
  NotInTiles: '非实心格',
  Conduit: '管线覆盖',
  WireBridge: '电线桥',
  LogicBridge: '信号桥',
  HighWattBridgeTile: '穿墙接合板',
  WallFloor: '墙地交界',
  NoLiquidConduitAtOrigin: '非液管起点',
  OnFloorOrBuildingAttachPoint: '地 / 附着点',
  OnRocketEnvelope: '火箭舱壁',
};

const PORT_SHORT: Record<string, string> = {
  liquid_in: '进液',
  liquid_out: '出液',
  gas_in: '进气',
  gas_out: '出气',
  power_in: '耗电口',
  power_out: '发电口',
  power_joint: '穿墙电接点',
  logic_in: '信号入',
  logic_out: '信号出',
  logic_reset: '复位',
  conveyor_in: '轨道入',
  conveyor_out: '轨道出',
};

function formatMass(kg: number): string {
  if (kg >= 1000) return `${(kg / 1000).toFixed(kg % 1000 === 0 ? 0 : 2)} t`;
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return `${Math.round(kg).toLocaleString('en-US')} kg`;
}

interface BlueprintBuildInfoCardProps {
  def: BlueprintBuildingDef;
  enabledDlcs: DlcId[];
  /** Currently selected materials per slot before placement */
  selectedMaterialIds: string[];
  onChangeSlotMaterial: (slotIndex: number, nextMaterialId: string) => void;
  onDismiss?: () => void;
  /** When true, render inline (for vanilla bottom-dock layout) instead of floating bottom-left */
  inline?: boolean;
}

/**
 * ONI-inspired floating Build Info & Material Selection card shown while placing a building.
 * Displays building purpose, specs, ports, and allows choosing ALL construction material slots
 * (both primary and secondary/tertiary materials) before placing on canvas.
 */
export const BlueprintBuildInfoCard: React.FC<BlueprintBuildInfoCardProps> = ({
  def,
  enabledDlcs,
  selectedMaterialIds,
  onChangeSlotMaterial,
  onDismiss,
  inline = false,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const matMap = useMemo(() => getActiveMaterialMap(enabledDlcs), [enabledDlcs]);
  const activeBuildingMap = useMemo(() => getActiveBuildingMap(enabledDlcs), [enabledDlcs]);

  const resolved = useMemo(() => resolveBuildingConstruction(def), [def]);
  const catalogBuilding = def.catalogBuildingId ? activeBuildingMap[def.catalogBuildingId] : undefined;
  const purposeText = useMemo(() => {
    const parts: string[] = [];
    if (catalogBuilding) {
      const disp = getBuildingDisplay(catalogBuilding);
      if (disp.purpose) parts.push(disp.purpose);
    }
    if (def.note && !parts.some((p) => p.includes(def.note!))) {
      parts.push(def.note);
    }
    if (parts.length === 0) {
      if (def.isSolidTile) parts.push('实心结构砖块，可用于封闭房间与隔断液气。');
      else if (def.objectLayer === 'door') parts.push('可通行的房间门禁 / 气闸隔断结构。');
      else if (def.isBridge) parts.push('跨越同层管线/线缆而不相交连接的桥梁。');
      else parts.push(`${def.name}（${def.enName}），${BUILD_RULE_LABEL[def.buildRule] || def.buildRule}。`);
    }
    return parts.join(' · ');
  }, [catalogBuilding, def]);

  const portSummary = useMemo(() => {
    if (!def.ports || def.ports.length === 0) return null;
    const counts = new Map<string, number>();
    for (const p of def.ports) {
      const label = PORT_SHORT[p.kind] || p.kind;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([k, n]) => (n > 1 ? `${k}×${n}` : k))
      .join(' · ');
  }, [def.ports]);

  const powerW = def.powerW ?? catalogBuilding?.powerW ?? 0;
  const heatKdtu = catalogBuilding?.heatKdtu ?? 0;

  return (
    <div
      data-testid="bp-build-info-card"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={
        inline
          ? 'w-[276px] max-w-[calc(100vw-400px)] shrink-0 rounded-xl border border-oni-border bg-oni-surface/95 shadow-xl backdrop-blur-sm text-xs overflow-hidden'
          : 'absolute bottom-3 left-3 z-20 w-[290px] max-w-[calc(100%-24px)] rounded-xl border border-oni-border bg-oni-surface/95 shadow-xl backdrop-blur-sm text-xs overflow-hidden'
      }
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-3 py-2 bg-oni-bg/70 border-b border-oni-border/80">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-oni-oxygen shrink-0" />
            <span className="font-bold text-oni-text-strong truncate">{def.name}</span>
            <span className="text-[10px] font-mono text-oni-text-subtle shrink-0">
              {def.width}×{def.height}
            </span>
          </div>
          <div className="text-[10px] text-oni-text-subtle truncate mt-0.5">
            {def.enName} · {BUILD_RULE_LABEL[def.buildRule] || def.buildRule}
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? '展开详情与选材' : '收起'}
            className="p-1 rounded hover:bg-oni-surface-hover text-oni-text-muted hover:text-oni-text-strong"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              title="退出放置 (Esc)"
              className="p-1 rounded hover:bg-oni-surface-hover text-oni-text-muted hover:text-oni-heat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="p-3 space-y-2.5 max-h-[340px] overflow-y-auto">
          {/* Purpose / Effect */}
          <div className="flex items-start gap-1.5 rounded-lg bg-oni-bg/60 border border-oni-border/70 px-2.5 py-2 text-[11px] leading-relaxed text-oni-text-body">
            <Info className="w-3.5 h-3.5 text-oni-oxygen shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div>{purposeText}</div>
              {(powerW !== 0 || heatKdtu !== 0 || portSummary) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono tabular-nums text-oni-text-muted pt-0.5">
                  {powerW !== 0 && (
                    <span className={powerW < 0 ? 'text-oni-bio' : 'text-amber-400'}>
                      <Zap className="w-2.5 h-2.5 inline -mt-0.5 mr-0.5" />
                      {powerW < 0 ? `发电 +${Math.abs(powerW)}W` : `耗电 ${powerW}W`}
                    </span>
                  )}
                  {heatKdtu !== 0 && (
                    <span className={heatKdtu < 0 ? 'text-oni-oxygen' : 'text-oni-heat'}>
                      {heatKdtu > 0 ? `+${heatKdtu}` : heatKdtu} kDTU/s
                    </span>
                  )}
                  {portSummary && <span className="text-oni-text-subtle">{portSummary}</span>}
                </div>
              )}
            </div>
          </div>

          {/* All Construction Material Slots (Primary + Secondary/Tertiary) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-oni-text-subtle">
                建造材料选择（全部槽位）
              </span>
              {resolved.constructionSlots.length > 0 && resolved.buildCostKg > 0 && (
                <span className="text-[10px] font-mono tabular-nums text-oni-text-muted">
                  总重 {formatMass(resolved.buildCostKg)}
                </span>
              )}
            </div>

            {resolved.constructionSlots.length === 0 || resolved.materialCategory === 'none' ? (
              <div className="px-2.5 py-1.5 rounded border border-oni-border/70 bg-oni-bg/40 text-[11px] text-oni-text-muted">
                自然地貌 / POI（无需建造材料）
              </div>
            ) : (
              <div className="space-y-1.5">
                {resolved.constructionSlots.map((slot, idx) => {
                  const catMeta = ONI_MATERIAL_CATEGORY_META[slot.category];
                  const selectableIds = getSelectableMaterialsForCategory(
                    slot.category,
                    enabledDlcs,
                    slot.defaultMaterialId,
                  );
                  const effMatId = resolveEffectiveSlotMaterialId(
                    { materialIds: selectedMaterialIds },
                    idx,
                    slot,
                  );
                  const amountText =
                    slot.category === 'fiber' && slot.unitCount
                      ? `${slot.unitCount} 单位`
                      : formatMass(slot.massKg);
                  return (
                    <div
                      key={`${slot.category}-${idx}`}
                      className="rounded-lg border border-oni-border/80 bg-oni-bg/45 p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-semibold text-oni-text-body">
                          {idx === 0 ? '主材料' : `材料 ${idx + 1}`} · {catMeta.label}
                        </span>
                        <span className="font-mono tabular-nums text-oni-text-strong shrink-0">
                          {amountText}
                          {slot.unitCount && slot.unitLabel && slot.category !== 'fiber'
                            ? ` (${slot.unitCount}${slot.unitLabel})`
                            : ''}
                        </span>
                      </div>
                      <select
                        data-testid={`bp-place-slot-mat-${idx}`}
                        value={effMatId}
                        disabled={selectableIds.length <= 1}
                        onChange={(e) => onChangeSlotMaterial(idx, e.target.value)}
                        className="w-full px-2 py-1 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text disabled:opacity-70"
                      >
                        {selectableIds.map((mid) => {
                          const bonus = getMaterialBuildBonusInfo(mid, enabledDlcs);
                          const hint = bonus?.optionHint ? ` · ${bonus.optionHint}` : '';
                          return (
                            <option key={mid} value={mid}>
                              {matMap[mid]?.name || mid}
                              {mid === slot.defaultMaterialId ? '（默认）' : ''}
                              {hint}
                            </option>
                          );
                        })}
                      </select>
                      {(() => {
                        const activeBonus = getMaterialBuildBonusInfo(effMatId, enabledDlcs);
                        if (!activeBonus?.detailLine) return null;
                        return (
                          <div
                            className={`text-[10px] leading-snug ${
                              activeBonus.overheatModC < 0
                                ? 'text-oni-heat'
                                : activeBonus.overheatModC >= 200 || activeBonus.decorPct >= 50
                                  ? 'text-oni-bio'
                                  : 'text-oni-text-subtle'
                            }`}
                          >
                            {activeBonus.detailLine}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
