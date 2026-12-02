import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bug,
  Check,
  Copy,
  Droplets,
  Flame,
  Gauge,
  Network,
  Package,
  Plus,
  Search,
  Sprout,
  Trash2,
  Truck,
  Wrench,
  Zap,
} from 'lucide-react';
import { BUILDINGS, BUILDING_MAP } from '../data/buildings';
import { CRITTERS, CRITTER_MAP } from '../data/critters';
import { DLC_LIST, SUPPORT_TOOLS } from '../data/dlcs';
import {
  GEYSERS,
  GEYSER_MAP,
  calculateGeyserMetrics,
  createDefaultGeyserInstance,
} from '../data/geysers';
import { MATERIAL_MAP } from '../data/materials';
import { MODULE_DOMAIN_META, PRODUCTION_MODULES } from '../data/modules';
import { WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/wikiGraph';
import {
  BuildingEntry,
  DlcId,
  FissureStageMode,
  GeyserInstance,
  ModuleDomain,
  ProductionModuleTemplate,
  RanchEntry,
  TimeUnit,
  UserCustomModule,
} from '../types/oni';
import { formatMassShort, formatRate, getSupportMultiplier } from '../utils/calculations';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getGeyserDisplay,
  getPlantDisplay,
} from '../utils/entityDisplay';
import { EntityLabel } from './EntityLabel';
import { FoodProcessingPanel } from './FoodProcessingPanel';
import {
  buildMissingLogisticsEntries,
  computeCustomModuleAnalysis,
  createBlankCustomModule,
  createCustomModuleFromTemplate,
  duplicateCustomModule,
  getCustomModuleUnitCount,
} from '../utils/workbenchCalc';

interface ProductionPlannerModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  analyzedGeysers: GeyserInstance[];
  customModules: UserCustomModule[];
  activeCustomModuleId: string;
  onChangeCustomModules: (next: UserCustomModule[]) => void;
  onSelectCustomModule: (id: string) => void;
  onOpenModuleInGraph: (id: string) => void;
  onImportModuleToColony: (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => void;
}

const DOMAIN_META_MAP = Object.fromEntries(
  MODULE_DOMAIN_META.map((d) => [d.id, d]),
) as Record<ModuleDomain, (typeof MODULE_DOMAIN_META)[number]>;

