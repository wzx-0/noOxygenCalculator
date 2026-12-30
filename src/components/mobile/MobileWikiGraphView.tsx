import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ALL_GEYSER_MAP,
  ALL_MATERIAL_MAP,
  getActiveBuildingMap,
  getBuildingRecipeGroupInfo,
} from '../../data/activeCatalog';
import { CRITTER_MAP } from '../../data/critters';
import { getCritterEnvSpec, getPlantEnvSpec } from '../../data/envSpecs';
import { createDefaultGeyserInstance } from '../../data/geysers';
import { getPlantMutationSpec } from '../../data/plants';
import { WIKI_PLANT_MAP, WIKI_SUBGRAPH_PRESETS } from '../../data/wikiGraph';
import type {
  BuildingEntry,
  DlcId,
  GeyserInstance,
  ModuleCritterItem,
  ModulePlantItem,
  StochasticYieldMode,
  TimeUnit,
  UserCustomModule,
  WikiGraphDataset,
  WikiGraphEdge,
  WikiGraphNode,
  WikiNodeType,
} from '../../types/oni';
import {
  formatFoodDualHint,
  formatRate,
  getSupportMultiplier,
  isStochasticBuilding,
} from '../../utils/calculations';
import { SapTreeFoodSummaryCard } from '../SapTreeFoodSummaryCard';
import { getDlcMeta, splitEntityNameAndParen } from '../../utils/entityDisplay';
import { resolveWikiNodeIconMeta } from '../../utils/entityIcons';
import {
  buildWikiNodePickerOptions,
} from '../../utils/entityPickerOptions';
import {
  appendBuildingRecipeSlot,
  getBuildingSlots,
  hasMultipleRecipeSlots,
  pickSmartNextRecipeId,
} from '../../utils/recipeGrouping';
import { useDisplayPrefs } from '../../utils/uiPrefs';
import {
  computeCustomModuleAnalysis,
  formatFlowOutputTemp,
  getCustomModuleUnitCount,
} from '../../utils/workbenchCalc';
import { BuildingFuelSelector } from '../BuildingFuelSelector';
import { BuildingMultiRecipePanel } from '../BuildingMultiRecipePanel';
import { BuildingRecipeSelector } from '../BuildingRecipeSelector';
import { BuildingStagesToggle } from '../BuildingStagesToggle';
import { BuildingStochasticTable } from '../BuildingStochasticTable';
import { EntityIcon } from '../EntityIcon';
import { EntityPicker } from '../EntityPicker';
import { EnvSpecLine } from '../EnvSpecLine';
import { PlantMutationSelector } from '../PlantMutationSelector';
import { NumericInput } from '../NumericInput';
import { ResponsiveSelect, type ResponsiveSelectOption } from '../ResponsiveSelect';
import { ReverseBalancerPanel } from '../ReverseBalancerPanel';
import { StochasticYieldModeSwitch } from '../StochasticYieldModeSwitch';

interface MobileWikiGraphViewProps {
  dataset: WikiGraphDataset;
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  stochasticYieldMode?: StochasticYieldMode;
  onChangeStochasticYieldMode?: (mode: StochasticYieldMode) => void;
  analyzedGeysers: GeyserInstance[];
  customModules: UserCustomModule[];
  activeCustomModuleId: string;
  onChangeCustomModules: (next: UserCustomModule[]) => void;
  onSelectCustomModule: (id: string) => void;
  onOpenPlannerForModule: (id: string) => void;
  externalSeed?: { nodeId: string; count: number; nonce: number } | null;
}

const NODE_TYPE_META: Record<WikiNodeType, { label: string; color: string }> = {
  material: { label: '物质', color: 'var(--oni-oxygen)' },
  building: { label: '建筑', color: 'var(--oni-power)' },
  critter: { label: '动物', color: 'var(--oni-bio)' },
  plant: { label: '植物', color: 'var(--oni-teal)' },
  geyser: { label: '间歇泉', color: 'var(--oni-mod)' },
};

const HOT_QUICK_NODES = [
  'mat:oxygen',
  'mat:water',
  'mat:polluted_water',
  'mat:steel',
  'mat:plastic',
  'mat:natural_gas',
  'mat:petroleum',
  'mat:coal',
  'mat:thermium',
  'mat:caviar',
];

const RELATION_LABEL: Record<WikiGraphEdge['relation'], string> = {
  produces: '产出',
  consumes: '消耗',
  grazes: '活体啃食',
  phase_change: '相变',
  mutates: '变异',
};

