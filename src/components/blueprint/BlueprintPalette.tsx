import React, { useMemo, useState } from 'react';
import { Check, Droplets, Search, Sparkles } from 'lucide-react';
import {
  BLUEPRINT_CATEGORY_META,
  CONDUIT_VARIANTS_BY_LAYER,
  CONDUIT_VARIANT_SPECS,
  getBlueprintLiquidMaterials,
  getLiquidVisualStyle,
} from '../../data/blueprintCatalog';
import type {
  BlueprintBuildingDef,
  BlueprintCategory,
  ConduitLayerType,
  ConduitVariantId,
  LiquidFillLevel,
} from '../../types/blueprint';
import type { DlcId } from '../../types/oni';
import type { BlueprintPendingChecklistItem } from '../../utils/blueprint/workbenchSync';
import { EntityIcon } from '../EntityIcon';

export type LiquidLockStampKind = 't_lock' | 'step_lock';

interface BlueprintPaletteProps {
  catalog: BlueprintBuildingDef[];
  enabledDlcs: DlcId[];
  activeCategory: BlueprintCategory;
  onChangeCategory: (cat: BlueprintCategory) => void;
  selectedDefId: string | null;
  onSelectBuilding: (def: BlueprintBuildingDef) => void;
  selectedConduitVariant: ConduitVariantId | null;
  onSelectConduit: (variant: ConduitVariantId, layer: ConduitLayerType) => void;
  selectedLiquidMaterialId: string;
  selectedLiquidMassKg: number;
  selectedLiquidFillLevel: LiquidFillLevel;
  isLiquidToolActive: boolean;
  onSelectLiquidBrush: (materialId: string, massKg: number, fillLevel: LiquidFillLevel) => void;
  onTriggerLiquidStamp: (kind: LiquidLockStampKind) => void;
  pendingChecklist: BlueprintPendingChecklistItem[];
  linkedModuleName?: string | null;
  onJumpSelectChecklistDef: (defId: string) => void;
}

const CATEGORY_TO_CONDUIT_LAYER: Partial<Record<BlueprintCategory, ConduitLayerType>> = {
  plumbing: 'liquid',
  ventilation: 'gas',
  power: 'power',
  automation: 'automation',
  shipping: 'conveyor',
};

const BUILD_RULE_LABEL: Record<string, string> = {
  OnFloor: '落地',
  OnCeiling: '吊顶',
  OnWall: '贴墙',
  Tile: '砖块',
  Backwall: '背景',
  Anywhere: '任意',
  InCorner: '角落',
  OnFloorOrWall: '地/墙',
};

const LIQUID_MASS_PRESETS: Array<{ label: string; massKg: number; fillLevel: LiquidFillLevel }> = [
  { label: '滴液水门 30g', massKg: 0.03, fillLevel: 'drop' },
  { label: '门封 300kg', massKg: 300, fillLevel: 'half' },
  { label: '满格液池 1t', massKg: 1000, fillLevel: 'full' },
];

