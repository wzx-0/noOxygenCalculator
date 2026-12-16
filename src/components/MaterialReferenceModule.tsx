import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  Columns,
  Info,
  Search,
  ShieldCheck,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildings,
  getActiveGeysers,
  getActiveMaterials,
  getVanillaBuildingBaseline,
  isIndustrialRevEnabled,
} from '../data/activeCatalog';
import { CRITTERS } from '../data/critters';
import { DLC_LIST } from '../data/dlcs';
import {
  CULTIVATION_LABELS,
  formatTempRange,
  getCritterEnvSpec,
  getEffectivePlantEnvSpec,
  getPlantEnvSpec,
  isWildOnlyPlant,
} from '../data/envSpecs';
import {
  calculateGeyserMetrics,
  createDefaultGeyserInstance,
  getGeotunerProfile,
} from '../data/geysers';
import { IR_SUBMODULES } from '../data/industrialRevolution';
import { PLANT_MUTATIONS, WIKI_PLANTS } from '../data/plants';
import { CultivationType, DlcId, MaterialState, PlantMutationId } from '../types/oni';
import { canPlantMutate, computePlantEffectiveRates } from '../utils/plantGrowth';
import {
  AuditDomainId,
  AuditSeverity,
  runFullDataAudit,
} from '../utils/dataAudit';
import type { EntityIconCategory } from '../utils/entityIcons';
import { EntityIcon } from './EntityIcon';
import { EnvSpecLine } from './EnvSpecLine';

const AUDIT_DOMAIN_TO_ICON_CATEGORY: Partial<Record<AuditDomainId, EntityIconCategory>> = {
  buildings: 'building',
  critters: 'critter',
  plants: 'plant',
  geysers: 'geyser',
};

interface MaterialReferenceModuleProps {
  enabledDlcs: DlcId[];
}

type ReferenceTab =
  | 'buildings'
  | 'critters'
  | 'plants'
  | 'geysers'
  | 'materials'
  | 'audit';

type MaterialSortKey = 'name' | 'freezeTemp' | 'boilTemp' | 'shc' | 'tc';
type BuildingSortKey = 'name' | 'powerW' | 'heatKdtu';
type CritterSortKey = 'name' | 'tilesPerCritter' | 'eggHappy';
type PlantSortKey = 'name' | 'minTemp' | 'maxTemp';
type GeyserSortKey = 'name' | 'outputTempC' | 'overallAvgGs';