export const MobileWikiGraphView: React.FC<MobileWikiGraphViewProps> = ({
  dataset,
  enabledDlcs,
  timeUnit,
  stochasticYieldMode = 'expected',
  onChangeStochasticYieldMode,
  analyzedGeysers,
  customModules,
  activeCustomModuleId,
  onChangeCustomModules,
  onSelectCustomModule,
  onOpenPlannerForModule,
  externalSeed,
}) => {
  const { showEnvSpecs, showMachineDetails } = useDisplayPrefs();
  const [subTab, setSubTab] = useState<'cards' | 'draft' | 'reverse'>('cards');
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    externalSeed?.nodeId || 'mat:oxygen',
  );
  const [trail, setTrail] = useState<string[]>([]);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  useEffect(() => {
    if (externalSeed?.nodeId) {
      setSelectedNodeId(externalSeed.nodeId);
      setSubTab('cards');
    }
  }, [externalSeed?.nonce, externalSeed?.nodeId]);

  // Fullscreen SVG pan/zoom state (rAF direct DOM transform during active drag)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const viewportGroupRef = useRef<SVGGElement | null>(null);
  const livePanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const panRafRef = useRef<number | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number; px: number; py: number }>({
    active: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
  });

  useEffect(() => {
    livePanRef.current = { x: pan.x, y: pan.y };
  }, [pan.x, pan.y]);

  useEffect(() => {
    return () => {
      if (panRafRef.current !== null) {
        window.cancelAnimationFrame(panRafRef.current);
      }
    };
  }, []);

  const activeBuildingMap = useMemo(() => getActiveBuildingMap(enabledDlcs), [enabledDlcs]);

  const dlcNodes = useMemo(
    () => dataset.nodes.filter((n) => enabledDlcs.includes(n.dlc)),
    [dataset.nodes, enabledDlcs],
  );
  const nodeMap = useMemo(() => new Map(dlcNodes.map((n) => [n.id, n])), [dlcNodes]);

  const pickerOptions = useMemo(
    () => buildWikiNodePickerOptions(dlcNodes, activeBuildingMap),
    [dlcNodes, activeBuildingMap],
  );

  const focusedNode = useMemo(
    () => nodeMap.get(selectedNodeId) || nodeMap.get('mat:oxygen') || dlcNodes[0] || null,
    [nodeMap, selectedNodeId, dlcNodes],
  );

  const incomingEdges = useMemo(() => {
    if (!focusedNode) return [];
    return dataset.edges
      .filter((e) => e.target === focusedNode.id && nodeMap.has(e.source))
      .sort((a, b) => b.ratePerCycle - a.ratePerCycle);
  }, [dataset.edges, focusedNode, nodeMap]);

  const outgoingEdges = useMemo(() => {
    if (!focusedNode) return [];
    return dataset.edges
      .filter((e) => e.source === focusedNode.id && nodeMap.has(e.target))
      .sort((a, b) => b.ratePerCycle - a.ratePerCycle);
  }, [dataset.edges, focusedNode, nodeMap]);

  const activeModule = useMemo(
    () => customModules.find((m) => m.id === activeCustomModuleId) || customModules[0] || null,
    [customModules, activeCustomModuleId],
  );

  const moduleAnalysis = useMemo(
    () =>
      activeModule
        ? computeCustomModuleAnalysis(activeModule, 1.0, enabledDlcs, stochasticYieldMode)
        : null,
    [activeModule, enabledDlcs, stochasticYieldMode],
  );

  const moduleSuppliedMaterialIds = useMemo(() => {
    const s = new Set<string>();
    if (!moduleAnalysis || !activeModule) return s;
    for (const row of moduleAnalysis.allRows) {
      if (row.produced > 0.001) s.add(row.materialId);
    }
    for (const pf of activeModule.presetFlows || []) {
      if (pf.direction === 'input' && pf.amountPerCycle > 0) s.add(pf.materialId);
    }
    return s;
  }, [moduleAnalysis, activeModule]);

  const availablePresets = useMemo(
    () =>
      WIKI_SUBGRAPH_PRESETS.filter((p) =>
        p.dlcRequired.every((d) => enabledDlcs.includes(d)),
      ),
    [enabledDlcs],
  );

  const presetOptions = useMemo<ResponsiveSelectOption[]>(
    () => [
      { value: '', label: '按主题速览（选择经典工业链路）' },
      ...availablePresets.map((p) => ({
        value: p.id,
        label: p.name,
        description: p.subtitle,
      })),
    ],
    [availablePresets],
  );

  const moduleSelectOptions = useMemo<ResponsiveSelectOption[]>(
    () =>
      customModules.map((m) => ({
        value: m.id,
        label: m.name,
        description: `${getCustomModuleUnitCount(m)} 个单元`,
      })),
    [customModules],
  );

  const focusNode = (nextId: string, pushTrail = true) => {
    if (!nodeMap.has(nextId)) return;
    if (pushTrail && focusedNode && focusedNode.id !== nextId) {
      setTrail((prev) => {
        const cleaned = prev.filter((id) => id !== focusedNode.id);
        return [...cleaned.slice(-4), focusedNode.id];
      });
    }
    setSelectedNodeId(nextId);
    setPan({ x: 0, y: 0 });
    setZoom(1);
  };

  const flashAdded = (text: string) => {
    setAddedToast(text);
    window.setTimeout(() => {
      setAddedToast((cur) => (cur === text ? null : cur));
    }, 2200);
  };

  const patchActiveModule = (updater: (cur: UserCustomModule) => UserCustomModule) => {
    if (!activeModule) return;
    onChangeCustomModules(
      customModules.map((m) =>
        m.id === activeModule.id
          ? { ...updater(m), updatedAt: new Date().toISOString() }
          : m,
      ),
    );
  };

  const handleAddNodeToModule = (node: WikiGraphNode) => {
    if (!activeModule || node.type === 'material') return;
    const rawId = node.id.includes(':') ? node.id.slice(node.id.indexOf(':') + 1) : node.id;
    const ts = Date.now();

    if (node.type === 'building') {
      const recipe = activeBuildingMap[rawId];
      if (!recipe) return;
      patchActiveModule((cur) => {
        const existing = cur.buildings.find((b) => b.buildingId === rawId);
        if (existing) {
          return {
            ...cur,
            buildings: cur.buildings.map((b) =>
              b.instanceId === existing.instanceId ? { ...b, count: b.count + 1 } : b,
            ),
          };
        }
        const entry: BuildingEntry = {
          instanceId: `mb-${ts}-${rawId}`,
          buildingId: rawId,
          count: 1,
          uptimePercent: Math.round((recipe.defaultUptime || 1) * 100),
          supportEnabled: false,
          supportStacks: 1,
        };
        return { ...cur, buildings: [...cur.buildings, entry] };
      });
      flashAdded(`已将「${splitEntityNameAndParen(node.label, node.enLabel).cleanName}」加入 ${activeModule.name}`);
      return;
    }

    if (node.type === 'critter') {
      const spec = CRITTER_MAP[rawId];
      if (!spec) return;
      patchActiveModule((cur) => {
        const existing = cur.critters.find((c) => c.critterId === rawId);
        if (existing) {
          return {
            ...cur,
            critters: cur.critters.map((c) =>
              c.uid === existing.uid ? { ...c, count: c.count + 1 } : c,
            ),
          };
        }
        const item: ModuleCritterItem = {
          uid: `mc-${ts}-${rawId}`,
          critterId: rawId,
          dietId: spec.diets[0]?.id || '',
          count: Math.max(1, Math.min(8, Math.floor(96 / (spec.tilesPerCritter || 12)))),
          tameHappy: true,
          aquaticGroomed: spec.isAquatic,
          eggMode: 'hatch_meat',
          seaquineMilkMode: rawId === 'seaquine' ? 'sustain_milk' : undefined,
        };
        return { ...cur, critters: [...cur.critters, item] };
      });
      flashAdded(`已将「${splitEntityNameAndParen(node.label, node.enLabel).cleanName}」加入 ${activeModule.name}`);
      return;
    }

    if (node.type === 'plant') {
      if (!WIKI_PLANT_MAP[rawId]) return;
      patchActiveModule((cur) => {
        const existing = cur.plants.find((p) => p.plantId === rawId);
        if (existing) {
          return {
            ...cur,
            plants: cur.plants.map((p) =>
              p.uid === existing.uid ? { ...p, count: p.count + 1 } : p,
            ),
          };
        }
        const item: ModulePlantItem = {
          uid: `mp-${ts}-${rawId}`,
          plantId: rawId,
          count: 4,
          wild: false,
        };
        return { ...cur, plants: [...cur.plants, item] };
      });
      flashAdded(`已将「${splitEntityNameAndParen(node.label, node.enLabel).cleanName}」加入 ${activeModule.name}`);
      return;
    }

    if (node.type === 'geyser') {
      const analyzedMatch = analyzedGeysers.find((g) => g.geyserId === rawId);
      const spec = ALL_GEYSER_MAP[rawId];
      if (!spec && !analyzedMatch) return;
      const geyserInst: GeyserInstance = analyzedMatch
        ? { ...analyzedMatch, instanceId: `mg-${ts}-${rawId}` }
        : createDefaultGeyserInstance(rawId);
      patchActiveModule((cur) => ({
        ...cur,
        geysers: [...cur.geysers, geyserInst],
      }));
      flashAdded(`已将「${splitEntityNameAndParen(node.label, node.enLabel).cleanName}」接入 ${activeModule.name}`);
    }
  };

  const handleApplyReverse = (
    mode: 'replace' | 'append',
    payload: {
      buildings: BuildingEntry[];
      critters: ModuleCritterItem[];
      plants: ModulePlantItem[];
      summaryNote: string;
    },
  ) => {
    if (!activeModule) return;
    patchActiveModule((cur) => ({
      ...cur,
      notes: payload.summaryNote,
      buildings: mode === 'replace' ? payload.buildings : [...cur.buildings, ...payload.buildings],
      critters: mode === 'replace' ? payload.critters : [...cur.critters, ...payload.critters],
      plants: mode === 'replace' ? payload.plants : [...cur.plants, ...payload.plants],
    }));
    flashAdded(mode === 'replace' ? '已替换写入模块草稿' : '已追加到模块草稿');
    setSubTab('draft');
  };

  // Layout for on-demand Fullscreen SVG Graph (focused node center, up to 8 upstream left, up to 8 downstream right)
  const canvasLayout = useMemo(() => {
    if (!focusedNode) return null;
    const upNodes = incomingEdges
      .slice(0, 8)
      .map((e) => ({ edge: e, node: nodeMap.get(e.source)! }))
      .filter((x) => Boolean(x.node));
    const downNodes = outgoingEdges
      .slice(0, 8)
      .map((e) => ({ edge: e, node: nodeMap.get(e.target)! }))
      .filter((x) => Boolean(x.node));

    const maxSide = Math.max(upNodes.length, downNodes.length, 1);
    const rowGap = 72;
    const height = Math.max(360, maxSide * rowGap + 100);
    const width = 760;
    const centerX = width / 2;
    const centerY = height / 2;

    const placeColumn = <T,>(items: T[], x: number) => {
      const totalH = (items.length - 1) * rowGap;
      const startY = centerY - totalH / 2;
      return items.map((item, idx) => ({ item, x, y: startY + idx * rowGap }));
    };

    return {
      width,
      height,
      centerX,
      centerY,
      upPlaced: placeColumn(upNodes, 118),
      downPlaced: placeColumn(downNodes, width - 118),
    };
  }, [focusedNode, incomingEdges, outgoingEdges, nodeMap]);

  const focusedIcon = focusedNode
    ? resolveWikiNodeIconMeta(focusedNode, activeBuildingMap)
    : null;
  const focusedClean = focusedNode
    ? splitEntityNameAndParen(focusedNode.label, focusedNode.enLabel)
    : null;
  const focusedDlc = focusedNode ? getDlcMeta(focusedNode.dlc) : null;

  const moduleUnitCount = activeModule ? getCustomModuleUnitCount(activeModule) : 0;

  return (
    <div className="space-y-3 pb-4">
      {/* 3-Segment Primary Mode Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-oni-border bg-oni-surface">
        {[
          { id: 'cards' as const, label: '链路卡片' },
          { id: 'draft' as const, label: `模块草稿 (${moduleUnitCount})` },
          { id: 'reverse' as const, label: '一键反推' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors px-2 truncate ${
              subTab === t.id
                ? 'bg-oni-oxygen text-oni-on-accent shadow-xs'
                : 'text-oni-text-muted active:bg-oni-surface-hover'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {addedToast && (
        <div className="rounded-lg border border-oni-bio/40 bg-oni-bio/10 px-3 py-2 text-xs font-medium text-oni-bio flex items-center justify-between gap-2">
          <span className="truncate">{addedToast}</span>
          <button
            type="button"
            onClick={() => setSubTab('draft')}
            className="shrink-0 underline font-semibold"
          >
            查看草稿
          </button>
        </div>
      )}

      {/* TAB 1: Card-first Material / Entity Flow Explorer */}
      {subTab === 'cards' && (
        <div className="space-y-3">
          {/* Search & Topic Quick Select */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
            <EntityPicker
              mode="mobile"
              options={pickerOptions}
              value={focusedNode?.id || ''}
              onChange={(id) => focusNode(id, true)}
              title="搜索任意物质、建筑、动植物或间歇泉"
              placeholder="点此搜索物质或实体..."
              searchPlaceholder="搜氧气、精钢、电解器、哈奇、盐水泉..."
              className="w-full"
            />

            {/* Hot Quick-Jump Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
              {HOT_QUICK_NODES.filter((id) => nodeMap.has(id)).map((id) => {
                const n = nodeMap.get(id)!;
                const active = focusedNode?.id === id;
                const iconMeta = resolveWikiNodeIconMeta(n, activeBuildingMap);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => focusNode(id, true)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-body'
                    }`}
                  >
                    <EntityIcon
                      category={iconMeta.category}
                      entityId={iconMeta.entityId}
                      iconKey={iconMeta.iconKey}
                      name={n.label}
                      size={20}
                    />
                    <span>{splitEntityNameAndParen(n.label, n.enLabel).cleanName}</span>
                  </button>
                );
              })}
            </div>

            <ResponsiveSelect
              mode="mobile"
              title="按经典主题快速定位"
              value=""
              options={presetOptions}
              onChange={(presetId) => {
                const p = availablePresets.find((x) => x.id === presetId);
                if (p) focusNode(p.focusNodeId, true);
              }}
              className="w-full"
            />
          </div>

          {/* Breadcrumb Trail */}
          {trail.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto px-1 text-xs text-oni-text-subtle">
              <span className="shrink-0">路径：</span>
              {trail.map((id, idx) => {
                const n = nodeMap.get(id);
                if (!n) return null;
                return (
                  <React.Fragment key={`${id}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setTrail((prev) => prev.slice(0, idx));
                        focusNode(id, false);
                      }}
                      className="shrink-0 text-oni-oxygen font-medium hover:underline"
                    >
                      {splitEntityNameAndParen(n.label, n.enLabel).cleanName}
                    </button>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  </React.Fragment>
                );
              })}
              {focusedClean && (
                <span className="shrink-0 font-semibold text-oni-text-strong">
                  {focusedClean.cleanName}
                </span>
              )}
            </div>
          )}

          {/* Focused Entity Hero Card */}
          {focusedNode && focusedIcon && focusedClean && focusedDlc && (
            <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3">
              <div className="flex items-start gap-3">
                <EntityIcon
                  category={focusedIcon.category}
                  entityId={focusedIcon.entityId}
                  iconKey={focusedIcon.iconKey}
                  name={focusedNode.label}
                  accentColor={NODE_TYPE_META[focusedNode.type].color}
                  size={48}
                  className="shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-base font-bold text-oni-text-strong leading-snug">
                      {focusedClean.cleanName}
                    </h2>
                    <span
                      className="text-xs font-medium"
                      style={{ color: NODE_TYPE_META[focusedNode.type].color }}
                    >
                      · {NODE_TYPE_META[focusedNode.type].label}
                    </span>
                    <span className="text-xs" style={{ color: focusedDlc.color }}>
                      · {focusedDlc.short}
                    </span>
                  </div>

                  {(focusedNode.powerW !== undefined || focusedNode.heatKdtu !== undefined) && (
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-oni-text-muted">
                      {focusedNode.powerW !== undefined && (
                        <span className={focusedNode.powerW < 0 ? 'text-oni-bio' : 'text-oni-power'}>
                          {focusedNode.powerW < 0
                            ? `发电 +${Math.abs(focusedNode.powerW)} W`
                            : `耗电 ${focusedNode.powerW} W`}
                        </span>
                      )}
                      {focusedNode.heatKdtu !== undefined && (
                        <span className={focusedNode.heatKdtu < 0 ? 'text-oni-oxygen' : 'text-oni-heat'}>
                          {focusedNode.heatKdtu >= 0 ? '+' : ''}
                          {focusedNode.heatKdtu} kDTU/s
                        </span>
                      )}
                    </div>
                  )}

                  {(focusedClean.parenPurpose || (showEnvSpecs && focusedNode.wikiNote)) && (
                    <p className="text-xs text-oni-text-muted leading-relaxed">
                      {focusedClean.parenPurpose || focusedNode.wikiNote}
                    </p>
                  )}

                  {showEnvSpecs && focusedNode.type === 'material' && (() => {
                    const matId = focusedNode.id.replace(/^mat:/, '');
                    const mat = ALL_MATERIAL_MAP[matId];
                    if (!mat) return null;
                    return (
                      <div className="text-xs font-mono text-oni-text-subtle tabular-nums pt-0.5">
                        凝点 {mat.freezeTemp !== null ? `${mat.freezeTemp}°C` : '—'} · 沸点{' '}
                        {mat.boilTemp !== null ? `${mat.boilTemp}°C` : '—'} · SHC {mat.shc} · TC {mat.tc}
                      </div>
                    );
                  })()}

                  {showEnvSpecs && focusedNode.type === 'critter' && (() => {
                    const env = getCritterEnvSpec(focusedNode.id.replace(/^crt:/, ''));
                    return env ? <EnvSpecLine spec={env} compact /> : null;
                  })()}

                  {showEnvSpecs && focusedNode.type === 'plant' && (() => {
                    const env = getPlantEnvSpec(focusedNode.id.replace(/^plt:/, ''));
                    return env ? <EnvSpecLine spec={env} compact /> : null;
                  })()}
                </div>
              </div>

              {/* 3-Tier Mobile Action Buttons */}
              <div className="space-y-2">
                {focusedNode.type !== 'material' ? (
                  <button
                    type="button"
                    onClick={() => handleAddNodeToModule(focusedNode)}
                    className="w-full min-h-[44px] rounded-xl bg-oni-bio text-oni-on-accent font-semibold text-sm flex items-center justify-center gap-1.5 active:opacity-90"
                  >
                    <Plus className="w-4 h-4" />
                    加入当前模块草稿
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSubTab('reverse')}
                    className="w-full min-h-[44px] rounded-xl bg-oni-oxygen text-oni-on-accent font-semibold text-sm flex items-center justify-center gap-1.5 active:opacity-90"
                  >
                    <GitBranch className="w-4 h-4" />
                    一键反推「{focusedClean.cleanName}」完整产线
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPan({ x: 0, y: 0 });
                      setZoom(1);
                      setFullscreenOpen(true);
                    }}
                    className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong flex items-center justify-center gap-1.5 active:bg-oni-surface-hover"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-oni-oxygen" />
                    全屏看关系图
                  </button>
                  {focusedNode.wikiUrl ? (
                    <a
                      href={focusedNode.wikiUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-body flex items-center justify-center gap-1.5 active:bg-oni-surface-hover"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-oni-text-subtle" />
                      Wiki 词条
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSubTab('reverse')}
                      className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-body flex items-center justify-center gap-1.5 active:bg-oni-surface-hover"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-oni-bio" />
                      正逆反推
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Upstream Cards */}
          <section className="rounded-xl border border-oni-border bg-oni-surface overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-oni-border bg-oni-surface-alt flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-oni-text-strong">
                <ArrowDownLeft className="w-4 h-4 text-oni-oxygen" />
                <span>
                  {focusedNode?.type === 'material' ? '产出它的来源（上游）' : '消耗的原料输入（上游）'}
                </span>
              </div>
              <span className="text-xs font-mono text-oni-text-subtle tabular-nums">
                {incomingEdges.length} 项
              </span>
            </div>

            {incomingEdges.length === 0 ? (
              <div className="p-4 text-center text-xs text-oni-text-subtle">
                当前 DLC 范围内暂无上游记录
              </div>
            ) : (
              <div className="divide-y divide-oni-border/70">
                {incomingEdges.map((edge) => {
                  const src = nodeMap.get(edge.source);
                  if (!src) return null;
                  const icon = resolveWikiNodeIconMeta(src, activeBuildingMap);
                  const clean = splitEntityNameAndParen(src.label, src.enLabel);
                  const mat = ALL_MATERIAL_MAP[edge.materialId];
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => focusNode(src.id, true)}
                      className="w-full px-3.5 py-2.5 min-h-[56px] flex items-center gap-2.5 text-left active:bg-oni-surface-hover transition-colors"
                    >
                      <EntityIcon
                        category={icon.category}
                        entityId={icon.entityId}
                        iconKey={icon.iconKey}
                        name={src.label}
                        accentColor={NODE_TYPE_META[src.type].color}
                        size={36}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-semibold text-oni-text-strong truncate">
                            {clean.cleanName}
                          </span>
                          <span
                            className="text-xs shrink-0"
                            style={{ color: NODE_TYPE_META[src.type].color }}
                          >
                            · {NODE_TYPE_META[src.type].label}
                          </span>
                        </div>
                        <div className="text-xs text-oni-text-subtle truncate mt-0.5">
                          {RELATION_LABEL[edge.relation]}
                          {mat && focusedNode?.type !== 'material' ? ` ${mat.name}` : ''}
                          {edge.note ? ` · ${edge.note}` : ''}
                        </div>
                        {showMachineDetails && (src.powerW !== undefined || src.heatKdtu !== undefined) && (
                          <div className="text-xs font-mono text-oni-text-subtle tabular-nums mt-0.5">
                            {src.powerW !== undefined
                              ? src.powerW < 0
                                ? `发电 +${Math.abs(src.powerW)}W`
                                : `耗电 ${src.powerW}W`
                              : ''}
                            {src.powerW !== undefined && src.heatKdtu !== undefined ? ' · ' : ''}
                            {src.heatKdtu !== undefined
                              ? `${src.heatKdtu >= 0 ? '+' : ''}${src.heatKdtu} kDTU/s`
                              : ''}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-semibold text-oni-oxygen tabular-nums">
                          {formatRate(edge.ratePerCycle, edge.materialId, timeUnit)}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-oni-text-subtle shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Downstream Cards */}
          <section className="rounded-xl border border-oni-border bg-oni-surface overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-oni-border bg-oni-surface-alt flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-oni-text-strong">
                <ArrowUpRight className="w-4 h-4 text-oni-bio" />
                <span>
                  {focusedNode?.type === 'material' ? '消耗它的去向（下游）' : '产出的产物去向（下游）'}
                </span>
              </div>
              <span className="text-xs font-mono text-oni-text-subtle tabular-nums">
                {outgoingEdges.length} 项
              </span>
            </div>

            {outgoingEdges.length === 0 ? (
              <div className="p-4 text-center text-xs text-oni-text-subtle">
                当前 DLC 范围内暂无下游记录
              </div>
            ) : (
              <div className="divide-y divide-oni-border/70">
                {outgoingEdges.map((edge) => {
                  const dst = nodeMap.get(edge.target);
                  if (!dst) return null;
                  const icon = resolveWikiNodeIconMeta(dst, activeBuildingMap);
                  const clean = splitEntityNameAndParen(dst.label, dst.enLabel);
                  const mat = ALL_MATERIAL_MAP[edge.materialId];
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => focusNode(dst.id, true)}
                      className="w-full px-3.5 py-2.5 min-h-[56px] flex items-center gap-2.5 text-left active:bg-oni-surface-hover transition-colors"
                    >
                      <EntityIcon
                        category={icon.category}
                        entityId={icon.entityId}
                        iconKey={icon.iconKey}
                        name={dst.label}
                        accentColor={NODE_TYPE_META[dst.type].color}
                        size={36}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-semibold text-oni-text-strong truncate">
                            {clean.cleanName}
                          </span>
                          <span
                            className="text-xs shrink-0"
                            style={{ color: NODE_TYPE_META[dst.type].color }}
                          >
                            · {NODE_TYPE_META[dst.type].label}
                          </span>
                        </div>
                        <div className="text-xs text-oni-text-subtle truncate mt-0.5">
                          {RELATION_LABEL[edge.relation]}
                          {mat && focusedNode?.type !== 'material' ? ` ${mat.name}` : ''}
                          {edge.note ? ` · ${edge.note}` : ''}
                        </div>
                        {showMachineDetails && (dst.powerW !== undefined || dst.heatKdtu !== undefined) && (
                          <div className="text-xs font-mono text-oni-text-subtle tabular-nums mt-0.5">
                            {dst.powerW !== undefined
                              ? dst.powerW < 0
                                ? `发电 +${Math.abs(dst.powerW)}W`
                                : `耗电 ${dst.powerW}W`
                              : ''}
                            {dst.powerW !== undefined && dst.heatKdtu !== undefined ? ' · ' : ''}
                            {dst.heatKdtu !== undefined
                              ? `${dst.heatKdtu >= 0 ? '+' : ''}${dst.heatKdtu} kDTU/s`
                              : ''}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-semibold text-oni-bio tabular-nums">
                          {formatRate(edge.ratePerCycle, edge.materialId, timeUnit)}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-oni-text-subtle shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Active Module Draft Preview */}
      {subTab === 'draft' && activeModule && moduleAnalysis && (
        <div className="space-y-3">
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-oni-text-muted">当前编辑模块</span>
              <button
                type="button"
                onClick={() => onOpenPlannerForModule(activeModule.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-oni-oxygen"
              >
                去配比页精调
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <ResponsiveSelect
              mode="mobile"
              title="切换当前模块"
              value={activeModule.id}
              options={moduleSelectOptions}
              onChange={onSelectCustomModule}
              className="w-full"
            />

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5">
                <div className="text-xs text-oni-text-subtle">平均净电力</div>
                <div
                  className={`text-base font-mono font-bold tabular-nums mt-0.5 ${
                    moduleAnalysis.netPowerW >= 0 ? 'text-oni-bio' : 'text-oni-power'
                  }`}
                >
                  {moduleAnalysis.netPowerW >= 0 ? '+' : ''}
                  {Math.round(moduleAnalysis.netPowerW)} W
                </div>
              </div>
              <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5">
                <div className="text-xs text-oni-text-subtle">净热量负荷</div>
                <div
                  className={`text-base font-mono font-bold tabular-nums mt-0.5 ${
                    moduleAnalysis.netHeatKdtu > 0 ? 'text-oni-heat' : 'text-oni-oxygen'
                  }`}
                >
                  {moduleAnalysis.netHeatKdtu >= 0 ? '+' : ''}
                  {moduleAnalysis.netHeatKdtu.toFixed(1)} kDTU/s
                </div>
              </div>
            </div>
          </div>

          {/* Units in Active Module */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-oni-oxygen" />
                已加入单元 ({moduleUnitCount})
              </h3>
              {onChangeStochasticYieldMode && moduleAnalysis.hasStochasticBuildings && (
                <StochasticYieldModeSwitch
                  mode={stochasticYieldMode}
                  onChange={onChangeStochasticYieldMode}
                  compact
                  touchFriendly
                />
              )}
            </div>

            {moduleUnitCount === 0 ? (
              <div className="py-6 text-center text-xs text-oni-text-subtle">
                当前模块暂无单元，可在「链路卡片」里把建筑、动植物或间歇泉一键加入。
              </div>
            ) : (
              <div className="divide-y divide-oni-border/70">
                {activeModule.buildings.map((b) => {
                  const spec = activeBuildingMap[b.buildingId];
                  const recipeGroup = getBuildingRecipeGroupInfo(b.buildingId, enabledDlcs);
                  const bDetail = moduleAnalysis?.buildingDetails[b.instanceId];
                  const isMultiRecipe = Boolean(recipeGroup && hasMultipleRecipeSlots(b));
                  const slots = isMultiRecipe ? getBuildingSlots(b) : [];
                  const handleAddExtra =
                    recipeGroup && !spec?.logisticsSpec
                      ? () => {
                          const existingIds = getBuildingSlots(b).map((s) => s.buildingId);
                          const nextId = pickSmartNextRecipeId(
                            recipeGroup,
                            existingIds,
                            moduleSuppliedMaterialIds,
                          );
                          if (!nextId) return;
                          const nextRecipe = activeBuildingMap[nextId];
                          const hasSupplied =
                            Boolean(nextRecipe) &&
                            nextRecipe.inputs.some((i) =>
                              moduleSuppliedMaterialIds.has(i.materialId),
                            );
                          const baseDuty = bDetail?.effectiveDutyPct ?? b.uptimePercent;
                          const remPct = Math.max(10, Math.min(50, Math.round(100 - baseDuty)));
                          patchActiveModule((cur) => ({
                            ...cur,
                            buildings: cur.buildings.map((x) =>
                              x.instanceId === b.instanceId
                                ? appendBuildingRecipeSlot(x, {
                                    buildingId: nextId,
                                    uptimePercent: hasSupplied ? 100 : remPct,
                                    autoDutyFromFlow: hasSupplied,
                                  })
                                : x,
                            ),
                          }));
                        }
                      : undefined;
                  return (
                    <div key={b.instanceId} className="py-2.5 space-y-1.5">
                      <div className="flex items-center gap-2.5">
                        <EntityIcon
                          category="building"
                          entityId={spec?.machineGroup || b.buildingId}
                          iconKey={spec?.iconKey}
                          name={spec?.name || b.buildingId}
                          size={36}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-oni-text-strong truncate">
                            {spec ? splitEntityNameAndParen(spec.name, spec.enName).cleanName : b.buildingId}
                            {isMultiRecipe && (
                              <span className="ml-1.5 text-xs font-mono font-normal text-oni-oxygen">
                                · {slots.length}配方
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-oni-text-subtle">
                            {isMultiRecipe
                              ? `建筑 · 合计 ${Math.round(bDetail?.effectiveDutyPct ?? 0)}%${
                                  bDetail?.overloaded ? ' 超载' : ''
                                }`
                              : spec?.stages && spec.stages.length > 0
                                ? `建筑 · 整机 ${Math.round(bDetail?.effectiveDutyPct ?? 0)}%${
                                    bDetail?.overloaded ? ' 超载' : ''
                                  }`
                                : `建筑 · 运行 ${b.uptimePercent}%`}
                          </div>
                        </div>
                        <NumericInput
                          min={1}
                          max={200}
                          defaultValue={1}
                          value={b.count}
                          onChange={(val) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === b.instanceId ? { ...x, count: val } : x,
                              ),
                            }))
                          }
                          ariaLabel="设备数量"
                          className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm text-center text-oni-text-strong tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.filter((x) => x.instanceId !== b.instanceId),
                            }))
                          }
                          aria-label="删除设备"
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {!isMultiRecipe && recipeGroup && recipeGroup.options.length > 1 && (
                        <BuildingRecipeSelector
                          mode="mobile"
                          compact
                          recipeGroup={recipeGroup}
                          value={b.buildingId}
                          availableInputIds={moduleSuppliedMaterialIds}
                          timeUnit={timeUnit}
                          onChange={(nextId) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === b.instanceId
                                  ? {
                                      ...x,
                                      buildingId: nextId,
                                      enabledStages: undefined,
                                      stageConfigs: undefined,
                                    }
                                  : x,
                              ),
                            }))
                          }
                          onAddExtraRecipe={handleAddExtra}
                          className="w-full"
                        />
                      )}
                      {isMultiRecipe && recipeGroup && (
                        <BuildingMultiRecipePanel
                          entry={b}
                          recipeGroup={recipeGroup}
                          activeBuildingMap={activeBuildingMap}
                          detail={bDetail}
                          availableInputIds={moduleSuppliedMaterialIds}
                          timeUnit={timeUnit}
                          stochasticYieldMode={stochasticYieldMode}
                          supportMultiplier={getSupportMultiplier(b)}
                          enableAutoDuty
                          mode="mobile"
                          onUpdateEntry={(updater) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === b.instanceId ? updater(x) : x,
                              ),
                            }))
                          }
                        />
                      )}
                      {!isMultiRecipe && spec?.fuelOptions && spec.fuelOptions.length > 1 && (
                        <BuildingFuelSelector
                          recipe={spec}
                          selectedFuelId={b.selectedFuelId}
                          touchFriendly
                          onChange={(nextFuelId) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === b.instanceId
                                  ? { ...x, selectedFuelId: nextFuelId }
                                  : x,
                              ),
                            }))
                          }
                        />
                      )}
                      {!isMultiRecipe && spec?.stages && spec.stages.length > 0 && (
                        <BuildingStagesToggle
                          recipe={spec}
                          entry={b}
                          enabledStages={b.enabledStages}
                          slotDetails={moduleAnalysis.buildingDetails[b.instanceId]?.slotDetails}
                          overallEffectiveDutyPct={moduleAnalysis.buildingDetails[b.instanceId]?.effectiveDutyPct}
                          compact
                          touchFriendly
                          onChange={(nextStages) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === b.instanceId
                                  ? { ...x, enabledStages: nextStages }
                                  : x,
                              ),
                            }))
                          }
                          onChangeStageConfigs={(nextConfigs, nextEnabled) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === b.instanceId
                                  ? {
                                      ...x,
                                      stageConfigs: nextConfigs,
                                      enabledStages: nextEnabled,
                                      autoDutyFromFlow: false,
                                    }
                                  : x,
                              ),
                            }))
                          }
                        />
                      )}
                      {!isMultiRecipe && spec && isStochasticBuilding(spec) && (
                        <BuildingStochasticTable
                          recipe={spec}
                          yieldMode={stochasticYieldMode}
                          timeUnit={timeUnit}
                          flowScale={
                            b.count *
                            ((moduleAnalysis.buildingDetails[b.instanceId]?.effectiveDutyPct ??
                              b.uptimePercent) /
                              100) *
                            getSupportMultiplier(b)
                          }
                          compact
                          touchFriendly
                        />
                      )}
                    </div>
                  );
                })}

                {activeModule.critters.map((c) => {
                  const spec = CRITTER_MAP[c.critterId];
                  return (
                    <div key={c.uid} className="py-2.5 flex items-center gap-2.5">
                      <EntityIcon
                        category="critter"
                        entityId={c.critterId}
                        iconKey={spec?.iconKey}
                        name={spec?.name || c.critterId}
                        size={36}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-oni-text-strong truncate">
                          {spec ? splitEntityNameAndParen(spec.name, spec.enName).cleanName : c.critterId}
                        </div>
                        <div className="text-xs text-oni-text-subtle">养殖小动物</div>
                      </div>
                      <NumericInput
                        min={1}
                        max={200}
                        defaultValue={1}
                        value={c.count}
                        onChange={(val) =>
                          patchActiveModule((cur) => ({
                            ...cur,
                            critters: cur.critters.map((x) =>
                              x.uid === c.uid ? { ...x, count: val } : x,
                            ),
                          }))
                        }
                        ariaLabel="动物数量"
                        className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm text-center text-oni-text-strong tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          patchActiveModule((cur) => ({
                            ...cur,
                            critters: cur.critters.filter((x) => x.uid !== c.uid),
                          }))
                        }
                        aria-label="删除动物"
                        className="p-2 text-oni-text-subtle active:text-oni-heat"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}

                {activeModule.plants.map((p) => {
                  const spec = WIKI_PLANT_MAP[p.plantId];
                  const mutSpec =
                    enabledDlcs.includes('spaced_out') && p.mutation && p.mutation !== 'original'
                      ? getPlantMutationSpec(p.mutation)
                      : null;
                  return (
                    <div key={p.uid} className="py-2.5 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <EntityIcon
                          category="plant"
                          entityId={p.plantId}
                          iconKey={spec?.iconKey}
                          name={spec?.name || p.plantId}
                          size={36}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-oni-text-strong truncate">
                            {spec ? splitEntityNameAndParen(spec.name, spec.enName).cleanName : p.plantId}
                          </div>
                          <div className="text-xs text-oni-text-subtle">
                            {p.wild ? '野生植物' : p.flowerPot ? '花盆白嫖' : '培育植物'}
                            {mutSpec ? ` · 变异(${mutSpec.name})` : ''}
                          </div>
                        </div>
                        <NumericInput
                          min={1}
                          max={500}
                          defaultValue={1}
                          value={p.count}
                          onChange={(val) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              plants: cur.plants.map((x) =>
                                x.uid === p.uid ? { ...x, count: val } : x,
                              ),
                            }))
                          }
                          ariaLabel="植物株数"
                          className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm text-center text-oni-text-strong tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              plants: cur.plants.filter((x) => x.uid !== p.uid),
                            }))
                          }
                          aria-label="删除植物"
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <PlantMutationSelector
                        mode="mobile"
                        plantId={p.plantId}
                        mutation={p.mutation}
                        enabledDlcs={enabledDlcs}
                        onChange={(nextMutation) =>
                          patchActiveModule((cur) => ({
                            ...cur,
                            plants: cur.plants.map((x) =>
                              x.uid === p.uid ? { ...x, mutation: nextMutation } : x,
                            ),
                          }))
                        }
                        className="w-full"
                      />
                    </div>
                  );
                })}

                {activeModule.geysers.map((g) => {
                  const spec = ALL_GEYSER_MAP[g.geyserId];
                  return (
                    <div key={g.instanceId} className="py-2.5 flex items-center gap-2.5">
                      <EntityIcon
                        category="geyser"
                        entityId={g.geyserId}
                        iconKey={spec?.iconKey}
                        name={g.customLabel}
                        size={36}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-oni-text-strong truncate">
                          {g.customLabel || spec?.name || g.geyserId}
                        </div>
                        <div className="text-xs text-oni-text-subtle">
                          间歇泉 · {g.count} 座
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
                  );
                })}
              </div>
            )}
          </div>

          {/* Net IO Summary */}
          {(moduleAnalysis.netInputs.length > 0 || moduleAnalysis.netOutputs.length > 0) && (
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3">
              {moduleAnalysis.netInputs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-oni-heat">净输入消耗</div>
                  {moduleAnalysis.netInputs.map((row) => {
                    const dualHint = formatFoodDualHint(
                      row.materialId,
                      row.net,
                      timeUnit,
                      moduleAnalysis.sapTreeFoodConsumptions,
                    );
                    return (
                      <div key={row.materialId} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <EntityIcon
                            category="material"
                            entityId={row.materialId}
                            iconKey={ALL_MATERIAL_MAP[row.materialId]?.iconKey}
                            name={ALL_MATERIAL_MAP[row.materialId]?.name || row.materialId}
                            size={24}
                          />
                          <span className="truncate text-oni-text-strong">
                            {ALL_MATERIAL_MAP[row.materialId]?.name || row.materialId}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-semibold text-oni-heat tabular-nums">
                            -{formatRate(Math.abs(row.net), row.materialId, timeUnit)}
                          </div>
                          {dualHint && (
                            <div className="text-[11px] font-mono text-oni-text-subtle tabular-nums">
                              {dualHint}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {moduleAnalysis.sapTreeFoodConsumptions.length > 0 && (
                <div className="pt-2 border-t border-oni-border">
                  <SapTreeFoodSummaryCard
                    rows={moduleAnalysis.sapTreeFoodConsumptions}
                    timeUnit={timeUnit}
                    compact
                  />
                </div>
              )}

              {moduleAnalysis.netOutputs.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-oni-border">
                  <div className="text-xs font-bold text-oni-bio">净产出盈余</div>
                  {moduleAnalysis.netOutputs.map((row) => {
                    const tempInfo = showMachineDetails ? formatFlowOutputTemp(row) : null;
                    return (
                    <div key={row.materialId} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <EntityIcon
                          category="material"
                          entityId={row.materialId}
                          iconKey={ALL_MATERIAL_MAP[row.materialId]?.iconKey}
                          name={ALL_MATERIAL_MAP[row.materialId]?.name || row.materialId}
                          size={24}
                        />
                        <span className="truncate text-oni-text-strong">
                          {ALL_MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        </span>
                        {tempInfo && (
                          <span
                            title={tempInfo.title}
                            className={`px-1.5 py-0.5 rounded border font-mono text-[11px] leading-none tabular-nums whitespace-nowrap shrink-0 ${tempInfo.badgeClass}`}
                          >
                            {tempInfo.label}
                          </span>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-semibold text-oni-bio tabular-nums">
                          +{formatRate(row.net, row.materialId, timeUnit)}
                        </div>
                        {row.hasStochasticSource &&
                          row.minProduced !== undefined &&
                          row.maxProduced !== undefined &&
                          Math.abs(row.maxProduced - row.minProduced) > 0.001 && (
                            <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                              产区间 {formatRate(row.minProduced, row.materialId, timeUnit)}~
                              {formatRate(row.maxProduced, row.materialId, timeUnit)}
                            </div>
                          )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Reverse Production Balancer */}
      {subTab === 'reverse' && (
        <ReverseBalancerPanel
          enabledDlcs={enabledDlcs}
          timeUnit={timeUnit}
          onApplyToModule={handleApplyReverse}
        />
      )}

      {/* On-Demand 100dvh Fullscreen Interactive Graph Overlay */}
      {fullscreenOpen &&
        focusedNode &&
        canvasLayout &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[110] bg-oni-bg-deep flex flex-col overflow-hidden">
            {/* Compact Top Overlay Bar */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 pt-safe-hb border-b border-oni-border bg-oni-surface/95 backdrop-blur-xs">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setLegendOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong shrink-0"
                >
                  图例
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${legendOpen ? 'rotate-180' : ''}`} />
                </button>
                <span className="text-sm font-bold text-oni-text-strong truncate">
                  {focusedClean?.cleanName} · 关系导图
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                aria-label="退出全屏导图"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong shrink-0"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                关闭
              </button>
            </div>

            {/* Interactive SVG Canvas Area */}
            <div
              className="relative flex-1 min-h-0 overflow-hidden touch-none select-none"
              style={{
                backgroundImage:
                  'radial-gradient(var(--oni-graph-grid) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
              onPointerDown={(e) => {
                dragRef.current = {
                  active: true,
                  x: e.clientX,
                  y: e.clientY,
                  px: livePanRef.current.x,
                  py: livePanRef.current.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const nx = dragRef.current.px + (e.clientX - dragRef.current.x);
                const ny = dragRef.current.py + (e.clientY - dragRef.current.y);
                livePanRef.current = { x: nx, y: ny };
                if (panRafRef.current === null) {
                  panRafRef.current = window.requestAnimationFrame(() => {
                    panRafRef.current = null;
                    const g = viewportGroupRef.current;
                    if (!g) return;
                    const { x, y } = livePanRef.current;
                    g.setAttribute(
                      'transform',
                      `translate(${canvasLayout.centerX + x}, ${canvasLayout.centerY + y}) scale(${zoom}) translate(${-canvasLayout.centerX}, ${-canvasLayout.centerY})`,
                    );
                  });
                }
              }}
              onPointerUp={() => {
                if (!dragRef.current.active) return;
                dragRef.current.active = false;
                if (panRafRef.current !== null) {
                  window.cancelAnimationFrame(panRafRef.current);
                  panRafRef.current = null;
                }
                const { x, y } = livePanRef.current;
                setPan((prev) => (prev.x === x && prev.y === y ? prev : { x, y }));
              }}
              onPointerCancel={() => {
                if (!dragRef.current.active) return;
                dragRef.current.active = false;
                if (panRafRef.current !== null) {
                  window.cancelAnimationFrame(panRafRef.current);
                  panRafRef.current = null;
                }
                const { x, y } = livePanRef.current;
                setPan((prev) => (prev.x === x && prev.y === y ? prev : { x, y }));
              }}
            >
              {/* Collapsible Legend Popover (Top-Left, never collides with Bottom-Right zoom) */}
              {legendOpen && (
                <div className="absolute top-3 left-3 z-20 rounded-xl border border-oni-border bg-oni-surface/95 shadow-lg p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-4 pb-1 border-b border-oni-border">
                    <span className="font-bold text-oni-text-strong">节点图例</span>
                    <button type="button" onClick={() => setLegendOpen(false)} aria-label="收起图例">
                      <X className="w-3.5 h-3.5 text-oni-text-subtle" />
                    </button>
                  </div>
                  {(Object.keys(NODE_TYPE_META) as WikiNodeType[]).map((k) => (
                    <div key={k} className="flex items-center gap-2 text-oni-text-body">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: NODE_TYPE_META[k].color }}
                      />
                      <span>{NODE_TYPE_META[k].label}</span>
                    </div>
                  ))}
                  <div className="text-xs text-oni-text-subtle pt-1 border-t border-oni-border">
                    单指拖动平移 · 点击节点切换中心
                  </div>
                </div>
              )}

              <svg
                className="w-full h-full"
                viewBox={`0 0 ${canvasLayout.width} ${canvasLayout.height}`}
                preserveAspectRatio="xMidYMid meet"
              >
                <g
                  ref={viewportGroupRef}
                  transform={`translate(${canvasLayout.centerX + pan.x}, ${canvasLayout.centerY + pan.y}) scale(${zoom}) translate(${-canvasLayout.centerX}, ${-canvasLayout.centerY})`}
                >
                  {/* Upstream Edges */}
                  {canvasLayout.upPlaced.map(({ item, x, y }) => {
                    const x1 = x + 86;
                    const y1 = y;
                    const x2 = canvasLayout.centerX - 96;
                    const y2 = canvasLayout.centerY;
                    const cx = (x1 + x2) / 2;
                    return (
                      <g key={`ue-${item.edge.id}`}>
                        <path
                          d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                          fill="none"
                          stroke="var(--oni-oxygen)"
                          strokeOpacity={0.55}
                          strokeWidth={2}
                        />
                        <text
                          x={cx}
                          y={(y1 + y2) / 2 - 5}
                          textAnchor="middle"
                          fontSize="10"
                          fill="var(--oni-text-muted)"
                        >
                          {formatRate(item.edge.ratePerCycle, item.edge.materialId, timeUnit)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Downstream Edges */}
                  {canvasLayout.downPlaced.map(({ item, x, y }) => {
                    const x1 = canvasLayout.centerX + 96;
                    const y1 = canvasLayout.centerY;
                    const x2 = x - 86;
                    const y2 = y;
                    const cx = (x1 + x2) / 2;
                    return (
                      <g key={`de-${item.edge.id}`}>
                        <path
                          d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                          fill="none"
                          stroke="var(--oni-bio)"
                          strokeOpacity={0.55}
                          strokeWidth={2}
                        />
                        <text
                          x={cx}
                          y={(y1 + y2) / 2 - 5}
                          textAnchor="middle"
                          fontSize="10"
                          fill="var(--oni-text-muted)"
                        >
                          {formatRate(item.edge.ratePerCycle, item.edge.materialId, timeUnit)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Center Focused Node */}
                  <g
                    transform={`translate(${canvasLayout.centerX - 96}, ${canvasLayout.centerY - 30})`}
                  >
                    <rect
                      width={192}
                      height={60}
                      rx={12}
                      fill="var(--oni-surface)"
                      stroke={NODE_TYPE_META[focusedNode.type].color}
                      strokeWidth={2.5}
                    />
                    <text
                      x={96}
                      y={27}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="700"
                      fill="var(--oni-text-strong)"
                    >
                      {(focusedClean?.cleanName || focusedNode.label).slice(0, 12)}
                    </text>
                    <text
                      x={96}
                      y={46}
                      textAnchor="middle"
                      fontSize="10"
                      fill={NODE_TYPE_META[focusedNode.type].color}
                    >
                      {NODE_TYPE_META[focusedNode.type].label} · 上游 {incomingEdges.length} / 下游 {outgoingEdges.length}
                    </text>
                  </g>

                  {/* Upstream Nodes */}
                  {canvasLayout.upPlaced.map(({ item, x, y }) => {
                    const name = splitEntityNameAndParen(item.node.label, item.node.enLabel).cleanName;
                    return (
                      <g
                        key={`un-${item.edge.id}`}
                        transform={`translate(${x - 86}, ${y - 24})`}
                        onClick={() => focusNode(item.node.id, true)}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          width={172}
                          height={48}
                          rx={10}
                          fill="var(--oni-surface)"
                          stroke={NODE_TYPE_META[item.node.type].color}
                          strokeWidth={1.5}
                        />
                        <text
                          x={86}
                          y={21}
                          textAnchor="middle"
                          fontSize="11.5"
                          fontWeight="600"
                          fill="var(--oni-text-strong)"
                        >
                          {name.slice(0, 11)}
                        </text>
                        <text
                          x={86}
                          y={37}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="var(--oni-text-subtle)"
                        >
                          {NODE_TYPE_META[item.node.type].label} · 点此聚焦
                        </text>
                      </g>
                    );
                  })}

                  {/* Downstream Nodes */}
                  {canvasLayout.downPlaced.map(({ item, x, y }) => {
                    const name = splitEntityNameAndParen(item.node.label, item.node.enLabel).cleanName;
                    return (
                      <g
                        key={`dn-${item.edge.id}`}
                        transform={`translate(${x - 86}, ${y - 24})`}
                        onClick={() => focusNode(item.node.id, true)}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          width={172}
                          height={48}
                          rx={10}
                          fill="var(--oni-surface)"
                          stroke={NODE_TYPE_META[item.node.type].color}
                          strokeWidth={1.5}
                        />
                        <text
                          x={86}
                          y={21}
                          textAnchor="middle"
                          fontSize="11.5"
                          fontWeight="600"
                          fill="var(--oni-text-strong)"
                        >
                          {name.slice(0, 11)}
                        </text>
                        <text
                          x={86}
                          y={37}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="var(--oni-text-subtle)"
                        >
                          {NODE_TYPE_META[item.node.type].label} · 点此聚焦
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>

              {/* Bottom-Right Thumb Zoom Controls (Guaranteed Zero Overlap) */}
              <div className="absolute bottom-4 right-3 pb-safe-hb z-20 flex items-center gap-1 rounded-xl border border-oni-border bg-oni-surface/95 shadow-lg p-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                  aria-label="缩小"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-strong active:bg-oni-surface-hover"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="重置视图"
                  className="px-2 h-9 rounded-lg flex items-center justify-center text-xs font-mono font-semibold text-oni-text-muted active:bg-oni-surface-hover tabular-nums"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1" />
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                  aria-label="放大"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-strong active:bg-oni-surface-hover"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