export const ProductionPlannerModule: React.FC<ProductionPlannerModuleProps> = ({
  enabledDlcs,
  timeUnit,
  analyzedGeysers,
  customModules,
  activeCustomModuleId,
  onChangeCustomModules,
  onSelectCustomModule,
  onOpenModuleInGraph,
  onImportModuleToColony,
}) => {
  const [domainFilter, setDomainFilter] = useState<'all' | ModuleDomain>('all');
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState<boolean>(false);
  const [templateDomainFilter, setTemplateDomainFilter] = useState<'all' | ModuleDomain>('all');

  const [addGeyserChoice, setAddGeyserChoice] = useState<string>('wiki:salt_water_geyser');
  const [buildingSearch, setBuildingSearch] = useState<string>('');
  const [addBuildingId, setAddBuildingId] = useState<string>('electrolyzer');
  const [critterSearch, setCritterSearch] = useState<string>('');
  const [addCritterId, setAddCritterId] = useState<string>('stone_hatch');
  const [plantSearch, setPlantSearch] = useState<string>('');
  const [addPlantId, setAddPlantId] = useState<string>('plant_sleet_wheat');
  const [pipeWireFactor, setPipeWireFactor] = useState<number>(1.0);
  const [pushedBanner, setPushedBanner] = useState<boolean>(false);

  const activeModule = useMemo(() => {
    return (
      customModules.find((m) => m.id === activeCustomModuleId) ||
      customModules[0] ||
      createBlankCustomModule('industrial', '我的自定义模块 #1')
    );
  }, [customModules, activeCustomModuleId]);

  const filteredMyModules = useMemo(() => {
    if (domainFilter === 'all') return customModules;
    return customModules.filter((m) => m.domain === domainFilter);
  }, [customModules, domainFilter]);

  const filteredRefTemplates = useMemo(() => {
    if (templateDomainFilter === 'all') return PRODUCTION_MODULES;
    return PRODUCTION_MODULES.filter((t) => t.domain === templateDomainFilter);
  }, [templateDomainFilter]);

  const patchActiveModule = (updater: (cur: UserCustomModule) => UserCustomModule) => {
    const exists = customModules.some((m) => m.id === activeModule.id);
    if (!exists) {
      const nextMod = updater(activeModule);
      onChangeCustomModules([nextMod, ...customModules]);
      onSelectCustomModule(nextMod.id);
      return;
    }
    onChangeCustomModules(
      customModules.map((m) =>
        m.id === activeModule.id
          ? { ...updater(m), updatedAt: new Date().toISOString() }
          : m,
      ),
    );
  };

  const handleCreateBlank = (domain?: ModuleDomain) => {
    const dom = domain || (domainFilter === 'all' ? 'industrial' : domainFilter);
    const sameDomainCount = customModules.filter((m) => m.domain === dom).length + 1;
    const label = DOMAIN_META_MAP[dom].label;
    const created = createBlankCustomModule(dom, `我的${label} #${sameDomainCount}`);
    onChangeCustomModules([created, ...customModules]);
    onSelectCustomModule(created.id);
    setShowTemplatesDrawer(false);
    setPushedBanner(false);
  };

  const handleCloneFromTemplate = (tpl: ProductionModuleTemplate) => {
    const cloned = createCustomModuleFromTemplate(tpl, ' (自定义)');
    onChangeCustomModules([cloned, ...customModules]);
    onSelectCustomModule(cloned.id);
    setShowTemplatesDrawer(false);
    setPushedBanner(false);
  };

  const handleDuplicateModule = (mod: UserCustomModule) => {
    const copy = duplicateCustomModule(mod);
    onChangeCustomModules([copy, ...customModules]);
    onSelectCustomModule(copy.id);
  };

  const handleDeleteModule = (id: string) => {
    const remaining = customModules.filter((m) => m.id !== id);
    if (remaining.length === 0) {
      const fresh = createBlankCustomModule('industrial', '我的自定义模块 #1');
      onChangeCustomModules([fresh]);
      onSelectCustomModule(fresh.id);
      return;
    }
    onChangeCustomModules(remaining);
    if (activeCustomModuleId === id) {
      onSelectCustomModule(remaining[0].id);
    }
  };

  // Search-filtered dropdown options
  const filteredBuildings = useMemo(() => {
    const q = buildingSearch.trim().toLowerCase();
    if (!q) return BUILDINGS;
    return BUILDINGS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.enName.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q),
    );
  }, [buildingSearch]);

  const logisticsBuildings = useMemo(
    () =>
      filteredBuildings.filter(
        (b) => b.category === 'logistics' || Boolean(b.logisticsSpec),
      ),
    [filteredBuildings],
  );
  const thermalBuildings = useMemo(
    () => filteredBuildings.filter((b) => b.category === 'thermal_phase'),
    [filteredBuildings],
  );
  const regularBuildings = useMemo(
    () =>
      filteredBuildings.filter(
        (b) =>
          b.category !== 'thermal_phase' &&
          b.category !== 'logistics' &&
          !b.logisticsSpec,
      ),
    [filteredBuildings],
  );

  const filteredCritters = useMemo(() => {
    const q = critterSearch.trim().toLowerCase();
    if (!q) return CRITTERS;
    return CRITTERS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.enName.toLowerCase().includes(q),
    );
  }, [critterSearch]);

  const filteredPlants = useMemo(() => {
    const q = plantSearch.trim().toLowerCase();
    if (!q) return WIKI_PLANTS;
    return WIKI_PLANTS.filter(
      (p) => p.name.toLowerCase().includes(q) || p.enName.toLowerCase().includes(q),
    );
  }, [plantSearch]);

  const effectiveAddBuildingId = filteredBuildings.some((b) => b.id === addBuildingId)
    ? addBuildingId
    : filteredBuildings[0]?.id || '';
  const effectiveAddCritterId = filteredCritters.some((c) => c.id === addCritterId)
    ? addCritterId
    : filteredCritters[0]?.id || '';
  const effectiveAddPlantId = filteredPlants.some((p) => p.id === addPlantId)
    ? addPlantId
    : filteredPlants[0]?.id || '';

  const handleAddBuilding = () => {
    const recipe = BUILDING_MAP[effectiveAddBuildingId];
    if (!recipe) return;
    const supportsAutoDuty = Boolean(
      recipe.logisticsSpec &&
        ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
          recipe.logisticsSpec.role,
        ),
    );
    patchActiveModule((cur) => ({
      ...cur,
      buildings: [
        ...cur.buildings,
        {
          instanceId: `ub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          buildingId: recipe.id,
          count: 1,
          uptimePercent: Math.round(recipe.defaultUptime * 100),
          autoDutyFromFlow: supportsAutoDuty,
          supportEnabled: false,
          supportStacks: 1,
        },
      ],
    }));
  };

  const handleAddMissingLogistics = () => {
    const missing = buildMissingLogisticsEntries(analysis);
    if (missing.length === 0) return;
    patchActiveModule((cur) => {
      const nextBuildings = [...cur.buildings];
      for (const m of missing) {
        const idx = nextBuildings.findIndex((b) => b.buildingId === m.buildingId);
        if (idx >= 0) {
          nextBuildings[idx] = {
            ...nextBuildings[idx],
            count: nextBuildings[idx].count + m.count,
            autoDutyFromFlow: true,
          };
        } else {
          nextBuildings.push(m);
        }
      }
      return { ...cur, buildings: nextBuildings };
    });
  };

  const handleAddCritter = () => {
    const spec = CRITTER_MAP[effectiveAddCritterId];
    if (!spec) return;
    patchActiveModule((cur) => ({
      ...cur,
      critters: [
        ...cur.critters,
        {
          uid: `uc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          critterId: spec.id,
          dietId: spec.diets[0]?.id || '',
          count: Math.max(1, Math.min(8, Math.floor(96 / Math.max(1, spec.tilesPerCritter)))),
          tameHappy: true,
          aquaticGroomed: spec.isAquatic,
          eggMode: 'hatch_meat',
        },
      ],
    }));
  };

  const handleAddPlant = () => {
    const spec = WIKI_PLANT_MAP[effectiveAddPlantId];
    if (!spec) return;
    patchActiveModule((cur) => ({
      ...cur,
      plants: [
        ...cur.plants,
        {
          uid: `up-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          plantId: spec.id,
          count: 6,
          wild: false,
        },
      ],
    }));
  };

  const handleQuickAddPlantFromFood = (plantId: string, count: number, wild: boolean) => {
    const spec = WIKI_PLANT_MAP[plantId];
    if (!spec || count <= 0) return;
    patchActiveModule((cur) => {
      const idx = cur.plants.findIndex((p) => p.plantId === plantId && p.wild === wild);
      if (idx >= 0) {
        return {
          ...cur,
          plants: cur.plants.map((p, i) =>
            i === idx ? { ...p, count: p.count + count } : p,
          ),
        };
      }
      return {
        ...cur,
        plants: [
          ...cur.plants,
          {
            uid: `up-food-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            plantId,
            count,
            wild,
          },
        ],
      };
    });
  };

  const handleAddGeyserToModule = () => {
    let added: GeyserInstance | null = null;
    if (addGeyserChoice.startsWith('user:')) {
      const instId = addGeyserChoice.slice(5);
      const found = analyzedGeysers.find((g) => g.instanceId === instId);
      if (found) {
        added = {
          ...found,
          instanceId: `ug-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        };
      }
    } else {
      const specId = addGeyserChoice.replace(/^wiki:/, '');
      added = createDefaultGeyserInstance(specId);
    }
    if (!added) return;
    patchActiveModule((cur) => ({
      ...cur,
      geysers: [...cur.geysers, added!],
    }));
  };

  const analysis = useMemo(
    () => computeCustomModuleAnalysis(activeModule, pipeWireFactor),
    [activeModule, pipeWireFactor],
  );

  const dlcNameMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.shortName])),
    [],
  );

  const moduleProducedMaterials = useMemo(() => {
    const map: Record<string, number> = {};
    for (const row of analysis.allRows) {
      if (row.produced > 0) map[row.materialId] = row.produced;
    }
    return map;
  }, [analysis.allRows]);

  const handlePushToColony = () => {
    const clonedBuildings = activeModule.buildings.map((b, i) => ({
      ...b,
      instanceId: `imp-${Date.now()}-${i}`,
    }));
    const clonedRanches: RanchEntry[] = activeModule.critters.map((c, i) => ({
      instanceId: `imp-r-${Date.now()}-${i}`,
      critterId: c.critterId,
      dietId: c.dietId,
      count: c.count,
      tameHappy: c.tameHappy,
      aquaticGroomed: c.aquaticGroomed,
      plantMode: 'domestic',
      eggMode: c.eggMode ?? 'hatch_meat',
      processingOptions: c.processingOptions ? { ...c.processingOptions } : undefined,
    }));
    const clonedGeysers = activeModule.geysers.map((g, i) => ({
      ...g,
      instanceId: `imp-g-${Date.now()}-${i}`,
    }));
    if (
      clonedBuildings.length === 0 &&
      clonedRanches.length === 0 &&
      clonedGeysers.length === 0
    ) {
      return;
    }
    onImportModuleToColony(clonedBuildings, analysis.requiredDlcs, {
      ranches: clonedRanches,
      geysers: clonedGeysers,
    });
    setPushedBanner(true);
    setTimeout(() => setPushedBanner(false), 2400);
  };

  const unitCount = getCustomModuleUnitCount(activeModule);
  const activeDomMeta = DOMAIN_META_MAP[activeModule.domain];

  return (
    <div className="space-y-5">
      {/* Header + Primary Create Blank Button */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            自定义模块工作台（自由设计 · 自动保存）
          </h1>
          <p className="text-xs text-[#8A99B2] mt-1">
            所有模块均由你从零自由搭建：任意组合机器、热力相变/裂解、动物、培育/野生植物与地热调谐间歇泉，实时保存至个人模块库，与关系导图完全互通。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleCreateBlank()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#00E676] hover:bg-[#33EB91] text-xs font-bold text-[#0B1117] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建空白模块</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTemplatesDrawer((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showTemplatesDrawer
                ? 'border-[#FFD600] bg-[#FFD600]/15 text-[#FFD600]'
                : 'border-[#2C3545] bg-[#1E242E] text-[#CBD5E1] hover:text-white hover:border-[#3E4A5F]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>参考模板库 ({PRODUCTION_MODULES.length})</span>
          </button>

          <button
            type="button"
            onClick={handlePushToColony}
            disabled={unitCount === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#00D2FF] hover:bg-[#33DBFF] disabled:opacity-40 text-xs font-semibold text-[#0B1117] transition-colors whitespace-nowrap shrink-0"
          >
            {pushedBanner ? (
              <>
                <Check className="w-3.5 h-3.5" />
                已并入综合收支表
              </>
            ) : (
              <>
                <span>并入综合收支表</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Optional Reference Templates Drawer (Clone into My Modules) */}
      {showTemplatesDrawer && (
        <section className="rounded-md border border-[#FFD600]/40 bg-[#181D26] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#FFD600]">
                参考蓝图模板（可选：点击任意模板将复制为你的独立自定义模块进行魔改）
              </h2>
              <p className="text-[11px] text-[#8A99B2]">
                不会覆盖你已设计的模块，仅作为起步灵感参考。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => setTemplateDomainFilter('all')}
                className={`px-2 py-0.5 rounded border ${
                  templateDomainFilter === 'all'
                    ? 'border-[#FFD600] bg-[#FFD600]/15 text-[#FFD600]'
                    : 'border-[#2C3545] text-[#8A99B2] hover:text-white'
                }`}
              >
                全部 ({PRODUCTION_MODULES.length})
              </button>
              {MODULE_DOMAIN_META.map((dom) => (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => setTemplateDomainFilter(dom.id)}
                  className={`px-2 py-0.5 rounded border ${
                    templateDomainFilter === dom.id
                      ? 'border-[#FFD600] bg-[#FFD600]/15 text-[#FFD600]'
                      : 'border-[#2C3545] text-[#8A99B2] hover:text-white'
                  }`}
                >
                  {dom.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredRefTemplates.map((tpl) => {
              const domMeta = DOMAIN_META_MAP[tpl.domain];
              const missingDlc = tpl.dlcRequired.some((d) => !enabledDlcs.includes(d));
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleCloneFromTemplate(tpl)}
                  className="text-left rounded border border-[#2C3545] bg-[#14181F] hover:border-[#FFD600] p-3 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span style={{ color: domMeta.accent }}>{domMeta.label}</span>
                    <span className="text-[#7B8AA3]">
                      {tpl.dlcRequired.map((d) => dlcNameMap[d]).join(' + ')}
                      {missingDlc && <span className="text-[#FFD600] ml-1">(预览)</span>}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-white truncate">{tpl.name}</div>
                  <div className="mt-0.5 text-[10px] text-[#8A99B2] truncate">{tpl.subtitle}</div>
                  <div className="mt-1.5 text-[10px] text-[#FFD600] font-medium">
                    + 复制为我的自定义模块
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 4-Domain Filter Tabs for MY Custom Modules */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setDomainFilter('all')}
          className={`text-left rounded-md border px-3 py-2.5 transition-colors ${
            domainFilter === 'all'
              ? 'bg-[#1E242E] border-[#00D2FF] text-white'
              : 'bg-[#181D26] border-[#2C3545] text-[#CBD5E1] hover:border-[#3E4A5F]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>我的全部模块</span>
            <span className="font-mono text-[11px] text-[#00D2FF]">
              {customModules.length}
            </span>
          </div>
          <div className="text-[10px] text-[#7B8AA3] mt-0.5 truncate">
            所有已保存的自定义方案
          </div>
        </button>

        {MODULE_DOMAIN_META.map((dom) => {
          const count = customModules.filter((m) => m.domain === dom.id).length;
          const active = domainFilter === dom.id;
          return (
            <button
              key={dom.id}
              type="button"
              onClick={() => setDomainFilter(dom.id)}
              style={active ? { borderColor: dom.accent } : undefined}
              className={`text-left rounded-md border px-3 py-2.5 transition-colors ${
                active
                  ? 'bg-[#1E242E] text-white'
                  : 'bg-[#181D26] border-[#2C3545] text-[#CBD5E1] hover:border-[#3E4A5F]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span style={{ color: active ? dom.accent : undefined }}>{dom.label}</span>
                <span className="font-mono text-[11px]" style={{ color: dom.accent }}>
                  {count}
                </span>
              </div>
              <div className="text-[10px] text-[#7B8AA3] mt-0.5 truncate">{dom.desc}</div>
            </button>
          );
        })}
      </div>

      {/* My Saved Custom Modules Strip */}
      <div className="flex flex-wrap items-stretch gap-2.5">
        {filteredMyModules.map((mod) => {
          const active = mod.id === activeModule.id;
          const domMeta = DOMAIN_META_MAP[mod.domain];
          const modUnits = getCustomModuleUnitCount(mod);
          return (
            <div
              key={mod.id}
              style={active ? { borderColor: domMeta.accent } : undefined}
              className={`rounded-md border px-3 py-2.5 min-w-[210px] max-w-[280px] flex-1 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1E242E] text-white'
                  : 'bg-[#181D26] border-[#2C3545] text-[#CBD5E1] hover:border-[#3E4A5F]'
              }`}
              onClick={() => {
                onSelectCustomModule(mod.id);
                setPushedBanner(false);
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span style={{ color: domMeta.accent }} className="font-semibold">
                  {domMeta.label}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="复制副本"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDuplicateModule(mod);
                    }}
                    className="p-0.5 text-[#7B8AA3] hover:text-white"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="删除模块"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteModule(mod.id);
                    }}
                    className="p-0.5 text-[#7B8AA3] hover:text-[#FF4B4B]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="mt-1 text-xs font-semibold text-white truncate">{mod.name}</div>
              <div className="mt-0.5 text-[10px] font-mono text-[#7B8AA3] tabular-nums">
                {modUnits === 0
                  ? '空白模块（待添加单元）'
                  : `${mod.buildings.length}机 · ${mod.critters.length}兽 · ${mod.plants.length}植 · ${mod.geysers.length}泉`}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => handleCreateBlank()}
          className="rounded-md border border-dashed border-[#2C3545] hover:border-[#00E676] bg-[#14181F]/60 px-4 py-3 text-xs text-[#8A99B2] hover:text-[#00E676] transition-colors inline-flex items-center justify-center gap-1.5 min-w-[160px]"
        >
          <Plus className="w-4 h-4" />
          <span>
            新建{domainFilter === 'all' ? '空白模块' : DOMAIN_META_MAP[domainFilter].label}
          </span>
        </button>
      </div>

      {/* Active Custom Module Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Editable Metadata + 4 Free-Form Entity Builders */}
        <div className="xl:col-span-6 space-y-4">
          {/* Editable Module Identity & Notes Card */}
          <section className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[10px] text-[#7B8AA3] mb-1">
                  自定义模块名称（实时自动保存）
                </label>
                <input
                  type="text"
                  value={activeModule.name}
                  onChange={(e) =>
                    patchActiveModule((cur) => ({ ...cur, name: e.target.value }))
                  }
                  placeholder="输入你的模块名称（如：盐水5调谐淡化发电站）"
                  className="w-full rounded border border-[#2C3545] bg-[#14181F] px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-[#00E676]"
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0 pt-4">
                <button
                  type="button"
                  onClick={() => onOpenModuleInGraph(activeModule.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#00D2FF]/50 bg-[#00D2FF]/10 hover:bg-[#00D2FF]/20 text-[#00D2FF] text-xs font-medium whitespace-nowrap"
                >
                  <Network className="w-3.5 h-3.5" />
                  <span>在关系导图中编辑</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      buildings: [],
                      critters: [],
                      plants: [],
                      geysers: [],
                      extraBom: [],
                    }))
                  }
                  className="px-2.5 py-1.5 rounded border border-[#2C3545] text-xs text-[#8A99B2] hover:text-[#FF4B4B] hover:border-[#FF4B4B]/50 whitespace-nowrap"
                >
                  清空单元
                </button>
              </div>
            </div>

            {/* Domain Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#8A99B2] mr-1">模块类型：</span>
              {MODULE_DOMAIN_META.map((dom) => {
                const active = activeModule.domain === dom.id;
                return (
                  <button
                    key={dom.id}
                    type="button"
                    onClick={() =>
                      patchActiveModule((cur) => ({ ...cur, domain: dom.id }))
                    }
                    style={active ? { borderColor: dom.accent, color: dom.accent } : undefined}
                    className={`px-2.5 py-1 rounded border text-xs transition-colors ${
                      active
                        ? 'bg-[#14181F] font-semibold'
                        : 'border-[#2C3545] bg-[#14181F] text-[#8A99B2] hover:text-white'
                    }`}
                  >
                    {dom.label}
                  </button>
                );
              })}
            </div>

            {/* Editable Notes */}
            <div>
              <label className="block text-[10px] text-[#7B8AA3] mb-1">
                设计笔记 / 管线温控思路（可选）
              </label>
              <textarea
                rows={2}
                value={activeModule.notes}
                onChange={(e) =>
                  patchActiveModule((cur) => ({ ...cur, notes: e.target.value }))
                }
                placeholder="记录你的设计思路、温度控制条件、自动化阈值或房间尺寸..."
                className="w-full rounded border border-[#2C3545] bg-[#14181F] px-3 py-1.5 text-xs text-[#CBD5E1] placeholder-[#64748B] focus:outline-none focus:border-[#00D2FF]"
              />
            </div>
          </section>

          {/* 1. Buildings & Thermal Phase-Change / Cracking */}
          <section className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                机器建筑与热力相变 / 裂解工艺
              </h2>
              <span className="text-[11px] font-mono text-[#7B8AA3]">
                {activeModule.buildings.length} 组
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 rounded border border-[#2C3545] bg-[#14181F] px-2.5 py-1">
                <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                <input
                  type="text"
                  value={buildingSearch}
                  onChange={(e) => setBuildingSearch(e.target.value)}
                  placeholder="搜设备（气泵、水泵、运载器、清扫器、液冷机、筛选器、盐水沸腾、精炼器）..."
                  className="w-full bg-transparent text-xs text-white placeholder-[#64748B] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={effectiveAddBuildingId}
                  onChange={(e) => setAddBuildingId(e.target.value)}
                  aria-label="选择要添加的设备、传输机器或相变工艺"
                  className="flex-1 min-w-0 rounded border border-[#2C3545] bg-[#14181F] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#00D2FF]"
                >
                  {logisticsBuildings.length > 0 && (
                    <optgroup label="🚚 传输运载 / 气泵水泵 / 筛选与温控辅助">
                      {logisticsBuildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {getBuildingDisplay(b).optionLabel}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {thermalBuildings.length > 0 && (
                    <optgroup label="🔥 热力相变 / 升温沸腾 / 石油高硫气裂解工艺">
                      {thermalBuildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {getBuildingDisplay(b).optionLabel}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {regularBuildings.length > 0 && (
                    <optgroup label="⚙️ 常规工业 / 制氧 / 电力 / 科研设备">
                      {regularBuildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {getBuildingDisplay(b).optionLabel}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleAddBuilding}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#00D2FF]/60 bg-[#00D2FF]/10 text-[#00D2FF] hover:bg-[#00D2FF]/20 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  加设备
                </button>
              </div>
            </div>

            {activeModule.buildings.length > 0 && (
              <div className="divide-y divide-[#2C3545]">
                {activeModule.buildings.map((entry) => {
                  const r = BUILDING_MAP[entry.buildingId];
                  if (!r) return null;
                  const sup = r.supportCategory ? SUPPORT_TOOLS[r.supportCategory] : null;
                  const mult = getSupportMultiplier(entry);
                  const detail = analysis.buildingDetails[entry.instanceId];
                  const canAutoDuty = Boolean(
                    r.logisticsSpec &&
                      ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
                        r.logisticsSpec.role,
                      ),
                  );
                  return (
                    <div
                      key={entry.instanceId}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <EntityLabel display={getBuildingDisplay(r)} size="sm" />
                          {r.category === 'thermal_phase' && (
                            <span className="text-[10px] font-mono text-[#A78BFA]">
                              [热力相变]
                            </span>
                          )}
                          {r.logisticsSpec && (
                            <span className="text-[10px] font-mono text-[#00D2FF]">
                              [传输/辅助]
                            </span>
                          )}
                          {detail?.overloaded && (
                            <span className="text-[10px] font-mono text-[#FF4B4B]">
                              ⚠ 运力不足 ({Math.round(detail.flowSuggestedDutyPct || 0)}%)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-[#7B8AA3] tabular-nums flex flex-wrap items-center gap-x-2">
                          <span>
                            {r.powerW < 0
                              ? `发电 +${Math.abs(r.powerW)}W`
                              : r.powerW === 0
                                ? '0 W'
                                : `额定 ${r.powerW}W`}
                          </span>
                          {detail && r.powerW > 0 && (
                            <span className="text-[#FFD600]">
                              均值 {Math.round(detail.avgPowerW)}W (范围 {Math.round(detail.minPowerW)}~
                              {Math.round(detail.peakPowerW)}W)
                            </span>
                          )}
                          {detail && r.logisticsSpec && detail.flowSuggestedDutyPct !== null && (
                            <span className="text-[#94A3B8]">
                              · 使用率 {detail.effectiveDutyPct.toFixed(0)}% (波动{' '}
                              {detail.dutyRangePct[0]}%~{detail.dutyRangePct[1]}%)
                            </span>
                          )}
                          {r.heatKdtu !== 0 && <span>· {r.heatKdtu} kDTU/s</span>}
                          {mult > 1 && <span>· 加速 ×{mult.toFixed(2)}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={entry.count}
                          onChange={(e) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((b) =>
                                b.instanceId === entry.instanceId
                                  ? { ...b, count: Math.max(1, Number(e.target.value) || 1) }
                                  : b,
                              ),
                            }))
                          }
                          className="w-13 rounded border border-[#2C3545] bg-[#14181F] px-1.5 py-1 font-mono text-xs text-white tabular-nums"
                        />
                        <span className="text-[#64748B]">台</span>

                        {canAutoDuty && (
                          <button
                            type="button"
                            title="开启后将根据本模块实际气体/液体/固体吞吐量自动推算使用率与平均功耗"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((b) =>
                                  b.instanceId === entry.instanceId
                                    ? { ...b, autoDutyFromFlow: !b.autoDutyFromFlow }
                                    : b,
                                ),
                              }))
                            }
                            className={`px-1.5 py-1 rounded border text-[10px] font-mono transition-colors ${
                              entry.autoDutyFromFlow
                                ? 'border-[#00D2FF] bg-[#00D2FF]/15 text-[#00D2FF]'
                                : 'border-[#2C3545] text-[#8A99B2] hover:text-white'
                            }`}
                          >
                            {entry.autoDutyFromFlow ? '自动%' : '手动%'}
                          </button>
                        )}

                        {detail?.autoDutyActive ? (
                          <span className="w-14 text-center rounded border border-[#00D2FF]/40 bg-[#00D2FF]/10 px-1.5 py-1 font-mono text-xs text-[#00D2FF] tabular-nums">
                            {Math.round(detail.effectiveDutyPct)}%
                          </span>
                        ) : (
                          <>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={5}
                              value={entry.uptimePercent}
                              onChange={(e) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((b) =>
                                    b.instanceId === entry.instanceId
                                      ? {
                                          ...b,
                                          autoDutyFromFlow: false,
                                          uptimePercent: Math.max(
                                            0,
                                            Math.min(100, Number(e.target.value) || 0),
                                          ),
                                        }
                                      : b,
                                  ),
                                }))
                              }
                              className="w-13 rounded border border-[#2C3545] bg-[#14181F] px-1.5 py-1 font-mono text-xs text-white tabular-nums"
                            />
                            <span className="text-[#64748B]">%</span>
                          </>
                        )}

                        {sup && (
                          <button
                            type="button"
                            title={`切换 ${sup.name}`}
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((b) =>
                                  b.instanceId === entry.instanceId
                                    ? { ...b, supportEnabled: !b.supportEnabled }
                                    : b,
                                ),
                              }))
                            }
                            className={`p-1 rounded border transition-colors ${
                              entry.supportEnabled
                                ? 'border-[#00E676] bg-[#00E676]/15 text-[#00E676]'
                                : 'border-[#2C3545] text-[#64748B] hover:text-white'
                            }`}
                          >
                            <Wrench className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.filter(
                                (b) => b.instanceId !== entry.instanceId,
                              ),
                            }))
                          }
                          aria-label="移除设备"
                          className="p-1 text-[#64748B] hover:text-[#FF4B4B]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Critters & Plants */}
          <section className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-4">
            {/* Critters */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bug className="w-4 h-4 text-[#00E676]" />
                  <h3 className="text-sm font-semibold text-white">养殖小动物（全 {CRITTERS.length} 种变种）</h3>
                </div>
                <span className="text-[11px] font-mono text-[#7B8AA3] tabular-nums">
                  {analysis.critterSummary.totalCritters} 只
                  {analysis.critterSummary.totalCritters > 0 && (
                    <>
                      {' '}· 共 {analysis.critterSummary.totalTilesNeeded} 格 ({analysis.critterSummary.totalStables96} 间)
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={critterSearch}
                  onChange={(e) => setCritterSearch(e.target.value)}
                  placeholder="搜动物..."
                  className="w-28 rounded border border-[#2C3545] bg-[#14181F] px-2 py-1.5 text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-[#00E676]"
                />
                <select
                  value={effectiveAddCritterId}
                  onChange={(e) => setAddCritterId(e.target.value)}
                  aria-label="向模块添加小动物"
                  className="flex-1 min-w-0 rounded border border-[#2C3545] bg-[#14181F] px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#00E676]"
                >
                  {filteredCritters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getCritterDisplay(c).optionLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddCritter}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#00E676]/50 bg-[#00E676]/10 text-[#00E676] hover:bg-[#00E676]/20 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  加动物
                </button>
              </div>

              {activeModule.critters.length > 0 && (
                <div className="divide-y divide-[#2C3545]">
                  {activeModule.critters.map((c) => {
                    const spec = CRITTER_MAP[c.critterId];
                    if (!spec) return null;
                    const metrics = analysis.critterSummary.perCritter[c.uid];
                    return (
                      <div
                        key={c.uid}
                        className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="space-y-0.5">
                            <EntityLabel display={getCritterDisplay(spec)} size="sm" />
                            {metrics && (
                              <div className="text-[11px] font-mono tabular-nums text-[#7B8AA3]">
                                {metrics.tilesPerCritter} 格/只 · 共{' '}
                                <strong className="text-[#00D2FF]">{metrics.totalTilesNeeded}</strong> 格 ({metrics.roomsNeeded96} 间96格畜舍)
                                {' · '}
                                {metrics.eggIntervalCycles !== null ? (
                                  <>
                                    每 <strong className="text-[#FFD600]">{metrics.eggIntervalCycles.toFixed(1)}</strong> 周期/枚 (共{' '}
                                    {metrics.totalEggsPerCycle.toFixed(2)} 枚/周期)
                                  </>
                                ) : (
                                  '不产蛋'
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              value={c.dietId}
                              onChange={(e) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  critters: cur.critters.map((x) =>
                                    x.uid === c.uid ? { ...x, dietId: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="rounded border border-[#2C3545] bg-[#14181F] px-1.5 py-0.5 text-[11px] text-[#CBD5E1] max-w-[200px]"
                            >
                              {spec.diets.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  critters: cur.critters.map((x) =>
                                    x.uid === c.uid ? { ...x, tameHappy: !x.tameHappy } : x,
                                  ),
                                }))
                              }
                              className={`px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 ${
                                c.tameHappy
                                  ? 'border-[#00E676]/60 bg-[#00E676]/15 text-[#00E676]'
                                  : 'border-[#2C3545] text-[#8A99B2]'
                              }`}
                            >
                              {c.tameHappy ? '驯化快乐' : '野生 25%'}
                            </button>
                            {spec.isAquatic && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchActiveModule((cur) => ({
                                    ...cur,
                                    critters: cur.critters.map((x) =>
                                      x.uid === c.uid
                                        ? { ...x, aquaticGroomed: !x.aquaticGroomed }
                                        : x,
                                    ),
                                  }))
                                }
                                className={`px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 ${
                                  c.aquaticGroomed
                                    ? 'border-[#00D2FF]/60 bg-[#00D2FF]/15 text-[#00D2FF]'
                                    : 'border-[#2C3545] text-[#8A99B2]'
                                }`}
                              >
                                {c.aquaticGroomed ? '水生梳理' : '未梳理'}
                              </button>
                            )}
                            {metrics?.canLayEggs && (
                              <div className="inline-flex items-center rounded border border-[#2C3545] bg-[#14181F] p-0.5 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      critters: cur.critters.map((x) =>
                                        x.uid === c.uid ? { ...x, eggMode: 'hatch_meat' } : x,
                                      ),
                                    }))
                                  }
                                  className={`px-1.5 py-0.5 rounded-xs whitespace-nowrap shrink-0 ${
                                    metrics.eggMode === 'hatch_meat'
                                      ? 'bg-[#FFD600]/20 text-[#FFD600] font-semibold'
                                      : 'text-[#8A99B2] hover:text-white'
                                  }`}
                                >
                                  孵化产肉
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      critters: cur.critters.map((x) =>
                                        x.uid === c.uid ? { ...x, eggMode: 'crack_egg' } : x,
                                      ),
                                    }))
                                  }
                                  className={`px-1.5 py-0.5 rounded-xs whitespace-nowrap shrink-0 ${
                                    metrics.eggMode === 'crack_egg'
                                      ? 'bg-[#00E676]/20 text-[#00E676] font-semibold'
                                      : 'text-[#8A99B2] hover:text-white'
                                  }`}
                                >
                                  直接打蛋
                                </button>
                              </div>
                            )}
                            {metrics && metrics.eggShellKgPerCycle > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchActiveModule((cur) => ({
                                    ...cur,
                                    critters: cur.critters.map((x) => {
                                      if (x.uid !== c.uid) return x;
                                      const nextOpts = { ...(x.processingOptions || {}) };
                                      if (nextOpts.egg_shell === 'egg_shell_to_lime') {
                                        delete nextOpts.egg_shell;
                                      } else {
                                        nextOpts.egg_shell = 'egg_shell_to_lime';
                                      }
                                      return { ...x, processingOptions: nextOpts };
                                    }),
                                  }))
                                }
                                className={`px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 ${
                                  c.processingOptions?.egg_shell === 'egg_shell_to_lime'
                                    ? 'border-[#00D2FF]/60 bg-[#00D2FF]/15 text-[#00D2FF]'
                                    : 'border-[#2C3545] text-[#8A99B2] hover:text-white'
                                }`}
                              >
                                {c.processingOptions?.egg_shell === 'egg_shell_to_lime'
                                  ? '蛋壳→石灰'
                                  : '蛋壳磨石灰'}
                              </button>
                            )}
                          </div>

                          {/* Critter-specific byproduct processing options */}
                          {(() => {
                            const procRes = analysis.critterSummary.perCritterProcessing[c.uid];
                            const specificGroups = (procRes?.processableGroups || []).filter(
                              (g) => g.inputMaterialId !== 'egg_shell',
                            );
                            if (specificGroups.length === 0) return null;
                            return (
                              <div className="border-l-2 border-[#00D2FF]/45 pl-2 py-0.5 space-y-1 text-[10px]">
                                {specificGroups.map((grp) => {
                                  const rawMatName =
                                    MATERIAL_MAP[grp.inputMaterialId]?.name || grp.inputMaterialId;
                                  const activeId = grp.activeProcessor?.id || 'raw';
                                  return (
                                    <div
                                      key={grp.inputMaterialId}
                                      className="flex flex-wrap items-center gap-1"
                                    >
                                      <span className="text-[#9AA8BE] font-mono tabular-nums shrink-0">
                                        {rawMatName} ({grp.rawAmountPerCycle.toFixed(1)}kg):
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          patchActiveModule((cur) => ({
                                            ...cur,
                                            critters: cur.critters.map((x) => {
                                              if (x.uid !== c.uid) return x;
                                              const nextOpts = { ...(x.processingOptions || {}) };
                                              delete nextOpts[grp.inputMaterialId];
                                              return { ...x, processingOptions: nextOpts };
                                            }),
                                          }))
                                        }
                                        className={`px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                          activeId === 'raw'
                                            ? 'border-[#94A3B8] bg-[#2C3545] text-white font-semibold'
                                            : 'border-[#2C3545] bg-[#14181F] text-[#8A99B2] hover:text-white'
                                        }`}
                                      >
                                        原产
                                      </button>
                                      {grp.processors.map((proc) => (
                                        <button
                                          key={proc.id}
                                          type="button"
                                          title={proc.note}
                                          onClick={() =>
                                            patchActiveModule((cur) => ({
                                              ...cur,
                                              critters: cur.critters.map((x) => {
                                                if (x.uid !== c.uid) return x;
                                                return {
                                                  ...x,
                                                  processingOptions: {
                                                    ...(x.processingOptions || {}),
                                                    [grp.inputMaterialId]: proc.id,
                                                  },
                                                };
                                              }),
                                            }))
                                          }
                                          className={`px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                            activeId === proc.id
                                              ? 'border-[#00D2FF] bg-[#00D2FF]/15 text-[#00D2FF] font-semibold'
                                              : 'border-[#2C3545] bg-[#14181F] text-[#9AA8BE] hover:text-white'
                                          }`}
                                        >
                                          {proc.label}
                                        </button>
                                      ))}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}

                          {metrics && (
                            <div className="text-[10px] font-mono tabular-nums text-[#8A99B2] flex flex-wrap gap-x-2.5 gap-y-0.5">
                              {metrics.canLayEggs && metrics.eggMode === 'hatch_meat' && (
                                <>
                                  {metrics.meatKgPerCycle > 0 && (
                                    <span className="text-[#FFD600]">
                                      +孵化{MATERIAL_MAP[metrics.meatMaterialId]?.name || '肉'} {metrics.meatKgPerCycle.toFixed(2)} kg
                                    </span>
                                  )}
                                  <span className="text-[#64748B]">
                                    (若打蛋: +{metrics.crackRawEggKgPerCycle.toFixed(2)} kg生蛋)
                                  </span>
                                </>
                              )}
                              {metrics.canLayEggs && metrics.eggMode === 'crack_egg' && (
                                <>
                                  <span className="text-[#00E676]">
                                    +敲蛋生蛋 {metrics.rawEggKgPerCycle.toFixed(2)} kg
                                  </span>
                                  {metrics.hatchMeatKgPerCycle > 0 && (
                                    <span className="text-[#64748B]">
                                      (若孵化: +{metrics.hatchMeatKgPerCycle.toFixed(2)} kg肉)
                                    </span>
                                  )}
                                </>
                              )}
                              {(analysis.critterSummary.perCritterProcessing[c.uid]?.extraInputs || []).map(
                                (inp, idx) => (
                                  <span key={`ein-${idx}`} className="text-[#FF8A65]">
                                    -耗{MATERIAL_MAP[inp.materialId]?.name || inp.materialId} {inp.amountPerCycle.toFixed(1)} kg
                                  </span>
                                ),
                              )}
                              {(analysis.critterSummary.perCritterProcessing[c.uid]?.finalOutputs || []).map(
                                (out, idx) => (
                                  <span
                                    key={`out-${idx}`}
                                    className={out.fromProcessor ? 'text-[#00D2FF]' : 'text-[#CBD5E1]'}
                                  >
                                    +{MATERIAL_MAP[out.materialId]?.name || out.materialId}{' '}
                                    {out.amountPerCycle.toFixed(2)} kg
                                  </span>
                                ),
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={200}
                            value={c.count}
                            onChange={(e) =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                critters: cur.critters.map((x) =>
                                  x.uid === c.uid
                                    ? { ...x, count: Math.max(1, Number(e.target.value) || 1) }
                                    : x,
                                ),
                              }))
                            }
                            className="w-13 rounded border border-[#2C3545] bg-[#14181F] px-1.5 py-1 font-mono text-xs text-white tabular-nums"
                          />
                          <span className="text-[#64748B]">只</span>
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                critters: cur.critters.filter((x) => x.uid !== c.uid),
                              }))
                            }
                            className="p-1 text-[#64748B] hover:text-[#FF4B4B]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Plants */}
            <div className="space-y-2 pt-3 border-t border-[#2C3545]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-[#2DD4BF]" />
                  <h3 className="text-sm font-semibold text-white">种植植物（全 {WIKI_PLANTS.length} 种 · 培育 / 野生）</h3>
                </div>
                <span className="text-[11px] font-mono text-[#7B8AA3]">
                  {activeModule.plants.reduce((s, p) => s + p.count, 0)} 株
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={plantSearch}
                  onChange={(e) => setPlantSearch(e.target.value)}
                  placeholder="搜植物..."
                  className="w-28 rounded border border-[#2C3545] bg-[#14181F] px-2 py-1.5 text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-[#2DD4BF]"
                />
                <select
                  value={effectiveAddPlantId}
                  onChange={(e) => setAddPlantId(e.target.value)}
                  aria-label="向模块添加植物"
                  className="flex-1 min-w-0 rounded border border-[#2C3545] bg-[#14181F] px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#2DD4BF]"
                >
                  {filteredPlants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getPlantDisplay(p).optionLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddPlant}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#2DD4BF]/50 bg-[#2DD4BF]/10 text-[#2DD4BF] hover:bg-[#2DD4BF]/20 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  加植物
                </button>
              </div>

              {activeModule.plants.length > 0 && (
                <div className="divide-y divide-[#2C3545]">
                  {activeModule.plants.map((p) => {
                    const spec = WIKI_PLANT_MAP[p.plantId];
                    if (!spec) return null;
                    return (
                      <div
                        key={p.uid}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2 flex-wrap">
                          <EntityLabel display={getPlantDisplay(spec)} size="sm" />
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                plants: cur.plants.map((x) =>
                                  x.uid === p.uid ? { ...x, wild: !x.wild } : x,
                                ),
                              }))
                            }
                            className={`px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 ${
                              p.wild
                                ? 'border-[#FFD600]/60 bg-[#FFD600]/15 text-[#FFD600]'
                                : 'border-[#2DD4BF]/60 bg-[#2DD4BF]/15 text-[#2DD4BF]'
                            }`}
                          >
                            {p.wild ? '野生 (0肥 · 25%产)' : '培育 (100%)'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={p.count}
                            onChange={(e) =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                plants: cur.plants.map((x) =>
                                  x.uid === p.uid
                                    ? { ...x, count: Math.max(1, Number(e.target.value) || 1) }
                                    : x,
                                ),
                              }))
                            }
                            className="w-13 rounded border border-[#2C3545] bg-[#14181F] px-1.5 py-1 font-mono text-xs text-white tabular-nums"
                          />
                          <span className="text-[#64748B]">株</span>
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                plants: cur.plants.filter((x) => x.uid !== p.uid),
                              }))
                            }
                            className="p-1 text-[#64748B] hover:text-[#FF4B4B]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 3. Geysers / Volcanoes (with Geotuner 0..5) */}
          <section className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-[#A78BFA]" />
                <h2 className="text-sm font-semibold text-white">
                  间歇泉 / 火山供源（支持地热调谐 0~5 台）
                </h2>
              </div>
              <span className="text-[11px] font-mono text-[#7B8AA3]">
                {activeModule.geysers.length} 组
              </span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={addGeyserChoice}
                onChange={(e) => setAddGeyserChoice(e.target.value)}
                aria-label="选择要接入模块的间歇泉或火山"
                className="flex-1 min-w-0 rounded border border-[#2C3545] bg-[#14181F] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#A78BFA]"
              >
                {analyzedGeysers.length > 0 && (
                  <optgroup label="已分析的间歇泉（来自间歇泉计算器）">
                    {analyzedGeysers.map((ag) => {
                      const m = calculateGeyserMetrics(ag);
                      return (
                        <option key={ag.instanceId} value={`user:${ag.instanceId}`}>
                          [已分析] {ag.customLabel}
                          {m
                            ? ` (${m.overallAvgGs.toFixed(0)} g/s${m.geotunerCount > 0 ? ` · 调谐×${m.geotunerCount}` : ''})`
                            : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                )}
                <optgroup label="Wiki 标准间歇泉与火山">
                  {GEYSERS.map((g) => (
                    <option key={g.id} value={`wiki:${g.id}`}>
                      {getGeyserDisplay(g).optionLabel}
                    </option>
                  ))}
                </optgroup>
              </select>
              <button
                type="button"
                onClick={handleAddGeyserToModule}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#A78BFA]/60 bg-[#A78BFA]/12 text-[#A78BFA] hover:bg-[#A78BFA]/22 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                接入泉源
              </button>
            </div>

            {activeModule.geysers.length > 0 && (
              <div className="divide-y divide-[#2C3545]">
                {activeModule.geysers.map((g) => {
                  const spec = GEYSER_MAP[g.geyserId];
                  const m = calculateGeyserMetrics(g);
                  if (!spec || !m) return null;
                  return (
                    <div key={g.instanceId} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <EntityLabel
                            display={getGeyserDisplay(spec)}
                            nameOverride={g.customLabel}
                            size="sm"
                          />
                          <span className="text-[11px] font-mono text-[#FF4B4B]">
                            ·{' '}
                            {m.geotunerCount > 0
                              ? `${spec.outputTempC}°C→${m.tunedTempC}°C`
                              : `${spec.outputTempC}°C`}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {m.overallKgPerCycle > 0 && (
                            <span className="text-[#00E676]">
                              +{MATERIAL_MAP[spec.outputMaterialId]?.name}{' '}
                              {formatRate(m.overallKgPerCycle, spec.outputMaterialId, timeUnit)}
                            </span>
                          )}
                          {m.secondaryOutputMaterialId && m.secondaryOutputKgPerCycle > 0 && (
                            <span className="text-[#FFD600]">
                              +钻破{MATERIAL_MAP[m.secondaryOutputMaterialId]?.name}{' '}
                              {formatRate(m.secondaryOutputKgPerCycle, m.secondaryOutputMaterialId, timeUnit)}
                            </span>
                          )}
                          {m.drillInputMaterialId && m.drillInputKgPerCycle > 0 && (
                            <span className="text-[#FF8A65]">
                              -耗{MATERIAL_MAP[m.drillInputMaterialId]?.name}{' '}
                              {formatRate(m.drillInputKgPerCycle, m.drillInputMaterialId, timeUnit)}
                            </span>
                          )}
                          {m.drillAvgPowerW > 0 && (
                            <span className="text-[#94A3B8]">
                              钻机均 -{m.drillAvgPowerW}W (峰 {m.drillPeakPowerW}W)
                            </span>
                          )}
                          {m.geotunerCount > 0 && m.geotunerConsumedKgPerCycle > 0 && (
                            <span className="text-[#00D2FF]">
                              · 耗{MATERIAL_MAP[m.geotunerMaterialId]?.name}{' '}
                              {formatRate(m.geotunerConsumedKgPerCycle, m.geotunerMaterialId, timeUnit)} · -{m.geotunerPowerW}W
                            </span>
                          )}
                        </div>
                        {spec.twoStageDrill && (
                          <div className="inline-flex items-center rounded border border-[#2C3545] bg-[#14181F] p-0.5 text-[10px]">
                            {(
                              [
                                ['dual_cycle', '两段完整循环'],
                                ['gas_only', '仅第1段天然气'],
                                ['drill_sulfur_only', '仅第2段钻破产硫'],
                              ] as Array<[FissureStageMode, string]>
                            ).map(([modeId, modeLabel]) => {
                              const active = (m.fissureStageMode || 'dual_cycle') === modeId;
                              return (
                                <button
                                  key={modeId}
                                  type="button"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      geysers: cur.geysers.map((x) =>
                                        x.instanceId === g.instanceId
                                          ? { ...x, fissureStageMode: modeId }
                                          : x,
                                      ),
                                    }))
                                  }
                                  className={`px-1.5 py-0.5 rounded-xs whitespace-nowrap transition-colors ${
                                    active
                                      ? 'bg-[#00E676]/20 text-[#00E676] font-semibold'
                                      : 'text-[#8A99B2] hover:text-white'
                                  }`}
                                >
                                  {modeLabel}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={g.geotunerCount || 0}
                          onChange={(e) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.map((x) =>
                                x.instanceId === g.instanceId
                                  ? { ...x, geotunerCount: Number(e.target.value) }
                                  : x,
                              ),
                            }))
                          }
                          aria-label="地热调谐器数量"
                          className="rounded border border-[#FFD600]/40 bg-[#14181F] px-1.5 py-1 font-mono text-[11px] text-[#FFD600]"
                        >
                          {[0, 1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n === 0 ? '调谐 0台' : `调谐 ${n}台 (+${n * 20}%)`}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={g.count}
                          onChange={(e) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.map((x) =>
                                x.instanceId === g.instanceId
                                  ? { ...x, count: Math.max(1, Number(e.target.value) || 1) }
                                  : x,
                              ),
                            }))
                          }
                          className="w-12 rounded border border-[#2C3545] bg-[#14181F] px-1.5 py-1 font-mono text-xs text-white tabular-nums"
                        />
                        <span className="text-[#64748B]">座</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.filter((x) => x.instanceId !== g.instanceId),
                            }))
                          }
                          aria-label="移除间歇泉"
                          className="p-1 text-[#64748B] hover:text-[#FF4B4B]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT: Real-Time Engineering Output (Power, Heat, Net Inputs/Outputs, Internal Flows, BOM) */}
        <div className="xl:col-span-6 space-y-5">
          {/* Active Module Summary Header: Power Envelope + Wire Tier + Heat */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#8A99B2]">
                <span>模块平均净电力与耗电范围</span>
                <Zap className="w-3.5 h-3.5 text-[#FFD600]" />
              </div>
              <div
                className={`text-2xl font-mono font-bold tabular-nums ${
                  analysis.netPowerW >= 0 ? 'text-[#FFD600]' : 'text-[#FF4B4B]'
                }`}
              >
                {analysis.netPowerW >= 0 ? '+' : ''}
                {Math.round(analysis.netPowerW).toLocaleString('en-US')} W
                <span className="text-[11px] font-normal text-[#8A99B2] ml-1.5">均值</span>
              </div>
              <div className="text-[11px] font-mono text-[#CBD5E1] tabular-nums">
                耗电范围：<strong className="text-white">{Math.round(analysis.powerConsumedMinW)}</strong> ~{' '}
                <strong className="text-[#FFD600]">{Math.round(analysis.powerConsumedW)}</strong> (均) ~{' '}
                <strong className="text-[#FF4B4B]">{Math.round(analysis.powerConsumedPeakW)} W</strong> (峰值)
              </div>
              <div className="text-[11px] font-mono text-[#7B8AA3] tabular-nums flex flex-wrap items-center gap-x-2">
                <span>发电 {Math.round(analysis.powerProducedW)} W</span>
                <span>·</span>
                <span style={{ color: analysis.wireTier.color }}>
                  建议：{analysis.wireTier.label}
                </span>
                {analysis.potentialTurbineW > 5 && (
                  <span>· 泉热潜能 +{Math.round(analysis.potentialTurbineW)}W</span>
                )}
              </div>
              {analysis.wireTier.needTransformerHint && (
                <div className="text-[10px] text-[#FFD600] flex items-center gap-1 pt-0.5">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>峰值超 2kW 但均耗较低，建议加变压器分路或错峰定时避免烧线</span>
                </div>
              )}
            </div>

            <div className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#8A99B2]">
                <span>模块净热量（含泵/清扫与间歇泉）</span>
                <Flame className="w-3.5 h-3.5 text-[#FF4B4B]" />
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-white">
                {analysis.netHeatKdtu >= 0 ? '+' : ''}
                {analysis.netHeatKdtu.toFixed(1)}
                <span className="text-xs font-normal text-[#8A99B2] ml-1.5">kDTU/s</span>
              </div>
              <div className="text-[11px] text-[#7B8AA3]">
                <span style={{ color: activeDomMeta.accent }}>{activeDomMeta.label}</span> · 1台水冷机删热 585 kDTU/s
              </div>
              {analysis.netHeatKdtu > 10 && (
                <div className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                  预估配套水冷机使用率：
                  <strong className="text-[#00D2FF] ml-1">
                    {Math.min(100, (analysis.netHeatKdtu / 585.06) * 100).toFixed(1)}%
                  </strong>{' '}
                  (均耗 {Math.round(Math.min(1, analysis.netHeatKdtu / 585.06) * 1200)} W)
                </div>
              )}
            </div>
          </div>

          {unitCount === 0 ? (
            <section className="rounded-md border border-dashed border-[#2C3545] bg-[#1E242E]/40 p-10 text-center space-y-3">
              <div className="text-sm font-semibold text-white">
                这是一个空白自定义模块，完全由你自由搭建
              </div>
              <p className="text-xs text-[#8A99B2] max-w-md mx-auto leading-relaxed">
                在左侧添加任意机器、热力相变/裂解工艺、小动物、植物或地热调谐间歇泉，或者点击「在关系导图中编辑」从全 Wiki 导图里直接双击挑选节点加入。
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenModuleInGraph(activeModule.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00E676] text-[#0B1117] text-xs font-bold"
                >
                  <Network className="w-3.5 h-3.5" />
                  去关系导图点选节点搭模块
                </button>
                <button
                  type="button"
                  onClick={() => setShowTemplatesDrawer(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#2C3545] bg-[#14181F] text-[#CBD5E1] hover:text-white text-xs"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  或从参考模板复制起步
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* Logistics & Utility Auto-Estimator Panel (Utilization % & Power Range) */}
              {analysis.logistics.channels.some((c) => c.status !== 'not_needed') && (
                <section className="rounded-md border border-[#00D2FF]/35 bg-[#1E242E] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-[#00D2FF]" />
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          配套传输机器预估（气泵 / 水泵 / 运载器 / 清扫器使用率与耗电范围）
                        </h3>
                        <p className="text-[11px] text-[#8A99B2] font-mono tabular-nums">
                          本模块总传输量：气 {formatRate(analysis.logistics.gasFlowKgPerCycle, 'oxygen', timeUnit)} · 液{' '}
                          {formatRate(analysis.logistics.liquidFlowKgPerCycle, 'water', timeUnit)} · 固{' '}
                          {formatRate(analysis.logistics.solidTotalKgPerCycle, 'coal', timeUnit)}
                        </p>
                      </div>
                    </div>

                    {analysis.logistics.hasMissingOrUnderpowered && (
                      <button
                        type="button"
                        onClick={handleAddMissingLogistics}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00D2FF] hover:bg-[#33DBFF] text-xs font-semibold text-[#0B1117] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        一键补齐推荐传输设备
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {analysis.logistics.channels
                      .filter((c) => c.status !== 'not_needed')
                      .map((ch) => {
                        const recBld = BUILDING_MAP[ch.recommendedBuildingId];
                        const clampedBar = Math.min(100, Math.max(0, ch.estimatedDutyPct));
                        const statusColor =
                          ch.status === 'ok'
                            ? '#00E676'
                            : ch.status === 'underpowered'
                              ? '#FF4B4B'
                              : '#FFD600';
                        const statusText =
                          ch.status === 'ok'
                            ? `已配 ${ch.installedCount} 台`
                            : ch.status === 'underpowered'
                              ? `已配 ${ch.installedCount} 台 · 运力不足 (+${ch.missingCount})`
                              : `未配 · 推荐 ${ch.recommendedCount} 台`;
                        return (
                          <div
                            key={ch.id}
                            className="rounded border border-[#2C3545] bg-[#14181F] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-white">{ch.label}</span>
                              <span
                                className="text-[10px] font-mono font-semibold"
                                style={{ color: statusColor }}
                              >
                                {statusText}
                              </span>
                            </div>

                            <div className="text-[11px] text-[#94A3B8] flex flex-wrap items-center justify-between gap-1">
                              <span>
                                推荐：<strong className="text-white">{ch.recommendedCount}× {recBld?.name}</strong>
                              </span>
                              <span className="font-mono text-[#00D2FF] tabular-nums">
                                流量 {formatRate(ch.flowKgPerCycle, ch.topMaterials[0]?.materialId || 'water', timeUnit)}
                              </span>
                            </div>

                            {/* Duty Cycle Progress Bar */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                                <span className="text-[#8A99B2] inline-flex items-center gap-1">
                                  <Gauge className="w-3 h-3 text-[#00D2FF]" />
                                  预估使用率：
                                  <strong
                                    className={
                                      ch.estimatedDutyPct > 100
                                        ? 'text-[#FF4B4B]'
                                        : 'text-white'
                                    }
                                  >
                                    {ch.estimatedDutyPct.toFixed(1)}%
                                  </strong>
                                </span>
                                <span className="text-[#7B8AA3]">
                                  波动 {ch.dutyRangePct[0]}%~{ch.dutyRangePct[1]}%
                                </span>
                              </div>
                              <div className="h-1.5 rounded bg-[#232B38] overflow-hidden">
                                <div
                                  className="h-full transition-all"
                                  style={{
                                    width: `${clampedBar}%`,
                                    backgroundColor:
                                      ch.estimatedDutyPct > 100 ? '#FF4B4B' : '#00D2FF',
                                  }}
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-0.5">
                              <span className="text-[#FFD600]">
                                均耗 {Math.round(ch.avgPowerW)} W
                              </span>
                              <span className="text-[#94A3B8]">
                                耗电范围 0 ~ {Math.round(ch.peakPowerW)} W
                              </span>
                            </div>

                            {ch.topMaterials.length > 0 && (
                              <div className="text-[10px] text-[#64748B] truncate">
                                主要介质：
                                {ch.topMaterials
                                  .map((tm) => MATERIAL_MAP[tm.materialId]?.name || tm.materialId)
                                  .join('、')}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>

                  {analysis.logistics.hasMissingOrUnderpowered && (
                    <div className="rounded border border-[#FFD600]/30 bg-[#FFD600]/8 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span className="text-[#FFD600]">
                        若补齐全部推荐传输设备：额外均耗 +{Math.round(analysis.logistics.missingExtraAvgW)} W · 额外峰值 +
                        {Math.round(analysis.logistics.missingExtraPeakW)} W
                      </span>
                      <span className="text-white">
                        含传输总耗电范围：均 {Math.round(analysis.logistics.totalWithRecAvgConsumedW)} W / 峰{' '}
                        {Math.round(analysis.logistics.totalWithRecPeakConsumedW)} W
                      </span>
                    </div>
                  )}
                </section>
              )}

              {/* Net Inputs vs Net Outputs + Internal Flows */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-md border border-[#FF4B4B]/30 bg-[#1E242E] p-3.5">
                  <div className="text-xs font-semibold text-[#FF4B4B] mb-2">
                    需要外部输入的原料 ({analysis.netInputs.length})
                  </div>
                  {analysis.netInputs.length === 0 ? (
                    <div className="text-xs text-[#00E676]">零外部原料输入（完全自给）</div>
                  ) : (
                    <div className="space-y-1.5 font-mono text-xs tabular-nums">
                      {analysis.netInputs.map((f) => (
                        <div key={f.materialId} className="flex items-center justify-between gap-2">
                          <span className="font-sans text-[#CBD5E1] truncate">
                            {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                          </span>
                          <span className="text-[#FF4B4B] shrink-0">
                            {formatRate(f.net, f.materialId, timeUnit, true)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-md border border-[#00E676]/30 bg-[#1E242E] p-3.5">
                  <div className="text-xs font-semibold text-[#00E676] mb-2">
                    模块最终净产出 ({analysis.netOutputs.length})
                  </div>
                  {analysis.netOutputs.length === 0 ? (
                    <div className="text-xs text-[#7B8AA3]">暂无净盈余产出</div>
                  ) : (
                    <div className="space-y-1.5 font-mono text-xs tabular-nums">
                      {analysis.netOutputs.map((f) => (
                        <div key={f.materialId} className="flex items-center justify-between gap-2">
                          <span className="font-sans text-[#CBD5E1] truncate">
                            {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                          </span>
                          <span className="text-[#00E676] shrink-0">
                            {formatRate(f.net, f.materialId, timeUnit, true)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {analysis.internalFlows.length > 0 && (
                <div className="rounded-md border border-[#00D2FF]/30 bg-[#1E242E] p-3.5 space-y-1.5">
                  <div className="text-xs font-semibold text-[#00D2FF]">
                    模块内部自循环 / 相变流转 ({analysis.internalFlows.length})
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                    {analysis.internalFlows.map((f) => (
                      <span key={f.materialId} className="text-[#94A3B8]">
                        {MATERIAL_MAP[f.materialId]?.name || f.materialId}{' '}
                        <strong className="text-[#00D2FF]">
                          ⇄ {formatRate(f.internalUsed, f.materialId, timeUnit)}
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Critter Space & Downstream Food Processing Chain (when module includes critters) */}
              {analysis.critterSummary.totalCritters > 0 && (
                <div className="space-y-3">
                  <div className="rounded-md border border-[#2C3545] bg-[#1E242E] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Bug className="w-4 h-4 text-[#00E676] shrink-0" />
                      <span className="font-semibold text-white">模块养殖空间与蛋肉汇总</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[11px] text-[#94A3B8]">
                      <span>
                        总空间 <strong className="text-[#00D2FF]">{analysis.critterSummary.totalTilesNeeded}</strong> 格 ({analysis.critterSummary.totalStables96} 间96格畜舍)
                      </span>
                      <span>
                        总产蛋 <strong className="text-[#FFD600]">{analysis.critterSummary.totalEggsPerCycle.toFixed(2)}</strong> 枚/周期
                      </span>
                      {analysis.critterSummary.eggShellKgPerCycle > 0 && (
                        <span>
                          蛋壳 <strong className="text-[#E6EDF5]">{analysis.critterSummary.eggShellKgPerCycle.toFixed(2)}</strong> kg/周期
                        </span>
                      )}
                    </div>
                  </div>

                  <FoodProcessingPanel
                    enabledDlcs={enabledDlcs}
                    availableMaterials={moduleProducedMaterials}
                    onQuickAddPlant={handleQuickAddPlantFromFood}
                    contextLabel={activeModule.name}
                  />
                </div>
              )}

              {/* Full I/O Material Table */}
              <section className="rounded-md border border-[#2C3545] bg-[#1E242E] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#2C3545] flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">全链路物质收支明细</h3>
                  <span className="text-[11px] font-mono text-[#7B8AA3]">
                    单位：{timeUnit === 'kg_per_cycle' ? 'kg/周期' : 'g/秒'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#2C3545] bg-[#181D26] text-[11px] text-[#8A99B2]">
                        <th className="py-2 px-4">物质</th>
                        <th className="py-2 px-3 text-right">总消耗</th>
                        <th className="py-2 px-3 text-right">总产出</th>
                        <th className="py-2 px-4 text-right">净流量</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#262F3D] font-mono tabular-nums">
                      {analysis.allRows.map((r) => (
                        <tr key={r.materialId} className="hover:bg-[#252C38]">
                          <td className="py-2 px-4 font-sans text-white">
                            {MATERIAL_MAP[r.materialId]?.name || r.materialId}
                          </td>
                          <td className="py-2 px-3 text-right text-[#CBD5E1]">
                            {r.consumed > 0 ? formatRate(r.consumed, r.materialId, timeUnit) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right text-[#00E676]">
                            {r.produced > 0 ? formatRate(r.produced, r.materialId, timeUnit) : '—'}
                          </td>
                          <td
                            className={`py-2 px-4 text-right font-semibold ${
                              r.net < -0.001
                                ? 'text-[#FF4B4B]'
                                : r.net > 0.001
                                  ? 'text-[#00E676]'
                                  : 'text-[#94A3B8]'
                            }`}
                          >
                            {formatRate(r.net, r.materialId, timeUnit, true)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Construction BOM */}
              {analysis.bom.length > 0 && (
                <section className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-[#00D2FF]" />
                      <h3 className="text-sm font-semibold text-white">建造材料总清单 (BOM)</h3>
                    </div>
                    {activeModule.extraBom.length > 0 && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[#8A99B2]">管线冗余</span>
                        <select
                          value={pipeWireFactor}
                          onChange={(e) => setPipeWireFactor(Number(e.target.value))}
                          className="rounded border border-[#2C3545] bg-[#14181F] px-2 py-1 font-mono text-xs text-white"
                        >
                          <option value={0.5}>0.5×</option>
                          <option value={1}>1.0×</option>
                          <option value={1.5}>1.5×</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {analysis.bom.map((b) => {
                      const mat = MATERIAL_MAP[b.materialId];
                      const isUnit = mat?.unitType === 'unit';
                      return (
                        <div
                          key={b.materialId}
                          className="rounded border border-[#2C3545] bg-[#14181F] px-3 py-2.5"
                        >
                          <div className="text-[11px] text-[#8A99B2] truncate">
                            {mat?.name || b.materialId}
                          </div>
                          <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                            {isUnit ? `${Math.ceil(b.amountKg)} 个` : formatMassShort(b.amountKg)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
