import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Droplets,
  Flame,
  GitBranch,
  Package,
  Plus,
  Sprout,
  Trash2,
  Truck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_GEYSER_MAP as GEYSER_MAP,
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildingMap,
  getActiveBuildings,
  getActiveGeysers,
  getActiveProductionModules,
  getBuildingRecipeGroupInfo,
} from '../../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import { SUPPORT_TOOLS } from '../../data/dlcs';
import { calculateGeyserMetrics, createDefaultGeyserInstance } from '../../data/geysers';
import { MODULE_DOMAIN_META } from '../../data/modules';
import { WIKI_PLANTS, WIKI_PLANT_MAP } from '../../data/wikiGraph';
import type {
  BuildingEntry,
  DlcId,
  FissureStageMode,
  GeyserInstance,
  IncubationBoostMode,
  ModuleCritterItem,
  ModuleDomain,
  ModulePlantItem,
  PlantCritterBoost,
  ProductionModuleTemplate,
  RanchEntry,
  ResolvedEggOutputMode,
  SeaquineMilkMode,
  TimeUnit,
  UserCustomModule,
} from '../../types/oni';
import { formatMassShort, formatRate } from '../../utils/calculations';
import {
  HAPPINESS_BONUS_OPTIONS,
  getEggModeShortLabel,
  getSeaquineMilkModeLabel,
} from '../../utils/critterLifecycle';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getGeyserDisplay,
  getPlantDisplay,
} from '../../utils/entityDisplay';
import {
  buildBuildingPickerOptions,
  buildCritterPickerOptions,
  buildGeyserPickerOptions,
  buildPlantPickerOptions,
} from '../../utils/entityPickerOptions';
import {
  PLANT_CRITTER_BOOST_OPTIONS,
  computePlantEffectiveRates,
} from '../../utils/plantGrowth';
import {
  buildMissingLogisticsEntries,
  computeCustomModuleAnalysis,
  createBlankCustomModule,
  createCustomModuleFromTemplate,
  duplicateCustomModule,
  getCustomModuleUnitCount,
} from '../../utils/workbenchCalc';
import { EntityIcon } from '../EntityIcon';
import { EntityPicker } from '../EntityPicker';
import { NumericInput } from '../NumericInput';
import { ResponsiveSelect, type ResponsiveSelectOption } from '../ResponsiveSelect';
import { ReverseBalancerPanel } from '../ReverseBalancerPanel';

interface MobileProductionViewProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  analyzedGeysers: GeyserInstance[];
  customModules: UserCustomModule[];
  activeCustomModuleId: string;
  onChangeCustomModules: (next: UserCustomModule[]) => void;
  onSelectCustomModule: (id: string) => void;
  onImportModuleToColony: (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => void;
}

const DOMAIN_META_MAP = Object.fromEntries(
  MODULE_DOMAIN_META.map((d) => [d.id, d]),
) as Record<ModuleDomain, (typeof MODULE_DOMAIN_META)[number]>;

