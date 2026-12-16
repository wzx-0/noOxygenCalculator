import React, { useDeferredValue, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Columns,
  Info,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildings,
  getActiveGeysers,
  getActiveMaterials,
} from '../../data/activeCatalog';
import { CRITTERS } from '../../data/critters';
import {
  CULTIVATION_LABELS,
  formatTempRange,
  getCritterEnvSpec,
  getEffectivePlantEnvSpec,
} from '../../data/envSpecs';
import { calculateGeyserMetrics, createDefaultGeyserInstance } from '../../data/geysers';
import { MUTATED_PLANT_OPTIONS, WIKI_PLANTS } from '../../data/plants';
import type { DlcId, MaterialState, PlantMutationId } from '../../types/oni';
import {
  type AuditDomainId,
  type AuditSeverity,
  runFullDataAudit,
} from '../../utils/dataAudit';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getDlcMeta,
  getGeyserDisplay,
  getPlantDisplay,
} from '../../utils/entityDisplay';
import type { EntityIconCategory } from '../../utils/entityIcons';
import { canPlantMutate, computePlantEffectiveRates } from '../../utils/plantGrowth';
import { useDisplayPrefs } from '../../utils/uiPrefs';
import { EntityIcon } from '../EntityIcon';
import { EnvSpecLine } from '../EnvSpecLine';
import { ResponsiveSelect } from '../ResponsiveSelect';

interface MobileReferenceViewProps {
  enabledDlcs: DlcId[];
}

type RefTab = 'buildings' | 'critters' | 'plants' | 'geysers' | 'materials' | 'audit';

const TAB_LIST: Array<{ id: RefTab; label: string }> = [
  { id: 'buildings', label: '建筑' },
  { id: 'critters', label: '动物' },
  { id: 'plants', label: '植物' },
  { id: 'geysers', label: '间歇泉' },
  { id: 'materials', label: '相变' },
  { id: 'audit', label: '数据自检' },
];

const BUILDING_CAT_LABELS: Record<string, string> = {
  all: '全部类别',
  oxygen: '制氧',
  power: '电力',
  refining: '精炼加工',
  thermal_phase: '热力相变',
  food: '烹饪食品',
  ranching_farm: '养殖与农业',
  science_rad: '科研与辐射',
  bionic: '仿生',
  aquatic_prehistoric: '水生/史前',
  logistics: '物流泵送',
  utility: '控温与杂项',
};

const STATE_LABELS: Record<'all' | MaterialState, string> = {
  all: '全部物态',
  gas: '气体',
  liquid: '液体',
  solid: '固体',
  special: '特殊',
};

const AUDIT_ICON_CAT: Partial<Record<AuditDomainId, EntityIconCategory>> = {
  buildings: 'building',
  critters: 'critter',
  plants: 'plant',
  geysers: 'geyser',
};

function fmtFlowCompact(list: Array<{ materialId: string; amountPerCycle: number }>): string {
  if (list.length === 0) return '—';
  return list
    .slice(0, 3)
    .map((f) => `${MATERIAL_MAP[f.materialId]?.name || f.materialId} ${Number(f.amountPerCycle.toFixed(1))}`)
    .join(' + ');
}