export const BlueprintPalette: React.FC<BlueprintPaletteProps> = ({
  catalog,
  enabledDlcs,
  activeCategory,
  onChangeCategory,
  selectedDefId,
  onSelectBuilding,
  selectedConduitVariant,
  onSelectConduit,
  selectedLiquidMaterialId,
  selectedLiquidMassKg,
  selectedLiquidFillLevel,
  isLiquidToolActive,
  onSelectLiquidBrush,
  onTriggerLiquidStamp,
  pendingChecklist,
  linkedModuleName,
  onJumpSelectChecklistDef,
}) => {
  const [query, setQuery] = useState('');
  const [showChecklist, setShowChecklist] = useState(true);

  const liquids = useMemo(() => getBlueprintLiquidMaterials(enabledDlcs), [enabledDlcs]);

  const filteredBuildings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return catalog.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.enName.toLowerCase().includes(q) ||
          d.id.toLowerCase().includes(q) ||
          (d.gamePrefabId && d.gamePrefabId.toLowerCase().includes(q)),
      );
    }
    return catalog.filter((d) => d.category === activeCategory);
  }, [catalog, activeCategory, query]);

  const filteredLiquids = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return liquids;
    return liquids.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.enName.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q),
    );
  }, [liquids, query]);

  const conduitLayerForCat = CATEGORY_TO_CONDUIT_LAYER[activeCategory];
  const conduitVariants = useMemo(() => {
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return Object.values(CONDUIT_VARIANT_SPECS).filter(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          v.enName.toLowerCase().includes(q) ||
          v.shortName.toLowerCase().includes(q),
      );
    }
    if (!conduitLayerForCat) return [];
    return CONDUIT_VARIANTS_BY_LAYER[conduitLayerForCat].map((id) => CONDUIT_VARIANT_SPECS[id]);
  }, [conduitLayerForCat, query]);

  const remainingTotal = pendingChecklist.reduce((s, i) => s + i.remainingCount, 0);

  return (
    <aside className="w-[268px] shrink-0 h-full min-h-0 flex flex-col border-r border-oni-border bg-oni-surface overflow-hidden">
      {/* Search Bar */}
      <div className="p-2.5 border-b border-oni-border space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜全量建筑 / 4kW导线 / 液体…"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border border-oni-border bg-oni-bg text-oni-text placeholder:text-oni-text-subtle"
          />
        </div>

        {/* Category Grid */}
        {!query.trim() && (
          <div className="grid grid-cols-4 gap-1">
            {BLUEPRINT_CATEGORY_META.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={cat.label}
                  onClick={() => onChangeCategory(cat.id)}
                  className={`px-1.5 py-1 text-[11px] rounded border transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'bg-oni-oxygen/15 border-oni-oxygen/55 text-oni-oxygen font-semibold'
                      : 'bg-oni-bg/60 border-transparent text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Optional Workbench Pending Checklist */}
      {pendingChecklist.length > 0 && (
        <div className="border-b border-oni-border bg-oni-bg/50 shrink-0">
          <button
            type="button"
            onClick={() => setShowChecklist((v) => !v)}
            className="w-full px-3 py-1.5 flex items-center justify-between text-xs text-oni-text-strong hover:bg-oni-surface-hover"
          >
            <span className="font-semibold truncate">
              工作台待摆清单{linkedModuleName ? ` · ${linkedModuleName}` : ''}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-oni-oxygen shrink-0 ml-1">
              {remainingTotal > 0 ? `余 ${remainingTotal}` : '已摆齐'}
            </span>
          </button>
          {showChecklist && (
            <div className="px-2 pb-2 max-h-32 overflow-y-auto space-y-1">
              {pendingChecklist.map((item) => {
                const done = item.remainingCount === 0;
                return (
                  <button
                    key={item.defId}
                    type="button"
                    onClick={() => onJumpSelectChecklistDef(item.defId)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left text-xs transition-colors ${
                      selectedDefId === item.defId
                        ? 'bg-oni-oxygen/15 text-oni-oxygen'
                        : 'hover:bg-oni-surface-hover text-oni-text-body'
                    }`}
                  >
                    <span className="truncate flex items-center gap-1.5">
                      {done && <Check className="w-3 h-3 text-oni-bio shrink-0" />}
                      <span className={done ? 'line-through text-oni-text-subtle' : ''}>
                        {item.name}
                      </span>
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[11px] shrink-0 ${
                        done ? 'text-oni-bio' : 'text-oni-power font-semibold'
                      }`}
                    >
                      {item.placedCount}/{item.requiredCount}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Main Scrollable Palette Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
        {/* Liquid Placement & Water Lock Brushes */}
        {activeCategory === 'liquid_brush' && !query.trim() && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold text-oni-text-subtle">水门与液池快捷工具</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onTriggerLiquidStamp('t_lock')}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>T 型水门</span>
              </button>
              <button
                type="button"
                onClick={() => onTriggerLiquidStamp('step_lock')}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen transition-colors"
              >
                <Droplets className="w-3.5 h-3.5 shrink-0" />
                <span>阶梯水门</span>
              </button>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-oni-border/70">
              <div className="text-[11px] font-semibold text-oni-text-subtle">单格质量与液面档位</div>
              <div className="grid grid-cols-3 gap-1">
                {LIQUID_MASS_PRESETS.map((p) => {
                  const active =
                    isLiquidToolActive &&
                    selectedLiquidFillLevel === p.fillLevel &&
                    Math.abs(selectedLiquidMassKg - p.massKg) < 0.01;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        onSelectLiquidBrush(selectedLiquidMaterialId, p.massKg, p.fillLevel)
                      }
                      className={`px-1.5 py-1 rounded text-[11px] border transition-colors ${
                        active
                          ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                          : 'bg-oni-bg border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-oni-text-muted">自定义单格 kg</span>
                <input
                  type="number"
                  min={0.001}
                  max={10000}
                  step="any"
                  value={selectedLiquidMassKg}
                  onChange={(e) => {
                    const v = Math.max(0.001, Number(e.target.value) || 100);
                    const lv: LiquidFillLevel = v < 5 ? 'drop' : v < 500 ? 'half' : 'full';
                    onSelectLiquidBrush(selectedLiquidMaterialId, v, lv);
                  }}
                  className="w-24 px-2 py-1 text-right font-mono tabular-nums text-xs rounded border border-oni-border bg-oni-bg text-oni-text"
                />
              </div>
            </div>

            <div className="space-y-1 pt-1 border-t border-oni-border/70">
              <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
                <span className="font-semibold">可选液体介质（支持拖拽框选填池）</span>
                <span className="font-mono tabular-nums">{filteredLiquids.length} 种</span>
              </div>
              <div className="space-y-1">
                {filteredLiquids.map((m) => {
                  const style = getLiquidVisualStyle(m.id);
                  const active = isLiquidToolActive && selectedLiquidMaterialId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onSelectLiquidBrush(m.id, selectedLiquidMassKg, selectedLiquidFillLevel)
                      }
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                          : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded shrink-0 border border-white/30"
                        style={{
                          background: `linear-gradient(180deg, ${style.surface} 0%, ${style.fill} 45%)`,
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{m.name}</div>
                        <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums truncate">
                          {m.freezeTemp !== null ? `${m.freezeTemp}°C` : '—'} ~{' '}
                          {m.boilTemp !== null ? `${m.boilTemp}°C` : '—'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Conduit / Pipe / 5-Tier Power Wire Brushes */}
        {conduitVariants.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-oni-text-subtle">
              管线与线缆（拖拽画布正交铺设）
            </div>
            <div className="space-y-1">
              {conduitVariants.map((spec) => {
                const active = selectedConduitVariant === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => onSelectConduit(spec.id, spec.layer)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                      active
                        ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                        : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                    }`}
                  >
                    <span
                      className="w-5 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: spec.color,
                        boxShadow: spec.accentColor
                          ? `0 0 0 2px ${spec.accentColor}`
                          : undefined,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{spec.name}</div>
                      <div className="text-[11px] text-oni-text-subtle truncate">
                        {spec.maxWatts ? `上限 ${spec.maxWatts / 1000} kW · ` : ''}
                        {spec.massPerTileKg} kg/格
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Building List (All Catalog + Structural + Ranching + Bridges + Logic) */}
        {(activeCategory !== 'liquid_brush' || query.trim()) && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
              <span className="font-semibold">
                {query.trim() ? '匹配建筑与元件' : '建筑与设备'}
              </span>
              <span className="font-mono tabular-nums">{filteredBuildings.length} 项</span>
            </div>
            {filteredBuildings.length === 0 ? (
              <div className="py-6 text-center text-xs text-oni-text-subtle">
                未找到匹配的建筑或元件
              </div>
            ) : (
              <div className="space-y-1">
                {filteredBuildings.map((def) => {
                  const active = selectedDefId === def.id && !selectedConduitVariant && !isLiquidToolActive;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => onSelectBuilding(def)}
                      title={def.note || `${def.name} (${def.width}×${def.height})`}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                          : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                      }`}
                    >
                      <EntityIcon
                        category="building"
                        entityId={def.id}
                        iconKey={def.iconKey}
                        name={def.name}
                        size={28}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{def.name}</div>
                        <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums truncate">
                          {def.width}×{def.height} · {BUILD_RULE_LABEL[def.buildRule] || def.buildRule}
                          {def.powerW
                            ? ` · ${def.powerW > 0 ? `${def.powerW}W` : `+${Math.abs(def.powerW)}W`}`
                            : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