const BUILDING_CATEGORY_LABELS: Record<string, string> = {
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

const GEYSER_CATEGORY_LABELS: Record<string, string> = {
  all: '全部类别',
  water: '水源/蒸汽',
  gas: '气体喷孔',
  metal_volcano: '金属火山',
  volcano_oil: '油/硫/岩浆',
};

function fmtFlowList(
  list: Array<{ materialId: string; amountPerCycle: number }>,
): string {
  if (list.length === 0) return '—';
  return list
    .map((f) => {
      const m = MATERIAL_MAP[f.materialId];
      const name = m?.name || f.materialId;
      const unit =
        m?.unitType === 'kcal'
          ? 'kcal'
          : m?.unitType === 'radbolt'
            ? '粒子'
            : m?.unitType === 'power_bank'
              ? '块'
              : m?.unitType === 'unit'
                ? '份'
                : 'kg';
      const val =
        f.amountPerCycle >= 100
          ? Math.round(f.amountPerCycle).toLocaleString('en-US')
          : Number(f.amountPerCycle.toFixed(2)).toString();
      return `${name} ${val}${unit}`;
    })
    .join(' · ');
}

export const MaterialReferenceModule: React.FC<MaterialReferenceModuleProps> = ({
  enabledDlcs,
}) => {
  const [activeTab, setActiveTab] = useState<ReferenceTab>('buildings');
  const [query, setQuery] = useState('');
  const [respectGlobalDlc, setRespectGlobalDlc] = useState(false);

  // Per-tab filters & sorting
  const [buildingCategory, setBuildingCategory] = useState<string>('all');
  const [buildingModFilter, setBuildingModFilter] = useState<'all' | 'ir_only' | 'ir_overridden'>('all');
  const [buildingSubmodule, setBuildingSubmodule] = useState<string>('all');
  const [buildingSort, setBuildingSort] = useState<BuildingSortKey>('name');
  const [buildingAsc, setBuildingAsc] = useState(true);

  const [critterHabitat, setCritterHabitat] = useState<'all' | 'land' | 'aquatic'>('all');
  const [critterCultFilter, setCritterCultFilter] = useState<'all' | CultivationType>('all');
  const [critterSort, setCritterSort] = useState<CritterSortKey>('name');
  const [critterAsc, setCritterAsc] = useState(true);

  const [plantCultFilter, setPlantCultFilter] = useState<'all' | CultivationType>('all');
  const [plantSort, setPlantSort] = useState<PlantSortKey>('name');
  const [plantAsc, setPlantAsc] = useState(true);
  const [plantPreviewMutation, setPlantPreviewMutation] = useState<PlantMutationId>('original');
  const spacedOutEnabled = enabledDlcs.includes('spaced_out');

  const [geyserCategory, setGeyserCategory] = useState<string>('all');
  const [geyserSort, setGeyserSort] = useState<GeyserSortKey>('overallAvgGs');
  const [geyserAsc, setGeyserAsc] = useState(false);

  const [stateFilter, setStateFilter] = useState<'all' | MaterialState>('all');
  const [matModOnly, setMatModOnly] = useState<boolean>(false);
  const [matSortKey, setMatSortKey] = useState<MaterialSortKey>('shc');
  const [matSortAsc, setMatSortAsc] = useState(false);

  // Audit filters
  const [auditDomainFilter, setAuditDomainFilter] = useState<'all' | AuditDomainId>('all');
  const [auditSeverityFilter, setAuditSeverityFilter] = useState<'all' | 'issues' | AuditSeverity>('all');

  // Comparison selections (max 4 per tab)
  const [compareIds, setCompareIds] = useState<Record<string, string[]>>({});

  const irEnabled = useMemo(() => isIndustrialRevEnabled(enabledDlcs), [enabledDlcs]);
  const activeBuildings = useMemo(() => getActiveBuildings(enabledDlcs), [enabledDlcs]);
  const activeGeysers = useMemo(() => getActiveGeysers(enabledDlcs), [enabledDlcs]);
  const activeMaterials = useMemo(() => getActiveMaterials(enabledDlcs), [enabledDlcs]);

  const overriddenBuildingCount = useMemo(
    () => activeBuildings.filter((b) => Boolean(b.vanillaOverrideSummary)).length,
    [activeBuildings],
  );
  const irAddedBuildingCount = useMemo(
    () => activeBuildings.filter((b) => b.dlc === 'industrial_rev').length,
    [activeBuildings],
  );

  const dlcNameMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.shortName])),
    [],
  );
  const dlcColorMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.accentColor])),
    [],
  );
  const activeBuildingById = useMemo(
    () => Object.fromEntries(activeBuildings.map((b) => [b.id, b])),
    [activeBuildings],
  );

  const auditReport = useMemo(() => runFullDataAudit(enabledDlcs), [enabledDlcs]);

  const currentCompareIds = compareIds[activeTab] || [];

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      const list = prev[activeTab] || [];
      if (list.includes(id)) {
        return { ...prev, [activeTab]: list.filter((x) => x !== id) };
      }
      if (list.length >= 4) return prev;
      return { ...prev, [activeTab]: [...list, id] };
    });
  };

  const clearCompare = () => {
    setCompareIds((prev) => ({ ...prev, [activeTab]: [] }));
  };

  const deferredQuery = useDeferredValue(query);
  const qLower = deferredQuery.trim().toLowerCase();

  const baseGeyserRows = useMemo(
    () =>
      activeGeysers.map((g) => ({
        spec: g,
        metrics: calculateGeyserMetrics(createDefaultGeyserInstance(g.id)),
        tuner: getGeotunerProfile(g),
      })),
    [activeGeysers],
  );

  // 1. Buildings filtered
  const filteredBuildings = useMemo(() => {
    if (activeTab !== 'buildings') return [];
    return activeBuildings.filter((b) => {
      if (respectGlobalDlc && !enabledDlcs.includes(b.dlc)) return false;
      if (buildingCategory !== 'all' && b.category !== buildingCategory) return false;
      if (irEnabled) {
        if (buildingModFilter === 'ir_only' && b.dlc !== 'industrial_rev') return false;
        if (buildingModFilter === 'ir_overridden' && !b.vanillaOverrideSummary) return false;
        if (buildingSubmodule !== 'all' && b.modSubmodule !== buildingSubmodule) return false;
      }
      if (!qLower) return true;
      return (
        b.name.toLowerCase().includes(qLower) ||
        b.enName.toLowerCase().includes(qLower) ||
        (b.note && b.note.toLowerCase().includes(qLower)) ||
        (b.modSubmodule && b.modSubmodule.toLowerCase().includes(qLower)) ||
        (b.vanillaOverrideSummary && b.vanillaOverrideSummary.toLowerCase().includes(qLower)) ||
        b.inputs.some((i) => (MATERIAL_MAP[i.materialId]?.name || i.materialId).toLowerCase().includes(qLower)) ||
        b.outputs.some((o) => (MATERIAL_MAP[o.materialId]?.name || o.materialId).toLowerCase().includes(qLower))
      );
    }).sort((a, b) => {
      let diff = 0;
      if (buildingSort === 'name') diff = a.name.localeCompare(b.name, 'zh-CN');
      else diff = a[buildingSort] - b[buildingSort];
      return buildingAsc ? diff : -diff;
    });
  }, [
    activeTab,
    activeBuildings,
    respectGlobalDlc,
    enabledDlcs,
    buildingCategory,
    irEnabled,
    buildingModFilter,
    buildingSubmodule,
    qLower,
    buildingSort,
    buildingAsc,
  ]);

  // 2. Critters filtered
  const filteredCritters = useMemo(() => {
    if (activeTab !== 'critters') return [];
    return CRITTERS.filter((c) => {
      if (respectGlobalDlc && !enabledDlcs.includes(c.dlc)) return false;
      if (critterHabitat === 'land' && c.isAquatic) return false;
      if (critterHabitat === 'aquatic' && !c.isAquatic) return false;
      const env = getCritterEnvSpec(c.id);
      if (critterCultFilter !== 'all' && env?.cultivationType !== critterCultFilter) return false;
      if (!qLower) return true;
      return (
        c.name.toLowerCase().includes(qLower) ||
        c.enName.toLowerCase().includes(qLower) ||
        (env?.medium.toLowerCase().includes(qLower) ?? false) ||
        c.diets.some(
          (d) =>
            d.label.toLowerCase().includes(qLower) ||
            d.outputs.some((o) => (MATERIAL_MAP[o.materialId]?.name || o.materialId).toLowerCase().includes(qLower)),
        ) ||
        (c.shearingOutputs || []).some((s) =>
          (MATERIAL_MAP[s.materialId]?.name || s.materialId).toLowerCase().includes(qLower),
        )
      );
    }).sort((a, b) => {
      let diff = 0;
      if (critterSort === 'name') diff = a.name.localeCompare(b.name, 'zh-CN');
      else if (critterSort === 'tilesPerCritter') diff = a.tilesPerCritter - b.tilesPerCritter;
      else {
        const ai = a.eggsPerCycleHappy > 0 ? 1 / a.eggsPerCycleHappy : 9999;
        const bi = b.eggsPerCycleHappy > 0 ? 1 / b.eggsPerCycleHappy : 9999;
        diff = ai - bi;
      }
      return critterAsc ? diff : -diff;
    });
  }, [activeTab, respectGlobalDlc, enabledDlcs, critterHabitat, critterCultFilter, qLower, critterSort, critterAsc]);

  // 3. Plants filtered
  const filteredPlants = useMemo(() => {
    if (activeTab !== 'plants') return [];
    return WIKI_PLANTS.filter((p) => {
      if (respectGlobalDlc && !enabledDlcs.includes(p.dlc)) return false;
      const env = getPlantEnvSpec(p.id);
      if (plantCultFilter !== 'all' && env?.cultivationType !== plantCultFilter) return false;
      if (!qLower) return true;
      return (
        p.name.toLowerCase().includes(qLower) ||
        p.enName.toLowerCase().includes(qLower) ||
        p.category.toLowerCase().includes(qLower) ||
        (env?.medium.toLowerCase().includes(qLower) ?? false) ||
        p.inputs.some((i) => (MATERIAL_MAP[i.materialId]?.name || i.materialId).toLowerCase().includes(qLower)) ||
        p.outputs.some((o) => (MATERIAL_MAP[o.materialId]?.name || o.materialId).toLowerCase().includes(qLower))
      );
    }).sort((a, b) => {
      const ea = getPlantEnvSpec(a.id);
      const eb = getPlantEnvSpec(b.id);
      let diff = 0;
      if (plantSort === 'name') diff = a.name.localeCompare(b.name, 'zh-CN');
      else if (plantSort === 'minTemp') diff = (ea?.minTempC ?? 0) - (eb?.minTempC ?? 0);
      else diff = (ea?.maxTempC ?? 0) - (eb?.maxTempC ?? 0);
      return plantAsc ? diff : -diff;
    });
  }, [activeTab, respectGlobalDlc, enabledDlcs, plantCultFilter, qLower, plantSort, plantAsc]);

  // 4. Geysers filtered (reusing memoized default metrics)
  const geyserRows = useMemo(() => {
    if (activeTab !== 'geysers') return [];
    return baseGeyserRows
      .filter(({ spec, tuner }) => {
        if (respectGlobalDlc && !enabledDlcs.includes(spec.dlc)) return false;
        if (geyserCategory !== 'all' && spec.category !== geyserCategory) return false;
        if (!qLower) return true;
        const outName = MATERIAL_MAP[spec.outputMaterialId]?.name || spec.outputMaterialId;
        const tunerName = MATERIAL_MAP[tuner.materialId]?.name || tuner.materialId;
        return (
          spec.name.toLowerCase().includes(qLower) ||
          spec.enName.toLowerCase().includes(qLower) ||
          outName.toLowerCase().includes(qLower) ||
          tunerName.toLowerCase().includes(qLower) ||
          (spec.modSubmodule && spec.modSubmodule.toLowerCase().includes(qLower)) ||
          spec.note.toLowerCase().includes(qLower)
        );
      })
      .sort((a, b) => {
        let diff = 0;
        if (geyserSort === 'name') diff = a.spec.name.localeCompare(b.spec.name, 'zh-CN');
        else if (geyserSort === 'outputTempC') diff = a.spec.outputTempC - b.spec.outputTempC;
        else diff = (a.metrics?.overallAvgGs ?? 0) - (b.metrics?.overallAvgGs ?? 0);
        return geyserAsc ? diff : -diff;
      });
  }, [activeTab, baseGeyserRows, respectGlobalDlc, enabledDlcs, geyserCategory, qLower, geyserSort, geyserAsc]);

  // 5. Materials filtered
  const filteredMaterials = useMemo(() => {
    if (activeTab !== 'materials') return [];
    return activeMaterials.filter((m) => {
      if (respectGlobalDlc && !enabledDlcs.includes(m.dlc)) return false;
      if (stateFilter !== 'all' && m.state !== stateFilter) return false;
      if (irEnabled && matModOnly && m.dlc !== 'industrial_rev') return false;
      if (!qLower) return true;
      return (
        m.name.toLowerCase().includes(qLower) ||
        m.enName.toLowerCase().includes(qLower) ||
        m.category.toLowerCase().includes(qLower) ||
        (m.note && m.note.toLowerCase().includes(qLower)) ||
        (m.hazardNote && m.hazardNote.toLowerCase().includes(qLower)) ||
        (m.boilProduct && m.boilProduct.toLowerCase().includes(qLower)) ||
        (m.freezeProduct && m.freezeProduct.toLowerCase().includes(qLower))
      );
    }).sort((a, b) => {
      let diff = 0;
      if (matSortKey === 'name') diff = a.name.localeCompare(b.name, 'zh-CN');
      else diff = (a[matSortKey] ?? -9999) - (b[matSortKey] ?? -9999);
      return matSortAsc ? diff : -diff;
    });
  }, [activeTab, activeMaterials, respectGlobalDlc, enabledDlcs, stateFilter, irEnabled, matModOnly, qLower, matSortKey, matSortAsc]);

  // 6. Audit findings filtered
  const filteredAuditFindings = useMemo(() => {
    if (activeTab !== 'audit') return [];
    const domains =
      auditDomainFilter === 'all'
        ? auditReport.domains
        : auditReport.domains.filter((d) => d.domain === auditDomainFilter);
    return domains
      .flatMap((d) => d.findings)
      .filter((f) => {
        if (auditSeverityFilter === 'issues') {
          if (f.severity !== 'error' && f.severity !== 'warn') return false;
        } else if (auditSeverityFilter !== 'all' && f.severity !== auditSeverityFilter) {
          return false;
        }
        if (!qLower) return true;
        return (
          f.entityName.toLowerCase().includes(qLower) ||
          f.entityId.toLowerCase().includes(qLower) ||
          f.rule.toLowerCase().includes(qLower) ||
          f.detail.toLowerCase().includes(qLower)
        );
      });
  }, [activeTab, auditReport, auditDomainFilter, auditSeverityFilter, qLower]);

  const TABS: Array<{ id: ReferenceTab; label: string; count: number }> = [
    { id: 'buildings', label: '建筑配方', count: activeBuildings.length },
    { id: 'critters', label: '小动物', count: CRITTERS.length },
    { id: 'plants', label: '植物', count: WIKI_PLANTS.length },
    { id: 'geysers', label: '间歇泉', count: activeGeysers.length },
    { id: 'materials', label: '物质相变', count: activeMaterials.length },
    { id: 'audit', label: '一致性自检', count: auditReport.totalChecks },
  ];

  // Side-by-side comparison renderer (for 2..4 selected items in tabs 1..5)
  const renderComparisonStrip = () => {
    if (activeTab === 'audit' || currentCompareIds.length === 0) return null;

    return (
      <div className="rounded-lg border border-oni-oxygen/45 bg-oni-surface-alt overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-oni-border bg-oni-bg">
          <div className="flex items-center gap-2 text-xs">
            <Columns className="w-3.5 h-3.5 text-oni-oxygen" />
            <span className="font-semibold text-oni-text-strong">
              横向对比 ({currentCompareIds.length} / 4)
            </span>
            {currentCompareIds.length === 1 && (
              <span className="text-oni-text-muted">请再勾选至少 1 项进行并排对比</span>
            )}
          </div>
          <button
            type="button"
            onClick={clearCompare}
            className="inline-flex items-center gap-1 text-xs text-oni-text-muted hover:text-oni-text-strong whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            清空对比
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-oni-border text-xs text-oni-text-muted">
                <th className="py-2 px-4 w-32 bg-oni-bg/60">对比维度</th>
                {currentCompareIds.map((id) => {
                  const bItem = activeTab === 'buildings' ? activeBuildings.find((x) => x.id === id) : undefined;
                  const cItem = activeTab === 'critters' ? CRITTERS.find((x) => x.id === id) : undefined;
                  const pItem = activeTab === 'plants' ? WIKI_PLANTS.find((x) => x.id === id) : undefined;
                  const gItem = activeTab === 'geysers' ? activeGeysers.find((x) => x.id === id) : undefined;
                  const mItem = activeTab === 'materials' ? activeMaterials.find((x) => x.id === id) : undefined;
                  const title = bItem?.name || cItem?.name || pItem?.name || gItem?.name || mItem?.name;
                  const iconCat: EntityIconCategory =
                    activeTab === 'buildings'
                      ? 'building'
                      : activeTab === 'critters'
                        ? 'critter'
                        : activeTab === 'plants'
                          ? 'plant'
                          : activeTab === 'geysers'
                            ? 'geyser'
                            : 'material';
                  const iconEntityId = bItem ? bItem.machineGroup || bItem.id : id;
                  const iconKey = bItem?.iconKey || cItem?.iconKey || pItem?.iconKey || gItem?.iconKey || mItem?.iconKey;
                  const accent = dlcColorMap[(bItem || cItem || pItem || gItem || mItem)?.dlc || 'base'];
                  return (
                    <th key={id} className="py-2 px-3 font-semibold text-oni-text-strong min-w-[180px]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <EntityIcon
                            category={iconCat}
                            entityId={iconEntityId}
                            iconKey={iconKey}
                            name={title || id}
                            accentColor={accent}
                            size={32}
                          />
                          <span className="truncate">{title || id}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleCompare(id)}
                          className="text-oni-text-subtle hover:text-oni-heat shrink-0"
                          aria-label={`移除对比 ${title}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-oni-border">
              {activeTab === 'buildings' && (() => {
                const items = currentCompareIds
                  .map((id) => activeBuildings.find((x) => x.id === id))
                  .filter((x): x is (typeof activeBuildings)[number] => Boolean(x));
                return (
                  <>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">电力 / 热通量</td>
                      {items.map((b) => (
                        <td key={b.id} className="py-2 px-3 font-mono tabular-nums">
                          <span className={b.powerW < 0 ? 'text-oni-bio' : 'text-oni-power'}>
                            {b.powerW < 0 ? `发 ${-b.powerW} W` : `${b.powerW} W`}
                          </span>
                          {' · '}
                          <span className="text-oni-text-body">{b.heatKdtu} kDTU/s</span>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">输入 (/周期)</td>
                      {items.map((b) => (
                        <td key={b.id} className="py-2 px-3 text-oni-warm">
                          {fmtFlowList(b.inputs)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">输出 (/周期)</td>
                      {items.map((b) => (
                        <td key={b.id} className="py-2 px-3 text-oni-bio">
                          {fmtFlowList(b.outputs)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">版本 / 模组差异</td>
                      {items.map((b) => (
                        <td key={b.id} className="py-2 px-3 text-oni-text-muted">
                          <div>
                            {dlcNameMap[b.dlc]}
                            {b.modSubmodule ? ` · ${b.modSubmodule}` : ''}
                            {' · '}
                            {b.supportCategory ? `支持 U60 辅助` : '无辅助加成'}
                          </div>
                          {b.vanillaOverrideSummary && (
                            <div className="text-xs text-oni-mod mt-0.5">
                              改写：{b.vanillaOverrideSummary}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                  </>
                );
              })()}

              {activeTab === 'critters' && (() => {
                const items = currentCompareIds
                  .map((id) => CRITTERS.find((x) => x.id === id))
                  .filter((x): x is (typeof CRITTERS)[number] => Boolean(x));
                return (
                  <>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">产蛋周期 (满幸/野)</td>
                      {items.map((c) => (
                        <td key={c.id} className="py-2 px-3 font-mono tabular-nums text-oni-power">
                          {c.eggsPerCycleHappy > 0
                            ? `${(1 / c.eggsPerCycleHappy).toFixed(1)}c / ${(1 / c.eggsPerCycleWild).toFixed(1)}c`
                            : '不产蛋'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">空间 / 产肉</td>
                      {items.map((c) => (
                        <td key={c.id} className="py-2 px-3 font-mono tabular-nums text-oni-text">
                          {c.tilesPerCritter} 格/只 · {c.meatKgPerDeath} kg {MATERIAL_MAP[c.meatType]?.name}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">适宜环境</td>
                      {items.map((c) => {
                        const env = getCritterEnvSpec(c.id);
                        return (
                          <td key={c.id} className="py-2 px-3 text-oni-text-body">
                            {env ? `${formatTempRange(env.minTempC, env.maxTempC)} · ${env.medium}` : '—'}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">主食谱与产物</td>
                      {items.map((c) => (
                        <td key={c.id} className="py-2 px-3 text-oni-text-muted">
                          {c.diets[0]?.label || '—'}
                        </td>
                      ))}
                    </tr>
                  </>
                );
              })()}

              {activeTab === 'plants' && (() => {
                const items = currentCompareIds
                  .map((id) => WIKI_PLANTS.find((x) => x.id === id))
                  .filter((x): x is (typeof WIKI_PLANTS)[number] => Boolean(x));
                return (
                  <>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">温度 / 介质</td>
                      {items.map((p) => {
                        const env = getEffectivePlantEnvSpec(
                          p.id,
                          plantPreviewMutation,
                          spacedOutEnabled,
                        );
                        return (
                          <td key={p.id} className="py-2 px-3 font-mono tabular-nums text-oni-text">
                            {env ? `${formatTempRange(env.minTempC, env.maxTempC)} · ${env.medium}` : '—'}
                            {env?.radiationNote && (
                              <span className="ml-1 text-oni-rad">· 辐射 {env.radiationNote}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">培育口径 / 占格</td>
                      {items.map((p) => {
                        const env = getEffectivePlantEnvSpec(
                          p.id,
                          plantPreviewMutation,
                          spacedOutEnabled,
                        );
                        const cult = env ? CULTIVATION_LABELS[env.cultivationType] : null;
                        return (
                          <td key={p.id} className="py-2 px-3">
                            <span style={{ color: cult?.color }}>{cult?.label || '—'}</span>
                            <span className="text-oni-text-muted"> · {env?.tileOrSpace || '—'}</span>
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">施肥 / 灌溉 (/周期)</td>
                      {items.map((p) => {
                        const rates = computePlantEffectiveRates(p, {
                          count: 1,
                          mutation: plantPreviewMutation,
                          spacedOutEnabled,
                        });
                        return (
                          <td key={p.id} className="py-2 px-3 text-oni-warm">
                            {isWildOnlyPlant(p.id) ? '仅野生 · 零肥零水' : fmtFlowList(rates.inputs)}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">产出 (/周期)</td>
                      {items.map((p) => {
                        const rates = computePlantEffectiveRates(p, {
                          count: 1,
                          mutation: plantPreviewMutation,
                          spacedOutEnabled,
                        });
                        return (
                          <td key={p.id} className="py-2 px-3 text-oni-bio">
                            {fmtFlowList(rates.outputs)}
                          </td>
                        );
                      })}
                    </tr>
                  </>
                );
              })()}

              {activeTab === 'geysers' && (() => {
                const items = currentCompareIds
                  .map((id) => baseGeyserRows.find((x) => x.spec.id === id))
                  .filter((x): x is (typeof baseGeyserRows)[number] => Boolean(x));
                return (
                  <>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">产物 / 温度</td>
                      {items.map(({ spec }) => (
                        <td key={spec.id} className="py-2 px-3 font-mono tabular-nums text-oni-text">
                          {MATERIAL_MAP[spec.outputMaterialId]?.name} · {spec.outputTempC}°C
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">默认全周期均值</td>
                      {items.map(({ spec, metrics }) => (
                        <td key={spec.id} className="py-2 px-3 font-mono tabular-nums text-oni-bio">
                          {metrics ? `${metrics.overallAvgGs.toFixed(1)} g/s (${metrics.overallKgPerCycle.toFixed(0)} kg/c)` : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">调谐耗材 / 升温</td>
                      {items.map(({ spec, tuner }) => (
                        <td key={spec.id} className="py-2 px-3 text-oni-text-body">
                          {MATERIAL_MAP[tuner.materialId]?.name || tuner.materialId} (+{tuner.tempBoostPerTunerC}°C/台)
                        </td>
                      ))}
                    </tr>
                  </>
                );
              })()}

              {activeTab === 'materials' && (() => {
                const items = currentCompareIds
                  .map((id) => activeMaterials.find((x) => x.id === id))
                  .filter((x): x is (typeof activeMaterials)[number] => Boolean(x));
                return (
                  <>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">凝固 / 沸点</td>
                      {items.map((m) => (
                        <td key={m.id} className="py-2 px-3 font-mono tabular-nums">
                          <span className="text-oni-oxygen">{m.freezeTemp !== null ? `${m.freezeTemp}°C` : '—'}</span>
                          {' / '}
                          <span className="text-oni-heat">{m.boilTemp !== null ? `${m.boilTemp}°C` : '—'}</span>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-oni-text-muted">比热容 SHC / 导热 TC</td>
                      {items.map((m) => (
                        <td key={m.id} className="py-2 px-3 font-mono tabular-nums">
                          <span className="text-oni-bio">{m.shc.toFixed(3)}</span>
                          {' · '}
                          <span className="text-oni-power">{m.tc.toFixed(3)}</span>
                        </td>
                      ))}
                    </tr>
                  </>
                );
              })()}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-oni-text-strong tracking-tight">
            全量数据速查与一致性自检中心
          </h1>
          <p className="text-xs text-oni-text-muted mt-1">
            覆盖当前启用库 {activeBuildings.length} 建筑 · {CRITTERS.length} 小动物 · {WIKI_PLANTS.length} 植物 · {activeGeysers.length} 间歇泉 · {activeMaterials.length} 物质相变参数，支持筛选、2~4 项并排对比与实时公式自检。
            {irEnabled && (
              <span className="text-oni-mod font-medium ml-1.5">
                · 工业革命完整合集已启用（含 {irAddedBuildingCount} 项模组建筑与 {overriddenBuildingCount} 项原版改写配方）
              </span>
            )}
          </p>
        </div>
      </div>

      {/* 6-Tab Navigation Strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-oni-border pb-2.5">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-9 px-3 rounded-md text-ui font-medium transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-oni-surface border-oni-oxygen/60 text-oni-text-strong'
                  : 'bg-transparent border-transparent text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface/50'
              }`}
            >
              <span>{tab.label}</span>
              <span className="ml-1.5 font-mono text-xs tabular-nums text-oni-text-subtle">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Shared Search & Contextual Filter Bar */}
      <div className="rounded-lg border border-oni-border bg-oni-surface p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeTab === 'buildings'
                ? '搜建筑名、英文名、输入/输出物质（如 反应堆 / 塑料 / 漂白石）...'
                : activeTab === 'critters'
                  ? '搜动物名、介质或食谱产物（如 尖块兽 / 鱼子酱 / 珍珠）...'
                  : activeTab === 'plants'
                    ? '搜植物名、温度介质或产物（如 露饵花 / 雪莓 / 烟囱珊瑚）...'
                    : activeTab === 'geysers'
                      ? '搜间歇泉名、产物或调谐耗材（如 深海热气 / 铁火山 / 漂白石）...'
                      : activeTab === 'materials'
                        ? '搜物质名、英文名或相变产物（如 壳灰岩 / 胶合板 / 汞）...'
                        : '搜自检项名称、规则或说明...'
            }
            className="w-full h-8 rounded-md border border-oni-border bg-oni-bg pl-8 pr-3 text-ui text-oni-text-strong placeholder-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
          />
        </div>

        {/* Tab-specific filters */}
        {activeTab === 'buildings' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={buildingCategory}
              onChange={(e) => setBuildingCategory(e.target.value)}
              aria-label="建筑类别筛选"
              className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
            >
              {Object.entries(BUILDING_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {irEnabled && (
              <>
                <div className="inline-flex items-center rounded-md border border-oni-mod/40 bg-oni-bg p-0.5 text-xs">
                  {(
                    [
                      ['all', '全部'],
                      ['ir_only', `仅工业革命 (${irAddedBuildingCount})`],
                      ['ir_overridden', `原版被改写 (${overriddenBuildingCount})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setBuildingModFilter(id)}
                      className={`h-7 px-2.5 rounded whitespace-nowrap shrink-0 transition-colors ${
                        buildingModFilter === id
                          ? 'bg-oni-mod/18 text-oni-mod font-semibold'
                          : 'text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <select
                  value={buildingSubmodule}
                  onChange={(e) => setBuildingSubmodule(e.target.value)}
                  aria-label="工业革命子模块筛选"
                  className="h-8 rounded-md border border-oni-mod/40 bg-oni-bg px-2.5 text-xs text-oni-mod focus:outline-none focus:border-oni-mod"
                >
                  <option value="all">全部子模块 (8)</option>
                  {IR_SUBMODULES.map((sm) => (
                    <option key={sm} value={sm}>
                      {sm}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}

        {activeTab === 'critters' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
              {(
                [
                  ['all', '全部'],
                  ['land', '陆生'],
                  ['aquatic', '水生'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCritterHabitat(id)}
                  className={`h-7 px-2.5 rounded whitespace-nowrap shrink-0 ${
                    critterHabitat === id ? 'bg-oni-oxygen/15 text-oni-oxygen' : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              value={critterCultFilter}
              onChange={(e) => setCritterCultFilter(e.target.value as 'all' | CultivationType)}
              aria-label="小动物生态口径筛选"
              className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
            >
              <option value="all">全部生态口径</option>
              <option value="domestic">常规养殖</option>
              <option value="predator">捕食性实体</option>
              <option value="symbiotic">特殊共生/环境</option>
            </select>
          </div>
        )}

        {activeTab === 'plants' && (
          <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
            {(
              [
                ['all', '全部'],
                ['domestic', '常规培育'],
                ['wild_only', '仅野生采集'],
                ['predator', '捕食性'],
                ['symbiotic', '特殊共生'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPlantCultFilter(id)}
                className={`h-7 px-2.5 rounded whitespace-nowrap shrink-0 ${
                  plantCultFilter === id ? 'bg-oni-oxygen/15 text-oni-oxygen' : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'geysers' && (
          <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
            {Object.entries(GEYSER_CATEGORY_LABELS).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setGeyserCategory(id)}
                className={`h-7 px-2.5 rounded whitespace-nowrap shrink-0 ${
                  geyserCategory === id ? 'bg-oni-oxygen/15 text-oni-oxygen' : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'materials' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
              {(
                [
                  ['all', '全部'],
                  ['gas', '气体'],
                  ['liquid', '液体'],
                  ['solid', '固体'],
                  ['special', '特殊'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStateFilter(id)}
                  className={`h-7 px-2.5 rounded whitespace-nowrap shrink-0 ${
                    stateFilter === id ? 'bg-oni-oxygen/15 text-oni-oxygen' : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {irEnabled && (
              <button
                type="button"
                onClick={() => setMatModOnly((v) => !v)}
                className={`h-8 px-2.5 rounded-md border text-xs whitespace-nowrap shrink-0 transition-colors ${
                  matModOnly
                    ? 'border-oni-mod bg-oni-mod/15 text-oni-mod font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                仅工业革命元素
              </button>
            )}
          </div>
        )}

        {activeTab === 'audit' ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={auditDomainFilter}
              onChange={(e) => setAuditDomainFilter(e.target.value as 'all' | AuditDomainId)}
              aria-label="自检域筛选"
              className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
            >
              <option value="all">全部数据域</option>
              {auditReport.domains.map((d) => (
                <option key={d.domain} value={d.domain}>
                  {d.label}
                </option>
              ))}
            </select>
            <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
              {(
                [
                  ['all', '全部'],
                  ['issues', '警告/异常'],
                  ['info', '机制说明'],
                  ['pass', '通过'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAuditSeverityFilter(id)}
                  className={`h-7 px-2.5 rounded whitespace-nowrap shrink-0 ${
                    auditSeverityFilter === id
                      ? 'bg-oni-oxygen/15 text-oni-oxygen'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <label className="inline-flex items-center gap-1.5 text-xs text-oni-text-muted cursor-pointer whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={respectGlobalDlc}
              onChange={(e) => setRespectGlobalDlc(e.target.checked)}
              className="accent-[#00D2FF]"
            />
            <span>仅显示已勾选 DLC</span>
          </label>
        )}
      </div>

      {/* Horizontal Comparison Strip */}
      {renderComparisonStrip()}

      {/* ======================== TAB 1: BUILDINGS ======================== */}
      {activeTab === 'buildings' && (
        <div className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-oni-border bg-oni-surface-alt text-xs font-medium text-oni-text-muted">
                  <th className="py-2.5 px-3 w-10 text-center">对比</th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (buildingSort === 'name') setBuildingAsc((v) => !v);
                        else {
                          setBuildingSort('name');
                          setBuildingAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      建筑名称 / DLC <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (buildingSort === 'powerW') setBuildingAsc((v) => !v);
                        else {
                          setBuildingSort('powerW');
                          setBuildingAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      电力 (W) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (buildingSort === 'heatKdtu') setBuildingAsc((v) => !v);
                        else {
                          setBuildingSort('heatKdtu');
                          setBuildingAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      热通量 (kDTU/s) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">满载输入 (/周期)</th>
                  <th className="py-2.5 px-3">满载输出 (/周期)</th>
                  <th className="py-2.5 px-3">Wiki 口径说明</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oni-border">
                {filteredBuildings.map((b) => {
                  const checked = currentCompareIds.includes(b.id);
                  const vanillaBase = b.vanillaOverrideSummary ? getVanillaBuildingBaseline(b.id) : undefined;
                  return (
                    <tr key={b.id} className="hover:bg-oni-surface-hover transition-colors align-top">
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && currentCompareIds.length >= 4}
                          onChange={() => toggleCompare(b.id)}
                          aria-label={`对比 ${b.name}`}
                          className="accent-[#00D2FF]"
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <EntityIcon
                            category="building"
                            entityId={b.machineGroup || b.id}
                            iconKey={b.iconKey}
                            name={b.name}
                            accentColor={dlcColorMap[b.dlc]}
                            size={36}
                          />
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-ui font-semibold text-oni-text-strong">{b.name}</span>
                              {b.vanillaOverrideSummary && (
                                <span className="text-xs font-mono text-oni-mod">· 已改写</span>
                              )}
                              {b.requiresAllPipes && (
                                <span className="text-xs font-mono text-oni-power">· 全管道</span>
                              )}
                            </div>
                            <div className="text-xs text-oni-text-subtle">
                              {b.enName} · {dlcNameMap[b.dlc]}
                              {b.modSubmodule ? ` · ${b.modSubmodule}` : ''} · {BUILDING_CATEGORY_LABELS[b.category] || b.category}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            b.powerW < 0
                              ? 'text-oni-bio font-semibold'
                              : b.powerW > 0
                                ? 'text-oni-power'
                                : 'text-oni-text-subtle'
                          }
                        >
                          {b.powerW < 0 ? `+${-b.powerW} W` : b.powerW > 0 ? `-${b.powerW} W` : '0 W'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            b.heatKdtu < 0
                              ? 'text-oni-oxygen'
                              : b.heatKdtu >= 15
                                ? 'text-oni-warm'
                                : 'text-oni-text-body'
                          }
                        >
                          {b.heatKdtu > 0 ? `+${b.heatKdtu}` : b.heatKdtu}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-oni-warm font-mono tabular-nums">
                        <div>{fmtFlowList(b.inputs)}</div>
                        {vanillaBase && (
                          <div className="text-xs text-oni-text-subtle mt-0.5">
                            原版：{fmtFlowList(vanillaBase.inputs)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-oni-bio font-mono tabular-nums">
                        <div>{fmtFlowList(b.outputs)}</div>
                        {vanillaBase && (
                          <div className="text-xs text-oni-text-subtle mt-0.5">
                            原版：{fmtFlowList(vanillaBase.outputs)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-oni-text-muted max-w-sm leading-snug space-y-1">
                        <div>{b.note || '—'}</div>
                        {b.vanillaOverrideSummary && (
                          <div className="text-xs text-oni-mod">
                            工业革命差异：{b.vanillaOverrideSummary}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================== TAB 2: CRITTERS ======================== */}
      {activeTab === 'critters' && (
        <div className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-oni-border bg-oni-surface-alt text-xs font-medium text-oni-text-muted">
                  <th className="py-2.5 px-3 w-10 text-center">对比</th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (critterSort === 'name') setCritterAsc((v) => !v);
                        else {
                          setCritterSort('name');
                          setCritterAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      小动物 / DLC <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (critterSort === 'eggHappy') setCritterAsc((v) => !v);
                        else {
                          setCritterSort('eggHappy');
                          setCritterAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      产蛋周期 (满幸/野) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (critterSort === 'tilesPerCritter') setCritterAsc((v) => !v);
                        else {
                          setCritterSort('tilesPerCritter');
                          setCritterAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      空间 / 肉量 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">环境温度 / 介质 / 口径</th>
                  <th className="py-2.5 px-3">食谱与剪毛产出</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oni-border">
                {filteredCritters.map((c) => {
                  const checked = currentCompareIds.includes(c.id);
                  const env = getCritterEnvSpec(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-oni-surface-hover transition-colors align-top">
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && currentCompareIds.length >= 4}
                          onChange={() => toggleCompare(c.id)}
                          aria-label={`对比 ${c.name}`}
                          className="accent-[#00D2FF]"
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <EntityIcon
                            category="critter"
                            entityId={c.id}
                            iconKey={c.iconKey}
                            name={c.name}
                            accentColor={dlcColorMap[c.dlc]}
                            size={36}
                          />
                          <div>
                            <div className="text-ui font-semibold text-oni-text-strong">{c.name}</div>
                            <div className="text-xs text-oni-text-subtle">
                              {c.enName} · {dlcNameMap[c.dlc]} · {c.isAquatic ? '水生' : '陆生'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {c.eggsPerCycleHappy > 0 ? (
                          <div>
                            <span className="text-oni-power font-semibold">
                              {Number((1 / c.eggsPerCycleHappy).toFixed(1))}c
                            </span>
                            <span className="text-oni-text-subtle">
                              {' '}
                              / {Number((1 / c.eggsPerCycleWild).toFixed(1))}c
                            </span>
                          </div>
                        ) : (
                          <span className="text-oni-text-subtle">不产蛋</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-oni-text">{c.tilesPerCritter} 格/只</div>
                        <div className="text-xs text-oni-text-muted">
                          {c.meatKgPerDeath > 0
                            ? `${c.meatKgPerDeath}kg ${MATERIAL_MAP[c.meatType]?.name}`
                            : '无产肉'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <EnvSpecLine spec={env} showNote />
                      </td>
                      <td className="py-2.5 px-3 text-oni-text-muted max-w-md space-y-0.5">
                        {c.diets.slice(0, 2).map((d) => (
                          <div key={d.id} className="leading-snug">
                            {d.label}
                          </div>
                        ))}
                        {c.diets.length > 2 && (
                          <div className="text-xs text-oni-text-subtle">
                            +{c.diets.length - 2} 种其他食谱
                          </div>
                        )}
                        {c.shearingOutputs && c.shearingOutputs.length > 0 && (
                          <div className="text-xs text-oni-oxygen font-mono tabular-nums">
                            修剪/蜕壳: {fmtFlowList(c.shearingOutputs)}/周期
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================== TAB 3: PLANTS ======================== */}
      {activeTab === 'plants' && (
        <div className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
          {spacedOutEnabled && (
            <div className="px-3.5 py-2.5 border-b border-oni-border bg-oni-surface-alt/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-oni-rad">眼冒金星 · 植物变异预览</span>
                <select
                  value={plantPreviewMutation}
                  onChange={(e) => setPlantPreviewMutation(e.target.value as PlantMutationId)}
                  aria-label="预览植物变异类型"
                  className="rounded border border-oni-border bg-oni-bg px-2 py-1 text-xs text-oni-text-strong focus:outline-none focus:border-oni-rad"
                >
                  {PLANT_MUTATIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === 'original'
                        ? '普通原始株 (无变异)'
                        : `${m.name} (${m.enName}) · ${m.shortSummary}`}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-oni-text-subtle">
                {plantPreviewMutation === 'original'
                  ? '切换变异株可实时对照温区、光照、辐射 (≥250 拉德/周期)、肥水与产量变化'
                  : '不可变异物种（乔木/冰息萝卜/氧齿蕨/捕兽草等）自动保持普通原始数据'}
              </span>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-oni-border bg-oni-surface-alt text-xs font-medium text-oni-text-muted">
                  <th className="py-2.5 px-3 w-10 text-center">对比</th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (plantSort === 'name') setPlantAsc((v) => !v);
                        else {
                          setPlantSort('name');
                          setPlantAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      植物名称 / DLC <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (plantSort === 'minTemp') setPlantAsc((v) => !v);
                        else {
                          setPlantSort('minTemp');
                          setPlantAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      生长温度区间 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">环境条件与培育口径</th>
                  <th className="py-2.5 px-3">施肥 / 灌溉 (/周期)</th>
                  <th className="py-2.5 px-3">稳定产出 (/周期)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oni-border">
                {filteredPlants.map((p) => {
                  const checked = currentCompareIds.includes(p.id);
                  const mutatable = canPlantMutate(p);
                  const env = getEffectivePlantEnvSpec(
                    p.id,
                    plantPreviewMutation,
                    spacedOutEnabled,
                  );
                  const rates = computePlantEffectiveRates(p, {
                    count: 1,
                    mutation: plantPreviewMutation,
                    spacedOutEnabled,
                  });
                  const wildOnly = isWildOnlyPlant(p.id);
                  return (
                    <tr key={p.id} className="hover:bg-oni-surface-hover transition-colors align-top">
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && currentCompareIds.length >= 4}
                          onChange={() => toggleCompare(p.id)}
                          aria-label={`对比 ${p.name}`}
                          className="accent-[#00D2FF]"
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <EntityIcon
                            category="plant"
                            entityId={p.id}
                            iconKey={p.iconKey}
                            name={p.name.split('(')[0].trim()}
                            accentColor={dlcColorMap[p.dlc]}
                            size={36}
                          />
                          <div>
                            <div className="text-ui font-semibold text-oni-text-strong">
                              {p.name.split('(')[0].trim()}
                              {rates.mutation !== 'original' && (
                                <span className="ml-1.5 text-xs font-medium text-oni-rad">
                                  · {rates.mutationSpec.name}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-oni-text-subtle">
                              {p.enName} · {dlcNameMap[p.dlc]} · {rates.effectiveGrowthCycles.toFixed(1)}周期/熟
                              {spacedOutEnabled && !mutatable && (
                                <span className="ml-1">· 不可变异</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-oni-text">
                        {env ? formatTempRange(env.minTempC, env.maxTempC) : '—'}
                      </td>
                      <td className="py-2.5 px-3 max-w-sm">
                        <EnvSpecLine spec={env} showNote />
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        {wildOnly ? (
                          <span className="text-oni-power">仅野生 · 零肥零水</span>
                        ) : rates.inputs.length === 0 ? (
                          <span className="text-oni-text-subtle">零施肥（依赖环境/捕食）</span>
                        ) : (
                          <span className="text-oni-warm">{fmtFlowList(rates.inputs)}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-oni-bio font-mono tabular-nums">
                        {fmtFlowList(rates.outputs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================== TAB 4: GEYSERS ======================== */}
      {activeTab === 'geysers' && (
        <div className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-oni-border bg-oni-surface-alt text-xs font-medium text-oni-text-muted">
                  <th className="py-2.5 px-3 w-10 text-center">对比</th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (geyserSort === 'name') setGeyserAsc((v) => !v);
                        else {
                          setGeyserSort('name');
                          setGeyserAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      间歇泉 / 火山 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">主产物</th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (geyserSort === 'outputTempC') setGeyserAsc((v) => !v);
                        else {
                          setGeyserSort('outputTempC');
                          setGeyserAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      喷发温度 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (geyserSort === 'overallAvgGs') setGeyserAsc((v) => !v);
                        else {
                          setGeyserSort('overallAvgGs');
                          setGeyserAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      全周期均值 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">地热调谐耗材</th>
                  <th className="py-2.5 px-3">工程特性与说明</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oni-border">
                {geyserRows.map(({ spec, metrics, tuner }) => {
                  const checked = currentCompareIds.includes(spec.id);
                  return (
                    <tr key={spec.id} className="hover:bg-oni-surface-hover transition-colors align-top">
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && currentCompareIds.length >= 4}
                          onChange={() => toggleCompare(spec.id)}
                          aria-label={`对比 ${spec.name}`}
                          className="accent-[#00D2FF]"
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <EntityIcon
                            category="geyser"
                            entityId={spec.id}
                            iconKey={spec.iconKey}
                            name={spec.name}
                            accentColor={dlcColorMap[spec.dlc]}
                            size={36}
                          />
                          <div>
                            <div className="text-ui font-semibold text-oni-text-strong">{spec.name}</div>
                            <div className="text-xs text-oni-text-subtle">
                              {spec.enName} · {dlcNameMap[spec.dlc]}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-oni-oxygen font-medium">
                        <div className="flex items-center gap-1.5">
                          <EntityIcon
                            category="material"
                            entityId={spec.outputMaterialId}
                            name={MATERIAL_MAP[spec.outputMaterialId]?.name || spec.outputMaterialId}
                            size={24}
                          />
                          <span>{MATERIAL_MAP[spec.outputMaterialId]?.name || spec.outputMaterialId}</span>
                        </div>
                        {spec.twoStageDrill && (
                          <div className="text-xs text-oni-power font-normal mt-1">
                            + 钻机破除产 {MATERIAL_MAP[spec.twoStageDrill.drillOutputMaterialId]?.name}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            spec.outputTempC >= 500
                              ? 'text-oni-heat'
                              : spec.outputTempC <= 0
                                ? 'text-oni-oxygen'
                                : 'text-oni-text'
                          }
                        >
                          {spec.outputTempC.toFixed(1)} °C
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {metrics ? (
                          <div>
                            <div className="text-oni-bio font-semibold">
                              {metrics.overallAvgGs.toFixed(1)} g/s
                            </div>
                            <div className="text-xs text-oni-text-subtle">
                              {Math.round(metrics.overallKgPerCycle).toLocaleString('en-US')} kg/周期
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-oni-text-body">
                        <div className="flex items-center gap-1.5">
                          <EntityIcon
                            category="material"
                            entityId={tuner.materialId}
                            name={MATERIAL_MAP[tuner.materialId]?.name || tuner.materialId}
                            size={24}
                          />
                          <span>
                            {MATERIAL_MAP[tuner.materialId]?.name || tuner.materialId}
                            <span className="text-oni-text-subtle font-mono"> (+{tuner.tempBoostPerTunerC}°C)</span>
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-oni-text-muted max-w-md leading-snug">
                        {spec.note}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================== TAB 5: MATERIALS ======================== */}
      {activeTab === 'materials' && (
        <div className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-oni-border bg-oni-surface-alt text-xs font-medium text-oni-text-muted">
                  <th className="py-2.5 px-3 w-10 text-center">对比</th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (matSortKey === 'name') setMatSortAsc((v) => !v);
                        else {
                          setMatSortKey('name');
                          setMatSortAsc(true);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      物质名称 / 版本 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (matSortKey === 'freezeTemp') setMatSortAsc((v) => !v);
                        else {
                          setMatSortKey('freezeTemp');
                          setMatSortAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      凝固 / 液化点 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (matSortKey === 'boilTemp') setMatSortAsc((v) => !v);
                        else {
                          setMatSortKey('boilTemp');
                          setMatSortAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      熔点 / 沸点 <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (matSortKey === 'shc') setMatSortAsc((v) => !v);
                        else {
                          setMatSortKey('shc');
                          setMatSortAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      比热容 SHC <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (matSortKey === 'tc') setMatSortAsc((v) => !v);
                        else {
                          setMatSortKey('tc');
                          setMatSortAsc(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-oni-text-strong"
                    >
                      导热率 TC <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">相变产物与工程特性</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oni-border">
                {filteredMaterials.map((m) => {
                  const checked = currentCompareIds.includes(m.id);
                  return (
                    <tr key={m.id} className="hover:bg-oni-surface-hover transition-colors">
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && currentCompareIds.length >= 4}
                          onChange={() => toggleCompare(m.id)}
                          aria-label={`对比 ${m.name}`}
                          className="accent-[#00D2FF]"
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <EntityIcon
                            category="material"
                            entityId={m.id}
                            iconKey={m.iconKey}
                            name={m.name}
                            accentColor={dlcColorMap[m.dlc]}
                            size={36}
                          />
                          <div>
                            <div className="text-ui font-semibold text-oni-text-strong">{m.name}</div>
                            <div className="text-xs text-oni-text-subtle">
                              {m.enName} · {dlcNameMap[m.dlc]}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {m.freezeTemp !== null ? (
                          <div>
                            <div className="text-oni-oxygen">{m.freezeTemp.toFixed(1)} °C</div>
                            {m.freezeProduct && (
                              <div className="text-xs font-sans text-oni-text-subtle">
                                → {m.freezeProduct}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-oni-text-subtle">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {m.boilTemp !== null ? (
                          <div>
                            <div className="text-oni-heat">{m.boilTemp.toFixed(1)} °C</div>
                            {m.boilProduct && (
                              <div className="text-xs font-sans text-oni-text-subtle">
                                → {m.boilProduct}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-oni-text-subtle">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            m.shc >= 4.0
                              ? 'text-oni-bio font-semibold'
                              : m.shc > 0
                                ? 'text-oni-text'
                                : 'text-oni-text-subtle'
                          }
                        >
                          {m.shc > 0 ? m.shc.toFixed(3) : '—'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            m.tc >= 20
                              ? 'text-oni-power font-semibold'
                              : m.tc > 0
                                ? 'text-oni-text-body'
                                : 'text-oni-text-subtle'
                          }
                        >
                          {m.tc > 0 ? m.tc.toFixed(3) : '—'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-oni-text-muted max-w-md leading-snug space-y-1">
                        <div>{m.note || '—'}</div>
                        {m.hazardNote && (
                          <div className="text-xs text-oni-heat font-medium">
                            ⚠ 危害：{m.hazardNote}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================== TAB 6: CONSISTENCY SELF-AUDIT ======================== */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          {/* Domain Overview Table (Single-Elevation, Honest Counts) */}
          <div className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-oni-border flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs flex-wrap">
                <ShieldCheck className="w-4 h-4 text-oni-bio shrink-0" />
                <span className="text-sm font-semibold text-oni-text-strong">
                  全库静态校验与公式一致性实时报告
                </span>
                <span className={`font-mono text-xs ${irEnabled ? 'text-oni-mod font-semibold' : 'text-oni-text-muted'}`}>
                  · {irEnabled ? '官方 + 工业革命完整合集模式' : '纯官方版本模式'}
                </span>
                <span className="text-oni-text-muted">
                  覆盖引用完整性、质量守恒核查、动物产蛋倍率 (10×)、仅野生零肥规则、环境数据覆盖率与预设模块收支
                </span>
              </div>
              <div className="font-mono text-xs tabular-nums flex items-center gap-3">
                <span className="text-oni-bio">通过 {auditReport.passCount}</span>
                <span className="text-oni-oxygen">机制说明 {auditReport.infoCount}</span>
                <span className={auditReport.warnCount > 0 ? 'text-oni-power' : 'text-oni-text-subtle'}>
                  警告 {auditReport.warnCount}
                </span>
                <span className={auditReport.errorCount > 0 ? 'text-oni-heat' : 'text-oni-text-subtle'}>
                  错误 {auditReport.errorCount}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-oni-border bg-oni-surface-alt text-xs text-oni-text-muted">
                    <th className="py-2 px-4">数据域</th>
                    <th className="py-2 px-3 text-right">条目数</th>
                    <th className="py-2 px-3 text-right">通过</th>
                    <th className="py-2 px-3 text-right">机制说明</th>
                    <th className="py-2 px-3 text-right">警告</th>
                    <th className="py-2 px-3 text-right">错误</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-oni-border font-mono tabular-nums">
                  {auditReport.domains.map((d) => (
                    <tr
                      key={d.domain}
                      onClick={() =>
                        setAuditDomainFilter((cur) => (cur === d.domain ? 'all' : d.domain))
                      }
                      className={`cursor-pointer transition-colors ${
                        auditDomainFilter === d.domain ? 'bg-oni-oxygen/10' : 'hover:bg-oni-surface-hover'
                      }`}
                    >
                      <td className="py-2 px-4 font-sans text-ui font-medium text-oni-text-strong">{d.label}</td>
                      <td className="py-2 px-3 text-right text-oni-text-body">{d.totalEntities}</td>
                      <td className="py-2 px-3 text-right text-oni-bio">{d.passCount}</td>
                      <td className="py-2 px-3 text-right text-oni-oxygen">{d.infoCount}</td>
                      <td
                        className={`py-2 px-3 text-right ${
                          d.warnCount > 0 ? 'text-oni-power font-semibold' : 'text-oni-text-subtle'
                        }`}
                      >
                        {d.warnCount}
                      </td>
                      <td
                        className={`py-2 px-3 text-right ${
                          d.errorCount > 0 ? 'text-oni-heat font-semibold' : 'text-oni-text-subtle'
                        }`}
                      >
                        {d.errorCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Item-Level Audit Evidence Table */}
          <div className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-oni-border bg-oni-surface-alt text-xs text-oni-text-muted">
                    <th className="py-2.5 px-4 w-24">状态</th>
                    <th className="py-2.5 px-3">校验实体</th>
                    <th className="py-2.5 px-3">校验规则</th>
                    <th className="py-2.5 px-4">核验明细</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-oni-border">
                  {filteredAuditFindings.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-oni-text-subtle">
                        当前筛选条件下无记录（零异常）。
                      </td>
                    </tr>
                  ) : (
                    filteredAuditFindings.map((f) => (
                      <tr key={f.id} className="hover:bg-oni-surface-hover transition-colors">
                        <td className="py-2 px-4 whitespace-nowrap">
                          {f.severity === 'error' ? (
                            <span className="inline-flex items-center gap-1 text-oni-heat font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" /> 错误
                            </span>
                          ) : f.severity === 'warn' ? (
                            <span className="inline-flex items-center gap-1 text-oni-power font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" /> 警告
                            </span>
                          ) : f.severity === 'info' ? (
                            <span className="inline-flex items-center gap-1 text-oni-oxygen">
                              <Info className="w-3.5 h-3.5" /> 说明
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-oni-bio">
                              <CheckCircle2 className="w-3.5 h-3.5" /> 通过
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-ui font-medium text-oni-text-strong">
                          {(() => {
                            const iconCat = AUDIT_DOMAIN_TO_ICON_CATEGORY[f.domain];
                            const bSpec = iconCat === 'building' ? activeBuildingById[f.entityId] : undefined;
                            const iconEntityId = bSpec ? bSpec.machineGroup || bSpec.id : f.entityId;
                            return (
                              <div className="flex items-center gap-2">
                                {iconCat && (
                                  <EntityIcon
                                    category={iconCat}
                                    entityId={iconEntityId}
                                    iconKey={bSpec?.iconKey}
                                    name={f.entityName}
                                    size={28}
                                  />
                                )}
                                <span>{f.entityName}</span>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-oni-text-body">{f.rule}</td>
                        <td className="py-2 px-4 text-oni-text-muted font-mono tabular-nums">
                          {f.detail}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