export const MobileReferenceView: React.FC<MobileReferenceViewProps> = ({ enabledDlcs }) => {
  const { showEnvSpecs, showMachineDetails } = useDisplayPrefs();
  const [tab, setTab] = useState<RefTab>('buildings');
  const [search, setSearch] = useState('');
  const [onlyEnabledDlc, setOnlyEnabledDlc] = useState(true);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Per-tab filters
  const [buildingCat, setBuildingCat] = useState('all');
  const [critterHabitat, setCritterHabitat] = useState<'all' | 'land' | 'aquatic'>('all');
  const [materialState, setMaterialState] = useState<'all' | MaterialState>('all');
  const [auditSeverity, setAuditSeverity] = useState<'all' | AuditSeverity>('all');
  const [auditDomain, setAuditDomain] = useState<'all' | AuditDomainId>('all');
  const [plantMutationPreview, setPlantMutationPreview] = useState<PlantMutationId>('original');
  const spacedOutEnabled = enabledDlcs.includes('spaced_out');

  // Compare selection (max 4 per tab)
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const switchTab = (next: RefTab) => {
    setTab(next);
    setCompareIds([]);
    setCompareOpen(false);
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const deferredSearch = useDeferredValue(search);
  const q = deferredSearch.trim().toLowerCase();

  const activeGeysers = useMemo(() => getActiveGeysers(enabledDlcs), [enabledDlcs]);
  const geyserMetricsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateGeyserMetrics>>();
    for (const g of activeGeysers) {
      map.set(g.id, calculateGeyserMetrics(createDefaultGeyserInstance(g.id)));
    }
    return map;
  }, [activeGeysers]);

  const buildings = useMemo(() => {
    if (tab !== 'buildings') return [];
    const base = getActiveBuildings(enabledDlcs);
    return base.filter((b) => {
      if (onlyEnabledDlc && !enabledDlcs.includes(b.dlc)) return false;
      if (buildingCat !== 'all' && b.category !== buildingCat) return false;
      if (!q) return true;
      return `${b.name} ${b.enName} ${b.id} ${b.note || ''}`.toLowerCase().includes(q);
    });
  }, [tab, enabledDlcs, onlyEnabledDlc, buildingCat, q]);

  const critters = useMemo(() => {
    if (tab !== 'critters') return [];
    return CRITTERS.filter((c) => {
      if (onlyEnabledDlc && !enabledDlcs.includes(c.dlc)) return false;
      if (critterHabitat === 'land' && c.isAquatic) return false;
      if (critterHabitat === 'aquatic' && !c.isAquatic) return false;
      if (!q) return true;
      return `${c.name} ${c.enName} ${c.id}`.toLowerCase().includes(q);
    });
  }, [tab, enabledDlcs, onlyEnabledDlc, critterHabitat, q]);

  const plants = useMemo(() => {
    if (tab !== 'plants') return [];
    return WIKI_PLANTS.filter((p) => {
      if (onlyEnabledDlc && !enabledDlcs.includes(p.dlc)) return false;
      if (!q) return true;
      return `${p.name} ${p.enName} ${p.id} ${p.category}`.toLowerCase().includes(q);
    });
  }, [tab, enabledDlcs, onlyEnabledDlc, q]);

  const geysers = useMemo(() => {
    if (tab !== 'geysers') return [];
    return activeGeysers.filter((g) => {
      if (onlyEnabledDlc && !enabledDlcs.includes(g.dlc)) return false;
      if (!q) return true;
      const mat = MATERIAL_MAP[g.outputMaterialId]?.name || '';
      return `${g.name} ${g.enName} ${g.id} ${mat}`.toLowerCase().includes(q);
    });
  }, [tab, activeGeysers, enabledDlcs, onlyEnabledDlc, q]);

  const materials = useMemo(() => {
    if (tab !== 'materials') return [];
    return getActiveMaterials(enabledDlcs).filter((m) => {
      if (onlyEnabledDlc && !enabledDlcs.includes(m.dlc)) return false;
      if (materialState !== 'all' && m.state !== materialState) return false;
      if (!q) return true;
      return `${m.name} ${m.enName} ${m.id} ${m.category}`.toLowerCase().includes(q);
    });
  }, [tab, enabledDlcs, onlyEnabledDlc, materialState, q]);

  const auditReport = useMemo(
    () => (tab === 'audit' ? runFullDataAudit(enabledDlcs) : null),
    [tab, enabledDlcs],
  );
  const auditFindings = useMemo(() => {
    if (!auditReport) return [];
    return auditReport.domains
      .flatMap((d) => d.findings)
      .filter((f) => {
        if (auditDomain !== 'all' && f.domain !== auditDomain) return false;
        if (auditSeverity !== 'all' && f.severity !== auditSeverity) return false;
        if (!q) return true;
        return `${f.entityName} ${f.rule} ${f.detail}`.toLowerCase().includes(q);
      });
  }, [auditReport, auditDomain, auditSeverity, q]);

  const activeFilterCount =
    (onlyEnabledDlc ? 0 : 1) +
    (tab === 'buildings' && buildingCat !== 'all' ? 1 : 0) +
    (tab === 'critters' && critterHabitat !== 'all' ? 1 : 0) +
    (tab === 'materials' && materialState !== 'all' ? 1 : 0) +
    (tab === 'audit' && (auditDomain !== 'all' || auditSeverity !== 'all') ? 1 : 0);

  return (
    <div className="space-y-3 pb-16">
      {/* Single-Row Scrollable 6-Tab Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5">
        {TAB_LIST.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                active
                  ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent'
                  : 'border-oni-border bg-oni-surface text-oni-text-muted'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Search + Filter Bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-oni-text-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索名称、英文或属性..."
            className="w-full h-10 rounded-xl border border-oni-border bg-oni-surface pl-9 pr-8 text-sm text-oni-text-strong placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-oni-text-subtle"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
            activeFilterCount > 0
              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
              : 'border-oni-border bg-oni-surface text-oni-text-strong'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          筛选{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
      </div>

      {/* TAB 1: Buildings Card Stream */}
      {tab === 'buildings' && (
        <div className="space-y-2.5">
          <div className="text-xs text-oni-text-subtle px-0.5">
            共 {buildings.length} 项设备 · 点「对比」可并排比较最多 4 项
          </div>
          {buildings.map((b) => {
            const d = getBuildingDisplay(b);
            const compared = compareIds.includes(b.id);
            return (
              <div
                key={b.id}
                className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                  compared
                    ? 'border-oni-oxygen bg-oni-oxygen/5'
                    : 'border-oni-border bg-oni-surface'
                }`}
              >
                <div className="flex items-start gap-3">
                  <EntityIcon
                    category="building"
                    entityId={b.machineGroup || b.id}
                    iconKey={b.iconKey}
                    name={d.name}
                    accentColor={d.dlcColor}
                    size={44}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-oni-text-strong leading-snug">
                      {d.name}
                    </div>
                    <div className="text-xs text-oni-text-subtle mt-0.5">
                      <span style={{ color: d.dlcColor }}>{d.dlcShort}</span> ·{' '}
                      {BUILDING_CAT_LABELS[b.category] || b.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(b.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold shrink-0 ${
                      compared
                        ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted'
                    }`}
                  >
                    {compared ? '已选' : '对比'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums pt-1 border-t border-oni-border/60">
                  <div>
                    <span className="text-oni-text-subtle">电力：</span>
                    <span className={b.powerW < 0 ? 'text-oni-bio font-bold' : 'text-oni-power font-bold'}>
                      {b.powerW < 0 ? `发电 ${Math.abs(b.powerW)}W` : `${b.powerW}W`}
                    </span>
                  </div>
                  <div>
                    <span className="text-oni-text-subtle">热量：</span>
                    <span className={b.heatKdtu < 0 ? 'text-oni-oxygen font-bold' : 'text-oni-heat font-bold'}>
                      {b.heatKdtu >= 0 ? '+' : ''}
                      {b.heatKdtu} kDTU/s
                    </span>
                  </div>
                </div>

                {(b.inputs.length > 0 || b.outputs.length > 0) && (
                  <div className="text-xs text-oni-text-body space-y-0.5">
                    {b.inputs.length > 0 && (
                      <div className={showMachineDetails ? 'leading-relaxed' : 'truncate'}>
                        <span className="text-oni-text-subtle">输入：</span>
                        {showMachineDetails
                          ? b.inputs
                              .map(
                                (f) =>
                                  `${MATERIAL_MAP[f.materialId]?.name || f.materialId} ${Number(f.amountPerCycle.toFixed(1))}`,
                              )
                              .join(' + ')
                          : fmtFlowCompact(b.inputs)}
                      </div>
                    )}
                    {b.outputs.length > 0 && (
                      <div className={showMachineDetails ? 'leading-relaxed' : 'truncate'}>
                        <span className="text-oni-text-subtle">输出：</span>
                        {showMachineDetails
                          ? b.outputs
                              .map(
                                (f) =>
                                  `${MATERIAL_MAP[f.materialId]?.name || f.materialId} ${Number(f.amountPerCycle.toFixed(1))}`,
                              )
                              .join(' + ')
                          : fmtFlowCompact(b.outputs)}
                      </div>
                    )}
                  </div>
                )}

                {(showEnvSpecs || showMachineDetails) && b.note && (
                  <div className="text-xs text-oni-text-subtle leading-relaxed pt-1 border-t border-oni-border/50">
                    {b.note}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: Critters Card Stream */}
      {tab === 'critters' && (
        <div className="space-y-2.5">
          <div className="text-xs text-oni-text-subtle px-0.5">共 {critters.length} 种小动物</div>
          {critters.map((c) => {
            const d = getCritterDisplay(c);
            const env = getCritterEnvSpec(c.id);
            const compared = compareIds.includes(c.id);
            return (
              <div
                key={c.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  compared
                    ? 'border-oni-oxygen bg-oni-oxygen/5'
                    : 'border-oni-border bg-oni-surface'
                }`}
              >
                <div className="flex items-start gap-3">
                  <EntityIcon
                    category="critter"
                    entityId={c.id}
                    iconKey={c.iconKey}
                    name={d.name}
                    accentColor={d.dlcColor}
                    size={44}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-oni-text-strong">{d.name}</div>
                    <div className="text-xs text-oni-text-subtle mt-0.5">
                      <span style={{ color: d.dlcColor }}>{d.dlcShort}</span> ·{' '}
                      {c.isAquatic ? '水生' : '陆生'} · {c.tilesPerCritter} 格/只
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(c.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold shrink-0 ${
                      compared
                        ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted'
                    }`}
                  >
                    {compared ? '已选' : '对比'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-oni-border/60">
                  <div className="font-mono tabular-nums text-oni-text-body">
                    产蛋：{c.eggsPerCycleHappy > 0 ? `${(1 / c.eggsPerCycleHappy).toFixed(1)} 周期/枚` : '无'}
                  </div>
                  <div className="font-mono tabular-nums text-oni-text-body">
                    死产：{c.meatKgPerDeath} kg {MATERIAL_MAP[c.meatType]?.name || c.meatType}
                  </div>
                </div>

                {env && (showEnvSpecs ? (
                  <EnvSpecLine spec={env} compact />
                ) : (
                  <div className="text-xs text-oni-text-subtle">
                    适温 {formatTempRange(env.minTempC, env.maxTempC)} · {env.medium}
                  </div>
                ))}

                {showMachineDetails && c.diets.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-oni-border/50 text-xs text-oni-text-muted">
                    {c.diets.map((diet) => (
                      <div key={diet.id} className="leading-snug">
                        • {diet.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Plants Card Stream */}
      {tab === 'plants' && (
        <div className="space-y-2.5">
          {spacedOutEnabled && (
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-1.5">
              <div className="text-xs font-semibold text-oni-text-strong">
                眼冒金星 · 植物变异预览
              </div>
              <ResponsiveSelect
                mode="mobile"
                title="选择植物变异预览"
                searchable={false}
                value={plantMutationPreview}
                options={[
                  { value: 'original', label: '普通（无变异）', description: '按基础普通植物数值显示' },
                  ...MUTATED_PLANT_OPTIONS.map((m) => ({
                    value: m.id,
                    label: `${m.name} (${m.enName})`,
                    description: `${m.shortSummary} · 需 ≥${m.minRadiationRads} 拉德/周期`,
                  })),
                ]}
                onChange={(v) => setPlantMutationPreview(v as PlantMutationId)}
                className="w-full"
              />
            </div>
          )}
          <div className="text-xs text-oni-text-subtle px-0.5">共 {plants.length} 种植物</div>
          {plants.map((p) => {
            const d = getPlantDisplay(p);
            const activeMutation =
              spacedOutEnabled && plantMutationPreview !== 'original' && canPlantMutate(p)
                ? plantMutationPreview
                : undefined;
            const env = getEffectivePlantEnvSpec(p.id, activeMutation, spacedOutEnabled);
            const previewRates = computePlantEffectiveRates(p, {
              count: 1,
              wild: false,
              mutation: activeMutation,
              spacedOutEnabled,
            });
            const compared = compareIds.includes(p.id);
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  compared
                    ? 'border-oni-oxygen bg-oni-oxygen/5'
                    : 'border-oni-border bg-oni-surface'
                }`}
              >
                <div className="flex items-start gap-3">
                  <EntityIcon
                    category="plant"
                    entityId={p.id}
                    iconKey={p.iconKey}
                    name={d.name}
                    accentColor={d.dlcColor}
                    size={44}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5 flex-wrap">
                      <span>{d.name}</span>
                      {activeMutation && (
                        <span className="text-[11px] font-semibold text-oni-power">
                          · {previewRates.mutationSpec.name}
                        </span>
                      )}
                      {spacedOutEnabled && plantMutationPreview !== 'original' && !canPlantMutate(p) && (
                        <span className="text-[11px] font-normal text-oni-text-subtle">
                          · 不可变异
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-oni-text-subtle mt-0.5">
                      <span style={{ color: d.dlcColor }}>{d.dlcShort}</span> ·{' '}
                      {env ? CULTIVATION_LABELS[env.cultivationType].label : p.category}
                      {previewRates.effectiveGrowthCycles !== undefined
                        ? ` · 周期 ${Number(previewRates.effectiveGrowthCycles.toFixed(2))}`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(p.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold shrink-0 ${
                      compared
                        ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted'
                    }`}
                  >
                    {compared ? '已选' : '对比'}
                  </button>
                </div>

                {env && (showEnvSpecs ? (
                  <div className="pt-1 border-t border-oni-border/60">
                    <EnvSpecLine spec={env} compact />
                  </div>
                ) : (
                  <div className="text-xs text-oni-text-body pt-1 border-t border-oni-border/60">
                    适温 {formatTempRange(env.minTempC, env.maxTempC)} · {env.medium}
                    {env.lightLux ? ` · ${env.lightLux}` : ''}
                    {env.radiationNote ? ` · ${env.radiationNote}` : ''}
                  </div>
                ))}
                <div className="text-xs text-oni-text-subtle">{d.purpose}</div>
                {showMachineDetails && (previewRates.inputs.length > 0 || previewRates.outputs.length > 0) && (
                  <div className="text-xs font-mono text-oni-text-muted space-y-0.5 pt-1 border-t border-oni-border/50">
                    {previewRates.inputs.length > 0 && (
                      <div>耗：{fmtFlowCompact(previewRates.inputs)} kg/周期</div>
                    )}
                    {previewRates.outputs.length > 0 && (
                      <div>产：{fmtFlowCompact(previewRates.outputs)} kg/周期</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: Geysers Card Stream */}
      {tab === 'geysers' && (
        <div className="space-y-2.5">
          <div className="text-xs text-oni-text-subtle px-0.5">共 {geysers.length} 种间歇泉与火山</div>
          {geysers.map((g) => {
            const d = getGeyserDisplay(g);
            const m = geyserMetricsMap.get(g.id);
            const compared = compareIds.includes(g.id);
            return (
              <div
                key={g.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  compared
                    ? 'border-oni-oxygen bg-oni-oxygen/5'
                    : 'border-oni-border bg-oni-surface'
                }`}
              >
                <div className="flex items-start gap-3">
                  <EntityIcon
                    category="geyser"
                    entityId={g.id}
                    iconKey={g.iconKey}
                    name={d.name}
                    accentColor={d.dlcColor}
                    size={44}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-oni-text-strong">{d.name}</div>
                    <div className="text-xs text-oni-text-subtle mt-0.5">
                      <span style={{ color: d.dlcColor }}>{d.dlcShort}</span> · 产{' '}
                      {MATERIAL_MAP[g.outputMaterialId]?.name || g.outputMaterialId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(g.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold shrink-0 ${
                      compared
                        ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted'
                    }`}
                  >
                    {compared ? '已选' : '对比'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums pt-1 border-t border-oni-border/60">
                  <div className="text-oni-warm font-semibold">喷发温度：{g.outputTempC}°C</div>
                  <div className="text-oni-mod font-semibold">
                    典型均值：{m ? `${Math.round(m.overallAvgGs)} g/s` : '—'}
                  </div>
                </div>
                {showMachineDetails && m && (
                  <div className="text-xs font-mono text-oni-text-muted tabular-nums">
                    喷发 {g.defaultEruptionRateGs}g/s ({g.defaultEruptionDurationSec}s/{g.defaultEruptionPeriodSec}s) · 活跃 {g.defaultActiveCycles}/{g.defaultTotalPeriodCycles} 周期
                  </div>
                )}
                {(showEnvSpecs || showMachineDetails) && g.note && (
                  <div className="text-xs text-oni-text-subtle leading-relaxed">{g.note}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 5: Materials Phase-Change Card Stream */}
      {tab === 'materials' && (
        <div className="space-y-2.5">
          <div className="text-xs text-oni-text-subtle px-0.5">共 {materials.length} 种物质</div>
          {materials.map((m) => {
            const dlc = getDlcMeta(m.dlc);
            const compared = compareIds.includes(m.id);
            return (
              <div
                key={m.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  compared
                    ? 'border-oni-oxygen bg-oni-oxygen/5'
                    : 'border-oni-border bg-oni-surface'
                }`}
              >
                <div className="flex items-start gap-3">
                  <EntityIcon
                    category="material"
                    entityId={m.id}
                    iconKey={m.iconKey}
                    name={m.name}
                    accentColor={dlc.color}
                    size={44}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-oni-text-strong">{m.name}</div>
                    <div className="text-xs text-oni-text-subtle mt-0.5">
                      <span style={{ color: dlc.color }}>{dlc.short}</span> · {STATE_LABELS[m.state]} · {m.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(m.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold shrink-0 ${
                      compared
                        ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted'
                    }`}
                  >
                    {compared ? '已选' : '对比'}
                  </button>
                </div>

                {/* Phase-Change Chain */}
                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums pt-1 border-t border-oni-border/60">
                  <div>
                    <span className="text-oni-text-subtle">凝点：</span>
                    <span className="text-oni-oxygen font-semibold">
                      {m.freezeTemp !== null ? `${m.freezeTemp}°C` : '—'}
                    </span>
                    {m.freezeProduct && (
                      <span className="text-oni-text-subtle ml-1">→ {m.freezeProduct}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-oni-text-subtle">沸点：</span>
                    <span className="text-oni-heat font-semibold">
                      {m.boilTemp !== null ? `${m.boilTemp}°C` : '—'}
                    </span>
                    {m.boilProduct && (
                      <span className="text-oni-text-subtle ml-1">→ {m.boilProduct}</span>
                    )}
                  </div>
                  {showMachineDetails && (
                    <>
                      <div className="text-oni-text-muted">SHC {m.shc}</div>
                      <div className="text-oni-text-muted">TC {m.tc}</div>
                    </>
                  )}
                </div>
                {showEnvSpecs && m.note && (
                  <div className="text-xs text-oni-text-subtle leading-relaxed">{m.note}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 6: Data Self-Audit Card Stream */}
      {tab === 'audit' && auditReport && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3 text-center">
              <div className="text-xs text-oni-text-subtle">核验条目</div>
              <div className="text-lg font-mono font-bold text-oni-text-strong tabular-nums mt-0.5">
                {auditReport.totalEntities}
              </div>
            </div>
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3 text-center">
              <div className="text-xs text-oni-text-subtle">通过校验</div>
              <div className="text-lg font-mono font-bold text-oni-bio tabular-nums mt-0.5">
                {auditReport.passCount}
              </div>
            </div>
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3 text-center">
              <div className="text-xs text-oni-text-subtle">告警/异常</div>
              <div
                className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${
                  auditReport.errorCount + auditReport.warnCount > 0
                    ? 'text-oni-power'
                    : 'text-oni-bio'
                }`}
              >
                {auditReport.warnCount + auditReport.errorCount}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {auditFindings.length === 0 ? (
              <div className="rounded-xl border border-oni-border bg-oni-surface p-6 text-center space-y-1">
                <ShieldCheck className="w-7 h-7 text-oni-bio mx-auto" />
                <div className="text-sm font-semibold text-oni-text-strong">当前筛选下无异常记录</div>
              </div>
            ) : (
              auditFindings.slice(0, 80).map((f) => {
                const iconCat = AUDIT_ICON_CAT[f.domain];
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-oni-border bg-oni-surface p-3 flex items-start gap-2.5"
                  >
                    {iconCat ? (
                      <EntityIcon
                        category={iconCat}
                        entityId={f.entityId}
                        name={f.entityName}
                        size={36}
                        className="shrink-0 mt-0.5"
                      />
                    ) : f.severity === 'error' || f.severity === 'warn' ? (
                      <AlertTriangle className="w-5 h-5 text-oni-power shrink-0 mt-0.5" />
                    ) : f.severity === 'pass' ? (
                      <CheckCircle2 className="w-5 h-5 text-oni-bio shrink-0 mt-0.5" />
                    ) : (
                      <Info className="w-5 h-5 text-oni-oxygen shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-oni-text-strong truncate">
                          {f.entityName}
                        </span>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            f.severity === 'error'
                              ? 'text-oni-heat'
                              : f.severity === 'warn'
                                ? 'text-oni-power'
                                : f.severity === 'pass'
                                  ? 'text-oni-bio'
                                  : 'text-oni-oxygen'
                          }`}
                        >
                          {f.rule}
                        </span>
                      </div>
                      <p className="text-xs text-oni-text-muted leading-relaxed">{f.detail}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Floating Bottom Compare Bar */}
      {compareIds.length > 0 && tab !== 'audit' && (
        <div className="sticky bottom-2 z-20 rounded-xl border border-oni-oxygen bg-oni-surface/95 backdrop-blur-xs shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-oni-text-strong">
            <Columns className="w-4 h-4 text-oni-oxygen" />
            <span>已选 {compareIds.length}/4 项对比</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="px-2.5 py-1.5 rounded-lg text-xs text-oni-text-muted"
            >
              清空
            </button>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold"
            >
              查看对比
            </button>
          </div>
        </div>
      )}

      {/* Filter Bottom Sheet */}
      {filterSheetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] flex items-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setFilterSheetOpen(false)}
          >
            <div
              className="w-full max-h-[75dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-oni-border flex items-center justify-between">
                <h3 className="text-base font-bold text-oni-text-strong">筛选条件</h3>
                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(false)}
                  aria-label="关闭筛选"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 space-y-4 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => setOnlyEnabledDlc((v) => !v)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-oni-border bg-oni-bg flex items-center justify-between text-sm font-medium text-oni-text-strong"
                >
                  <span>仅显示当前已启用 DLC 内容</span>
                  {onlyEnabledDlc && <Check className="w-4 h-4 text-oni-oxygen" />}
                </button>

                {tab === 'buildings' && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-oni-text-muted">建筑类别</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {Object.entries(BUILDING_CAT_LABELS).map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setBuildingCat(k)}
                          className={`min-h-[38px] px-2 rounded-lg border text-xs font-medium ${
                            buildingCat === k
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'critters' && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-oni-text-muted">栖息环境</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { k: 'all' as const, label: '全部' },
                        { k: 'land' as const, label: '陆生' },
                        { k: 'aquatic' as const, label: '水生' },
                      ].map((o) => (
                        <button
                          key={o.k}
                          type="button"
                          onClick={() => setCritterHabitat(o.k)}
                          className={`min-h-[38px] rounded-lg border text-xs font-medium ${
                            critterHabitat === o.k
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'materials' && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-oni-text-muted">物质形态</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(Object.keys(STATE_LABELS) as Array<'all' | MaterialState>).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setMaterialState(k)}
                          className={`min-h-[38px] rounded-lg border text-xs font-medium ${
                            materialState === k
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          {STATE_LABELS[k]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'audit' && auditReport && (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-oni-text-muted">自检级别</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['all', 'error', 'warn', 'info', 'pass'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setAuditSeverity(s)}
                            className={`min-h-[38px] rounded-lg border text-xs font-medium ${
                              auditSeverity === s
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            {s === 'all' ? '全部' : s}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-oni-text-muted">自检模块</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAuditDomain('all')}
                          className={`min-h-[38px] rounded-lg border text-xs font-medium ${
                            auditDomain === 'all'
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          全部模块
                        </button>
                        {auditReport.domains.map((d) => (
                          <button
                            key={d.domain}
                            type="button"
                            onClick={() => setAuditDomain(d.domain)}
                            className={`min-h-[38px] rounded-lg border text-xs font-medium ${
                              auditDomain === d.domain
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(false)}
                  className="w-full min-h-[44px] rounded-xl bg-oni-oxygen text-oni-on-accent text-sm font-semibold"
                >
                  完成筛选
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Mobile Side-by-Side Comparison Bottom Sheet */}
      {compareOpen &&
        compareIds.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] flex items-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setCompareOpen(false)}
          >
            <div
              className="w-full max-h-[82dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-oni-border flex items-center justify-between">
                <h3 className="text-base font-bold text-oni-text-strong">
                  参数对比 ({compareIds.length} 项)
                </h3>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  aria-label="关闭对比"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-auto p-3">
                <div className="flex gap-2.5 min-w-max">
                  {compareIds.map((id) => {
                    if (tab === 'buildings') {
                      const b = buildings.find((x) => x.id === id);
                      if (!b) return null;
                      const d = getBuildingDisplay(b);
                      return (
                        <div
                          key={id}
                          className="w-44 shrink-0 rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <EntityIcon
                              category="building"
                              entityId={b.machineGroup || b.id}
                              iconKey={b.iconKey}
                              name={d.name}
                              size={36}
                            />
                            <div className="font-bold text-oni-text-strong leading-snug">
                              {d.name}
                            </div>
                          </div>
                          <div className="pt-2 border-t border-oni-border space-y-1 font-mono tabular-nums">
                            <div>电力：{b.powerW} W</div>
                            <div>热量：{b.heatKdtu} kDTU/s</div>
                          </div>
                          <div className="text-oni-text-muted">输入：{fmtFlowCompact(b.inputs)}</div>
                          <div className="text-oni-text-muted">输出：{fmtFlowCompact(b.outputs)}</div>
                        </div>
                      );
                    }
                    if (tab === 'materials') {
                      const m = materials.find((x) => x.id === id);
                      if (!m) return null;
                      return (
                        <div
                          key={id}
                          className="w-44 shrink-0 rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <EntityIcon
                              category="material"
                              entityId={m.id}
                              iconKey={m.iconKey}
                              name={m.name}
                              size={36}
                            />
                            <div className="font-bold text-oni-text-strong">{m.name}</div>
                          </div>
                          <div className="pt-2 border-t border-oni-border space-y-1 font-mono tabular-nums">
                            <div>凝点：{m.freezeTemp ?? '—'}°C</div>
                            <div>沸点：{m.boilTemp ?? '—'}°C</div>
                            <div>SHC：{m.shc}</div>
                            <div>TC：{m.tc}</div>
                          </div>
                        </div>
                      );
                    }
                    if (tab === 'critters') {
                      const c = critters.find((x) => x.id === id);
                      if (!c) return null;
                      const d = getCritterDisplay(c);
                      return (
                        <div
                          key={id}
                          className="w-44 shrink-0 rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <EntityIcon category="critter" entityId={c.id} iconKey={c.iconKey} name={d.name} size={36} />
                            <div className="font-bold text-oni-text-strong">{d.name}</div>
                          </div>
                          <div className="pt-2 border-t border-oni-border space-y-1 font-mono tabular-nums">
                            <div>空间：{c.tilesPerCritter} 格/只</div>
                            <div>产蛋：{c.eggsPerCycleHappy}/周期</div>
                            <div>肉量：{c.meatKgPerDeath} kg</div>
                          </div>
                        </div>
                      );
                    }
                    if (tab === 'plants') {
                      const p = plants.find((x) => x.id === id);
                      if (!p) return null;
                      const d = getPlantDisplay(p);
                      const activeMutation =
                        spacedOutEnabled && plantMutationPreview !== 'original' && canPlantMutate(p)
                          ? plantMutationPreview
                          : undefined;
                      const env = getEffectivePlantEnvSpec(p.id, activeMutation, spacedOutEnabled);
                      const previewRates = computePlantEffectiveRates(p, {
                        count: 1,
                        wild: false,
                        mutation: activeMutation,
                        spacedOutEnabled,
                      });
                      return (
                        <div
                          key={id}
                          className="w-44 shrink-0 rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <EntityIcon category="plant" entityId={p.id} iconKey={p.iconKey} name={d.name} size={36} />
                            <div className="font-bold text-oni-text-strong">
                              {d.name}
                              {activeMutation ? `·${previewRates.mutationSpec.name}` : ''}
                            </div>
                          </div>
                          <div className="pt-2 border-t border-oni-border space-y-1">
                            <div>温度：{env ? formatTempRange(env.minTempC, env.maxTempC) : '—'}</div>
                            <div>光照：{env?.lightLux || '无'}</div>
                            {env?.radiationNote && (
                              <div className="text-oni-power">{env.radiationNote}</div>
                            )}
                            <div>介质：{env?.medium || '—'}</div>
                            {previewRates.effectiveGrowthCycles !== undefined && (
                              <div>周期：{Number(previewRates.effectiveGrowthCycles.toFixed(2))}</div>
                            )}
                            <div className="text-oni-text-muted">{d.purpose}</div>
                          </div>
                        </div>
                      );
                    }
                    const g = geysers.find((x) => x.id === id);
                    if (!g) return null;
                    const d = getGeyserDisplay(g);
                    const m = geyserMetricsMap.get(g.id);
                    return (
                      <div
                        key={id}
                        className="w-44 shrink-0 rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <EntityIcon category="geyser" entityId={g.id} iconKey={g.iconKey} name={d.name} size={36} />
                          <div className="font-bold text-oni-text-strong">{d.name}</div>
                        </div>
                        <div className="pt-2 border-t border-oni-border space-y-1 font-mono tabular-nums">
                          <div>温度：{g.outputTempC}°C</div>
                          <div>均值：{m ? `${Math.round(m.overallAvgGs)} g/s` : '—'}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