export const MobileProductionView: React.FC<MobileProductionViewProps> = ({
  enabledDlcs,
  timeUnit,
  analyzedGeysers,
  customModules,
  activeCustomModuleId,
  onChangeCustomModules,
  onSelectCustomModule,
  onImportModuleToColony,
}) => {
  const [subTab, setSubTab] = useState<'units' | 'balance'>('units');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<'all' | ModuleDomain>('all');
  const [pushedToast, setPushedToast] = useState<string | null>(null);
  const [expandedAdv, setExpandedAdv] = useState<Record<string, boolean>>({});

  const [addBuildingId, setAddBuildingId] = useState('electrolyzer');
  const [addCritterId, setAddCritterId] = useState('stone_hatch');
  const [addPlantId, setAddPlantId] = useState('plant_sleet_wheat');
  const [addGeyserChoice, setAddGeyserChoice] = useState('wiki:salt_water_geyser');

  const activeBuildings = useMemo(() => getActiveBuildings(enabledDlcs), [enabledDlcs]);
  const activeBuildingMap = useMemo(() => getActiveBuildingMap(enabledDlcs), [enabledDlcs]);
  const activeGeysers = useMemo(() => getActiveGeysers(enabledDlcs), [enabledDlcs]);
  const activeTemplates = useMemo(() => getActiveProductionModules(enabledDlcs), [enabledDlcs]);

  const buildingOptions = useMemo(
    () => buildBuildingPickerOptions(activeBuildings, true),
    [activeBuildings],
  );
  const critterOptions = useMemo(() => buildCritterPickerOptions(CRITTERS), []);
  const plantOptions = useMemo(() => buildPlantPickerOptions(WIKI_PLANTS), []);
  const geyserOptions = useMemo(
    () => buildGeyserPickerOptions(activeGeysers, analyzedGeysers, true),
    [activeGeysers, analyzedGeysers],
  );

  const activeModule = useMemo(
    () => customModules.find((m) => m.id === activeCustomModuleId) || customModules[0],
    [customModules, activeCustomModuleId],
  );

  const analysis = useMemo(
    () => (activeModule ? computeCustomModuleAnalysis(activeModule, 1.0, enabledDlcs) : null),
    [activeModule, enabledDlcs],
  );

  const moduleSelectOptions = useMemo<ResponsiveSelectOption[]>(
    () =>
      customModules.map((m) => ({
        value: m.id,
        label: m.name,
        badge: DOMAIN_META_MAP[m.domain]?.label || '模块',
        description: `${m.buildings.length}机 · ${m.critters.length}养 · ${m.plants.length}植 · ${m.geysers.length}泉`,
      })),
    [customModules],
  );

  const domainOptions = useMemo<ResponsiveSelectOption[]>(
    () => MODULE_DOMAIN_META.map((d) => ({ value: d.id, label: d.label })),
    [],
  );

  if (!activeModule || !analysis) return null;

  const flash = (msg: string) => {
    setPushedToast(msg);
    window.setTimeout(() => setPushedToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const patchActiveModule = (updater: (cur: UserCustomModule) => UserCustomModule) => {
    onChangeCustomModules(
      customModules.map((m) =>
        m.id === activeModule.id
          ? { ...updater(m), updatedAt: new Date().toISOString() }
          : m,
      ),
    );
  };

  const handleCreateBlank = () => {
    const fresh = createBlankCustomModule('industrial', `新建模块 #${customModules.length + 1}`);
    onChangeCustomModules([fresh, ...customModules]);
    onSelectCustomModule(fresh.id);
    flash('已新建空白模块');
  };

  const handleDuplicate = () => {
    const dup = duplicateCustomModule(activeModule);
    onChangeCustomModules([dup, ...customModules]);
    onSelectCustomModule(dup.id);
    flash('已复制当前模块');
  };

  const handleDelete = () => {
    if (customModules.length <= 1) return;
    const next = customModules.filter((m) => m.id !== activeModule.id);
    onChangeCustomModules(next);
    onSelectCustomModule(next[0].id);
  };

  const handleLoadTemplate = (tpl: ProductionModuleTemplate) => {
    const created = createCustomModuleFromTemplate(tpl);
    onChangeCustomModules([created, ...customModules]);
    onSelectCustomModule(created.id);
    setTemplatesOpen(false);
    flash(`已导入模板「${tpl.name}」`);
  };

  const handlePushToColony = () => {
    const ranches: RanchEntry[] = activeModule.critters.map((c) => ({
      instanceId: `rm-${Date.now()}-${c.uid}`,
      critterId: c.critterId,
      dietId: c.dietId,
      count: c.count,
      tameHappy: c.tameHappy,
      aquaticGroomed: c.aquaticGroomed,
      plantMode: 'domestic',
      eggMode: c.eggMode,
      incubationBoost: c.incubationBoost,
      seaquineMilkMode: c.seaquineMilkMode,
      happinessBonus: c.happinessBonus,
      processingOptions: c.processingOptions,
    }));
    onImportModuleToColony(activeModule.buildings, analysis.requiredDlcs, {
      ranches,
      geysers: activeModule.geysers,
    });
    flash('已并入当前殖民地总账');
  };

  const handleAddBuilding = () => {
    const id = activeBuildings.some((b) => b.id === addBuildingId)
      ? addBuildingId
      : activeBuildings[0]?.id;
    const recipe = id ? activeBuildingMap[id] : undefined;
    if (!recipe) return;
    const entry: BuildingEntry = {
      instanceId: `mb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      buildingId: recipe.id,
      count: 1,
      uptimePercent: Math.round((recipe.defaultUptime || 1) * 100),
      supportEnabled: false,
      supportStacks: 1,
    };
    patchActiveModule((cur) => ({ ...cur, buildings: [...cur.buildings, entry] }));
  };

  const handleAddCritter = () => {
    const spec = CRITTER_MAP[addCritterId] || CRITTERS[0];
    if (!spec) return;
    const item: ModuleCritterItem = {
      uid: `mc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: spec.id,
      dietId: spec.diets[0]?.id || '',
      count: Math.max(1, Math.min(8, Math.floor(96 / (spec.tilesPerCritter || 12)))),
      tameHappy: true,
      aquaticGroomed: spec.isAquatic,
      eggMode: 'hatch_meat',
      seaquineMilkMode: spec.id === 'seaquine' ? 'sustain_milk' : undefined,
    };
    patchActiveModule((cur) => ({ ...cur, critters: [...cur.critters, item] }));
  };

  const handleAddPlant = () => {
    const spec = WIKI_PLANT_MAP[addPlantId] || WIKI_PLANTS[0];
    if (!spec) return;
    const item: ModulePlantItem = {
      uid: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: spec.id,
      count: 4,
      wild: false,
    };
    patchActiveModule((cur) => ({ ...cur, plants: [...cur.plants, item] }));
  };

  const handleAddGeyser = () => {
    let inst: GeyserInstance | null = null;
    if (addGeyserChoice.startsWith('user:')) {
      const uid = addGeyserChoice.slice(5);
      const found = analyzedGeysers.find((g) => g.instanceId === uid);
      if (found) inst = { ...found, instanceId: `mg-${Date.now()}-${uid}` };
    } else {
      const gid = addGeyserChoice.startsWith('wiki:')
        ? addGeyserChoice.slice(5)
        : addGeyserChoice;
      if (GEYSER_MAP[gid]) inst = createDefaultGeyserInstance(gid);
    }
    if (!inst) return;
    patchActiveModule((cur) => ({ ...cur, geysers: [...cur.geysers, inst!] }));
  };

  const filteredTemplates =
    templateFilter === 'all'
      ? activeTemplates
      : activeTemplates.filter((t) => t.domain === templateFilter);

  const unitCount = getCustomModuleUnitCount(activeModule);

  return (
    <div className="space-y-3 pb-16">
      {/* Module Switcher & Quick 2x2 Action Bar */}
      <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <ResponsiveSelect
            mode="mobile"
            title="选择或切换自定义模块"
            value={activeModule.id}
            options={moduleSelectOptions}
            onChange={onSelectCustomModule}
            className="flex-1 min-w-0"
          />
          <button
            type="button"
            onClick={handleDuplicate}
            aria-label="复制当前模块"
            className="w-10 h-10 shrink-0 rounded-lg border border-oni-border bg-oni-bg flex items-center justify-center text-oni-text-muted active:bg-oni-surface-hover"
          >
            <Copy className="w-4 h-4" />
          </button>
          {customModules.length > 1 && (
            <button
              type="button"
              onClick={handleDelete}
              aria-label="删除当前模块"
              className="w-10 h-10 shrink-0 rounded-lg border border-oni-border bg-oni-bg flex items-center justify-center text-oni-text-muted active:text-oni-heat"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCreateBlank}
            className="min-h-[40px] rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            新建空白模块
          </button>
          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong flex items-center justify-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5 text-oni-oxygen" />
            参考模板 ({activeTemplates.length})
          </button>
          <button
            type="button"
            onClick={() => setReverseOpen(true)}
            className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong flex items-center justify-center gap-1.5"
          >
            <GitBranch className="w-3.5 h-3.5 text-oni-bio" />
            一键逆向配平
          </button>
          <button
            type="button"
            onClick={handlePushToColony}
            className="min-h-[40px] rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            并入殖民地总账
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {pushedToast && (
        <div className="rounded-lg border border-oni-bio/40 bg-oni-bio/10 px-3 py-2 text-xs font-medium text-oni-bio flex items-center gap-1.5">
          <Check className="w-4 h-4 shrink-0" />
          <span>{pushedToast}</span>
        </div>
      )}

      {/* 2-Segment Tabs */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-oni-border bg-oni-surface">
        <button
          type="button"
          onClick={() => setSubTab('units')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'units'
              ? 'bg-oni-oxygen text-oni-on-accent'
              : 'text-oni-text-muted'
          }`}
        >
          组装单元 ({unitCount})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('balance')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'balance'
              ? 'bg-oni-oxygen text-oni-on-accent'
              : 'text-oni-text-muted'
          }`}
        >
          净收支与清单 ({analysis.netInputs.length} 缺口)
        </button>
      </div>

      {/* TAB 1: Assemble Units */}
      {subTab === 'units' && (
        <div className="space-y-3">
          {/* Module Title & Domain */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={activeModule.name}
                onChange={(e) => patchActiveModule((cur) => ({ ...cur, name: e.target.value }))}
                aria-label="模块名称"
                placeholder="输入模块名称..."
                className="col-span-8 h-10 rounded-lg border border-oni-border bg-oni-bg px-3 text-sm font-semibold text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
              />
              <div className="col-span-4">
                <ResponsiveSelect
                  mode="mobile"
                  title="模块分类"
                  value={activeModule.domain}
                  options={domainOptions}
                  onChange={(v) =>
                    patchActiveModule((cur) => ({ ...cur, domain: v as ModuleDomain }))
                  }
                  className="w-full"
                />
              </div>
            </div>
          </div>

          {/* 1. Buildings */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-oni-oxygen" />
                工业设备与相变
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {activeModule.buildings.length} 组
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={buildingOptions}
                value={addBuildingId}
                onChange={setAddBuildingId}
                title="选择设备、泵阀或相变工艺"
                searchPlaceholder="搜净水器、电解器、气泵、精炼器..."
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddBuilding}
                className="min-h-[44px] px-3.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                加设备
              </button>
            </div>

            {activeModule.buildings.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.buildings.map((entry) => {
                  const r = activeBuildingMap[entry.buildingId];
                  if (!r) return null;
                  const disp = getBuildingDisplay(r);
                  const detail = analysis.buildingDetails[entry.instanceId];
                  const groupInfo = getBuildingRecipeGroupInfo(r.id, enabledDlcs);
                  const sup = r.supportCategory ? SUPPORT_TOOLS[r.supportCategory] : null;
                  const isLogisticsAuto = Boolean(
                    r.logisticsSpec &&
                      ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
                        r.logisticsSpec.role,
                      ),
                  );
                  const isSupplyAutoCapable = !r.logisticsSpec && r.inputs.length > 0;
                  const canAutoDuty = isLogisticsAuto || isSupplyAutoCapable;
                  return (
                    <div key={entry.instanceId} className="py-3 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <EntityIcon
                          category="building"
                          entityId={r.machineGroup || r.id}
                          iconKey={r.iconKey}
                          name={disp.name}
                          accentColor={disp.dlcColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-oni-text-strong leading-snug">
                            {disp.name}
                          </div>
                          <div className="text-xs text-oni-text-subtle mt-0.5">
                            <span style={{ color: disp.dlcColor }}>{disp.dlcShort}</span> · {disp.purpose}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.filter((x) => x.instanceId !== entry.instanceId),
                            }))
                          }
                          aria-label={`移除${disp.name}`}
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {groupInfo && groupInfo.options.length > 1 && (
                        <ResponsiveSelect
                          mode="mobile"
                          title={`切换「${groupInfo.machineName}」配方`}
                          value={entry.buildingId}
                          options={groupInfo.options.map((opt) => ({
                            value: opt.buildingId,
                            label: opt.recipeLabel,
                          }))}
                          onChange={(nextId) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === entry.instanceId
                                  ? { ...x, buildingId: nextId }
                                  : x,
                              ),
                            }))
                          }
                          className="w-full"
                        />
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between gap-2 rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs">
                          <span className="text-oni-text-muted">数量</span>
                          <NumericInput
                            min={1}
                            max={200}
                            defaultValue={1}
                            value={entry.count}
                            onChange={(val) =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((x) =>
                                  x.instanceId === entry.instanceId ? { ...x, count: val } : x,
                                ),
                              }))
                            }
                            ariaLabel={`${disp.name}数量`}
                            className="w-16 text-right font-mono text-sm font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs">
                          <span className={entry.autoDutyFromFlow ? 'text-oni-oxygen font-medium' : 'text-oni-text-muted'}>
                            {entry.autoDutyFromFlow ? '自动%' : '运行%'}
                          </span>
                          <NumericInput
                            min={0}
                            max={100}
                            defaultValue={100}
                            value={
                              entry.autoDutyFromFlow && detail
                                ? Math.round(detail.effectiveDutyPct)
                                : entry.uptimePercent
                            }
                            onChange={(val) =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((x) =>
                                  x.instanceId === entry.instanceId
                                    ? { ...x, uptimePercent: val, autoDutyFromFlow: false }
                                    : x,
                                ),
                              }))
                            }
                            ariaLabel={`${disp.name}运行效率`}
                            className="w-16 text-right font-mono text-sm font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                          />
                        </label>
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                        {canAutoDuty && (
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((x) =>
                                  x.instanceId === entry.instanceId
                                    ? {
                                        ...x,
                                        autoDutyFromFlow: !x.autoDutyFromFlow,
                                        uptimePercent:
                                          x.autoDutyFromFlow && detail
                                            ? Math.round(detail.effectiveDutyPct)
                                            : x.uptimePercent,
                                      }
                                    : x,
                                ),
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg border font-medium ${
                              entry.autoDutyFromFlow
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            {entry.autoDutyFromFlow ? '自动效率 · 开' : '自动效率 · 关'}
                          </button>
                        )}
                        {detail?.overloaded && (() => {
                          const pct = Math.round(detail.flowSuggestedDutyPct || 0);
                          const recCount = Math.max(
                            Math.ceil(entry.count) + 1,
                            Math.ceil(entry.count * ((detail.flowSuggestedDutyPct || 100) / 100) - 1e-6),
                          );
                          const kindLabel = detail.autoDutyMode === 'supply' ? '产能不足' : '运力不足';
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((x) =>
                                    x.instanceId === entry.instanceId
                                      ? { ...x, count: recCount }
                                      : x,
                                  ),
                                }))
                              }
                              className="px-2 py-1 rounded-lg border border-oni-heat/40 bg-oni-heat/15 text-oni-heat font-mono text-[11px]"
                            >
                              ⚠ {kindLabel} {pct}% · 补至{recCount}台
                            </button>
                          );
                        })()}
                        {sup && (
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((x) =>
                                  x.instanceId === entry.instanceId
                                    ? { ...x, supportEnabled: !x.supportEnabled }
                                    : x,
                                ),
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg border font-medium ${
                              entry.supportEnabled
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            {sup.name} +{Math.round(sup.speedBonusPerUnit * 100)}%
                          </button>
                        )}
                        {detail && (
                          <span className="font-mono text-oni-text-muted tabular-nums ml-auto">
                            {detail.isGenerator ? '发电 ' : '耗电 '}
                            {Math.round(Math.abs(detail.avgPowerW))} W · {detail.effectiveHeatKdtu >= 0 ? '+' : ''}
                            {detail.effectiveHeatKdtu.toFixed(1)} kDTU/s
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Critters */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Bug className="w-4 h-4 text-oni-bio" />
                养殖小动物
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle tabular-nums">
                {analysis.critterSummary.totalCritters} 只 · {analysis.critterSummary.totalStables96} 间
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={critterOptions}
                value={addCritterId}
                onChange={setAddCritterId}
                title="选择养殖小动物"
                searchPlaceholder="搜哈奇、海马、毛鳞壁虎、帕库..."
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddCritter}
                className="min-h-[44px] px-3.5 rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                加动物
              </button>
            </div>

            {activeModule.critters.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.critters.map((c) => {
                  const spec = CRITTER_MAP[c.critterId];
                  if (!spec) return null;
                  const disp = getCritterDisplay(spec);
                  const metrics = analysis.critterSummary.perCritter[c.uid];
                  const advOpen = Boolean(expandedAdv[c.uid]);
                  const patchC = (patch: Partial<ModuleCritterItem>) =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      critters: cur.critters.map((x) => (x.uid === c.uid ? { ...x, ...patch } : x)),
                    }));

                  return (
                    <div key={c.uid} className="py-3 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <EntityIcon
                          category="critter"
                          entityId={c.critterId}
                          iconKey={spec.iconKey}
                          name={disp.name}
                          accentColor={disp.dlcColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-oni-text-strong">
                            {disp.name}
                          </div>
                          <div className="text-xs text-oni-text-subtle mt-0.5 tabular-nums">
                            {spec.tilesPerCritter} 格/只 · 共 {c.count * spec.tilesPerCritter} 格
                            {metrics && metrics.totalEggsPerCycle > 0
                              ? ` · ${metrics.totalEggsPerCycle.toFixed(2)} 蛋/周期`
                              : ''}
                          </div>
                        </div>
                        <NumericInput
                          min={1}
                          max={200}
                          defaultValue={1}
                          value={c.count}
                          onChange={(val) => patchC({ count: val })}
                          ariaLabel={`${disp.name}数量`}
                          className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              critters: cur.critters.filter((x) => x.uid !== c.uid),
                            }))
                          }
                          aria-label={`移除${disp.name}`}
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <ResponsiveSelect
                        mode="mobile"
                        title={`${disp.name} 食谱路线`}
                        value={c.dietId}
                        options={spec.diets.map((d) => ({ value: d.id, label: d.label }))}
                        onChange={(v) => patchC({ dietId: v })}
                        className="w-full"
                      />

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => patchC({ tameHappy: !c.tameHappy })}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                            c.tameHappy
                              ? 'border-oni-bio bg-oni-bio/12 text-oni-bio'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          {c.tameHappy ? '驯化快乐' : '野生/未梳理'}
                        </button>
                        {spec.isAquatic && (
                          <button
                            type="button"
                            onClick={() => patchC({ aquaticGroomed: !c.aquaticGroomed })}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                              c.aquaticGroomed
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            水生梳理
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAdv((prev) => ({ ...prev, [c.uid]: !prev[c.uid] }))
                          }
                          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs text-oni-text-muted"
                        >
                          {advOpen ? '收起高级' : '蛋/幸福设置'}
                          {advOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {advOpen && (
                        <div className="space-y-2 pt-2 border-t border-oni-border/60">
                          <ResponsiveSelect
                            mode="mobile"
                            title="幸福度加成"
                            value={String(c.happinessBonus ?? 0)}
                            options={HAPPINESS_BONUS_OPTIONS.map((o) => ({
                              value: String(o.bonus),
                              label: o.label,
                            }))}
                            onChange={(v) => patchC({ happinessBonus: Number(v) })}
                            className="w-full"
                          />
                          <ResponsiveSelect
                            mode="mobile"
                            title="多余蛋处理方式"
                            value={metrics?.eggMode || 'hatch_drown'}
                            options={(
                              [
                                'hatch_drown',
                                'hatch_starve',
                                'bin_heat_omelette',
                                'crack_grill_omelette',
                              ] as ResolvedEggOutputMode[]
                            ).map((m) => ({ value: m, label: getEggModeShortLabel(m) }))}
                            onChange={(v) => patchC({ eggMode: v as ResolvedEggOutputMode })}
                            className="w-full"
                          />
                          <ResponsiveSelect
                            mode="mobile"
                            title="孵化加速方式"
                            value={c.incubationBoost || 'natural'}
                            options={[
                              { value: 'natural', label: '自然地面孵化 (1×)' },
                              { value: 'cuddle_pip', label: '毛绒树鼠拥抱 (2×)' },
                              { value: 'incubator_lullaby', label: '通电孵化器摇篮曲 (5×)' },
                            ]}
                            onChange={(v) => patchC({ incubationBoost: v as IncubationBoostMode })}
                            className="w-full"
                          />
                          {spec.id === 'seaquine' && (
                            <ResponsiveSelect
                              mode="mobile"
                              title="海马抽卵浆策略"
                              value={c.seaquineMilkMode || 'sustain_milk'}
                              options={(['none', 'sustain_milk', 'full_milk'] as SeaquineMilkMode[]).map(
                                (m) => ({ value: m, label: getSeaquineMilkModeLabel(m) }),
                              )}
                              onChange={(v) => patchC({ seaquineMilkMode: v as SeaquineMilkMode })}
                              className="w-full"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Plants */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-oni-teal" />
                种植植物
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {activeModule.plants.reduce((s, p) => s + p.count, 0)} 株
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={plantOptions}
                value={addPlantId}
                onChange={setAddPlantId}
                title="选择种植植物"
                searchPlaceholder="搜冰霜小麦、巨钳蚌、乔木树..."
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddPlant}
                className="min-h-[44px] px-3.5 rounded-lg bg-oni-teal text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                加植物
              </button>
            </div>

            {activeModule.plants.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.plants.map((p) => {
                  const spec = WIKI_PLANT_MAP[p.plantId];
                  if (!spec) return null;
                  const disp = getPlantDisplay(spec);
                  const rates = computePlantEffectiveRates(spec, p);
                  const patchP = (patch: Partial<ModulePlantItem>) =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      plants: cur.plants.map((x) => (x.uid === p.uid ? { ...x, ...patch } : x)),
                    }));
                  return (
                    <div key={p.uid} className="py-3 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <EntityIcon
                          category="plant"
                          entityId={p.plantId}
                          iconKey={spec.iconKey}
                          name={disp.name}
                          accentColor={disp.dlcColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-oni-text-strong">{disp.name}</div>
                          <div className="text-xs text-oni-text-subtle mt-0.5">{disp.purpose}</div>
                        </div>
                        <NumericInput
                          min={1}
                          max={500}
                          defaultValue={1}
                          value={p.count}
                          onChange={(val) => patchP({ count: val })}
                          ariaLabel={`${disp.name}株数`}
                          className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              plants: cur.plants.filter((x) => x.uid !== p.uid),
                            }))
                          }
                          aria-label={`移除${disp.name}`}
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {!rates.wildOnly && (
                          <div className="inline-flex rounded-lg border border-oni-border bg-oni-bg p-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => patchP({ wild: false, flowerPot: false })}
                              className={`px-2.5 py-1 rounded-md font-medium ${
                                !rates.effectiveWild && !rates.effectiveFlowerPot
                                  ? 'bg-oni-bio/20 text-oni-bio'
                                  : 'text-oni-text-muted'
                              }`}
                            >
                              培育
                            </button>
                            {rates.canFlowerPot && (
                              <button
                                type="button"
                                onClick={() => patchP({ wild: false, flowerPot: true })}
                                className={`px-2.5 py-1 rounded-md font-medium ${
                                  rates.effectiveFlowerPot
                                    ? 'bg-oni-teal/20 text-oni-teal'
                                    : 'text-oni-text-muted'
                                }`}
                              >
                                花盆白嫖
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                patchP({ wild: true, flowerPot: false, farmerTouch: false })
                              }
                              className={`px-2.5 py-1 rounded-md font-medium ${
                                rates.effectiveWild
                                  ? 'bg-oni-oxygen/20 text-oni-oxygen'
                                  : 'text-oni-text-muted'
                              }`}
                            >
                              野生25%
                            </button>
                          </div>
                        )}

                        {!rates.effectiveWild && (
                          <button
                            type="button"
                            onClick={() => patchP({ farmerTouch: !rates.effectiveFarmerTouch })}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                              rates.effectiveFarmerTouch
                                ? 'border-oni-power bg-oni-power/12 text-oni-power'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            微肥+100%
                          </button>
                        )}
                      </div>

                      <ResponsiveSelect
                        mode="mobile"
                        title="小动物授粉加速"
                        value={rates.critterBoost}
                        options={PLANT_CRITTER_BOOST_OPTIONS.map((o) => ({
                          value: o.id,
                          label: o.shortLabel,
                        }))}
                        onChange={(v) => patchP({ critterBoost: v as PlantCritterBoost })}
                        className="w-full"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Geysers */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-oni-mod" />
                间歇泉 / 火山供源
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {activeModule.geysers.length} 组
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={geyserOptions}
                value={addGeyserChoice}
                onChange={setAddGeyserChoice}
                title="选择要接入模块的间歇泉或火山"
                searchPlaceholder="搜盐水泉、天然气、铁火山..."
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddGeyser}
                className="min-h-[44px] px-3.5 rounded-lg bg-oni-mod text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                接入泉源
              </button>
            </div>

            {activeModule.geysers.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.geysers.map((g) => {
                  const spec = GEYSER_MAP[g.geyserId];
                  const m = calculateGeyserMetrics(g);
                  if (!spec || !m) return null;
                  const disp = getGeyserDisplay(spec);
                  const patchG = (patch: Partial<GeyserInstance>) =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      geysers: cur.geysers.map((x) =>
                        x.instanceId === g.instanceId ? { ...x, ...patch } : x,
                      ),
                    }));
                  return (
                    <div key={g.instanceId} className="py-3 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <EntityIcon
                          category="geyser"
                          entityId={g.geyserId}
                          iconKey={spec.iconKey}
                          name={g.customLabel || disp.name}
                          accentColor={disp.dlcColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-oni-text-strong truncate">
                            {g.customLabel || disp.name}
                          </div>
                          <div className="text-xs font-mono text-oni-mod tabular-nums mt-0.5">
                            均产 {formatRate(m.overallKgPerCycle, spec.outputMaterialId, timeUnit)} · {Math.round(m.tunedTempC)}°C
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.filter((x) => x.instanceId !== g.instanceId),
                            }))
                          }
                          aria-label="移除间歇泉"
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-oni-text-muted">地质调谐仪：</span>
                        <div className="inline-flex items-center gap-1">
                          {[0, 1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => patchG({ geotunerCount: n })}
                              className={`w-8 h-8 rounded-lg border font-mono text-xs font-semibold ${
                                (g.geotunerCount || 0) === n
                                  ? 'border-oni-mod bg-oni-mod text-oni-on-accent'
                                  : 'border-oni-border bg-oni-bg text-oni-text-muted'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>

                      {spec.twoStageDrill && (
                        <ResponsiveSelect
                          mode="mobile"
                          title="两段裂缝运行模式"
                          value={g.fissureStageMode || 'dual_cycle'}
                          options={[
                            { value: 'dual_cycle', label: '完整双段循环（产气 + 钻硫）' },
                            { value: 'gas_only', label: '仅第一阶段喷气' },
                            { value: 'drill_sulfur_only', label: '仅第二阶段钻硫' },
                          ]}
                          onChange={(v) => patchG({ fissureStageMode: v as FissureStageMode })}
                          className="w-full"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Net Balance & Construction BOM */}
      {subTab === 'balance' && (
        <div className="space-y-3">
          {/* 2x2 Power / Heat KPI Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
              <div className="flex items-center gap-1 text-xs text-oni-text-subtle">
                <Zap className="w-3.5 h-3.5 text-oni-power" />
                平均净电力
              </div>
              <div
                className={`text-lg font-mono font-bold tabular-nums mt-1 ${
                  analysis.netPowerW >= 0 ? 'text-oni-bio' : 'text-oni-power'
                }`}
              >
                {analysis.netPowerW >= 0 ? '+' : ''}
                {Math.round(analysis.netPowerW)} W
              </div>
              <div className="text-[11px] font-mono text-oni-text-subtle tabular-nums mt-0.5">
                峰值耗电 {Math.round(analysis.powerConsumedPeakW)} W
              </div>
            </div>

            <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
              <div className="flex items-center gap-1 text-xs text-oni-text-subtle">
                <Flame className="w-3.5 h-3.5 text-oni-heat" />
                净热量负荷
              </div>
              <div
                className={`text-lg font-mono font-bold tabular-nums mt-1 ${
                  analysis.netHeatKdtu > 0 ? 'text-oni-heat' : 'text-oni-oxygen'
                }`}
              >
                {analysis.netHeatKdtu >= 0 ? '+' : ''}
                {analysis.netHeatKdtu.toFixed(1)} kDTU/s
              </div>
              <div className="text-[11px] text-oni-text-subtle mt-0.5 truncate">
                线缆建议：{analysis.wireTier.label}
              </div>
            </div>
          </div>

          {/* Logistics Recommendation */}
          {analysis.logistics.hasMissingOrUnderpowered && (
            <div className="rounded-xl border border-oni-power/40 bg-oni-power/10 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-oni-power flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5" />
                  缺少配套泵阀/传输设备
                </div>
                <div className="text-xs text-oni-text-body mt-0.5">
                  预计额外耗电约 {Math.round(analysis.logistics.missingExtraAvgW)} W
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const missing = buildMissingLogisticsEntries(analysis);
                  if (missing.length > 0) {
                    patchActiveModule((cur) => ({
                      ...cur,
                      buildings: [...cur.buildings, ...missing],
                    }));
                    flash(`已自动补齐 ${missing.length} 组传输设备`);
                  }
                }}
                className="px-3 py-2 rounded-lg bg-oni-power text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0"
              >
                一键补齐
              </button>
            </div>
          )}

          {/* Net Inputs */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-heat">净输入消耗（需外部供应）</h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {analysis.netInputs.length} 项
              </span>
            </div>
            {analysis.netInputs.length === 0 ? (
              <div className="text-xs text-oni-text-subtle py-2">无净外部消耗</div>
            ) : (
              <div className="divide-y divide-oni-border/60">
                {analysis.netInputs.map((row) => (
                  <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                        name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        size={28}
                      />
                      <span className="text-sm font-medium text-oni-text-strong truncate">
                        {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      </span>
                    </div>
                    <span className="text-sm font-mono font-bold text-oni-heat tabular-nums shrink-0">
                      -{formatRate(Math.abs(row.net), row.materialId, timeUnit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Net Outputs */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-bio">净产出盈余</h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {analysis.netOutputs.length} 项
              </span>
            </div>
            {analysis.netOutputs.length === 0 ? (
              <div className="text-xs text-oni-text-subtle py-2">暂无净产出</div>
            ) : (
              <div className="divide-y divide-oni-border/60">
                {analysis.netOutputs.map((row) => (
                  <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                        name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        size={28}
                      />
                      <span className="text-sm font-medium text-oni-text-strong truncate">
                        {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      </span>
                    </div>
                    <span className="text-sm font-mono font-bold text-oni-bio tabular-nums shrink-0">
                      +{formatRate(row.net, row.materialId, timeUnit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Construction BOM */}
          {analysis.bom.length > 0 && (
            <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Package className="w-4 h-4 text-oni-oxygen" />
                建造材料清单 (BOM)
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {analysis.bom.map((item) => (
                  <div
                    key={item.materialId}
                    className="rounded-lg border border-oni-border bg-oni-bg p-2.5 flex items-center gap-2"
                  >
                    <EntityIcon
                      category="material"
                      entityId={item.materialId}
                      iconKey={MATERIAL_MAP[item.materialId]?.iconKey}
                      name={MATERIAL_MAP[item.materialId]?.name || item.materialId}
                      size={28}
                    />
                    <div className="min-w-0">
                      <div className="text-xs text-oni-text-muted truncate">
                        {MATERIAL_MAP[item.materialId]?.name || item.materialId}
                      </div>
                      <div className="text-sm font-mono font-bold text-oni-text-strong tabular-nums">
                        {formatMassShort(item.amountKg)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Persistent Compact Balance Bar on Tab 1 */}
      {subTab === 'units' && (
        <button
          type="button"
          onClick={() => setSubTab('balance')}
          className="sticky bottom-2 w-full rounded-xl border border-oni-border-strong bg-oni-surface/95 backdrop-blur-xs shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-3 font-mono font-semibold tabular-nums min-w-0">
            <span className={analysis.netPowerW >= 0 ? 'text-oni-bio' : 'text-oni-power'}>
              电 {analysis.netPowerW >= 0 ? '+' : ''}
              {Math.round(analysis.netPowerW)}W
            </span>
            <span className={analysis.netHeatKdtu > 0 ? 'text-oni-heat' : 'text-oni-oxygen'}>
              热 {analysis.netHeatKdtu >= 0 ? '+' : ''}
              {analysis.netHeatKdtu.toFixed(1)}k
            </span>
            <span className="text-oni-text-muted">缺 {analysis.netInputs.length}</span>
          </div>
          <span className="text-oni-oxygen font-semibold shrink-0 flex items-center gap-0.5">
            看收支
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Templates Bottom Sheet */}
      {templatesOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] flex items-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setTemplatesOpen(false)}
          >
            <div
              className="w-full h-[80dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-oni-border space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-oni-text-strong">
                    经典模块参考模板库 ({filteredTemplates.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTemplatesOpen(false)}
                    aria-label="关闭模板库"
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-muted"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(['all', 'industrial', 'ranching', 'farming', 'hybrid'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTemplateFilter(k)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border ${
                        templateFilter === k
                          ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                          : 'border-oni-border bg-oni-bg text-oni-text-muted'
                      }`}
                    >
                      {k === 'all' ? '全部' : DOMAIN_META_MAP[k].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-oni-text-strong">{tpl.name}</div>
                        <div className="text-xs text-oni-text-muted mt-0.5">{tpl.subtitle}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadTemplate(tpl)}
                        className="px-3 py-1.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold shrink-0"
                      >
                        导入
                      </button>
                    </div>
                    <p className="text-xs text-oni-text-subtle leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Reverse Balancer Bottom Sheet */}
      {reverseOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] flex items-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setReverseOpen(false)}
          >
            <div
              className="w-full h-[85dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-4 py-3 border-b border-oni-border flex items-center justify-between">
                <h3 className="text-base font-bold text-oni-text-strong">一键逆向产线配平</h3>
                <button
                  type="button"
                  onClick={() => setReverseOpen(false)}
                  aria-label="关闭逆向配平"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3">
                <ReverseBalancerPanel
                  enabledDlcs={enabledDlcs}
                  timeUnit={timeUnit}
                  onApplyToModule={(mode, payload) => {
                    patchActiveModule((cur) => ({
                      ...cur,
                      notes: payload.summaryNote,
                      buildings:
                        mode === 'replace'
                          ? payload.buildings
                          : [...cur.buildings, ...payload.buildings],
                      critters:
                        mode === 'replace'
                          ? payload.critters
                          : [...cur.critters, ...payload.critters],
                      plants:
                        mode === 'replace' ? payload.plants : [...cur.plants, ...payload.plants],
                    }));
                    setReverseOpen(false);
                    flash(mode === 'replace' ? '已替换当前模块单元' : '已追加到当前模块');
                  }}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
