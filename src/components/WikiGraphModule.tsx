import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Download,
  Expand,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  GitFork,
  Layers,
  Link2Off,
  Maximize2,
  Minimize2,
  Package,
  PanelBottom,
  PanelRight,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Scan,
  Search,
  Shrink,
  Trash2,
  Truck,
  Upload,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ALL_GEYSER_MAP as GEYSER_MAP,
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildingMap,
  getBuildingRecipeGroupInfo,
  isIndustrialRevEnabled,
} from '../data/activeCatalog';
import { CRITTER_MAP } from '../data/critters';
import { DLC_LIST, SUPPORT_TOOLS } from '../data/dlcs';
import {
  calculateGeyserMetrics,
  createDefaultGeyserInstance,
} from '../data/geysers';
import { MODULE_DOMAIN_META } from '../data/modules';
import { UI_PREF_KEYS, usePersistedBoolean } from '../utils/uiPrefs';
import {
  DLC_FULL_ROUTE_SHORTCUTS,
  EgoDirection,
  WIKI_PLANT_MAP,
  WIKI_SUBGRAPH_PRESETS,
  exportSubgraphDot,
  exportSubgraphMermaid,
  extractEgoSubgraph,
  solveGraphChainRatios,
  validateExternalGraphJson,
} from '../data/wikiGraph';
import {
  BuildingEntry,
  ColonyModuleLink,
  DlcId,
  FissureStageMode,
  GeyserInstance,
  ModuleDomain,
  PlantCritterBoost,
  RanchEntry,
  TimeUnit,
  UserCustomModule,
  StochasticYieldMode,
  WikiGraphDataset,
  WikiGraphEdge,
  WikiGraphNode,
  WikiNodeType,
  WorkbenchEntry,
} from '../types/oni';
import {
  type LinkModuleToColonyResult,
  makeUniqueInstanceId,
} from '../utils/ledgerSanitizer';
import { BuildingFuelSelector } from './BuildingFuelSelector';
import { BuildingMultiRecipePanel } from './BuildingMultiRecipePanel';
import { BuildingRecipeSelector } from './BuildingRecipeSelector';
import { BuildingStagesToggle } from './BuildingStagesToggle';
import { BuildingStochasticTable } from './BuildingStochasticTable';
import { StochasticYieldModeSwitch } from './StochasticYieldModeSwitch';
import {
  computeCritterEggAndSpaceMetrics,
  formatMassShort,
  formatRate,
  getSupportMultiplier,
} from '../utils/calculations';
import {
  PLANT_CRITTER_BOOST_OPTIONS,
  computePlantEffectiveRates,
} from '../utils/plantGrowth';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getGeyserDisplay,
  getPlantDisplay,
} from '../utils/entityDisplay';
import { resolveWikiNodeIconMeta } from '../utils/entityIcons';
import {
  buildWikiNodePickerOptions,
} from '../utils/entityPickerOptions';
import {
  appendBuildingRecipeSlot,
  getBuildingSlots,
  hasMultipleRecipeSlots,
  pickSmartNextRecipeId,
} from '../utils/recipeGrouping';
import { EntityIcon } from './EntityIcon';
import { EntityLabel } from './EntityLabel';
import { EntityPicker } from './EntityPicker';
import { NumericInput } from './NumericInput';
import { ResponsiveSelect } from './ResponsiveSelect';
import {
  GRAPH_BASE_H,
  GRAPH_NODE_W,
  PositionedGraphNode,
  buildInitialMindMapIds,
  buildNodeCardMetaMap,
  computeBarycenterLayout,
  computeByproductExploration,
  computeDirectionCollapse,
  computePortizedHubSet,
  getNodeLabelShort,
} from '../utils/mindMapGraph';
import {
  buildMissingLogisticsEntries,
  computeCustomModuleAnalysis,
  createBlankCustomModule,
  getCustomModuleNodeCountMap,
} from '../utils/workbenchCalc';

interface WikiGraphModuleProps {
  dataset: WikiGraphDataset;
  isExternalDataset: boolean;
  onLoadExternalDataset: (dataset: WikiGraphDataset) => void;
  onResetDataset: () => void;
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
  standaloneMode: boolean;
  onToggleStandalone: () => void;
  onImportBuildingsToColony: (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => void;
  includedModules?: ColonyModuleLink[];
  onLinkModuleToColony?: (moduleId: string, requiredDlcs: DlcId[]) => LinkModuleToColonyResult | null;
  onJumpToLedger?: () => void;
  externalSeed?: {
    nodeId: string;
    amount: number;
    direction: 'upstream' | 'downstream';
    nonce: number;
  } | null;
  /** Optional host clipboard writer (e.g. Heybox hbSDK.device.setClipboard) */
  onCopyText?: (text: string) => Promise<boolean> | boolean;
  /** When true (e.g. Heybox Host WebView), replace blocked Blob downloads with clipboard copy */
  hideFileDownload?: boolean;
}

const NODE_STYLE: Record<
  WikiNodeType,
  { label: string; border: string; headerBg: string; accent: string }
> = {
  material: {
    label: '物质/矿石',
    border: 'var(--oni-oxygen)',
    headerBg: 'var(--oni-node-material-bg)',
    accent: 'var(--oni-oxygen)',
  },
  building: {
    label: '机器建筑',
    border: 'var(--oni-power)',
    headerBg: 'var(--oni-node-building-bg)',
    accent: 'var(--oni-power)',
  },
  critter: {
    label: '养殖动物',
    border: 'var(--oni-bio)',
    headerBg: 'var(--oni-node-critter-bg)',
    accent: 'var(--oni-bio)',
  },
  plant: {
    label: '种植植物',
    border: 'var(--oni-teal)',
    headerBg: 'var(--oni-node-plant-bg)',
    accent: 'var(--oni-teal)',
  },
  geyser: {
    label: '间歇泉/火山',
    border: 'var(--oni-mod)',
    headerBg: 'var(--oni-node-geyser-bg)',
    accent: 'var(--oni-mod)',
  },
};

interface PlacedEdgeLabel {
  edge: WikiGraphEdge;
  text: string;
  lines: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  highlighted: boolean;
  color: string;
}

/** Measure generous pixel width for mixed CJK + ASCII monospace text so edge labels NEVER clip or crowd. */
function measureTextPx(text: string): number {
  let px = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    px += code > 255 ? 11.6 : 7.0;
  }
  return Math.ceil(px);
}

/** Wrap extra-long phase-change/note labels onto 2 clean centered lines so every yield label fits completely between columns. */
function formatEdgeLabelBox(text: string): { lines: string[]; w: number; h: number } {
  const rawW = measureTextPx(text) + 22;
  if (rawW <= 192 || text.length <= 14) {
    return { lines: [text], w: Math.max(66, rawW), h: 22 };
  }
  // Find natural split point near the middle (' ', '+', '/', '·', '(', '：')
  const mid = Math.floor(text.length / 2);
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 3; i < text.length - 3; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '+' || ch === '/' || ch === '·' || ch === '(' || ch === '：') {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  const splitAt = bestIdx > 0 && bestDist <= Math.ceil(text.length * 0.35) ? bestIdx : mid;
  const line1 = text.slice(0, splitAt).trim();
  const line2 = text.slice(splitAt).trim();
  if (!line1 || !line2) {
    return { lines: [text], w: Math.max(66, rawW), h: 22 };
  }
  const maxLinePx = Math.max(measureTextPx(line1), measureTextPx(line2)) + 22;
  return {
    lines: [line1, line2],
    w: Math.max(76, maxLinePx),
    h: 35,
  };
}

/**
 * Evaluate cubic Bézier curve at parameter t in [0, 1].
 */
function evalCubicBezier(
  t: number,
  x0: number,
  y0: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x3: number,
  y3: number,
): { x: number; y: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * x0 + 3 * mt2 * t * cx1 + 3 * mt * t2 * cx2 + t2 * t * x3,
    y: mt2 * mt * y0 + 3 * mt2 * t * cy1 + 3 * mt * t2 * cy2 + t2 * t * y3,
  };
}

/**
 * Separate overlapping edge label boxes vertically so zero edge labels collide or cover each other.
 */
function resolveLabelCollisions(labels: PlacedEdgeLabel[]): PlacedEdgeLabel[] {
  const placed = labels.map((l) => ({ ...l }));
  // Sort by y so nudging is deterministic
  placed.sort((a, b) => a.y - b.y || a.x - b.x);

  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 6;
        const minGapY = (a.h + b.h) / 2 + 4;
        const dy = b.y - a.y;
        if (overlapX && Math.abs(dy) < minGapY) {
          const push = (minGapY - Math.abs(dy)) / 2 + 1;
          if (dy >= 0) {
            a.y -= push;
            b.y += push;
          } else {
            a.y += push;
            b.y -= push;
          }
        }
      }
    }
  }
  return placed;
}

export const WikiGraphModule: React.FC<WikiGraphModuleProps> = ({
  dataset,
  isExternalDataset,
  onLoadExternalDataset,
  onResetDataset,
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
  standaloneMode,
  onToggleStandalone,
  onImportBuildingsToColony,
  includedModules = [],
  onLinkModuleToColony,
  onJumpToLedger,
  externalSeed,
  onCopyText,
  hideFileDownload = false,
}) => {
  const [exploreMode, setExploreMode] = useState<'preset' | 'workbench' | 'solution' | 'ego'>('preset');
  const [presetDomainFilter, setPresetDomainFilter] = useState<'all' | ModuleDomain>('all');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(WIKI_SUBGRAPH_PRESETS[0].id);

  // Right/Bottom calculation panel visibility, dock position & mode
  const [showSidePanel, setShowSidePanel] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('oni_wiki_panel_visible');
      if (saved !== null) return saved === 'true';
      return typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    } catch {
      return true;
    }
  });
  const [panelDock, setPanelDock] = useState<'right' | 'bottom'>(() => {
    try {
      const saved = localStorage.getItem('oni_wiki_panel_dock');
      if (saved === 'bottom' || saved === 'right') return saved;
      return typeof window !== 'undefined' && window.innerWidth < 1024 ? 'bottom' : 'right';
    } catch {
      return 'right';
    }
  });
  const [rightPanelMode, setRightPanelMode] = useState<'workbench' | 'solver'>('workbench');
  const [workbenchAddNodeId, setWorkbenchAddNodeId] = useState<string>('bld:electrolyzer');
  const [workbenchAddedToast, setWorkbenchAddedToast] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
  const [mobileLegendOpen, setMobileLegendOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem('oni_wiki_panel_visible', String(showSidePanel));
    } catch {
      // ignore storage errors
    }
  }, [showSidePanel]);

  useEffect(() => {
    try {
      localStorage.setItem('oni_wiki_panel_dock', panelDock);
    } catch {
      // ignore storage errors
    }
  }, [panelDock]);

  // Mind-Map progressive exploration, hub portization & clean focus defaults
  const [graphViewMode, setGraphViewMode] = useState<'mindmap' | 'full'>('mindmap');
  const [portizeCommonMaterials, setPortizeCommonMaterials] = useState<boolean>(true);
  const [mindMapVisibleIds, setMindMapVisibleIds] = useState<Set<string>>(() => new Set());
  const [promotedHubIds, setPromotedHubIds] = useState<Set<string>>(() => new Set());
  const [focusBreadcrumb, setFocusBreadcrumb] = useState<Array<{ id: string; label: string }>>([]);
  const [mindMapNotice, setMindMapNotice] = useState<string | null>(null);

  // Ego-graph & chain expansion state (supports 1~6 hop causal chains + directional tracing)
  const [egoSearch, setEgoSearch] = useState<string>('');
  const [egoNodeId, setEgoNodeId] = useState<string>('mat:steel');
  const [egoDepth, setEgoDepth] = useState<number>(2);
  const [egoDirection, setEgoDirection] = useState<EgoDirection>('both');
  const [respectDlcInPreset, setRespectDlcInPreset] = useState<boolean>(true);
  const [respectDlcInEgo, setRespectDlcInEgo] = useState<boolean>(false);
  const [workbenchExtendHops, setWorkbenchExtendHops] = useState<number>(1);
  const [workbenchDirection, setWorkbenchDirection] = useState<EgoDirection>('both');
  const [highlightHops, setHighlightHops] = useState<number>(4);

  // Interactive canvas state
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    WIKI_SUBGRAPH_PRESETS[0].focusNodeId,
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  // Default Clean Focus Mode: hide static edge rate labels unless hovering/selecting a node
  const [showAllEdgeLabels, setShowAllEdgeLabels] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(0.9);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const didDragRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const nativeFullscreenActiveRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Module Designer (Bidirectional Ratio Solver) state
  const [ratioDirection, setRatioDirection] = useState<'upstream' | 'downstream'>('upstream');
  const [ratioScope, setRatioScope] = useState<'full' | 'subgraph'>('full');
  const [ratioTargetId, setRatioTargetId] = useState<string>(
    WIKI_SUBGRAPH_PRESETS[0].defaultTargetNodeId,
  );
  const [ratioTargetAmount, setRatioTargetAmount] = useState<number>(
    WIKI_SUBGRAPH_PRESETS[0].defaultTargetRate,
  );
  const [routeOverrides, setRouteOverrides] = useState<Record<string, string>>({});

  // Export & feedback UI state
  const [exportFormat, setExportFormat] = useState<'none' | 'mermaid' | 'dot'>('none');
  const [copiedFlag, setCopiedFlag] = useState<boolean>(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [syncedToColony, setSyncedToColony] = useState<boolean>(false);

  // React to handoff from Geyser Calculator ("用此泉设计下游模块")
  useEffect(() => {
    if (!externalSeed) return;
    setRatioDirection(externalSeed.direction);
    setRatioScope('full');
    setRatioTargetId(externalSeed.nodeId);
    setRatioTargetAmount(externalSeed.amount);
    setRouteOverrides({});
    setSelectedNodeId(externalSeed.nodeId);
    setRightPanelMode('solver');
    setExploreMode('solution');
    setPan({ x: 0, y: 0 });
    setZoom(0.92);
  }, [externalSeed]);

  const dlcNameMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.shortName])),
    [],
  );

  const [hideTransportPanel, setHideTransportPanel] = usePersistedBoolean(
    UI_PREF_KEYS.HIDE_TRANSPORT_ESTIMATOR,
    true,
  );

  const activeBuildingMap = useMemo(
    () => getActiveBuildingMap(enabledDlcs),
    [enabledDlcs],
  );
  const irEnabled = useMemo(() => isIndustrialRevEnabled(enabledDlcs), [enabledDlcs]);

  const availableSubgraphPresets = useMemo(
    () =>
      WIKI_SUBGRAPH_PRESETS.filter(
        (p) => !p.dlcRequired.includes('industrial_rev') || irEnabled,
      ),
    [irEnabled],
  );

  const availableDlcShortcuts = useMemo(
    () =>
      DLC_FULL_ROUTE_SHORTCUTS.filter(
        (sc) => sc.dlcId !== 'industrial_rev' || irEnabled,
      ),
    [irEnabled],
  );

  const nodeMap = useMemo(
    () => new Map(dataset.nodes.map((n) => [n.id, n])),
    [dataset.nodes],
  );

  const filteredPresets = useMemo(() => {
    if (presetDomainFilter === 'all') return availableSubgraphPresets;
    return availableSubgraphPresets.filter((p) => p.domain === presetDomainFilter);
  }, [presetDomainFilter, availableSubgraphPresets]);

  const activePreset = useMemo(
    () =>
      availableSubgraphPresets.find((p) => p.id === selectedPresetId) ||
      availableSubgraphPresets[0],
    [selectedPresetId, availableSubgraphPresets],
  );

  // Full DLC-filtered dataset pool for full-Wiki pathfinding
  const fullDlcPool = useMemo(() => {
    const allowedIds = new Set(
      dataset.nodes.filter((n) => enabledDlcs.includes(n.dlc)).map((n) => n.id),
    );
    const nodes = dataset.nodes.filter((n) => allowedIds.has(n.id));
    const edges = dataset.edges.filter((e) => allowedIds.has(e.source) && allowedIds.has(e.target));
    return { nodes, edges };
  }, [dataset, enabledDlcs]);

  // DLCs present inside the active preset (for showing which DLC routes are included)
  const activePresetDlcCounts = useMemo(() => {
    const idSet = new Set(activePreset.nodeIds);
    const counts = new Map<DlcId, number>();
    for (const n of dataset.nodes) {
      if (!idSet.has(n.id)) continue;
      counts.set(n.dlc, (counts.get(n.dlc) || 0) + 1);
    }
    return counts;
  }, [activePreset, dataset.nodes]);

  // Preset or Ego subgraph pool (full candidate pool before mind-map progressive slicing)
  const presetOrEgoSubgraph = useMemo(() => {
    if (exploreMode === 'ego') {
      return extractEgoSubgraph(
        dataset,
        egoNodeId,
        egoDepth,
        enabledDlcs,
        respectDlcInEgo,
        egoDirection,
        egoDirection === 'both' ? 110 : 140,
      );
    }
    const idSet = new Set(activePreset.nodeIds);
    const isDedicatedDlcPreset = activePreset.dlcRequired.length > 1;
    const nodes = dataset.nodes.filter(
      (n) =>
        idSet.has(n.id) &&
        (!respectDlcInPreset ||
          enabledDlcs.includes(n.dlc) ||
          (isDedicatedDlcPreset && activePreset.dlcRequired.includes(n.dlc))),
    );
    const presentIds = new Set(nodes.map((n) => n.id));
    const edges = dataset.edges.filter(
      (e) => presentIds.has(e.source) && presentIds.has(e.target),
    );
    return { nodes, edges, truncated: false };
  }, [
    exploreMode,
    dataset,
    activePreset,
    egoNodeId,
    egoDepth,
    egoDirection,
    enabledDlcs,
    respectDlcInPreset,
    respectDlcInEgo,
  ]);

  // Curated root anchors for the active preset (exempt from common-hub collapsing & safe-collapse protection)
  const rootAnchorIds = useMemo(() => {
    if (exploreMode === 'ego') return new Set<string>([egoNodeId]);
    const poolIds = new Set(presetOrEgoSubgraph.nodes.map((n) => n.id));
    const roots = (
      activePreset.mindMapRoots && activePreset.mindMapRoots.length > 0
        ? activePreset.mindMapRoots
        : [activePreset.focusNodeId]
    ).filter((id) => poolIds.has(id));
    return new Set<string>(roots.length > 0 ? roots : [activePreset.focusNodeId]);
  }, [exploreMode, egoNodeId, activePreset, presetOrEgoSubgraph.nodes]);

  // Re-initialize Mind-Map starter nodes cleanly whenever the selected preset changes
  useEffect(() => {
    const initial = buildInitialMindMapIds(
      activePreset,
      presetOrEgoSubgraph.nodes,
      presetOrEgoSubgraph.edges,
      true,
    );
    setMindMapVisibleIds(initial);
    setPromotedHubIds(new Set());
    setFocusBreadcrumb([]);
  }, [selectedPresetId, dataset]);

  // Active persistent custom module
  const activeCustomModule = useMemo(
    () =>
      customModules.find((m) => m.id === activeCustomModuleId) ||
      customModules[0] ||
      createBlankCustomModule('industrial', '我的自定义模块 #1'),
    [customModules, activeCustomModuleId],
  );

  // Flat view of activeCustomModule units for unified canvas & right-panel rendering
  const workbenchEntries = useMemo<WorkbenchEntry[]>(() => {
    const list: WorkbenchEntry[] = [];
    for (const g of activeCustomModule.geysers) {
      list.push({
        uid: g.instanceId,
        nodeId: `gey:${g.geyserId}`,
        nodeType: 'geyser',
        count: g.count,
        geotunerCount: g.geotunerCount || 0,
        fissureStageMode: g.fissureStageMode,
      });
    }
    for (const b of activeCustomModule.buildings) {
      list.push({
        uid: b.instanceId,
        nodeId: `bld:${b.buildingId}`,
        nodeType: 'building',
        count: b.count,
        uptimePercent: b.uptimePercent,
        autoDutyFromFlow: b.autoDutyFromFlow,
        autoDutyBasis: b.autoDutyBasis,
        autoDutyMaterialId: b.autoDutyMaterialId,
        enabledStages: b.enabledStages,
        selectedFuelId: b.selectedFuelId,
        supportEnabled: b.supportEnabled,
      });
    }
    for (const c of activeCustomModule.critters) {
      list.push({
        uid: c.uid,
        nodeId: `crt:${c.critterId}`,
        nodeType: 'critter',
        count: c.count,
        dietId: c.dietId,
        tameHappy: c.tameHappy,
        aquaticGroomed: c.aquaticGroomed,
        eggMode: c.eggMode,
        processingOptions: c.processingOptions,
      });
    }
    for (const p of activeCustomModule.plants) {
      list.push({
        uid: p.uid,
        nodeId: `plt:${p.plantId}`,
        nodeType: 'plant',
        count: p.count,
        plantWild: p.wild,
        plantFlowerPot: p.flowerPot,
        plantCritterBoost: p.critterBoost,
        plantFarmerTouch: p.farmerTouch,
      });
    }
    return list;
  }, [activeCustomModule]);

  // Compute Custom Module Workbench live math directly from activeCustomModule
  const workbenchAnalysis = useMemo(
    () =>
      computeCustomModuleAnalysis(
        activeCustomModule,
        1.0,
        enabledDlcs,
        stochasticYieldMode,
      ),
    [activeCustomModule, enabledDlcs, stochasticYieldMode],
  );

  const workbenchSuppliedMaterialIds = useMemo(() => {
    const s = new Set<string>();
    for (const row of workbenchAnalysis.allRows) {
      if (row.produced > 0.001) s.add(row.materialId);
    }
    for (const pf of activeCustomModule.presetFlows || []) {
      if (pf.direction === 'input' && pf.amountPerCycle > 0) s.add(pf.materialId);
    }
    return s;
  }, [workbenchAnalysis.allRows, activeCustomModule.presetFlows]);

  const workbenchCountMap = useMemo(
    () => getCustomModuleNodeCountMap(activeCustomModule),
    [activeCustomModule],
  );

  // Run Bidirectional Module Ratio Solver
  const ratioAnalysis = useMemo(() => {
    const pool = ratioScope === 'full' ? fullDlcPool : presetOrEgoSubgraph;
    return solveGraphChainRatios(
      pool.nodes,
      pool.edges,
      ratioTargetId,
      ratioTargetAmount,
      ratioDirection,
      routeOverrides,
    );
  }, [
    ratioScope,
    fullDlcPool,
    presetOrEgoSubgraph,
    ratioTargetId,
    ratioTargetAmount,
    ratioDirection,
    routeOverrides,
  ]);

  // Build candidate visible graph BEFORE common-material portization
  const rawVisibleGraph = useMemo(() => {
    if (exploreMode === 'workbench' && workbenchEntries.length > 0) {
      const unitIds = workbenchEntries.map((e) => e.nodeId);
      if (workbenchExtendHops <= 1) {
        const unitSet = new Set<string>(unitIds);
        const connectedMatIds = new Set<string>();
        for (const e of dataset.edges) {
          if (unitSet.has(e.source)) connectedMatIds.add(e.target);
          if (unitSet.has(e.target)) connectedMatIds.add(e.source);
        }
        const finalIds = new Set<string>([...unitSet, ...connectedMatIds]);
        const nodes = dataset.nodes.filter((n) => finalIds.has(n.id));
        const edges = dataset.edges.filter(
          (e) =>
            finalIds.has(e.source) &&
            finalIds.has(e.target) &&
            (unitSet.has(e.source) || unitSet.has(e.target)),
        );
        if (nodes.length > 0) return { nodes, edges, truncated: false };
      } else {
        const expanded = extractEgoSubgraph(
          dataset,
          unitIds,
          workbenchExtendHops,
          enabledDlcs,
          false,
          workbenchDirection,
          120,
        );
        if (expanded.nodes.length > 0) return expanded;
      }
    }
    if (exploreMode === 'solution' && ratioAnalysis) {
      const stageIds = new Set<string>(ratioAnalysis.stages.map((s) => s.node.id));
      stageIds.add(ratioAnalysis.targetNode.id);
      const pool = ratioScope === 'full' ? fullDlcPool : presetOrEgoSubgraph;
      const connectedMatIds = new Set<string>();
      for (const e of pool.edges) {
        if (stageIds.has(e.source)) connectedMatIds.add(e.target);
        if (stageIds.has(e.target)) connectedMatIds.add(e.source);
      }
      const finalIds = new Set<string>([...stageIds, ...connectedMatIds]);
      const nodes = pool.nodes.filter((n) => finalIds.has(n.id));
      const edges = pool.edges.filter(
        (e) =>
          finalIds.has(e.source) &&
          finalIds.has(e.target) &&
          (stageIds.has(e.source) || stageIds.has(e.target)),
      );
      if (nodes.length > 0) return { nodes, edges, truncated: false };
    }
    if (exploreMode === 'preset' && graphViewMode === 'mindmap' && mindMapVisibleIds.size > 0) {
      // Allow nodes in preset pool PLUS any cross-pool nodes expanded via byproduct exploration
      const nodes = dataset.nodes.filter((n) => mindMapVisibleIds.has(n.id));
      const present = new Set(nodes.map((n) => n.id));
      const edges = dataset.edges.filter(
        (e) => present.has(e.source) && present.has(e.target),
      );
      if (nodes.length > 0) return { nodes, edges, truncated: false };
    }
    return presetOrEgoSubgraph;
  }, [
    exploreMode,
    graphViewMode,
    mindMapVisibleIds,
    workbenchEntries,
    workbenchExtendHops,
    workbenchDirection,
    dataset,
    enabledDlcs,
    ratioAnalysis,
    ratioScope,
    fullDlcPool,
    presetOrEgoSubgraph,
  ]);

  // Apply Common-Material Portization (collapses spiderweb utility hubs into lightweight inline card ports)
  const portizedHubIds = useMemo(() => {
    const exempt = new Set<string>(rootAnchorIds);
    if (exploreMode === 'solution') exempt.add(ratioTargetId);
    if (exploreMode === 'ego') exempt.add(egoNodeId);
    return computePortizedHubSet(
      rawVisibleGraph.nodes,
      portizeCommonMaterials && exploreMode !== 'solution',
      promotedHubIds,
      exempt,
    );
  }, [
    rawVisibleGraph.nodes,
    portizeCommonMaterials,
    exploreMode,
    promotedHubIds,
    rootAnchorIds,
    ratioTargetId,
    egoNodeId,
  ]);

  const visibleGraph = useMemo(() => {
    if (portizedHubIds.size === 0) return rawVisibleGraph;
    const nodes = rawVisibleGraph.nodes.filter((n) => !portizedHubIds.has(n.id));
    const present = new Set(nodes.map((n) => n.id));
    const edges = rawVisibleGraph.edges.filter(
      (e) => present.has(e.source) && present.has(e.target),
    );
    return { nodes, edges, truncated: rawVisibleGraph.truncated };
  }, [rawVisibleGraph, portizedHubIds]);

  // Effective full pool that includes the active DLC's nodes even if user toggled off that DLC in top bar
  const effectiveFullPool = useMemo(() => {
    const allowedDlcs = new Set<DlcId>(enabledDlcs);
    if (activePreset.dlcRequired.length > 1) {
      for (const d of activePreset.dlcRequired) allowedDlcs.add(d);
    }
    const nodes = dataset.nodes.filter((n) => allowedDlcs.has(n.dlc));
    const present = new Set(nodes.map((n) => n.id));
    const edges = dataset.edges.filter((e) => present.has(e.source) && present.has(e.target));
    return { nodes, edges };
  }, [dataset, enabledDlcs, activePreset.dlcRequired]);

  // Build per-card inline byproduct tags, common-input ports, expand/collapse handles & dynamic heights
  const cardMetaMap = useMemo(
    () =>
      buildNodeCardMetaMap({
        renderedNodes: visibleGraph.nodes,
        renderedEdges: visibleGraph.edges,
        poolNodes: presetOrEgoSubgraph.nodes,
        poolEdges: presetOrEgoSubgraph.edges,
        fullDlcNodes: effectiveFullPool.nodes,
        fullDlcEdges: effectiveFullPool.edges,
        portizedHubIds,
        rootAnchorIds,
        portizeCommonMaterials: portizeCommonMaterials && exploreMode !== 'solution',
        promotedHubIds,
        timeUnit,
      }),
    [
      visibleGraph.nodes,
      visibleGraph.edges,
      presetOrEgoSubgraph.nodes,
      presetOrEgoSubgraph.edges,
      effectiveFullPool.nodes,
      effectiveFullPool.edges,
      portizedHubIds,
      rootAnchorIds,
      portizeCommonMaterials,
      exploreMode,
      promotedHubIds,
      timeUnit,
    ],
  );

  // Anchor-lock refs: preserve existing node order & keep the clicked node 100% still on screen when expanding!
  const prevLayoutPosRef = useRef<Map<string, PositionedGraphNode>>(new Map());
  const pendingAnchorRef = useRef<{ nodeId: string; oldX: number; oldY: number } | null>(null);

  // Crossing-minimized Barycenter Layered Layout with dynamic card heights & incremental order stability
  const layout = useMemo(
    () =>
      computeBarycenterLayout(
        visibleGraph.nodes,
        visibleGraph.edges,
        cardMetaMap,
        prevLayoutPosRef.current,
      ),
    [visibleGraph.nodes, visibleGraph.edges, cardMetaMap],
  );

  // Synchronously compensate pan BEFORE browser paint so the clicked node never jumps on screen!
  useLayoutEffect(() => {
    const anchor = pendingAnchorRef.current;
    if (anchor) {
      const newPos = layout.positions.get(anchor.nodeId);
      if (newPos) {
        const dx = (anchor.oldX - newPos.x) * zoom;
        const dy = (anchor.oldY - newPos.y) * zoom;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
        }
      }
      pendingAnchorRef.current = null;
    }
    prevLayoutPosRef.current = layout.positions;
  }, [layout, zoom]);

  const lockNodeAnchor = (anchorId?: string) => {
    if (!anchorId) return;
    const pos = layout.positions.get(anchorId);
    if (pos) {
      pendingAnchorRef.current = { nodeId: anchorId, oldX: pos.x, oldY: pos.y };
    }
  };

  // Active solution node lookup (for showing live exact counts directly on graph nodes!)
  const solutionCountMap = useMemo(() => {
    const map = new Map<string, number>();
    if (ratioAnalysis) {
      for (const s of ratioAnalysis.stages) {
        map.set(s.node.id, s.exactCount);
      }
    }
    return map;
  }, [ratioAnalysis]);

  const activeFocusId = hoveredNodeId || selectedNodeId;

  // Multi-hop causal chain highlighting around activeFocusId (walks upstream & downstream separately)
  const highlightedChain = useMemo(() => {
    const nodes = new Set<string>();
    const edges = new Set<string>();
    if (!activeFocusId) return { nodes, edges };

    nodes.add(activeFocusId);
    const inAdj = new Map<string, WikiGraphEdge[]>();
    const outAdj = new Map<string, WikiGraphEdge[]>();
    for (const e of visibleGraph.edges) {
      const outL = outAdj.get(e.source);
      if (outL) outL.push(e);
      else outAdj.set(e.source, [e]);
      const inL = inAdj.get(e.target);
      if (inL) inL.push(e);
      else inAdj.set(e.target, [e]);
    }

    let upFrontier = new Set<string>([activeFocusId]);
    const visitedUp = new Set<string>([activeFocusId]);
    for (let step = 0; step < highlightHops; step++) {
      const next = new Set<string>();
      for (const cur of upFrontier) {
        for (const e of inAdj.get(cur) || []) {
          edges.add(e.id);
          nodes.add(e.source);
          if (!visitedUp.has(e.source)) {
            visitedUp.add(e.source);
            next.add(e.source);
          }
        }
      }
      upFrontier = next;
      if (upFrontier.size === 0) break;
    }

    let downFrontier = new Set<string>([activeFocusId]);
    const visitedDown = new Set<string>([activeFocusId]);
    for (let step = 0; step < highlightHops; step++) {
      const next = new Set<string>();
      for (const cur of downFrontier) {
        for (const e of outAdj.get(cur) || []) {
          edges.add(e.id);
          nodes.add(e.target);
          if (!visitedDown.has(e.target)) {
            visitedDown.add(e.target);
            next.add(e.target);
          }
        }
      }
      downFrontier = next;
      if (downFrontier.size === 0) break;
    }

    return { nodes, edges };
  }, [activeFocusId, visibleGraph.edges, highlightHops]);

  // Build edge geometries & collision-free top-layer labels
  const renderedEdges = useMemo(() => {
    const pairCount = new Map<string, number>();
    const pairSeen = new Map<string, number>();

    for (const edge of visibleGraph.edges) {
      const key =
        edge.source < edge.target
          ? `${edge.source}|${edge.target}`
          : `${edge.target}|${edge.source}`;
      pairCount.set(key, (pairCount.get(key) || 0) + 1);
    }

    const items: Array<{
      edge: WikiGraphEdge;
      d: string;
      highlighted: boolean;
      inSolution: boolean;
      strokeColor: string;
      labelCandidate: PlacedEdgeLabel;
    }> = [];

    const allPositioned = Array.from(layout.positions.values());
    const usedBypassLanes: Array<{ colStart: number; colEnd: number; y: number }> = [];

    for (const edge of visibleGraph.edges) {
      const sPos = layout.positions.get(edge.source);
      const tPos = layout.positions.get(edge.target);
      if (!sPos || !tPos) continue;

      const pairKey =
        edge.source < edge.target
          ? `${edge.source}|${edge.target}`
          : `${edge.target}|${edge.source}`;
      const totalPair = pairCount.get(pairKey) || 1;
      const idxInPair = pairSeen.get(pairKey) || 0;
      pairSeen.set(pairKey, idxInPair + 1);
      const curveOffset = totalPair > 1 ? (idxInPair - (totalPair - 1) / 2) * 34 : 0;

      const isBackward = sPos.col >= tPos.col;
      let d = '';
      let labelPt = { x: 0, y: 0 };

      const fullText = edge.note
        ? edge.note
        : formatRate(edge.ratePerCycle, edge.materialId, timeUnit);
      const labelBox = formatEdgeLabelBox(fullText);

      if (isBackward) {
        const x1 = sPos.x + sPos.w / 2;
        const y1 = sPos.y + sPos.h;
        const x2 = tPos.x + tPos.w / 2;
        const y2 = tPos.y + tPos.h;
        const arcDrop = Math.max(y1, y2) + 58 + Math.abs(curveOffset);
        d = `M ${x1} ${y1} C ${x1} ${arcDrop}, ${x2} ${arcDrop}, ${x2} ${y2}`;
        labelPt = evalCubicBezier(0.5, x1, y1, x1, arcDrop, x2, arcDrop, x2, y2);
      } else {
        // Connect forward edges cleanly at the card body center (below header-docked expand handles!)
        const x1 = sPos.x + sPos.w;
        const y1 = sPos.y + Math.min(sPos.h - 14, Math.round(GRAPH_BASE_H * 0.62));
        const x2 = tPos.x;
        const y2 = tPos.y + Math.min(tPos.h - 14, Math.round(GRAPH_BASE_H * 0.62));
        const colSpan = tPos.col - sPos.col;

        // Check if this multi-column skip edge (span >= 2) would pass through any intermediate card!
        let routedViaBypass = false;
        if (colSpan >= 2) {
          const midObstacles = allPositioned.filter(
            (p) => p.col > sPos.col && p.col < tPos.col,
          );
          const isBlocked = midObstacles.some((obs) => {
            const obsCenterX = obs.x + obs.w / 2;
            const frac = Math.max(0, Math.min(1, (obsCenterX - x1) / Math.max(1, x2 - x1)));
            const directY = y1 + (y2 - y1) * frac;
            return directY >= obs.y - 24 && directY <= obs.y + obs.h + 24;
          });

          if (isBlocked && midObstacles.length > 0) {
            // Project all intermediate cards onto Y forbidden intervals & merge them to find guaranteed clear rails
            const intervals = midObstacles
              .map((obs) => ({ start: obs.y - 26, end: obs.y + obs.h + 26 }))
              .sort((a, b) => a.start - b.start);
            const merged: Array<{ start: number; end: number }> = [];
            for (const iv of intervals) {
              const last = merged[merged.length - 1];
              if (!last || iv.start > last.end + 10) {
                merged.push({ ...iv });
              } else {
                last.end = Math.max(last.end, iv.end);
              }
            }

            // Collect candidate obstacle-free horizontal rails (above top, between gaps, below bottom)
            const candidateLanes: number[] = [];
            const topLane = merged[0].start - 14;
            if (topLane >= 22) candidateLanes.push(topLane);
            for (let i = 0; i < merged.length - 1; i++) {
              const gapTop = merged[i].end;
              const gapBottom = merged[i + 1].start;
              if (gapBottom - gapTop >= 12) {
                candidateLanes.push((gapTop + gapBottom) / 2);
              }
            }
            candidateLanes.push(merged[merged.length - 1].end + 14);

            const idealY = (y1 + y2) / 2 + curveOffset;
            let bestLane = candidateLanes[0];
            let bestDist = Infinity;
            for (const cand of candidateLanes) {
              // Slightly prefer lanes not already occupied by another overlapping skip edge
              const crowding = usedBypassLanes.filter(
                (u) =>
                  u.colStart < tPos.col &&
                  u.colEnd > sPos.col &&
                  Math.abs(u.y - cand) < 22,
              ).length;
              const dist = Math.abs(cand - idealY) + crowding * 45;
              if (dist < bestDist) {
                bestDist = dist;
                bestLane = cand;
              }
            }

            // Stagger slightly if another overlapping skip edge already took this exact rail
            const sameRailCount = usedBypassLanes.filter(
              (u) =>
                u.colStart < tPos.col &&
                u.colEnd > sPos.col &&
                Math.abs(u.y - bestLane) < 18,
            ).length;
            const goingUp = bestLane < (y1 + y2) / 2;
            let laneY = bestLane + (goingUp ? -sameRailCount * 22 : sameRailCount * 22);
            if (laneY < 20) {
              laneY = merged[merged.length - 1].end + 14 + sameRailCount * 22;
            }
            usedBypassLanes.push({ colStart: sPos.col, colEnd: tPos.col, y: laneY });

            const portShift = laneY < (y1 + y2) / 2 ? -9 : 9;
            const sy = Math.max(sPos.y + 24, Math.min(sPos.y + sPos.h - 10, y1 + portShift));
            const ty = Math.max(tPos.y + 24, Math.min(tPos.y + tPos.h - 10, y2 + portShift));
            const railStart = x1 + 108;
            const railEnd = x2 - 108;

            d = `M ${x1} ${sy} C ${x1 + 58} ${sy}, ${x1 + 48} ${laneY}, ${railStart} ${laneY} L ${railEnd} ${laneY} C ${x2 - 48} ${laneY}, ${x2 - 58} ${ty}, ${x2} ${ty}`;
            labelPt = { x: (railStart + railEnd) / 2, y: laneY };
            routedViaBypass = true;
          }
        }

        if (!routedViaBypass) {
          const dx = Math.max(64, (x2 - x1) * 0.42);
          const cx1 = x1 + dx;
          const cy1 = y1 + curveOffset;
          const cx2 = x2 - dx;
          const cy2 = y2 + curveOffset;
          d = `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
          const tVal = totalPair > 1 ? 0.42 + (idxInPair / Math.max(1, totalPair - 1)) * 0.16 : 0.5;
          labelPt = evalCubicBezier(tVal, x1, y1, cx1, cy1, cx2, cy2, x2, y2);

          // Clamp label X cleanly inside the open horizontal corridor between source & target cards
          const minX = x1 + labelBox.w / 2 + 4;
          const maxX = x2 - labelBox.w / 2 - 4;
          if (minX <= maxX) {
            labelPt.x = Math.max(minX, Math.min(maxX, labelPt.x));
          } else {
            labelPt.x = (x1 + x2) / 2;
          }
        }
      }

      const inSolution =
        solutionCountMap.has(edge.source) || solutionCountMap.has(edge.target);
      const highlighted = highlightedChain.edges.has(edge.id);

      const strokeColor =
        edge.relation === 'produces'
          ? '#00E676'
          : edge.relation === 'grazes'
            ? '#2DD4BF'
            : edge.relation === 'phase_change'
              ? '#A78BFA'
              : edge.relation === 'mutates'
                ? '#F472B6'
                : '#00D2FF';

      items.push({
        edge,
        d,
        highlighted,
        inSolution,
        strokeColor,
        labelCandidate: {
          edge,
          text: fullText,
          lines: labelBox.lines,
          x: labelPt.x,
          y: labelPt.y,
          w: labelBox.w,
          h: labelBox.h,
          highlighted,
          color: strokeColor,
        },
      });
    }

    // Only place labels that should be shown, then run vertical collision avoidance
    const visibleLabels = items
      .filter((it) => showAllEdgeLabels || it.highlighted || exploreMode === 'solution')
      .map((it) => it.labelCandidate);
    const resolvedLabels = resolveLabelCollisions(visibleLabels);

    return { items, resolvedLabels };
  }, [
    visibleGraph.edges,
    layout.positions,
    highlightedChain,
    solutionCountMap,
    timeUnit,
    showAllEdgeLabels,
    exploreMode,
  ]);

  // Selected node detail
  const selectedNode = nodeMap.get(selectedNodeId) || visibleGraph.nodes[0] || null;
  const selectedIncoming = useMemo(
    () => (selectedNode ? dataset.edges.filter((e) => e.target === selectedNode.id) : []),
    [dataset.edges, selectedNode],
  );
  const selectedOutgoing = useMemo(
    () => (selectedNode ? dataset.edges.filter((e) => e.source === selectedNode.id) : []),
    [dataset.edges, selectedNode],
  );

  // Target selector list (supports full Wiki or current subgraph)
  const selectableTargets = useMemo(() => {
    const pool = ratioScope === 'full' ? fullDlcPool.nodes : visibleGraph.nodes;
    // Order: Materials -> Geysers -> Buildings -> Critters -> Plants
    const typeRank: Record<WikiNodeType, number> = {
      material: 0,
      geyser: 1,
      building: 2,
      critter: 3,
      plant: 4,
    };
    return [...pool].sort(
      (a, b) => typeRank[a.type] - typeRank[b.type] || a.label.localeCompare(b.label, 'zh-CN'),
    );
  }, [ratioScope, fullDlcPool.nodes, visibleGraph.nodes]);

  const targetNodeOptions = useMemo(
    () => buildWikiNodePickerOptions(selectableTargets, activeBuildingMap),
    [selectableTargets, activeBuildingMap],
  );

  const flashMindMapNotice = (msg: string) => {
    setMindMapNotice(msg);
    setTimeout(() => {
      setMindMapNotice((cur) => (cur === msg ? null : cur));
    }, 2800);
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = WIKI_SUBGRAPH_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    prevLayoutPosRef.current = new Map();
    pendingAnchorRef.current = null;
    setExploreMode('preset');
    setSelectedPresetId(preset.id);
    setSelectedNodeId(preset.focusNodeId);
    setRatioTargetId(preset.defaultTargetNodeId);
    setRatioTargetAmount(preset.defaultTargetRate);
    setRatioDirection('upstream');
    setRouteOverrides({});
    setPan({ x: 0, y: 0 });
    setZoom(0.9);
  };

  const handleSelectDlcFullRoute = (presetId: string) => {
    setPresetDomainFilter('all');
    handleSelectPreset(presetId);
    setTimeout(() => handleFitToView(), 60);
  };

  const handleResetMindMap = () => {
    prevLayoutPosRef.current = new Map();
    pendingAnchorRef.current = null;
    const initial = buildInitialMindMapIds(
      activePreset,
      presetOrEgoSubgraph.nodes,
      presetOrEgoSubgraph.edges,
      portizeCommonMaterials,
    );
    setExploreMode('preset');
    setGraphViewMode('mindmap');
    setMindMapVisibleIds(initial);
    setPromotedHubIds(new Set());
    setFocusBreadcrumb([]);
    setSelectedNodeId(activePreset.focusNodeId);
    setTimeout(() => handleFitToView(), 50);
    flashMindMapNotice(`已重置为起点（${initial.size} 个核心节点）`);
  };

  const handleExpandNodeSide = (nodeId: string, side: 'up' | 'down') => {
    const meta = cardMetaMap.get(nodeId);
    if (!meta) return;
    const candidates = side === 'up' ? meta.unexpandedUpIds : meta.unexpandedDownIds;
    if (candidates.length === 0) return;

    // Lock the clicked node at its exact current screen position before expanding!
    lockNodeAnchor(nodeId);

    const toAdd = candidates.slice(0, 4);
    setExploreMode('preset');
    setGraphViewMode('mindmap');
    setMindMapVisibleIds((prev) => {
      const base =
        prev.size > 0
          ? new Set(prev)
          : new Set(visibleGraph.nodes.map((n) => n.id));
      base.add(nodeId);
      for (const id of toAdd) base.add(id);
      return base;
    });
    setSelectedNodeId(nodeId);
    flashMindMapNotice(
      `已展开「${getNodeLabelShort(nodeId, nodeMap)}」${side === 'up' ? '上游' : '下游'} +${toAdd.length} 项${
        candidates.length > toAdd.length ? `（还有 ${candidates.length - toAdd.length} 项可继续展开）` : ''
      }`,
    );
  };

  const handleCollapseNodeSide = (nodeId: string, side: 'up' | 'down') => {
    const next = computeDirectionCollapse(
      nodeId,
      side,
      mindMapVisibleIds,
      rootAnchorIds,
      visibleGraph.edges,
    );
    const removed = mindMapVisibleIds.size - next.size;
    if (removed > 0) {
      lockNodeAnchor(nodeId);
      setMindMapVisibleIds(next);
      flashMindMapNotice(`已收起「${getNodeLabelShort(nodeId, nodeMap)}」${side === 'up' ? '上游' : '下游'} ${removed} 个独有分支`);
    }
  };

  const handleExpandOneLayer = () => {
    lockNodeAnchor(selectedNodeId || visibleGraph.nodes[0]?.id);
    setExploreMode('preset');
    setGraphViewMode('mindmap');
    const next = new Set<string>(
      mindMapVisibleIds.size > 0
        ? mindMapVisibleIds
        : visibleGraph.nodes.map((n) => n.id),
    );
    let added = 0;
    const cap = 18;
    for (const node of visibleGraph.nodes) {
      const meta = cardMetaMap.get(node.id);
      if (!meta) continue;
      for (const id of [...meta.unexpandedDownIds, ...meta.unexpandedUpIds]) {
        if (added >= cap) break;
        if (!next.has(id)) {
          next.add(id);
          added++;
        }
      }
      if (added >= cap) break;
    }
    if (added === 0) {
      flashMindMapNotice('当前视野内所有非端口关联均已展开');
      return;
    }
    setMindMapVisibleIds(next);
    flashMindMapNotice(`已向外展开一层（新增 ${added} 个节点）`);
  };

  /**
   * Click-to-Explore a Byproduct (or Portized Common Material):
   * Materializes ONLY the clicked material node beside its source/consumer card (never flooding
   * the canvas with unrelated sources), focuses it, and lets the user expand its uses (+M▶) or
   * alternative upstream sources (◀+N) on demand—or re-root into a clean dedicated map.
   */
  const handleExploreByproduct = (materialNodeId: string, sourceConverterId?: string) => {
    const matNode = nodeMap.get(materialNodeId);
    if (!matNode) return;

    // Anchor on the card the user just clicked so it stays steady under their cursor!
    lockNodeAnchor(sourceConverterId || selectedNodeId || materialNodeId);

    const nextVisibleIds = new Set<string>(
      exploreMode === 'preset' && graphViewMode === 'mindmap' && mindMapVisibleIds.size > 0
        ? mindMapVisibleIds
        : visibleGraph.nodes.map((n) => n.id),
    );
    nextVisibleIds.add(materialNodeId);
    if (sourceConverterId && nodeMap.has(sourceConverterId)) {
      nextVisibleIds.add(sourceConverterId);
    }

    setExploreMode('preset');
    setGraphViewMode('mindmap');
    setPromotedHubIds((prev) => {
      const next = new Set(prev);
      next.add(materialNodeId);
      return next;
    });
    setMindMapVisibleIds(nextVisibleIds);
    setSelectedNodeId(materialNodeId);

    const shortLabel = getNodeLabelShort(materialNodeId, nodeMap);
    setFocusBreadcrumb((prev) => {
      const nextList = [...prev];
      if (nextList.length === 0 && selectedNodeId && selectedNodeId !== materialNodeId) {
        nextList.push({
          id: selectedNodeId,
          label: getNodeLabelShort(selectedNodeId, nodeMap),
        });
      }
      const existingIdx = nextList.findIndex((item) => item.id === materialNodeId);
      if (existingIdx >= 0) {
        return nextList.slice(0, existingIdx + 1);
      }
      return [...nextList, { id: materialNodeId, label: shortLabel }].slice(-6);
    });

    flashMindMapNotice(
      `已展开「${shortLabel}」：点击该卡左上 ◀+N 查看其他来源，右上 +M▶ 查看下游用途`,
    );
  };

  const handleReRootMindMap = (centerNodeId: string) => {
    const centerNode = nodeMap.get(centerNodeId);
    if (!centerNode) return;
    prevLayoutPosRef.current = new Map();
    pendingAnchorRef.current = null;
    const { nextVisibleIds } = computeByproductExploration({
      materialNodeId: centerNodeId,
      currentVisibleIds: new Set<string>([centerNodeId]),
      poolNodes: presetOrEgoSubgraph.nodes,
      poolEdges: presetOrEgoSubgraph.edges,
      fullDlcNodes: effectiveFullPool.nodes,
      fullDlcEdges: effectiveFullPool.edges,
      maxPerSide: 3,
    });
    setExploreMode('preset');
    setGraphViewMode('mindmap');
    if (centerNode.type === 'material') {
      setPromotedHubIds(new Set([centerNodeId]));
    }
    setMindMapVisibleIds(nextVisibleIds);
    setSelectedNodeId(centerNodeId);
    setTimeout(() => handleFitToView(), 50);
    flashMindMapNotice(`已切换「${getNodeLabelShort(centerNodeId, nodeMap)}」为全新中心导图`);
  };

  const handleSelectPresetDomain = (dom: 'all' | ModuleDomain) => {
    setPresetDomainFilter(dom);
    if (dom !== 'all' && activePreset.domain !== dom) {
      const first = WIKI_SUBGRAPH_PRESETS.find((p) => p.domain === dom);
      if (first) handleSelectPreset(first.id);
    }
  };

  const patchActiveCustomModule = (updater: (cur: UserCustomModule) => UserCustomModule) => {
    const exists = customModules.some((m) => m.id === activeCustomModule.id);
    if (!exists) {
      const next = updater(activeCustomModule);
      onChangeCustomModules([next, ...customModules]);
      onSelectCustomModule(next.id);
      return;
    }
    onChangeCustomModules(
      customModules.map((m) =>
        m.id === activeCustomModule.id
          ? { ...updater(m), updatedAt: new Date().toISOString() }
          : m,
      ),
    );
  };

  const handleCreateNewBlankModule = (domain?: ModuleDomain) => {
    const dom = domain || activeCustomModule.domain || 'industrial';
    const nextNum = customModules.length + 1;
    const created = createBlankCustomModule(dom, `我的自定义模块 #${nextNum}`);
    onChangeCustomModules([created, ...customModules]);
    onSelectCustomModule(created.id);
    setRightPanelMode('workbench');
    setWorkbenchAddedToast(`已新建空白模块：${created.name}`);
    setTimeout(() => setWorkbenchAddedToast(null), 1800);
  };

  const handleAddNodeToWorkbench = (node: WikiGraphNode, countOverride?: number) => {
    if (node.type === 'material') return;
    const converterType: WorkbenchEntry['nodeType'] = node.type;
    setRightPanelMode('workbench');
    const ts = Date.now();
    const rand = Math.random().toString(36).slice(2, 5);

    patchActiveCustomModule((cur) => {
      if (converterType === 'building') {
        const bId = node.id.replace(/^bld:/, '');
        const existing = cur.buildings.find((b) => b.buildingId === bId);
        if (existing) {
          return {
            ...cur,
            buildings: cur.buildings.map((b) =>
              b.instanceId === existing.instanceId
                ? { ...b, count: Number((b.count + (countOverride || 1)).toFixed(2)) }
                : b,
            ),
          };
        }
        const bSpec = activeBuildingMap[bId];
        const supportsAutoDuty = Boolean(
          bSpec?.logisticsSpec &&
            ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
              bSpec.logisticsSpec.role,
            ),
        );
        return {
          ...cur,
          buildings: [
            ...cur.buildings,
            {
              instanceId: `ub-${ts}-${rand}`,
              buildingId: bId,
              count: countOverride || 1,
              uptimePercent: bSpec ? Math.round(bSpec.defaultUptime * 100) : 100,
              autoDutyFromFlow: supportsAutoDuty,
              supportEnabled: false,
              supportStacks: 1,
            },
          ],
        };
      }

      if (converterType === 'critter') {
        const cId = node.id.replace(/^crt:/, '');
        const existing = cur.critters.find((c) => c.critterId === cId);
        if (existing) {
          return {
            ...cur,
            critters: cur.critters.map((c) =>
              c.uid === existing.uid
                ? { ...c, count: Number((c.count + (countOverride || 1)).toFixed(2)) }
                : c,
            ),
          };
        }
        const cSpec = CRITTER_MAP[cId];
        const defaultCnt = cSpec
          ? Math.max(1, Math.min(8, Math.floor(96 / Math.max(1, cSpec.tilesPerCritter))))
          : 8;
        return {
          ...cur,
          critters: [
            ...cur.critters,
            {
              uid: `uc-${ts}-${rand}`,
              critterId: cId,
              dietId: cSpec?.diets[0]?.id || '',
              count: countOverride || defaultCnt,
              tameHappy: true,
              aquaticGroomed: Boolean(cSpec?.isAquatic),
            },
          ],
        };
      }

      if (converterType === 'plant') {
        const pId = node.id.replace(/^plt:/, '');
        const existing = cur.plants.find((p) => p.plantId === pId);
        if (existing) {
          return {
            ...cur,
            plants: cur.plants.map((p) =>
              p.uid === existing.uid
                ? { ...p, count: Number((p.count + (countOverride || 1)).toFixed(2)) }
                : p,
            ),
          };
        }
        return {
          ...cur,
          plants: [
            ...cur.plants,
            {
              uid: `up-${ts}-${rand}`,
              plantId: pId,
              count: countOverride || 6,
              wild: false,
            },
          ],
        };
      }

      // Geyser
      const gId = node.id.replace(/^gey:/, '');
      const existing = cur.geysers.find((g) => g.geyserId === gId);
      if (existing) {
        return {
          ...cur,
          geysers: cur.geysers.map((g) =>
            g.instanceId === existing.instanceId
              ? { ...g, count: g.count + (countOverride || 1) }
              : g,
          ),
        };
      }
      const matched = analyzedGeysers.find((g) => g.geyserId === gId);
      const base = matched
        ? { ...matched, instanceId: `ug-${ts}-${rand}`, count: countOverride || 1 }
        : { ...createDefaultGeyserInstance(gId), instanceId: `ug-${ts}-${rand}`, count: countOverride || 1 };
      return {
        ...cur,
        geysers: [...cur.geysers, base],
      };
    });

    setWorkbenchAddedToast(`已加入「${activeCustomModule.name}」：${node.label}`);
    setTimeout(() => setWorkbenchAddedToast(null), 1800);
  };

  const handleUpdateWorkbenchEntry = (
    entry: WorkbenchEntry,
    patch: Partial<WorkbenchEntry>,
  ) => {
    patchActiveCustomModule((cur) => {
      if (entry.nodeType === 'building') {
        return {
          ...cur,
          buildings: cur.buildings.map((b) =>
            b.instanceId === entry.uid
              ? {
                  ...b,
                  buildingId:
                    patch.nodeId !== undefined
                      ? patch.nodeId.replace(/^bld:/, '')
                      : b.buildingId,
                  count: patch.count !== undefined ? patch.count : b.count,
                  uptimePercent:
                    patch.uptimePercent !== undefined ? patch.uptimePercent : b.uptimePercent,
                  autoDutyFromFlow:
                    patch.autoDutyFromFlow !== undefined
                      ? patch.autoDutyFromFlow
                      : patch.uptimePercent !== undefined
                        ? false
                        : b.autoDutyFromFlow,
                  autoDutyBasis:
                    patch.autoDutyBasis !== undefined ? patch.autoDutyBasis : b.autoDutyBasis,
                  autoDutyMaterialId:
                    patch.autoDutyMaterialId !== undefined
                      ? patch.autoDutyMaterialId
                      : b.autoDutyMaterialId,
                  enabledStages:
                    patch.enabledStages !== undefined ? patch.enabledStages : b.enabledStages,
                  selectedFuelId:
                    patch.selectedFuelId !== undefined ? patch.selectedFuelId : b.selectedFuelId,
                  supportEnabled:
                    patch.supportEnabled !== undefined ? patch.supportEnabled : b.supportEnabled,
                }
              : b,
          ),
        };
      }
      if (entry.nodeType === 'critter') {
        return {
          ...cur,
          critters: cur.critters.map((c) =>
            c.uid === entry.uid
              ? {
                  ...c,
                  count: patch.count !== undefined ? patch.count : c.count,
                  dietId: patch.dietId !== undefined ? patch.dietId : c.dietId,
                  tameHappy: patch.tameHappy !== undefined ? patch.tameHappy : c.tameHappy,
                  aquaticGroomed:
                    patch.aquaticGroomed !== undefined ? patch.aquaticGroomed : c.aquaticGroomed,
                  eggMode: patch.eggMode !== undefined ? patch.eggMode : c.eggMode,
                  processingOptions:
                    patch.processingOptions !== undefined
                      ? patch.processingOptions
                      : c.processingOptions,
                }
              : c,
          ),
        };
      }
      if (entry.nodeType === 'plant') {
        return {
          ...cur,
          plants: cur.plants.map((p) =>
            p.uid === entry.uid
              ? {
                  ...p,
                  count: patch.count !== undefined ? patch.count : p.count,
                  wild: patch.plantWild !== undefined ? patch.plantWild : p.wild,
                  flowerPot:
                    patch.plantFlowerPot !== undefined ? patch.plantFlowerPot : p.flowerPot,
                  critterBoost:
                    patch.plantCritterBoost !== undefined
                      ? patch.plantCritterBoost
                      : p.critterBoost,
                  farmerTouch:
                    patch.plantFarmerTouch !== undefined ? patch.plantFarmerTouch : p.farmerTouch,
                }
              : p,
          ),
        };
      }
      return {
        ...cur,
        geysers: cur.geysers.map((g) =>
          g.instanceId === entry.uid
            ? {
                ...g,
                count: patch.count !== undefined ? Math.max(1, Math.round(patch.count)) : g.count,
                geotunerCount:
                  patch.geotunerCount !== undefined ? patch.geotunerCount : g.geotunerCount,
                fissureStageMode:
                  patch.fissureStageMode !== undefined
                    ? patch.fissureStageMode
                    : g.fissureStageMode,
              }
            : g,
        ),
      };
    });
  };

  const handleRemoveWorkbenchEntry = (entry: WorkbenchEntry) => {
    patchActiveCustomModule((cur) => {
      if (entry.nodeType === 'building') {
        return { ...cur, buildings: cur.buildings.filter((b) => b.instanceId !== entry.uid) };
      }
      if (entry.nodeType === 'critter') {
        return { ...cur, critters: cur.critters.filter((c) => c.uid !== entry.uid) };
      }
      if (entry.nodeType === 'plant') {
        return { ...cur, plants: cur.plants.filter((p) => p.uid !== entry.uid) };
      }
      return { ...cur, geysers: cur.geysers.filter((g) => g.instanceId !== entry.uid) };
    });
  };

  const handleLoadSolverToWorkbench = () => {
    if (!ratioAnalysis || ratioAnalysis.stages.length === 0) return;
    const ts = Date.now();
    const hasCritter = ratioAnalysis.stages.some((s) => s.node.type === 'critter');
    const hasPlant = ratioAnalysis.stages.some((s) => s.node.type === 'plant');
    const inferredDomain: ModuleDomain =
      hasCritter && hasPlant
        ? 'hybrid'
        : hasCritter
          ? 'ranching'
          : hasPlant
            ? 'farming'
            : 'industrial';

    const created = createBlankCustomModule(
      inferredDomain,
      `${ratioAnalysis.targetNode.label} 模块设计`,
    );

    for (let i = 0; i < ratioAnalysis.stages.length; i++) {
      const st = ratioAnalysis.stages[i];
      if (st.node.type === 'building') {
        const bId = st.node.id.replace(/^bld:/, '');
        created.buildings.push({
          instanceId: `ub-${ts}-${i}`,
          buildingId: bId,
          count: Math.max(1, st.ceilCount),
          uptimePercent: Math.min(
            100,
            Math.max(10, Math.round((st.exactCount / Math.max(1, st.ceilCount)) * 100)),
          ),
          supportEnabled: false,
          supportStacks: 1,
        });
      } else if (st.node.type === 'critter') {
        const cId = st.node.id.replace(/^crt:/, '');
        const cSpec = CRITTER_MAP[cId];
        created.critters.push({
          uid: `uc-${ts}-${i}`,
          critterId: cId,
          dietId: cSpec?.diets[0]?.id || '',
          count: Math.max(1, st.ceilCount),
          tameHappy: true,
          aquaticGroomed: Boolean(cSpec?.isAquatic),
        });
      } else if (st.node.type === 'plant') {
        created.plants.push({
          uid: `up-${ts}-${i}`,
          plantId: st.node.id.replace(/^plt:/, ''),
          count: Math.max(1, st.ceilCount),
          wild: false,
        });
      } else if (st.node.type === 'geyser') {
        const gId = st.node.id.replace(/^gey:/, '');
        const matched = analyzedGeysers.find((g) => g.geyserId === gId);
        const base = matched
          ? { ...matched, instanceId: `ug-${ts}-${i}`, count: Math.max(1, st.ceilCount) }
          : { ...createDefaultGeyserInstance(gId), instanceId: `ug-${ts}-${i}`, count: Math.max(1, st.ceilCount) };
        created.geysers.push(base);
      }
    }

    onChangeCustomModules([created, ...customModules]);
    onSelectCustomModule(created.id);
    setRightPanelMode('workbench');
    setExploreMode('workbench');
    setPan({ x: 0, y: 0 });
    setZoom(0.88);
  };

  const activeWorkbenchLink = useMemo(
    () => includedModules.find((l) => l.moduleId === activeCustomModule.id) || null,
    [includedModules, activeCustomModule.id],
  );

  const handleSyncWorkbenchToColony = () => {
    if (onLinkModuleToColony) {
      const res = onLinkModuleToColony(activeCustomModule.id, workbenchAnalysis.requiredDlcs);
      if (!res) return;
      if (res.status === 'already_linked' && onJumpToLedger) {
        onJumpToLedger();
        return;
      }
      setSyncedToColony(true);
      setTimeout(() => setSyncedToColony(false), 2200);
      return;
    }

    const bldEntries: BuildingEntry[] = activeCustomModule.buildings.map((b) => ({
      ...b,
      instanceId: makeUniqueInstanceId('wb-b'),
    }));
    const ranchEntries: RanchEntry[] = activeCustomModule.critters.map((c) => ({
      instanceId: makeUniqueInstanceId('wb-r'),
      critterId: c.critterId,
      dietId: c.dietId,
      count: Math.max(1, Math.round(c.count)),
      tameHappy: c.tameHappy,
      aquaticGroomed: c.aquaticGroomed,
      plantMode: 'domestic',
    }));
    const geyserEntries: GeyserInstance[] = activeCustomModule.geysers.map((g) => ({
      ...g,
      instanceId: makeUniqueInstanceId('wb-g'),
    }));
    if (bldEntries.length === 0 && ranchEntries.length === 0 && geyserEntries.length === 0) return;
    onImportBuildingsToColony(bldEntries, workbenchAnalysis.requiredDlcs, {
      ranches: ranchEntries,
      geysers: geyserEntries,
    });
    setSyncedToColony(true);
    setTimeout(() => setSyncedToColony(false), 2200);
  };

  // Searchable converter nodes for quick-add picker in Workbench
  const workbenchConverterNodes = useMemo(() => {
    const list = dataset.nodes.filter((n) => n.type !== 'material');
    const rank: Record<WikiNodeType, number> = {
      geyser: 0,
      building: 1,
      critter: 2,
      plant: 3,
      material: 4,
    };
    return [...list].sort(
      (a, b) => rank[a.type] - rank[b.type] || a.label.localeCompare(b.label, 'zh-CN'),
    );
  }, [dataset.nodes]);

  const workbenchNodeOptions = useMemo(
    () => buildWikiNodePickerOptions(workbenchConverterNodes, activeBuildingMap),
    [workbenchConverterNodes, activeBuildingMap],
  );

  const handleSetAsDesignerTarget = (
    node: WikiGraphNode,
    direction: 'upstream' | 'downstream',
  ) => {
    setRightPanelMode('solver');
    setRatioDirection(direction);
    setRatioScope('full');
    setRatioTargetId(node.id);
    setRouteOverrides({});
    if (node.type === 'material') {
      setRatioTargetAmount(node.id === 'mat:power_bank' ? 10 : 600);
    } else {
      setRatioTargetAmount(1);
    }
  };

  // Search results for Ego explorer
  const egoSearchResults = useMemo(() => {
    const q = egoSearch.trim().toLowerCase();
    if (!q) return dataset.nodes.slice(0, 14);
    return dataset.nodes
      .filter(
        (n) =>
          n.label.toLowerCase().includes(q) ||
          n.enLabel.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q),
      )
      .slice(0, 18);
  }, [dataset.nodes, egoSearch]);

  // Export handlers
  const handleDownloadExternalJson = async () => {
    const serialized = JSON.stringify(dataset, null, 2);
    if (hideFileDownload) {
      let ok = false;
      if (onCopyText) {
        try {
          ok = Boolean(await onCopyText(serialized));
        } catch {
          ok = false;
        }
      }
      if (!ok && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(serialized);
          ok = true;
        } catch {
          ok = false;
        }
      }
      setUploadStatus(
        ok
          ? '已复制图谱 JSON 到剪贴板（小黑盒宿主已禁用浏览器文件下载）'
          : '复制图谱 JSON 失败，请通过顶部「导出与导入」面板复制配置',
      );
      return;
    }
    const blob = new Blob([serialized], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oni-u60-wiki-graph-v${dataset.schemaVersion}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadExternalJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = validateExternalGraphJson(String(reader.result || ''));
      if (res.ok) {
        onLoadExternalDataset(res.dataset);
        setUploadStatus(`已加载外置图谱：${res.dataset.nodes.length} 节点 / ${res.dataset.edges.length} 连线`);
      } else {
        setUploadStatus(`导入失败：${res.error}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const exportText = useMemo(() => {
    if (exportFormat === 'mermaid') {
      return exportSubgraphMermaid(visibleGraph.nodes, visibleGraph.edges, timeUnit);
    }
    if (exportFormat === 'dot') {
      return exportSubgraphDot(visibleGraph.nodes, visibleGraph.edges, timeUnit);
    }
    return '';
  }, [exportFormat, visibleGraph.nodes, visibleGraph.edges, timeUnit]);

  const handleCopyExport = async () => {
    if (!exportText) return;
    let ok = false;
    if (onCopyText) {
      try {
        ok = Boolean(await onCopyText(exportText));
      } catch {
        ok = false;
      }
    }
    if (!ok && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(exportText);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedFlag(true);
      setTimeout(() => setCopiedFlag(false), 1800);
    }
  };

  const handleSyncBuildingsToColony = () => {
    if (!ratioAnalysis) return;
    const entries: BuildingEntry[] = [];
    const reqDlcs = new Set<DlcId>(['base']);

    for (const stage of ratioAnalysis.stages) {
      if (stage.node.type !== 'building') continue;
      const bId = stage.node.id.replace(/^bld:/, '');
      const recipe = activeBuildingMap[bId];
      if (!recipe) continue;
      reqDlcs.add(recipe.dlc);
      entries.push({
        instanceId: makeUniqueInstanceId(`mod-${bId}`),
        buildingId: bId,
        count: Math.max(1, stage.ceilCount),
        uptimePercent: Math.min(100, Math.max(5, Math.round((stage.exactCount / stage.ceilCount) * 100))),
        supportEnabled: false,
        supportStacks: 1,
      });
    }

    if (entries.length === 0) return;
    onImportBuildingsToColony(entries, Array.from(reqDlcs));
    setSyncedToColony(true);
    setTimeout(() => setSyncedToColony(false), 2200);
  };

  // Deep-trace any node in Ego mode with 4-hop chain
  const handleDeepTraceNode = (node: WikiGraphNode, depth = 4, direction: EgoDirection = 'both') => {
    setEgoNodeId(node.id);
    setSelectedNodeId(node.id);
    setEgoDepth(depth);
    setEgoDirection(direction);
    setExploreMode('ego');
    setPan({ x: 0, y: 0 });
  };

  // Fit entire graph comfortably inside current SVG viewport
  const handleFitToView = () => {
    const svg = svgRef.current;
    if (!svg) {
      setZoom(0.84);
      setPan({ x: 0, y: 0 });
      return;
    }
    const rect = svg.getBoundingClientRect();
    const padX = 56;
    const padY = 88;
    const availW = Math.max(320, rect.width - padX);
    const availH = Math.max(240, rect.height - padY);
    const scaleX = availW / Math.max(1, layout.width);
    const scaleY = availH / Math.max(1, layout.height);
    const nextZoom = Number(Math.max(0.25, Math.min(1.25, Math.min(scaleX, scaleY))).toFixed(2));
    const offsetX = Math.round((rect.width - layout.width * nextZoom) / 2);
    const offsetY = Math.round((rect.height - layout.height * nextZoom) / 2) + 12;
    setZoom(nextZoom);
    setPan({ x: Math.max(16, offsetX), y: Math.max(32, offsetY) });
  };

  // Fullscreen Canvas toggle (supports real Browser Fullscreen API with seamless fixed-viewport fallback)
  const handleToggleCanvasFullscreen = () => {
    if (!isCanvasFullscreen) {
      setIsCanvasFullscreen(true);
      const el = canvasWrapperRef.current;
      if (el && typeof el.requestFullscreen === 'function') {
        el.requestFullscreen()
          .then(() => {
            nativeFullscreenActiveRef.current = true;
          })
          .catch(() => {
            nativeFullscreenActiveRef.current = false;
          });
      }
      setTimeout(() => handleFitToView(), 80);
    } else {
      setIsCanvasFullscreen(false);
      nativeFullscreenActiveRef.current = false;
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCanvasFullscreen) {
        setIsCanvasFullscreen(false);
        nativeFullscreenActiveRef.current = false;
      }
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && nativeFullscreenActiveRef.current) {
        nativeFullscreenActiveRef.current = false;
        setIsCanvasFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [isCanvasFullscreen]);

  // Canvas drag panning & wheel zoom (click blank canvas clears focus dimming)
  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
    setDragging(true);
    didDragRef.current = false;
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      didDragRef.current = true;
    }
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };
  const handleMouseUp = () => {
    if (dragging && !didDragRef.current) {
      setSelectedNodeId('');
    }
    setDragging(false);
  };

  const handleWheelZoom = (e: React.WheelEvent<SVGSVGElement>) => {
    if (!isCanvasFullscreen && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom((z) => Number(Math.max(0.25, Math.min(2.2, z + delta)).toFixed(2)));
  };

  // Native mobile touch gestures: 1-finger pan + 2-finger pinch zoom
  const touchGestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    startDist: number;
    startZoom: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    startDist: 0,
    startZoom: 1,
  });

  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      touchGestureRef.current = {
        mode: 'pinch',
        startX: (t1.clientX + t2.clientX) / 2,
        startY: (t1.clientY + t2.clientY) / 2,
        startPanX: pan.x,
        startPanY: pan.y,
        startDist: Math.max(10, dist),
        startZoom: zoom,
      };
      setDragging(true);
      return;
    }
    if (e.touches.length === 1) {
      if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
      const t = e.touches[0];
      didDragRef.current = false;
      touchGestureRef.current = {
        mode: 'pan',
        startX: t.clientX,
        startY: t.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        startDist: 0,
        startZoom: zoom,
      };
      setDragging(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    const g = touchGestureRef.current;
    if (g.mode === 'pinch' && e.touches.length === 2) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const scale = dist / g.startDist;
      const nextZoom = Number(Math.max(0.25, Math.min(2.2, g.startZoom * scale)).toFixed(2));
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      setZoom(nextZoom);
      setPan({
        x: g.startPanX + (midX - g.startX),
        y: g.startPanY + (midY - g.startY),
      });
      didDragRef.current = true;
      return;
    }
    if (g.mode === 'pan' && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        didDragRef.current = true;
      }
      setPan({
        x: g.startPanX + dx,
        y: g.startPanY + dy,
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 0) {
      touchGestureRef.current.mode = 'none';
      setDragging(false);
    } else if (e.touches.length === 1 && touchGestureRef.current.mode === 'pinch') {
      const t = e.touches[0];
      touchGestureRef.current = {
        mode: 'pan',
        startX: t.clientX,
        startY: t.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        startDist: 0,
        startZoom: zoom,
      };
    }
  };

  const selectedTargetNode = nodeMap.get(ratioTargetId);
  const targetIsMaterial = selectedTargetNode?.type === 'material';

  // Grouped stages for crisp engineering readout
  const groupedStages = useMemo(() => {
    if (!ratioAnalysis) return { buildings: [], critters: [], plants: [], geysers: [] };
    return {
      buildings: ratioAnalysis.stages.filter((s) => s.node.type === 'building'),
      critters: ratioAnalysis.stages.filter((s) => s.node.type === 'critter'),
      plants: ratioAnalysis.stages.filter((s) => s.node.type === 'plant'),
      geysers: ratioAnalysis.stages.filter((s) => s.node.type === 'geyser'),
    };
  }, [ratioAnalysis]);

  return (
    <div className="space-y-4">
      {/* Top Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-oni-text-strong tracking-tight">
              模块设计与关系导图
            </h1>
            <span className="text-xs font-mono text-oni-oxygen">
              · {dataset.nodes.length} 节点 / {dataset.edges.length} 关系
            </span>
            {isExternalDataset && (
              <span className="text-xs text-oni-power">· 外置图谱</span>
            )}
          </div>
          <p className="text-xs text-oni-text-muted mt-0.5">
            点击节点展开上下游并支持一键正逆反推，双击节点直接加入模块工作台。
          </p>
        </div>

        {/* Streamlined Action Toolbar (2 primary toggles + clean More menu) */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto max-w-full">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleUploadExternalJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setShowSidePanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showSidePanel
                ? 'border-oni-border bg-oni-surface hover:border-oni-border-strong text-oni-text-body hover:text-oni-text-strong'
                : 'border-oni-bio/60 bg-oni-bio/15 text-oni-bio hover:bg-oni-bio/25'
            }`}
            title={showSidePanel ? '隐藏侧边计算与反推面板，导图全宽展开' : '展开计算与反推面板'}
          >
            {showSidePanel ? (
              <>
                <PanelRightClose className="w-3.5 h-3.5 text-oni-text-muted" />
                <span>隐藏计算栏</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="w-3.5 h-3.5" />
                <span>展开计算栏 ({workbenchEntries.length})</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleCanvasFullscreen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-oni-oxygen/50 bg-oni-oxygen/10 hover:bg-oni-oxygen/20 text-xs font-semibold text-oni-oxygen transition-colors whitespace-nowrap shrink-0"
            title="全屏沉浸式浏览关系导图（支持滚轮缩放）"
          >
            <Expand className="w-3.5 h-3.5" />
            <span>全屏导图</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-oni-border bg-oni-surface hover:border-oni-border-strong text-xs font-medium text-oni-text-body hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0"
            >
              <span>更多工具</span>
              <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
            </button>

            {moreMenuOpen && (
              <div
                className="absolute right-0 mt-1.5 w-48 rounded-md border border-oni-border bg-oni-surface shadow-xl z-50 py-1 text-xs"
                onMouseLeave={() => setMoreMenuOpen(false)}
              >
                {showSidePanel && (
                  <button
                    type="button"
                    onClick={() => {
                      setPanelDock((d) => (d === 'right' ? 'bottom' : 'right'));
                      setMoreMenuOpen(false);
                    }}
                    className="hidden xl:flex w-full items-center gap-2 px-3 py-2 text-left text-oni-text-body hover:bg-oni-surface-hover hover:text-oni-text-strong"
                  >
                    {panelDock === 'right' ? (
                      <>
                        <PanelBottom className="w-3.5 h-3.5 text-oni-power" />
                        <span>计算栏放底部</span>
                      </>
                    ) : (
                      <>
                        <PanelRight className="w-3.5 h-3.5 text-oni-oxygen" />
                        <span>计算栏放右侧</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onToggleStandalone();
                    setMoreMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-oni-text-body hover:bg-oni-surface-hover hover:text-oni-text-strong"
                >
                  {standaloneMode ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-oni-power" />
                      <span>退出独立大屏</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-oni-oxygen" />
                      <span>独立大屏视图</span>
                    </>
                  )}
                </button>

                <div className="my-1 border-t border-oni-border" />

                <button
                  type="button"
                  onClick={() => {
                    void handleDownloadExternalJson();
                    setMoreMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-oni-text-body hover:bg-oni-surface-hover hover:text-oni-text-strong"
                >
                  <Download className="w-3.5 h-3.5 text-oni-oxygen" />
                  <span>{hideFileDownload ? '复制图谱 JSON' : '导出图谱 JSON'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setMoreMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-oni-text-body hover:bg-oni-surface-hover hover:text-oni-text-strong"
                >
                  <Upload className="w-3.5 h-3.5 text-oni-bio" />
                  <span>加载外置 JSON</span>
                </button>

                {isExternalDataset && (
                  <button
                    type="button"
                    onClick={() => {
                      onResetDataset();
                      setUploadStatus(null);
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-oni-power hover:bg-oni-surface-hover"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>恢复默认图谱</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {uploadStatus && (
        <div className="rounded border border-oni-border bg-oni-surface px-3 py-2 text-xs text-oni-bio">
          {uploadStatus}
        </div>
      )}

      {/* Main Workspace: Interactive SVG Map + Collapsible/Dockable Module Workbench & Solver */}
      <div
        className={
          showSidePanel && panelDock === 'right'
            ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start'
            : 'grid grid-cols-1 gap-5 items-start'
        }
      >
        {/* LEFT / TOP: Interactive Relationship Canvas + Subgraph Selector */}
        <div className={showSidePanel && panelDock === 'right' ? 'xl:col-span-7 space-y-3' : 'space-y-3'}>
          {/* Mode Bar */}
          <div className="rounded-lg border border-oni-border bg-oni-surface p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-md border border-oni-border bg-oni-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setExploreMode('preset')}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    exploreMode === 'preset'
                      ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  专题导图 ({availableSubgraphPresets.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExploreMode('workbench');
                    setRightPanelMode('workbench');
                    setPan({ x: 0, y: 0 });
                    setZoom(0.9);
                  }}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    exploreMode === 'workbench'
                      ? 'bg-oni-bio/20 text-oni-bio font-semibold'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  仅看已搭模块 ({workbenchEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExploreMode('solution');
                    setRightPanelMode('solver');
                    setPan({ x: 0, y: 0 });
                    setZoom(0.92);
                  }}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    exploreMode === 'solution'
                      ? 'bg-oni-power/20 text-oni-power font-semibold'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  仅看反推链路
                </button>
                <button
                  type="button"
                  onClick={() => setExploreMode('ego')}
                  className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    exploreMode === 'ego'
                      ? 'bg-oni-mod/20 text-oni-mod font-semibold'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  全库单点溯源
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <ResponsiveSelect
                  value={String(highlightHops)}
                  onChange={(val) => setHighlightHops(Number(val))}
                  title="选择关联链路高亮跳数"
                  ariaLabel="选中节点时高亮的关联链路层级"
                  options={[
                    { value: '1', label: '高亮 1跳(直连)' },
                    { value: '2', label: '高亮 2跳(1级)' },
                    { value: '4', label: '高亮 4跳(2级)' },
                    { value: '6', label: '高亮 全链路' },
                  ]}
                  className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-body focus:outline-none focus:border-oni-oxygen"
                />
                <button
                  type="button"
                  onClick={() => setShowAllEdgeLabels((v) => !v)}
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-md border text-xs whitespace-nowrap transition-colors ${
                    showAllEdgeLabels
                      ? 'border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                  title="切换显示全部连线数值或仅显示选中节点连线"
                >
                  {showAllEdgeLabels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{showAllEdgeLabels ? '全部数值' : '仅高亮数值'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat(exportFormat === 'mermaid' ? 'none' : 'mermaid')}
                  className={`h-8 px-2.5 rounded-md border text-xs font-mono ${
                    exportFormat === 'mermaid'
                      ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  Mermaid
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat(exportFormat === 'dot' ? 'none' : 'dot')}
                  className={`h-8 px-2.5 rounded-md border text-xs font-mono ${
                    exportFormat === 'dot'
                      ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  DOT
                </button>
              </div>
            </div>

            {exploreMode === 'preset' && (
              <div className="space-y-2.5">
                {/* One-Click Per-DLC 100% Full-Route Panorama Strip */}
                <div className="rounded-md border border-oni-border bg-oni-bg/80 px-3 py-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <span className="font-semibold text-oni-text-body">
                      单 DLC 完整全路线全景图（机械 + 动植物消耗产出循环 + 物质相变）
                    </span>
                    <span className="text-xs text-oni-text-subtle">
                      点击直达对应 DLC 100% 新增实体完整图谱
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {availableDlcShortcuts.map((sc) => {
                      const dlcInfo = DLC_LIST.find((d) => d.id === sc.dlcId);
                      const presetObj = availableSubgraphPresets.find((p) => p.id === sc.presetId);
                      const active = activePreset.id === sc.presetId;
                      const accent = dlcInfo?.accentColor || '#00D2FF';
                      return (
                        <button
                          key={sc.presetId}
                          type="button"
                          onClick={() => handleSelectDlcFullRoute(sc.presetId)}
                          title={`${sc.label}：${sc.badge}`}
                          style={
                            active
                              ? { borderColor: accent, backgroundColor: `${accent}22`, color: 'var(--oni-text-strong)' }
                              : undefined
                          }
                          className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-xs transition-colors whitespace-nowrap ${
                            active
                              ? 'font-semibold'
                              : 'border-oni-border bg-oni-surface-alt text-oni-text-body hover:border-oni-text-subtle hover:text-oni-text-strong'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: accent }}
                          />
                          <span>{sc.label}</span>
                          {presetObj && (
                            <span className="font-mono text-xs text-oni-text-muted">
                              ({presetObj.nodeIds.length})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4-Domain Subgraph Filter Tabs */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSelectPresetDomain('all')}
                    className={`h-7 px-2.5 rounded-md border transition-colors ${
                      presetDomainFilter === 'all'
                        ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    全部专题 ({availableSubgraphPresets.length})
                  </button>
                  {MODULE_DOMAIN_META.map((dom) => {
                    const cnt = availableSubgraphPresets.filter((p) => p.domain === dom.id).length;
                    const active = presetDomainFilter === dom.id;
                    return (
                      <button
                        key={dom.id}
                        type="button"
                        onClick={() => handleSelectPresetDomain(dom.id)}
                        style={active ? { borderColor: dom.accent, color: dom.accent } : undefined}
                        className={`h-7 px-2.5 rounded-md border transition-colors ${
                          active
                            ? 'bg-oni-bg font-semibold'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        {dom.label} ({cnt})
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ResponsiveSelect
                    value={activePreset.id}
                    onChange={handleSelectPreset}
                    title="选择专题关系导图"
                    ariaLabel="选择专题关系导图"
                    options={filteredPresets.map((p) => ({
                      value: p.id,
                      label: p.name,
                      description: p.description,
                    }))}
                    className="flex-1 min-w-0 sm:min-w-[240px] h-8 rounded-md border border-oni-border bg-oni-bg px-3 text-ui font-medium text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-oni-text-muted cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={respectDlcInPreset}
                      onChange={(e) => setRespectDlcInPreset(e.target.checked)}
                      className="accent-[#00D2FF]"
                    />
                    按顶部已启 DLC 过滤基础专题
                  </label>
                </div>

                {/* Per-DLC route coverage strip for the active preset */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-oni-text-subtle">当前视图节点构成：</span>
                  {DLC_LIST.filter((d) => (activePresetDlcCounts.get(d.id) || 0) > 0).map((d) => {
                    const cnt = activePresetDlcCounts.get(d.id) || 0;
                    const isRequired =
                      activePreset.dlcRequired.length > 1 &&
                      activePreset.dlcRequired.includes(d.id);
                    const active = !respectDlcInPreset || enabledDlcs.includes(d.id) || isRequired;
                    return (
                      <span
                        key={d.id}
                        className={`px-2 py-0.5 rounded-md border font-mono text-xs ${
                          active
                            ? 'border-oni-border bg-oni-bg text-oni-text-body'
                            : 'border-oni-border bg-oni-bg-deep text-oni-text-subtle line-through'
                        }`}
                        title={
                          active
                            ? `包含 ${cnt} 个 ${d.name} 节点`
                            : `${d.name} 未在顶部启用（已隐藏 ${cnt} 个节点）`
                        }
                      >
                        <span
                          className="inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle"
                          style={{ backgroundColor: active ? d.accentColor : '#475569' }}
                        />
                        {d.shortName} ({cnt})
                      </span>
                    );
                  })}
                </div>
                <p className="text-xs text-oni-text-muted leading-relaxed">
                  {activePreset.description}
                </p>
              </div>
            )}

            {exploreMode === 'workbench' && (
              <div className="text-xs text-oni-text-body flex flex-wrap items-center justify-between gap-2">
                <span>
                  当前画布展示自定义{' '}
                  <strong className="text-oni-bio">{workbenchEntries.length}</strong> 个模块单元及其上下游关联链路。
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <ResponsiveSelect
                    value={String(workbenchExtendHops)}
                    onChange={(val) => setWorkbenchExtendHops(Number(val))}
                    title="已搭模块链路延伸深度"
                    ariaLabel="已搭模块链路延伸深度"
                    options={[
                      { value: '1', label: '直连输入输出 (1跳)' },
                      { value: '2', label: '延伸上下游 (2跳)' },
                      { value: '3', label: '延伸深层链路 (3跳)' },
                      { value: '4', label: '延伸长链路 (4跳)' },
                    ]}
                    className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-strong"
                  />
                  {workbenchExtendHops > 1 && (
                    <ResponsiveSelect
                      value={workbenchDirection}
                      onChange={(val) => setWorkbenchDirection(val as EgoDirection)}
                      title="链路延伸方向"
                      ariaLabel="延伸方向"
                      options={[
                        { value: 'both', label: '双向延伸' },
                        { value: 'upstream', label: '仅溯源上游 ←' },
                        { value: 'downstream', label: '仅推演下游 →' },
                      ]}
                      className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-strong"
                    />
                  )}
                </div>
              </div>
            )}

            {exploreMode === 'solution' && (
              <div className="text-xs text-oni-text-body flex items-center justify-between gap-2">
                <span>
                  当前画布仅展示自动反推算出的{' '}
                  <strong className="text-oni-power">{visibleGraph.nodes.length}</strong> 个相关节点与{' '}
                  <strong className="text-oni-oxygen">{visibleGraph.edges.length}</strong> 条净流向，节点右上角直接标注精确建造数量。
                </span>
              </div>
            )}

            {exploreMode === 'ego' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={egoSearch}
                      onChange={(e) => setEgoSearch(e.target.value)}
                      placeholder="搜索金属/矿石/间歇泉/动物/建筑（如 精钢、盐水泉、树鼠鱼）..."
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-bg pl-8 pr-3 text-ui text-oni-text-strong placeholder-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                    />
                  </div>
                  <ResponsiveSelect
                    value={String(egoDepth)}
                    onChange={(val) => setEgoDepth(Number(val))}
                    title="选择关联链路深度"
                    ariaLabel="关联链路深度"
                    options={[
                      { value: '1', label: '1跳 · 直接相邻' },
                      { value: '2', label: '2跳 · 1级完整工艺' },
                      { value: '3', label: '3跳 · 1.5级扩展链' },
                      { value: '4', label: '4跳 · 2级深层产线' },
                      { value: '5', label: '5跳 · 2.5级长链路' },
                      { value: '6', label: '6跳 · 3级全景深链' },
                    ]}
                    className="h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                  />
                  <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
                    {(
                      [
                        { id: 'both', label: '双向链路' },
                        { id: 'upstream', label: '仅溯源 ←' },
                        { id: 'downstream', label: '仅推演 →' },
                      ] as const
                    ).map((dir) => (
                      <button
                        key={dir.id}
                        type="button"
                        onClick={() => setEgoDirection(dir.id)}
                        className={`h-7 px-2.5 rounded transition-colors whitespace-nowrap ${
                          egoDirection === dir.id
                            ? 'bg-oni-mod/25 text-oni-mod-soft font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        {dir.label}
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-oni-text-muted cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={respectDlcInEgo}
                      onChange={(e) => setRespectDlcInEgo(e.target.checked)}
                      className="accent-[#00D2FF]"
                    />
                    仅限已启 DLC
                  </label>
                </div>

                {visibleGraph.truncated && (
                  <div className="text-xs text-oni-power bg-oni-power/10 border border-oni-power/30 rounded-md px-3 py-1.5">
                    当前关联节点过多，已优先展示前 {visibleGraph.nodes.length} 个核心因果节点；切换「仅溯源 ←」或「仅推演 →」可追踪更深单向产线。
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {egoSearchResults.map((n) => {
                    const active = egoNodeId === n.id;
                    const st = NODE_STYLE[n.type];
                    const iconMeta = resolveWikiNodeIconMeta(n, activeBuildingMap);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setEgoNodeId(n.id);
                          setSelectedNodeId(n.id);
                          setPan({ x: 0, y: 0 });
                        }}
                        className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-text-strong font-medium'
                            : 'bg-oni-bg border-oni-border text-oni-text-body hover:border-oni-text-subtle'
                        }`}
                      >
                        <EntityIcon
                          category={iconMeta.category}
                          entityId={iconMeta.entityId}
                          iconKey={iconMeta.iconKey}
                          name={n.label}
                          accentColor={st.accent}
                          size={20}
                        />
                        <span>{n.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Interactive SVG Graph Canvas (supports True Fullscreen 100vw×100vh + Wheel Zoom + Fit-to-View) */}
          <div
            ref={canvasWrapperRef}
            className={
              isCanvasFullscreen
                ? 'fixed inset-0 z-50 bg-oni-bg-deep flex flex-col overflow-hidden'
                : 'rounded-md border border-oni-border bg-oni-bg-deep overflow-hidden relative'
            }
          >
            {/* Fullscreen Top Control Bar */}
            {isCanvasFullscreen && (
              <div className="shrink-0 border-b border-oni-border bg-oni-bg px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-20">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-ui font-bold text-oni-text-strong flex items-center gap-1.5">
                    <GitBranch className="w-4 h-4 text-oni-oxygen" />
                    <span>全屏关系导图</span>
                  </span>
                  <div className="inline-flex items-center gap-0.5 rounded-md border border-oni-border bg-oni-bg-deep p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setExploreMode('preset')}
                      className={`h-6 px-2 rounded ${
                        exploreMode === 'preset' ? 'bg-oni-oxygen/20 text-oni-oxygen font-semibold' : 'text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      专题
                    </button>
                    <button
                      type="button"
                      onClick={() => setExploreMode('workbench')}
                      className={`h-6 px-2 rounded ${
                        exploreMode === 'workbench' ? 'bg-oni-bio/20 text-oni-bio font-semibold' : 'text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      已搭模块 ({workbenchEntries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExploreMode('ego')}
                      className={`h-6 px-2 rounded ${
                        exploreMode === 'ego' ? 'bg-oni-mod/20 text-oni-mod-soft font-semibold' : 'text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      单点深链
                    </button>
                  </div>

                  {exploreMode === 'preset' && (
                    <ResponsiveSelect
                      value={activePreset.id}
                      onChange={handleSelectDlcFullRoute}
                      title="切换专题或DLC全路线"
                      ariaLabel="全屏切换专题或DLC全路线"
                      options={availableSubgraphPresets.map((p) => ({
                        value: p.id,
                        label: p.name,
                      }))}
                      className="max-w-full sm:max-w-[280px] h-7 rounded-md border border-oni-border bg-oni-bg-deep px-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                    />
                  )}

                  {exploreMode === 'ego' && (
                    <>
                      <ResponsiveSelect
                        value={String(egoDepth)}
                        onChange={(val) => setEgoDepth(Number(val))}
                        title="链路深度"
                        ariaLabel="全屏链路深度"
                        options={[
                          { value: '1', label: '1跳 · 相邻' },
                          { value: '2', label: '2跳 · 1级' },
                          { value: '3', label: '3跳 · 1.5级' },
                          { value: '4', label: '4跳 · 2级深链' },
                          { value: '5', label: '5跳 · 2.5级' },
                          { value: '6', label: '6跳 · 3级全链' },
                        ]}
                        className="h-7 rounded-md border border-oni-border bg-oni-bg-deep px-2 text-xs text-oni-text-strong"
                      />
                      <ResponsiveSelect
                        value={egoDirection}
                        onChange={(val) => setEgoDirection(val as EgoDirection)}
                        title="链路方向"
                        ariaLabel="全屏链路方向"
                        options={[
                          { value: 'both', label: '双向因果链' },
                          { value: 'upstream', label: '仅溯源上游 ←' },
                          { value: 'downstream', label: '仅推演下游 →' },
                        ]}
                        className="h-7 rounded-md border border-oni-border bg-oni-bg-deep px-2 text-xs text-oni-text-strong"
                      />
                    </>
                  )}

                  {exploreMode === 'workbench' && (
                    <ResponsiveSelect
                      value={String(workbenchExtendHops)}
                      onChange={(val) => setWorkbenchExtendHops(Number(val))}
                      title="模块延伸跳数"
                      ariaLabel="全屏模块延伸跳数"
                      options={[
                        { value: '1', label: '直连 (1跳)' },
                        { value: '2', label: '延伸 (2跳)' },
                        { value: '3', label: '深链 (3跳)' },
                        { value: '4', label: '长链 (4跳)' },
                      ]}
                      className="h-7 rounded-md border border-oni-border bg-oni-bg-deep px-2 text-xs text-oni-text-strong"
                    />
                  )}

                  {exploreMode === 'preset' && (
                    <div className="inline-flex items-center gap-0.5 rounded-md border border-oni-border bg-oni-bg-deep p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setGraphViewMode('mindmap')}
                        className={`inline-flex items-center gap-1 h-6 px-2 rounded whitespace-nowrap ${
                          graphViewMode === 'mindmap'
                            ? 'bg-oni-oxygen/20 text-oni-oxygen font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        <GitFork className="w-3.5 h-3.5" />
                        <span>思维导图</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGraphViewMode('full');
                          setTimeout(() => handleFitToView(), 50);
                        }}
                        className={`h-6 px-2 rounded whitespace-nowrap ${
                          graphViewMode === 'full'
                            ? 'bg-oni-power/20 text-oni-power font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        全景展开
                      </button>
                    </div>
                  )}

                  {exploreMode === 'preset' && graphViewMode === 'mindmap' && (
                    <>
                      <button
                        type="button"
                        onClick={handleExpandOneLayer}
                        className="h-7 px-2.5 rounded-md border border-oni-bio/45 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 text-xs font-medium whitespace-nowrap"
                      >
                        + 展开一层
                      </button>
                      <button
                        type="button"
                        onClick={handleResetMindMap}
                        className="h-7 px-2.5 rounded-md border border-oni-border bg-oni-bg-deep text-oni-text-body hover:text-oni-text-strong text-xs whitespace-nowrap"
                      >
                        重置起点
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setPortizeCommonMaterials((v) => !v)}
                    title="将水、氧气、二氧化碳、沙子等高频公共物质改为卡片内轻端口标签，消除满屏飞线"
                    className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-xs whitespace-nowrap ${
                      portizeCommonMaterials
                        ? 'border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg-deep text-oni-text-muted'
                    }`}
                  >
                    <Link2Off className="w-3.5 h-3.5" />
                    <span>
                      {portizeCommonMaterials
                        ? `端口化公共物质${portizedHubIds.size > 0 ? ` (${portizedHubIds.size})` : ''}`
                        : '显示全部公共物质'}
                    </span>
                  </button>

                  <ResponsiveSelect
                    value={String(highlightHops)}
                    onChange={(val) => setHighlightHops(Number(val))}
                    title="高亮层级"
                    ariaLabel="全屏高亮层级"
                    options={[
                      { value: '1', label: '高亮 1跳' },
                      { value: '2', label: '高亮 2跳' },
                      { value: '4', label: '高亮 4跳' },
                      { value: '6', label: '高亮 全链' },
                    ]}
                    className="h-7 rounded-md border border-oni-border bg-oni-bg-deep px-2 text-xs text-oni-text-body"
                  />

                  <button
                    type="button"
                    onClick={() => setShowAllEdgeLabels((v) => !v)}
                    className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-xs whitespace-nowrap ${
                      showAllEdgeLabels
                        ? 'border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg-deep text-oni-text-muted'
                    }`}
                  >
                    {showAllEdgeLabels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{showAllEdgeLabels ? '全部数值' : '清爽聚焦'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="hidden md:inline font-mono text-xs text-oni-text-subtle mr-1">
                    {visibleGraph.nodes.length} 节点 · {visibleGraph.edges.length} 连线 · 滚轮缩放
                  </span>
                  <button
                    type="button"
                    onClick={handleFitToView}
                    title="一键缩放适配全图"
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border bg-oni-bg-deep text-xs text-oni-text-body hover:text-oni-text-strong"
                  >
                    <Scan className="w-3.5 h-3.5 text-oni-oxygen" />
                    <span>适配全图</span>
                  </button>
                  <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg-deep p-0.5">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.14).toFixed(2))))}
                      aria-label="缩小"
                      className="p-1 text-oni-text-muted hover:text-oni-text-strong"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 font-mono text-xs text-oni-text-body tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.14).toFixed(2))))}
                      aria-label="放大"
                      className="p-1 text-oni-text-muted hover:text-oni-text-strong"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleCanvasFullscreen}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-oni-power hover:bg-oni-power text-oni-on-accent text-xs font-bold"
                  >
                    <Shrink className="w-3.5 h-3.5" />
                    <span>退出全屏 (ESC)</span>
                  </button>
                </div>
              </div>
            )}

            {/* Normal-Mode Mind-Map Control Bar (always visible above canvas when not fullscreen) */}
            {!isCanvasFullscreen && (
              <div className="shrink-0 border-b border-oni-border bg-oni-bg px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-xs max-w-full">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                  {exploreMode === 'preset' && (
                    <div className="inline-flex items-center gap-0.5 rounded-md border border-oni-border bg-oni-bg-deep p-0.5">
                      <button
                        type="button"
                        onClick={() => setGraphViewMode('mindmap')}
                        className={`inline-flex items-center gap-1 h-6 px-2 rounded transition-colors whitespace-nowrap ${
                          graphViewMode === 'mindmap'
                            ? 'bg-oni-oxygen/20 text-oni-oxygen font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        <GitFork className="w-3.5 h-3.5" />
                        <span>思维导图</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGraphViewMode('full');
                          setTimeout(() => handleFitToView(), 50);
                        }}
                        className={`h-6 px-2 rounded transition-colors whitespace-nowrap ${
                          graphViewMode === 'full'
                            ? 'bg-oni-power/20 text-oni-power font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        全景 ({presetOrEgoSubgraph.nodes.length})
                      </button>
                    </div>
                  )}

                  {exploreMode === 'preset' && graphViewMode === 'mindmap' && (
                    <>
                      <button
                        type="button"
                        onClick={handleExpandOneLayer}
                        className="h-7 px-2.5 rounded-md border border-oni-bio/45 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 font-medium whitespace-nowrap transition-colors"
                      >
                        + 展开一层
                      </button>
                      <button
                        type="button"
                        onClick={handleResetMindMap}
                        className="h-7 px-2.5 rounded-md border border-oni-border bg-oni-bg-deep text-oni-text-body hover:text-oni-text-strong whitespace-nowrap transition-colors"
                      >
                        重置起点
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setPortizeCommonMaterials((v) => !v)}
                    title="将水、氧气、二氧化碳、沙子等高频公共物质改为卡片内轻端口标签，大幅减少交叉连线"
                    className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border transition-colors whitespace-nowrap ${
                      portizeCommonMaterials
                        ? 'border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg-deep text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    <Link2Off className="w-3.5 h-3.5 shrink-0" />
                    <span className="sm:hidden">
                      {portizeCommonMaterials
                        ? `端口化${portizedHubIds.size > 0 ? ` (${portizedHubIds.size})` : ''}`
                        : '显示公共物质'}
                    </span>
                    <span className="hidden sm:inline">
                      {portizeCommonMaterials
                        ? `公共物质端口化${portizedHubIds.size > 0 ? ` · 已缩略 ${portizedHubIds.size} 项` : ''}`
                        : '展开全部公共物质'}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-oni-text-muted min-w-0 max-w-full">
                  {selectedNodeId && (
                    <button
                      type="button"
                      onClick={() => handleReRootMindMap(selectedNodeId)}
                      title="以当前选中节点为中心重构一张独立思维导图"
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-mod/45 bg-oni-mod/10 text-oni-mod-soft hover:bg-oni-mod/20 whitespace-nowrap transition-colors max-w-full"
                    >
                      <Crosshair className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate max-w-[160px] sm:max-w-none">
                        以「{getNodeLabelShort(selectedNodeId, nodeMap)}」为中心
                      </span>
                    </button>
                  )}
                  <span className="font-mono tabular-nums text-oni-text-subtle">
                    {visibleGraph.nodes.length} 节点 · {visibleGraph.edges.length} 连线
                  </span>
                </div>
              </div>
            )}

            {/* Exploration Breadcrumb Trail (appears when clicking byproducts / ports to trace chains) */}
            {focusBreadcrumb.length > 0 && (
              <div className="shrink-0 border-b border-oni-border bg-oni-bg-deep px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  <span className="text-oni-text-subtle shrink-0 mr-1">探索轨迹：</span>
                  {focusBreadcrumb.map((crumb, idx) => {
                    const isLast = idx === focusBreadcrumb.length - 1;
                    return (
                      <React.Fragment key={`${crumb.id}-${idx}`}>
                        {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-oni-text-subtle shrink-0" />}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedNodeId(crumb.id);
                            setFocusBreadcrumb((prev) => prev.slice(0, idx + 1));
                          }}
                          className={`px-2 py-0.5 rounded transition-colors truncate max-w-[140px] ${
                            isLast
                              ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                              : 'text-oni-text-body hover:text-oni-text-strong hover:bg-oni-surface'
                          }`}
                        >
                          {crumb.label}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                  {selectedNodeId && (cardMetaMap.get(selectedNodeId)?.unexpandedUpIds.length ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => handleExpandNodeSide(selectedNodeId, 'up')}
                      className="h-6 px-2 rounded-md border border-oni-oxygen/45 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 whitespace-nowrap"
                    >
                      展开其他来源 (◀+{cardMetaMap.get(selectedNodeId)?.unexpandedUpIds.length})
                    </button>
                  )}
                  {selectedNodeId && (cardMetaMap.get(selectedNodeId)?.unexpandedDownIds.length ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => handleExpandNodeSide(selectedNodeId, 'down')}
                      className="h-6 px-2 rounded-md border border-oni-bio/45 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 whitespace-nowrap"
                    >
                      展开用途 (+{cardMetaMap.get(selectedNodeId)?.unexpandedDownIds.length}▶)
                    </button>
                  )}
                  {selectedNodeId && (
                    <button
                      type="button"
                      onClick={() => handleReRootMindMap(selectedNodeId)}
                      className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-mod/45 text-oni-mod-soft hover:bg-oni-mod/15 whitespace-nowrap"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>以此重构新图</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFocusBreadcrumb([])}
                    className="h-6 px-2 text-oni-text-subtle hover:text-oni-text-strong"
                  >
                    清空轨迹
                  </button>
                </div>
              </div>
            )}

            {/* Canvas Body (relative wrapper so floating legend & controls stay cleanly positioned) */}
            <div className={isCanvasFullscreen ? 'relative flex-1 min-h-0' : 'relative'}>
            {/* Floating Legend — collapsible chip on mobile (< md), full strip on desktop (>= md) */}
            <div className="absolute top-2.5 left-2.5 md:top-3 md:left-3 z-10 flex flex-col items-start gap-1.5 max-w-[calc(100%-20px)]">
              <button
                type="button"
                onClick={() => setMobileLegendOpen((v) => !v)}
                className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-oni-bg/92 border border-oni-border text-xs font-medium text-oni-text-body shadow-sm"
              >
                <span className="flex items-center gap-0.5">
                  <span className="w-1.5 h-1.5 rounded-xs bg-oni-oxygen" />
                  <span className="w-1.5 h-1.5 rounded-xs bg-oni-power" />
                  <span className="w-1.5 h-1.5 rounded-xs bg-oni-bio" />
                </span>
                <span>图例</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-oni-text-muted transition-transform ${
                    mobileLegendOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <div
                className={`${
                  mobileLegendOpen ? 'flex' : 'hidden'
                } md:flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-2.5 py-1.5 rounded-md bg-oni-bg/92 border border-oni-border text-xs shadow-sm`}
              >
                {(Object.keys(NODE_STYLE) as WikiNodeType[]).map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 text-oni-text-body whitespace-nowrap">
                    <span
                      className="w-2 h-2 rounded-xs inline-block shrink-0"
                      style={{ backgroundColor: NODE_STYLE[t].border }}
                    />
                    {NODE_STYLE[t].label}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1 text-oni-mod md:border-l md:border-oni-border md:pl-2.5 whitespace-nowrap">
                  <span className="w-3 border-t border-dashed border-oni-mod inline-block shrink-0" />
                  变种演化
                </span>
              </div>
            </div>

            {!isCanvasFullscreen && (
              <div className="absolute bottom-2.5 right-2.5 md:bottom-auto md:top-3 md:right-3 z-10 flex items-center gap-0.5 sm:gap-1 rounded-md bg-oni-bg/92 border border-oni-border p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.14).toFixed(2))))}
                  aria-label="放大导图"
                  className="p-1 text-oni-text-muted hover:text-oni-text-strong"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <span className="px-1 font-mono text-xs text-oni-text-body tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.14).toFixed(2))))}
                  aria-label="缩小导图"
                  className="p-1 text-oni-text-muted hover:text-oni-text-strong"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleFitToView}
                  title="自动缩放适配全图"
                  className="p-1 text-oni-text-muted hover:text-oni-oxygen border-l border-oni-border ml-0.5 pl-1.5"
                >
                  <Scan className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(0.84);
                    setPan({ x: 0, y: 0 });
                  }}
                  title="重置视角"
                  className="p-1 text-oni-text-muted hover:text-oni-text-strong"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowSidePanel((v) => !v)}
                  title={showSidePanel ? '隐藏计算面板（导图全宽）' : '展开计算面板'}
                  className={`hidden lg:inline-flex p-1 border-l border-oni-border ml-0.5 pl-1.5 transition-colors ${
                    showSidePanel
                      ? 'text-oni-text-muted hover:text-oni-text-strong'
                      : 'text-oni-bio hover:text-oni-bio-hover'
                  }`}
                >
                  {showSidePanel ? (
                    <PanelRightClose className="w-3.5 h-3.5" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleToggleCanvasFullscreen}
                  title="全屏展示关系导图"
                  className="p-1 text-oni-mod-soft hover:text-oni-text-strong border-l border-oni-border ml-0.5 pl-1.5"
                >
                  <Expand className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <svg
              ref={svgRef}
              className={`w-full select-none touch-none ${
                isCanvasFullscreen
                  ? 'h-full'
                  : standaloneMode
                    ? showSidePanel && panelDock === 'right'
                      ? 'h-[680px]'
                      : 'h-[740px]'
                    : showSidePanel && panelDock === 'right'
                      ? 'h-[560px]'
                      : 'h-[620px]'
              } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onWheel={handleWheelZoom}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchEnd}
            >
              <defs>
                <pattern id="oni-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                  <path
                    d="M 28 0 L 0 0 0 28"
                    fill="none"
                    stroke="var(--oni-graph-grid)"
                    strokeWidth="1"
                  />
                </pattern>
                <marker
                  id="arrow-green"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--oni-bio)" />
                </marker>
                <marker
                  id="arrow-cyan"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--oni-oxygen)" />
                </marker>
                <marker
                  id="arrow-purple"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--oni-mod)" />
                </marker>
                <marker
                  id="arrow-pink"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--oni-mod)" />
                </marker>
              </defs>

              <rect width="100%" height="100%" fill="url(#oni-grid)" />

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* LAYER 1: All Edge Curves */}
                <g>
                  {renderedEdges.items.map(({ edge, d, highlighted, strokeColor }) => {
                    const marker =
                      edge.relation === 'produces'
                        ? 'url(#arrow-green)'
                        : edge.relation === 'phase_change'
                          ? 'url(#arrow-purple)'
                          : edge.relation === 'mutates'
                            ? 'url(#arrow-pink)'
                            : 'url(#arrow-cyan)';
                    const dimmed = Boolean(activeFocusId) && !highlighted;

                    return (
                      <path
                        key={edge.id}
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={highlighted ? 2.6 : 1.4}
                        strokeDasharray={
                          edge.relation === 'grazes' ||
                          edge.relation === 'phase_change' ||
                          edge.relation === 'mutates'
                            ? '5 4'
                            : undefined
                        }
                        opacity={dimmed ? 0.14 : highlighted ? 1 : 0.65}
                        markerEnd={marker}
                      />
                    );
                  })}
                </g>

                {/* LAYER 2: Dynamic-Height Mind-Map Node Cards (with Expand/Collapse Handles + Clickable Byproduct & Port Tags) */}
                <g>
                  {visibleGraph.nodes.map((node) => {
                    const pos = layout.positions.get(node.id);
                    if (!pos) return null;
                    const w = pos.w || GRAPH_NODE_W;
                    const h = pos.h || GRAPH_BASE_H;
                    const meta = cardMetaMap.get(node.id);
                    const st = NODE_STYLE[node.type];
                    const isSelected = selectedNodeId === node.id;
                    const isRatioTarget = ratioTargetId === node.id;
                    const solvedCount = solutionCountMap.get(node.id);
                    const wbCount = workbenchCountMap.get(node.id);
                    const connectedToFocus =
                      !activeFocusId || highlightedChain.nodes.has(node.id);

                    const upCount = meta?.unexpandedUpIds.length ?? 0;
                    const downCount = meta?.unexpandedDownIds.length ?? 0;
                    const showUpHandle =
                      upCount > 0 ||
                      (exploreMode === 'preset' &&
                        graphViewMode === 'mindmap' &&
                        Boolean(meta?.canCollapseUp));
                    const showDownHandle =
                      downCount > 0 ||
                      (exploreMode === 'preset' &&
                        graphViewMode === 'mindmap' &&
                        Boolean(meta?.canCollapseDown));

                    const byproductTags = meta?.byproductTags ?? [];
                    const commonInputPorts = meta?.commonInputPorts ?? [];
                    const hasByproducts = byproductTags.length > 0;
                    const hasCommonInputs = commonInputPorts.length > 0;
                    const portRowY = GRAPH_BASE_H + (hasByproducts ? 24 : 0);

                    // Compute clean non-overlapping inline x-offsets for clickable byproduct tags
                    const renderedByproducts: Array<{
                      nodeId: string;
                      label: string;
                      fullLabel: string;
                      x: number;
                      tw: number;
                    }> = [];
                    let bypCursor = 42;
                    for (const tag of byproductTags.slice(0, 4)) {
                      const shortTxt =
                        tag.label.length > 5 ? `${tag.label.slice(0, 4)}…` : tag.label;
                      const estW = Math.max(26, shortTxt.length * 10.2 + 8);
                      if (bypCursor + estW > w - 22) break;
                      renderedByproducts.push({
                        nodeId: tag.nodeId,
                        label: shortTxt,
                        fullLabel: nodeMap.get(tag.nodeId)?.label || tag.label,
                        x: bypCursor,
                        tw: estW,
                      });
                      bypCursor += estW + 5;
                    }
                    const hiddenByproductOverflow = byproductTags.length - renderedByproducts.length;

                    // Compute clean non-overlapping inline x-offsets for clickable common input ports
                    const renderedPorts: Array<{
                      nodeId: string;
                      label: string;
                      fullLabel: string;
                      x: number;
                      tw: number;
                    }> = [];
                    let portCursor = 30;
                    for (const tag of commonInputPorts.slice(0, 4)) {
                      const shortTxt =
                        tag.label.length > 5 ? `${tag.label.slice(0, 4)}…` : tag.label;
                      const estW = Math.max(24, shortTxt.length * 10 + 8);
                      if (portCursor + estW > w - 22) break;
                      renderedPorts.push({
                        nodeId: tag.nodeId,
                        label: shortTxt,
                        fullLabel: nodeMap.get(tag.nodeId)?.label || tag.label,
                        x: portCursor,
                        tw: estW,
                      });
                      portCursor += estW + 5;
                    }
                    const hiddenPortOverflow = commonInputPorts.length - renderedPorts.length;

                    return (
                      <g
                        key={node.id}
                        data-node-card="true"
                        transform={`translate(${pos.x}, ${pos.y})`}
                        opacity={connectedToFocus ? 1 : 0.24}
                        className="cursor-pointer"
                        onClick={() => setSelectedNodeId(node.id)}
                        onDoubleClick={() => {
                          if (node.type !== 'material') handleAddNodeToWorkbench(node);
                        }}
                        onMouseEnter={() => setHoveredNodeId(node.id)}
                        onMouseLeave={() => setHoveredNodeId(null)}
                      >
                        {/* Main Card Container */}
                        <rect
                          x={0}
                          y={0}
                          width={w}
                          height={h}
                          rx={6}
                          fill="var(--oni-surface)"
                          stroke={
                            isSelected || isRatioTarget
                              ? 'var(--oni-text-strong)'
                              : wbCount !== undefined
                                ? 'var(--oni-bio)'
                                : st.border
                          }
                          strokeWidth={isSelected || isRatioTarget || wbCount !== undefined ? 2.1 : 1.2}
                        />
                        <rect
                          x={1}
                          y={1}
                          width={w - 2}
                          height={21}
                          rx={5}
                          fill={st.headerBg}
                        />
                        <text
                          x={9}
                          y={15}
                          fill={st.accent}
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="sans-serif"
                        >
                          {st.label} · {dlcNameMap[node.dlc] || node.dlc}
                        </text>

                        {rightPanelMode === 'workbench' && wbCount !== undefined ? (
                          <g transform={`translate(${w - 60}, 3)`}>
                            <rect
                              width={55}
                              height={15}
                              rx={3}
                              fill="var(--oni-bio)"
                            />
                            <text
                              x={27.5}
                              y={11}
                              textAnchor="middle"
                              fill="var(--oni-on-accent)"
                              fontSize="9.5"
                              fontWeight="700"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              入模×{wbCount}
                            </text>
                          </g>
                        ) : (
                          solvedCount !== undefined && (
                            <g transform={`translate(${w - 58}, 3)`}>
                              <rect
                                width={53}
                                height={15}
                                rx={3}
                                fill="var(--oni-power)"
                              />
                              <text
                                x={26.5}
                                y={11}
                                textAnchor="middle"
                                fill="var(--oni-on-accent)"
                                fontSize="9.5"
                                fontWeight="700"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                ×{solvedCount.toFixed(1)}
                              </text>
                            </g>
                          )
                        )}

                        {(() => {
                          const nodeIcon = resolveWikiNodeIconMeta(node, activeBuildingMap);
                          const hasSprite = Boolean(nodeIcon.resolved.url);
                          const textX = hasSprite ? 52 : 9;
                          const maxTitleChars = hasSprite ? 11 : 14;
                          const maxSubChars = hasSprite ? 19 : 22;
                          return (
                            <>
                              {hasSprite && nodeIcon.resolved.url && (
                                <g>
                                  <rect
                                    x={7}
                                    y={27}
                                    width={38}
                                    height={38}
                                    rx={5}
                                    fill="var(--oni-bg)"
                                    stroke={st.border}
                                    strokeOpacity={0.35}
                                    strokeWidth={1}
                                  />
                                  <image
                                    href={nodeIcon.resolved.url}
                                    x={8}
                                    y={28}
                                    width={36}
                                    height={36}
                                    preserveAspectRatio="xMidYMid meet"
                                  />
                                </g>
                              )}
                              <text
                                x={textX}
                                y={43}
                                fill="var(--oni-text-strong)"
                                fontSize="12.5"
                                fontWeight="600"
                                fontFamily="sans-serif"
                              >
                                {node.label.length > maxTitleChars
                                  ? `${node.label.slice(0, maxTitleChars - 1)}…`
                                  : node.label}
                              </text>
                              <text
                                x={textX}
                                y={60}
                                fill="var(--oni-text-muted)"
                                fontSize="10"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {node.powerW
                                  ? `${node.powerW < 0 ? '+' : '-'}${Math.abs(node.powerW)}W`
                                  : node.enLabel.length > maxSubChars
                                    ? `${node.enLabel.slice(0, maxSubChars - 1)}…`
                                    : node.enLabel}
                              </text>
                            </>
                          );
                        })()}

                        {/* Inline Clickable Byproduct Row (click to reveal downstream uses + alternative sources) */}
                        {hasByproducts && (
                          <g>
                            <line
                              x1={6}
                              y1={GRAPH_BASE_H}
                              x2={w - 6}
                              y2={GRAPH_BASE_H}
                              stroke="var(--oni-border)"
                              strokeWidth={1}
                            />
                            <text
                              x={9}
                              y={GRAPH_BASE_H + 15.5}
                              fill="var(--oni-text-muted)"
                              fontSize="9.5"
                              fontFamily="sans-serif"
                            >
                              副产:
                            </text>
                            {renderedByproducts.map((tag) => (
                              <g
                                key={tag.nodeId}
                                transform={`translate(${tag.x}, ${GRAPH_BASE_H + 4})`}
                                className="cursor-pointer"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleExploreByproduct(tag.nodeId, node.id);
                                }}
                              >
                                <title>
                                  点击探查副产物「{tag.fullLabel}」的下游用途与其他来源
                                </title>
                                <rect
                                  x={0}
                                  y={0}
                                  width={tag.tw}
                                  height={16}
                                  rx={2}
                                  fill="var(--oni-power)"
                                  fillOpacity={0.12}
                                  stroke="var(--oni-power)"
                                  strokeOpacity={0.4}
                                  strokeWidth={0.75}
                                />
                                <text
                                  x={tag.tw / 2}
                                  y={11.5}
                                  textAnchor="middle"
                                  fill="var(--oni-power)"
                                  fontSize="9.5"
                                  fontWeight="600"
                                  fontFamily="sans-serif"
                                >
                                  {tag.label}
                                </text>
                              </g>
                            ))}
                            {hiddenByproductOverflow > 0 && (
                              <text
                                x={w - 8}
                                y={GRAPH_BASE_H + 15}
                                textAnchor="end"
                                fill="var(--oni-text-subtle)"
                                fontSize="9"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                +{hiddenByproductOverflow}
                              </text>
                            )}
                          </g>
                        )}

                        {/* Inline Clickable Common Input Port Row (portized utility materials like Water / O2 / Sand) */}
                        {hasCommonInputs && (
                          <g>
                            <line
                              x1={6}
                              y1={portRowY}
                              x2={w - 6}
                              y2={portRowY}
                              stroke="var(--oni-border)"
                              strokeWidth={1}
                            />
                            <text
                              x={9}
                              y={portRowY + 14.5}
                              fill="var(--oni-text-subtle)"
                              fontSize="9.5"
                              fontFamily="sans-serif"
                            >
                              入:
                            </text>
                            {renderedPorts.map((tag) => (
                              <g
                                key={tag.nodeId}
                                transform={`translate(${tag.x}, ${portRowY + 3})`}
                                className="cursor-pointer"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleExploreByproduct(tag.nodeId, node.id);
                                }}
                              >
                                <title>
                                  公共物质端口「{tag.fullLabel}」：点击展开为独立节点并探查其他来源与用途
                                </title>
                                <rect
                                  x={0}
                                  y={0}
                                  width={tag.tw}
                                  height={15}
                                  rx={2}
                                  fill="var(--oni-oxygen)"
                                  fillOpacity={0.12}
                                  stroke="var(--oni-oxygen)"
                                  strokeOpacity={0.38}
                                  strokeWidth={0.75}
                                />
                                <text
                                  x={tag.tw / 2}
                                  y={10.5}
                                  textAnchor="middle"
                                  fill="var(--oni-oxygen)"
                                  fontSize="9.2"
                                  fontWeight="600"
                                  fontFamily="sans-serif"
                                >
                                  {tag.label}
                                </text>
                              </g>
                            ))}
                            {hiddenPortOverflow > 0 && (
                              <text
                                x={w - 8}
                                y={portRowY + 14}
                                textAnchor="end"
                                fill="var(--oni-text-subtle)"
                                fontSize="9"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                +{hiddenPortOverflow}
                              </text>
                            )}
                          </g>
                        )}

                        {/* Left Upstream Expand / Collapse Handle (docked cleanly at top header corner — never blocks middle edge labels!) */}
                        {showUpHandle && (
                          <g
                            transform="translate(-33, 2)"
                            className="cursor-pointer"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (upCount > 0) {
                                handleExpandNodeSide(node.id, 'up');
                              } else {
                                handleCollapseNodeSide(node.id, 'up');
                              }
                            }}
                          >
                            <title>
                              {upCount > 0
                                ? `展开上游关联（还有 ${upCount} 项未展开）`
                                : '收起该节点独有的上游分支'}
                            </title>
                            <rect
                              x={0}
                              y={0}
                              width={34}
                              height={18}
                              rx={4}
                              fill="var(--oni-surface)"
                              stroke={upCount > 0 ? 'var(--oni-oxygen)' : 'var(--oni-border-strong)'}
                              strokeWidth={1.1}
                            />
                            <text
                              x={17}
                              y={12.5}
                              textAnchor="middle"
                              fill={upCount > 0 ? 'var(--oni-oxygen)' : 'var(--oni-text-muted)'}
                              fontSize="9.5"
                              fontWeight="700"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {upCount > 0 ? `◀+${upCount}` : '◀−'}
                            </text>
                          </g>
                        )}

                        {/* Right Downstream Expand / Collapse Handle (docked cleanly at top header corner — never blocks middle edge labels!) */}
                        {showDownHandle && (
                          <g
                            transform={`translate(${w - 1}, 2)`}
                            className="cursor-pointer"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (downCount > 0) {
                                handleExpandNodeSide(node.id, 'down');
                              } else {
                                handleCollapseNodeSide(node.id, 'down');
                              }
                            }}
                          >
                            <title>
                              {downCount > 0
                                ? `展开下游关联（还有 ${downCount} 项未展开）`
                                : '收起该节点独有的下游分支'}
                            </title>
                            <rect
                              x={0}
                              y={0}
                              width={34}
                              height={18}
                              rx={4}
                              fill="var(--oni-surface)"
                              stroke={downCount > 0 ? 'var(--oni-bio)' : 'var(--oni-border-strong)'}
                              strokeWidth={1.1}
                            />
                            <text
                              x={17}
                              y={12.5}
                              textAnchor="middle"
                              fill={downCount > 0 ? 'var(--oni-bio)' : 'var(--oni-text-muted)'}
                              fontSize="9.5"
                              fontWeight="700"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {downCount > 0 ? `+${downCount}▶` : '−▶'}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* LAYER 3 (TOP-MOST): Collision-Free Full Edge Labels (1 or 2 crisp lines, NEVER clipped or covered!) */}
                <g pointerEvents="none">
                  {renderedEdges.resolvedLabels.map((lbl) => {
                    const dimmed = Boolean(activeFocusId) && !lbl.highlighted;
                    const isTwoLines = lbl.lines.length > 1;
                    return (
                      <g
                        key={`lbl:${lbl.edge.id}`}
                        transform={`translate(${lbl.x}, ${lbl.y})`}
                        opacity={dimmed ? 0.25 : 1}
                      >
                        <rect
                          x={-lbl.w / 2}
                          y={-lbl.h / 2}
                          width={lbl.w}
                          height={lbl.h}
                          rx={4}
                          fill="var(--oni-surface)"
                          fillOpacity={0.97}
                          stroke={lbl.highlighted ? lbl.color : 'var(--oni-border-strong)'}
                          strokeWidth={lbl.highlighted ? 1.4 : 0.9}
                        />
                        {isTwoLines ? (
                          <text
                            x={0}
                            textAnchor="middle"
                            fill={lbl.highlighted ? 'var(--oni-text-strong)' : 'var(--oni-text-body)'}
                            fontSize="10"
                            fontWeight={lbl.highlighted ? '600' : '500'}
                            fontFamily="'JetBrains Mono', ui-monospace, 'PingFang SC', 'Microsoft YaHei', sans-serif"
                          >
                            <tspan x={0} y={-3}>
                              {lbl.lines[0]}
                            </tspan>
                            <tspan x={0} y={10.5}>
                              {lbl.lines[1]}
                            </tspan>
                          </text>
                        ) : (
                          <text
                            x={0}
                            y={3.5}
                            textAnchor="middle"
                            fill={lbl.highlighted ? 'var(--oni-text-strong)' : 'var(--oni-text-body)'}
                            fontSize="10.2"
                            fontWeight={lbl.highlighted ? '600' : '500'}
                            fontFamily="'JetBrains Mono', ui-monospace, 'PingFang SC', 'Microsoft YaHei', sans-serif"
                          >
                            {lbl.lines[0]}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </g>
            </svg>

            </div>

            {/* Footer Status Bar (In Fullscreen: also includes selected node quick actions!) */}
            <div className="shrink-0 px-3 py-2 border-t border-oni-border bg-oni-bg flex flex-wrap items-center justify-between gap-2 text-xs text-oni-text-subtle">
              {isCanvasFullscreen && selectedNode ? (
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {(() => {
                    const selIcon = resolveWikiNodeIconMeta(selectedNode, activeBuildingMap);
                    return (
                      <EntityIcon
                        category={selIcon.category}
                        entityId={selIcon.entityId}
                        iconKey={selIcon.iconKey}
                        name={selectedNode.label}
                        accentColor={NODE_STYLE[selectedNode.type].accent}
                        size={28}
                      />
                    );
                  })()}
                  <span
                    className="font-semibold shrink-0"
                    style={{ color: NODE_STYLE[selectedNode.type].accent }}
                  >
                    {NODE_STYLE[selectedNode.type].label}
                  </span>
                  <span className="text-oni-text-subtle">·</span>
                  <span className="font-bold text-oni-text-strong shrink-0">{selectedNode.label}</span>
                  <span className="font-mono text-oni-text-muted shrink-0">
                    上游 {selectedIncoming.length} · 下游 {selectedOutgoing.length}
                  </span>
                  {selectedNode.type !== 'material' && (
                    <button
                      type="button"
                      onClick={() => handleAddNodeToWorkbench(selectedNode)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-oni-bio text-oni-on-accent font-bold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>加入模块</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleReRootMindMap(selectedNode.id)}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-mod/60 bg-oni-mod/15 text-oni-mod-soft hover:bg-oni-mod/25 font-medium"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>以此为中心</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeepTraceNode(selectedNode, 4, 'both')}
                    className="h-7 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium"
                  >
                    深挖 4跳链路
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeepTraceNode(selectedNode, 5, 'upstream')}
                    className="h-7 px-2.5 rounded-md border border-oni-border bg-oni-bg-deep text-oni-text-body hover:text-oni-text-strong font-medium"
                  >
                    溯源上游 ←
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeepTraceNode(selectedNode, 5, 'downstream')}
                    className="h-7 px-2.5 rounded-md border border-oni-border bg-oni-bg-deep text-oni-text-body hover:text-oni-text-strong font-medium"
                  >
                    推演下游 →
                  </button>
                </div>
              ) : (
                <span>
                  点击卡片左右 <strong className="text-oni-oxygen">◀+N</strong> /{' '}
                  <strong className="text-oni-bio">+M▶</strong> 逐层展开 · 点击{' '}
                  <strong className="text-oni-power">副产</strong> /{' '}
                  <strong className="text-oni-oxygen">入</strong> 标签联动探查用途与其他来源 · 点击空白取消聚焦
                </span>
              )}
              <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                {mindMapNotice ? (
                  <span className="text-oni-oxygen font-sans font-semibold">{mindMapNotice}</span>
                ) : workbenchAddedToast ? (
                  <span className="text-oni-bio font-sans font-semibold">{workbenchAddedToast}</span>
                ) : (
                  `当前显示 ${visibleGraph.nodes.length} 节点 · ${visibleGraph.edges.length} 连线`
                )}
                {!isCanvasFullscreen && !showSidePanel && (
                  <button
                    type="button"
                    onClick={() => setShowSidePanel(true)}
                    className="font-sans h-7 px-2.5 rounded-md border border-oni-bio/50 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 text-xs font-medium"
                  >
                    展开计算面板 ({workbenchEntries.length})
                  </button>
                )}
              </span>
            </div>
          </div>

          {/* Code Export Drawer (Mermaid / DOT) */}
          {exportFormat !== 'none' && (
            <div className="rounded-lg border border-oni-border bg-oni-surface p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-ui font-semibold text-oni-text-strong">
                  {exportFormat === 'mermaid'
                    ? 'Mermaid 关系导图源码（可直接粘贴至 Obsidian / Notion / GitHub）'
                    : 'Graphviz DOT 外置导图源码'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyExport}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold"
                >
                  {copiedFlag ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedFlag ? '已复制' : '复制代码'}</span>
                </button>
              </div>
              <textarea
                readOnly
                value={exportText}
                rows={7}
                className="w-full rounded-md border border-oni-border bg-oni-bg p-2.5 font-mono text-xs text-oni-text-body focus:outline-none"
              />
            </div>
          )}

          {/* Selected Node Quick Inspector */}
          {selectedNode && (
            <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3 overflow-hidden">
              {/* Header: Entity icon + Name + compact Wiki external link */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {(() => {
                    const selIcon = resolveWikiNodeIconMeta(selectedNode, activeBuildingMap);
                    return (
                      <EntityIcon
                        category={selIcon.category}
                        entityId={selIcon.entityId}
                        iconKey={selIcon.iconKey}
                        name={selectedNode.label}
                        accentColor={NODE_STYLE[selectedNode.type].accent}
                        size={48}
                        className="mt-0.5 shrink-0"
                      />
                    );
                  })()}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: NODE_STYLE[selectedNode.type].accent }}
                      >
                        {NODE_STYLE[selectedNode.type].label}
                      </span>
                      <span className="text-sm font-bold text-oni-text-strong break-words">
                        {selectedNode.label}
                      </span>
                      <span className="text-xs font-mono text-oni-text-subtle break-all">
                        {selectedNode.enLabel}
                      </span>
                    </div>
                    {selectedNode.wikiNote && (
                      <p className="text-xs text-oni-text-muted mt-1 leading-relaxed break-words">
                        {selectedNode.wikiNote}
                      </p>
                    )}
                  </div>
                </div>

                {selectedNode.wikiUrl && (
                  <a
                    href={selectedNode.wikiUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border text-xs text-oni-text-muted hover:text-oni-text-strong whitespace-nowrap shrink-0"
                    title="打开 Wiki 词条"
                  >
                    <span>Wiki</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {/* Core Input / Output Rates first so key info is visible immediately */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2.5 border-t border-oni-border">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-oni-oxygen mb-1.5">
                    上游来源 / 消耗原料 ({selectedIncoming.length})
                  </div>
                  {selectedIncoming.length === 0 ? (
                    <div className="text-oni-text-subtle">原始开采 / 自然资源 / 起点源头</div>
                  ) : (
                    <ul className="space-y-1.5 font-mono tabular-nums max-h-36 overflow-y-auto pr-1">
                      {selectedIncoming.map((e) => {
                        const src = nodeMap.get(e.source);
                        const srcIcon = src ? resolveWikiNodeIconMeta(src, activeBuildingMap) : null;
                        return (
                          <li
                            key={e.id}
                            className="flex items-center justify-between gap-2 text-oni-text-body min-w-0"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (src?.type === 'material') {
                                  handleExploreByproduct(e.source, selectedNode.id);
                                } else {
                                  if (exploreMode === 'preset' && graphViewMode === 'mindmap') {
                                    setMindMapVisibleIds((prev) => {
                                      const next = new Set(prev);
                                      next.add(e.source);
                                      return next;
                                    });
                                  }
                                  setSelectedNodeId(e.source);
                                }
                              }}
                              title={
                                src?.type === 'material'
                                  ? '点击在导图中展开该物质并探查其用途与其他来源'
                                  : '点击聚焦并展开该节点'
                              }
                              className="inline-flex items-center gap-2 min-w-0 font-sans text-left hover:text-oni-oxygen"
                            >
                              {src && srcIcon && (
                                <EntityIcon
                                  category={srcIcon.category}
                                  entityId={srcIcon.entityId}
                                  iconKey={srcIcon.iconKey}
                                  name={src.label}
                                  accentColor={NODE_STYLE[src.type].accent}
                                  size={24}
                                />
                              )}
                              <span className="truncate">{src?.label || e.source}</span>
                            </button>
                            <span className="text-oni-oxygen shrink-0">
                              {e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="text-xs font-semibold text-oni-bio mb-1.5">
                    下游去向 / 可转化产物 ({selectedOutgoing.length})
                  </div>
                  {selectedOutgoing.length === 0 ? (
                    <div className="text-oni-text-subtle">终端产品 / 建筑材料</div>
                  ) : (
                    <ul className="space-y-1.5 font-mono tabular-nums max-h-36 overflow-y-auto pr-1">
                      {selectedOutgoing.map((e) => {
                        const tgt = nodeMap.get(e.target);
                        const tgtIcon = tgt ? resolveWikiNodeIconMeta(tgt, activeBuildingMap) : null;
                        return (
                          <li
                            key={e.id}
                            className="flex items-center justify-between gap-2 text-oni-text-body min-w-0"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (tgt?.type === 'material') {
                                  handleExploreByproduct(e.target, selectedNode.id);
                                } else {
                                  if (exploreMode === 'preset' && graphViewMode === 'mindmap') {
                                    setMindMapVisibleIds((prev) => {
                                      const next = new Set(prev);
                                      next.add(e.target);
                                      return next;
                                    });
                                  }
                                  setSelectedNodeId(e.target);
                                }
                              }}
                              title={
                                tgt?.type === 'material'
                                  ? '点击在导图中展开该产物/副产物并探查其用途与其他来源'
                                  : '点击聚焦并展开该节点'
                              }
                              className="inline-flex items-center gap-2 min-w-0 font-sans text-left hover:text-oni-bio"
                            >
                              {tgt && tgtIcon && (
                                <EntityIcon
                                  category={tgtIcon.category}
                                  entityId={tgtIcon.entityId}
                                  iconKey={tgtIcon.iconKey}
                                  name={tgt.label}
                                  accentColor={NODE_STYLE[tgt.type].accent}
                                  size={24}
                                />
                              )}
                              <span className="truncate">{tgt?.label || e.target}</span>
                            </button>
                            <span className="text-oni-bio shrink-0">
                              {e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {/* Action Block: Primary CTA + clean 2x2 mobile grid / inline desktop strip (never overflows) */}
              <div className="pt-2.5 border-t border-oni-border flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                {selectedNode.type !== 'material' && (
                  <button
                    type="button"
                    onClick={() => handleAddNodeToWorkbench(selectedNode)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md bg-oni-bio hover:bg-oni-bio-hover text-oni-on-accent text-ui font-bold whitespace-nowrap transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {workbenchCountMap.has(selectedNode.id)
                        ? `模块 +1 (已入 ${workbenchCountMap.get(selectedNode.id)})`
                        : '加入模块计算'}
                    </span>
                  </button>
                )}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => handleReRootMindMap(selectedNode.id)}
                    className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-md border border-oni-mod/60 bg-oni-mod/15 text-oni-mod-soft hover:bg-oni-mod/25 text-xs font-medium whitespace-nowrap"
                    title="以该节点为中心生成全新思维导图（同时展示其用途与其他来源）"
                  >
                    <Crosshair className="w-3.5 h-3.5 shrink-0" />
                    <span>以此为中心</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeepTraceNode(selectedNode, 4, 'both')}
                    className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-oni-border bg-oni-bg text-oni-text-body hover:text-oni-text-strong text-xs font-medium whitespace-nowrap"
                    title="以该节点为中心展开 4 跳（2级深链）全库关联导图"
                  >
                    深挖链路 (4跳)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetAsDesignerTarget(selectedNode, 'upstream')}
                    className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 text-xs font-medium whitespace-nowrap"
                  >
                    我要产出它
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetAsDesignerTarget(selectedNode, 'downstream')}
                    className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-oni-bio/50 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 text-xs font-medium whitespace-nowrap"
                  >
                    我有它做输入
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* RIGHT / BOTTOM: 2-Tab Module Workbench (Click-to-Add) + Bidirectional Auto Solver */}
        {showSidePanel && (
        <section
          className={`${
            panelDock === 'right' ? 'xl:col-span-5' : ''
          } rounded-md border border-oni-border bg-oni-surface p-4 space-y-4`}
        >
          {/* Top 2-Mode Switch + Dock / Hide Controls */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 grid grid-cols-2 gap-1.5 rounded border border-oni-border bg-oni-bg p-1">
              <button
                type="button"
                onClick={() => setRightPanelMode('workbench')}
                className={`px-2.5 py-2 rounded-xs text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  rightPanelMode === 'workbench'
                    ? 'bg-oni-bio/20 text-oni-bio'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>自由搭模块计算 ({workbenchEntries.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setRightPanelMode('solver')}
                className={`px-2.5 py-2 rounded-xs text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  rightPanelMode === 'solver'
                    ? 'bg-oni-power/20 text-oni-power'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>自动正/逆向反推</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPanelDock((d) => (d === 'right' ? 'bottom' : 'right'))}
              title={panelDock === 'right' ? '切换到底部显示（宽屏全宽看导图）' : '切换到右侧并排显示'}
              className="hidden xl:inline-flex items-center justify-center p-2 rounded border border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong hover:border-oni-oxygen/60 transition-colors shrink-0"
            >
              {panelDock === 'right' ? (
                <PanelBottom className="w-4 h-4" />
              ) : (
                <PanelRight className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowSidePanel(false)}
              title="隐藏计算面板（导图全宽展开）"
              className="inline-flex items-center justify-center p-2 rounded border border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong hover:border-oni-heat/60 transition-colors shrink-0"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          </div>

          {/* ===================== TAB 1: CUSTOM MODULE WORKBENCH ===================== */}
          {rightPanelMode === 'workbench' && (
            <div className="space-y-3.5">
              {/* Saved Custom Module Switcher + New Blank + Inline Rename & Domain */}
              <div className="rounded-md border border-oni-border bg-oni-bg p-3 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <ResponsiveSelect
                    value={activeCustomModule.id}
                    onChange={onSelectCustomModule}
                    title="切换正在编辑的自定义模块"
                    ariaLabel="切换正在编辑的自定义模块"
                    options={customModules.map((m) => ({
                      value: m.id,
                      label: `${m.name} (${m.buildings.length + m.critters.length + m.plants.length + m.geysers.length}项)`,
                    }))}
                    className="flex-1 min-w-0 h-8 rounded-md border border-oni-border bg-oni-surface px-2.5 text-ui font-medium text-oni-text-strong focus:outline-none focus:border-oni-bio"
                  />
                  <button
                    type="button"
                    onClick={() => handleCreateNewBlankModule()}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-oni-bio hover:bg-oni-bio-hover text-oni-on-accent text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新建空白
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlannerForModule(activeCustomModule.id)}
                    title="打开完整自定义模块工作台"
                    className="h-8 px-2.5 rounded-md border border-oni-border text-xs text-oni-oxygen hover:border-oni-oxygen whitespace-nowrap shrink-0"
                  >
                    工作台 →
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={activeCustomModule.name}
                    onChange={(ev) =>
                      patchActiveCustomModule((cur) => ({ ...cur, name: ev.target.value }))
                    }
                    placeholder="给你的模块起个名字..."
                    aria-label="自定义模块名称"
                    className="flex-1 min-w-0 h-8 rounded-md border border-oni-border bg-oni-surface px-2.5 text-ui font-semibold text-oni-text-strong focus:outline-none focus:border-oni-bio"
                  />
                  {workbenchEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        patchActiveCustomModule((cur) => ({
                          ...cur,
                          buildings: [],
                          critters: [],
                          plants: [],
                          geysers: [],
                          extraBom: [],
                        }))
                      }
                      className="text-xs text-oni-text-muted hover:text-oni-heat whitespace-nowrap shrink-0"
                    >
                      清空单元
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {MODULE_DOMAIN_META.map((dom) => (
                      <button
                        key={dom.id}
                        type="button"
                        onClick={() =>
                          patchActiveCustomModule((cur) => ({ ...cur, domain: dom.id }))
                        }
                        style={
                          activeCustomModule.domain === dom.id
                            ? { borderColor: dom.accent, color: dom.accent }
                            : undefined
                        }
                        className={`h-7 px-2.5 rounded-md border text-xs transition-colors ${
                          activeCustomModule.domain === dom.id
                            ? 'bg-oni-surface font-semibold'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        {dom.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    {onChangeStochasticYieldMode &&
                      (enabledDlcs.includes('industrial_rev') ||
                        workbenchAnalysis.hasStochasticBuildings) && (
                        <StochasticYieldModeSwitch
                          mode={stochasticYieldMode}
                          onChange={onChangeStochasticYieldMode}
                          compact
                        />
                      )}
                    <span className="text-xs text-oni-bio">已自动保存</span>
                  </div>
                </div>
              </div>

              {/* Quick Add Any Building / Thermal Phase / Critter / Plant / Geyser */}
              <div className="rounded border border-oni-border bg-oni-bg p-2.5">
                <div className="flex items-center gap-2">
                  <EntityPicker
                    options={workbenchNodeOptions}
                    value={
                      workbenchConverterNodes.some((n) => n.id === workbenchAddNodeId)
                        ? workbenchAddNodeId
                        : workbenchConverterNodes[0]?.id || ''
                    }
                    onChange={setWorkbenchAddNodeId}
                    title="选择要加入模块的实体"
                    placeholder="选择建筑 / 动物 / 植物 / 间歇泉..."
                    searchPlaceholder="搜建筑、热力相变、动物、植物、间歇泉..."
                    ariaLabel="选择要加入模块的节点"
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = workbenchConverterNodes.some(
                        (n) => n.id === workbenchAddNodeId,
                      )
                        ? workbenchAddNodeId
                        : workbenchConverterNodes[0]?.id;
                      const node = targetId ? nodeMap.get(targetId) : null;
                      if (node) handleAddNodeToWorkbench(node);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded bg-oni-bio hover:bg-oni-bio-hover text-oni-on-accent text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    加入
                  </button>
                </div>
              </div>

              {/* Active Workbench Units List */}
              {workbenchEntries.length === 0 ? (
                <div className="rounded border border-dashed border-oni-border bg-oni-bg/60 py-8 px-4 text-center text-xs text-oni-text-subtle leading-relaxed">
                  当前模块「<strong className="text-oni-text-strong">{activeCustomModule.name}</strong>」为空。请在左侧关系导图<strong>双击任意机器、热力相变工艺、动物、植物或间歇泉</strong>，或使用上方搜索栏自由组合你的专属模块！
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="divide-y divide-oni-border rounded border border-oni-border bg-oni-bg max-h-64 overflow-y-auto">
                    {workbenchEntries.map((e) => {
                      const node = nodeMap.get(e.nodeId);
                      const st = NODE_STYLE[e.nodeType];
                      const bld = e.nodeType === 'building' ? activeBuildingMap[e.nodeId.replace(/^bld:/, '')] : null;
                      const crt = e.nodeType === 'critter' ? CRITTER_MAP[e.nodeId.replace(/^crt:/, '')] : null;
                      const plt = e.nodeType === 'plant' ? WIKI_PLANT_MAP[e.nodeId.replace(/^plt:/, '')] : null;
                      const geySpec = e.nodeType === 'geyser' ? GEYSER_MAP[e.nodeId.replace(/^gey:/, '')] : null;
                      const geyInst =
                        e.nodeType === 'geyser'
                          ? activeCustomModule.geysers.find((g) => g.instanceId === e.uid)
                          : null;
                      const geyMetrics = geyInst ? calculateGeyserMetrics(geyInst) : null;
                      const entityDisplay = bld
                        ? getBuildingDisplay(bld)
                        : crt
                          ? getCritterDisplay(crt)
                          : plt
                            ? getPlantDisplay(plt)
                            : geySpec
                              ? getGeyserDisplay(geySpec)
                              : null;

                      return (
                        <div key={e.uid} className="px-2.5 py-2 space-y-1.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedNodeId(e.nodeId)}
                              className="flex items-center gap-1.5 min-w-0 text-left hover:text-oni-oxygen"
                            >
                              <span
                                className="w-2 h-2 rounded-xs shrink-0 mt-0.5"
                                style={{ backgroundColor: st.border }}
                              />
                              {entityDisplay ? (
                                <EntityLabel display={entityDisplay} size="sm" iconSize={36} />
                              ) : (
                                <span className="font-medium text-oni-text-strong truncate">
                                  {node?.label || e.nodeId}
                                </span>
                              )}
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <NumericInput
                                min={0.1}
                                step={1}
                                allowDecimal
                                defaultValue={1}
                                value={e.count}
                                onChange={(val) =>
                                  handleUpdateWorkbenchEntry(e, {
                                    count: val,
                                  })
                                }
                                ariaLabel="单元数量"
                                className="w-14 h-7 rounded-md border border-oni-border bg-oni-surface px-2 font-mono text-xs text-oni-text-strong tabular-nums"
                              />
                              <span className="text-xs text-oni-text-subtle">
                                {node?.unitLabel || '个'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveWorkbenchEntry(e)}
                                aria-label="移除单元"
                                className="p-1 text-oni-text-subtle hover:text-oni-heat"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Per-Type Inline Controls */}
                          <div className="flex flex-wrap items-center gap-1.5 pl-3.5 text-xs">
                            {e.nodeType === 'building' && bld && (() => {
                              const bDetail = workbenchAnalysis.buildingDetails[e.uid];
                              const isLogisticsAuto = Boolean(
                                bld.logisticsSpec &&
                                  ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
                                    bld.logisticsSpec.role,
                                  ),
                              );
                              const isSupplyAutoCapable = !bld.logisticsSpec && bld.inputs.length > 0;
                              const canAutoDuty = isLogisticsAuto || isSupplyAutoCapable;
                              const fmtPct = (v: number) => {
                                if (!Number.isFinite(v) || v <= 1e-6) return '0';
                                if (v < 0.001) return '<0.001';
                                if (v < 0.01) return Number(v.toFixed(3)).toString();
                                if (v < 1) return Number(v.toFixed(2)).toString();
                                if (v < 10) return Number(v.toFixed(1)).toString();
                                return Math.round(v).toString();
                              };
                              const limMatName = bDetail?.limitingMaterialId
                                ? MATERIAL_MAP[bDetail.limitingMaterialId]?.name || bDetail.limitingMaterialId
                                : null;
                              const recipeGroup = getBuildingRecipeGroupInfo(bld.id, enabledDlcs);
                              const rawBldEntry = activeCustomModule.buildings.find(
                                (b) => b.instanceId === e.uid,
                              );
                              const isMultiRecipe = Boolean(
                                recipeGroup && rawBldEntry && hasMultipleRecipeSlots(rawBldEntry),
                              );
                              const handleAddExtra =
                                recipeGroup && rawBldEntry && !bld.logisticsSpec
                                  ? () => {
                                      const existingIds = getBuildingSlots(rawBldEntry).map(
                                        (s) => s.buildingId,
                                      );
                                      const nextId = pickSmartNextRecipeId(
                                        recipeGroup,
                                        existingIds,
                                        workbenchSuppliedMaterialIds,
                                      );
                                      if (!nextId) return;
                                      const nextRecipe = activeBuildingMap[nextId];
                                      const hasSupplied =
                                        Boolean(nextRecipe) &&
                                        nextRecipe.inputs.some((i) =>
                                          workbenchSuppliedMaterialIds.has(i.materialId),
                                        );
                                      const baseDuty =
                                        bDetail?.effectiveDutyPct ?? rawBldEntry.uptimePercent;
                                      const remPct = Math.max(
                                        10,
                                        Math.min(50, Math.round(100 - baseDuty)),
                                      );
                                      patchActiveCustomModule((cur) => ({
                                        ...cur,
                                        buildings: cur.buildings.map((b) =>
                                          b.instanceId === rawBldEntry.instanceId
                                            ? appendBuildingRecipeSlot(b, {
                                                buildingId: nextId,
                                                uptimePercent: hasSupplied ? 100 : remPct,
                                                autoDutyFromFlow: hasSupplied,
                                              })
                                            : b,
                                        ),
                                      }));
                                    }
                                  : undefined;
                              return (
                                <>
                                  {!isMultiRecipe && recipeGroup && (
                                    <div className="w-full basis-full">
                                      <BuildingRecipeSelector
                                        mode="desktop"
                                        compact
                                        showLabels={false}
                                        recipeGroup={recipeGroup}
                                        value={bld.id}
                                        availableInputIds={workbenchSuppliedMaterialIds}
                                        timeUnit={timeUnit}
                                        onChange={(val) =>
                                          handleUpdateWorkbenchEntry(e, {
                                            nodeId: `bld:${val}`,
                                            enabledStages: undefined,
                                          })
                                        }
                                        onAddExtraRecipe={handleAddExtra}
                                      />
                                    </div>
                                  )}
                                  {isMultiRecipe && rawBldEntry && recipeGroup && (
                                    <div className="w-full basis-full">
                                      <BuildingMultiRecipePanel
                                        entry={rawBldEntry}
                                        recipeGroup={recipeGroup}
                                        activeBuildingMap={activeBuildingMap}
                                        detail={bDetail}
                                        availableInputIds={workbenchSuppliedMaterialIds}
                                        timeUnit={timeUnit}
                                        stochasticYieldMode={stochasticYieldMode}
                                        supportMultiplier={getSupportMultiplier(rawBldEntry)}
                                        enableAutoDuty
                                        mode="desktop"
                                        onUpdateEntry={(updater) =>
                                          patchActiveCustomModule((cur) => ({
                                            ...cur,
                                            buildings: cur.buildings.map((b) =>
                                              b.instanceId === rawBldEntry.instanceId
                                                ? updater(b)
                                                : b,
                                            ),
                                          }))
                                        }
                                      />
                                    </div>
                                  )}
                                  {!isMultiRecipe && canAutoDuty && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateWorkbenchEntry(e, {
                                          autoDutyFromFlow: !e.autoDutyFromFlow,
                                        })
                                      }
                                      title={
                                        isLogisticsAuto
                                          ? '按模块介质流量自动推算使用率'
                                          : '按模块内已有原料产出自动计算运行效率'
                                      }
                                      className={`px-1.5 py-0.5 rounded border font-mono whitespace-nowrap ${
                                        e.autoDutyFromFlow
                                          ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                                          : isSupplyAutoCapable &&
                                              bDetail?.flowSuggestedDutyPct !== null &&
                                              bDetail?.flowSuggestedDutyPct !== undefined
                                            ? 'border-oni-oxygen/50 text-oni-oxygen hover:bg-oni-oxygen/10'
                                            : 'border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                                      }`}
                                    >
                                      {e.autoDutyFromFlow
                                        ? '自动%'
                                        : isSupplyAutoCapable &&
                                            bDetail?.flowSuggestedDutyPct !== null &&
                                            bDetail?.flowSuggestedDutyPct !== undefined
                                          ? `按产出${fmtPct(Math.min(100, bDetail.flowSuggestedDutyPct))}%`
                                          : '手动%'}
                                    </button>
                                  )}
                                  {!isMultiRecipe && (bDetail?.autoDutyActive ? (
                                    <span className="font-mono text-oni-oxygen">
                                      {bDetail.autoDutyMode === 'supply' || bDetail.autoDutyMode === 'demand'
                                        ? limMatName
                                          ? `按${limMatName} ${fmtPct(bDetail.effectiveDutyPct)}%`
                                          : bDetail.autoDutyMode === 'demand'
                                            ? '无内耗 0%'
                                            : '无内供 0%'
                                        : `自动 ${fmtPct(bDetail.effectiveDutyPct)}% (${bDetail.dutyRangePct[0]}%~${bDetail.dutyRangePct[1]}%)`}
                                    </span>
                                  ) : (
                                    <>
                                      <span className="text-oni-text-subtle">开工率</span>
                                      <NumericInput
                                        min={0}
                                        max={100}
                                        step={5}
                                        allowDecimal
                                        defaultValue={100}
                                        value={e.uptimePercent ?? 100}
                                        onChange={(val) =>
                                          handleUpdateWorkbenchEntry(e, {
                                            uptimePercent: val,
                                          })
                                        }
                                        ariaLabel="开工率"
                                        className="w-12 rounded border border-oni-border bg-oni-surface px-1 py-0.5 font-mono text-oni-text-strong tabular-nums"
                                      />
                                      <span className="text-oni-text-subtle">%</span>
                                    </>
                                  ))}
                                  {bDetail && bld.powerW > 0 && (
                                    <span className="font-mono text-oni-power tabular-nums">
                                      均 {Math.round(bDetail.avgPowerW)}W / 峰 {Math.round(bDetail.peakPowerW)}W
                                    </span>
                                  )}
                                  {!isMultiRecipe && bDetail?.overloaded && (() => {
                                    const pct = Math.round(bDetail.flowSuggestedDutyPct || 0);
                                    const recN = Math.max(Math.ceil(e.count) + 1, Math.ceil(e.count * ((bDetail.flowSuggestedDutyPct || 100) / 100) - 1e-6));
                                    const reason = bDetail.autoDutyMode === 'supply'
                                      ? `上游原料供给量达当前满载处理能力的 ${pct}%，建议增配至 ${recN} 台`
                                      : `模块物流/冷却流量达当前满载运力的 ${pct}%，建议增配至 ${recN} 台`;
                                    return (
                                      <span title={reason} className="font-mono text-oni-heat">
                                        ⚠{bDetail.autoDutyMode === 'supply' ? '产能不足' : '运力不足'}({pct}%·建议{recN}台)
                                      </span>
                                    );
                                  })()}
                                  {bld.supportCategory && SUPPORT_TOOLS[bld.supportCategory] && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateWorkbenchEntry(e, {
                                          supportEnabled: !e.supportEnabled,
                                        })
                                      }
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border ${
                                        e.supportEnabled
                                          ? 'border-oni-bio bg-oni-bio/15 text-oni-bio'
                                          : 'border-oni-border text-oni-text-muted'
                                      }`}
                                    >
                                      <Wrench className="w-2.5 h-2.5" />
                                      {SUPPORT_TOOLS[bld.supportCategory].name}
                                    </button>
                                  )}
                                  {!isMultiRecipe && bld.fuelOptions && bld.fuelOptions.length > 1 && (
                                    <div className="w-full basis-full">
                                      <BuildingFuelSelector
                                        recipe={bld}
                                        selectedFuelId={e.selectedFuelId}
                                        onChange={(nextFuelId) =>
                                          handleUpdateWorkbenchEntry(e, {
                                            selectedFuelId: nextFuelId,
                                          })
                                        }
                                      />
                                    </div>
                                  )}
                                  {!isMultiRecipe && bld.stages && bld.stages.length > 0 && (
                                    <div className="w-full basis-full">
                                      <BuildingStagesToggle
                                        recipe={bld}
                                        enabledStages={e.enabledStages}
                                        compact
                                        onChange={(nextStages) =>
                                          handleUpdateWorkbenchEntry(e, {
                                            enabledStages: nextStages,
                                          })
                                        }
                                      />
                                    </div>
                                  )}
                                  {!isMultiRecipe && bld.stochasticMeta && (
                                    <div className="w-full basis-full">
                                      <BuildingStochasticTable
                                        recipe={bld}
                                        yieldMode={stochasticYieldMode}
                                        timeUnit={timeUnit}
                                        compact
                                        flowScale={
                                          e.count *
                                          ((bDetail?.effectiveDutyPct ?? e.uptimePercent ?? 100) /
                                            100) *
                                          (e.supportEnabled ? 1.5 : 1)
                                        }
                                        autoDutyTargetMaterialId={
                                          bDetail?.autoDutyMode === 'demand'
                                            ? bDetail.autoDutyTargetMaterialId
                                            : null
                                        }
                                      />
                                    </div>
                                  )}
                                </>
                              );
                            })()}

                            {e.nodeType === 'critter' && crt && (() => {
                              const cMetrics = computeCritterEggAndSpaceMetrics(
                                crt,
                                e.count,
                                e.tameHappy ?? true,
                                e.aquaticGroomed ?? Boolean(crt.isAquatic),
                                e.eggMode,
                                e.incubationBoost,
                                e.seaquineMilkMode,
                                e.happinessBonus,
                              );
                              return (
                                <>
                                  <ResponsiveSelect
                                    value={e.dietId || crt.diets[0]?.id || ''}
                                    onChange={(val) =>
                                      handleUpdateWorkbenchEntry(e, { dietId: val })
                                    }
                                    title={`${crt.name} 饮食方案`}
                                    ariaLabel="选择动物饮食"
                                    options={crt.diets.map((d) => ({
                                      value: d.id,
                                      label: d.label,
                                    }))}
                                    className="rounded border border-oni-border bg-oni-surface px-1.5 py-0.5 text-oni-text-body max-w-full sm:max-w-[160px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateWorkbenchEntry(e, {
                                        tameHappy: !(e.tameHappy ?? true),
                                      })
                                    }
                                    className={`px-1.5 py-0.5 rounded border ${
                                      (e.tameHappy ?? true)
                                        ? 'border-oni-bio/60 bg-oni-bio/15 text-oni-bio'
                                        : 'border-oni-border text-oni-text-muted'
                                    }`}
                                  >
                                    {(e.tameHappy ?? true) ? '驯化快乐' : '野生25%'}
                                  </button>
                                  {crt.isAquatic && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateWorkbenchEntry(e, {
                                          aquaticGroomed: !(e.aquaticGroomed ?? true),
                                        })
                                      }
                                      className={`px-1.5 py-0.5 rounded border ${
                                        (e.aquaticGroomed ?? true)
                                          ? 'border-oni-oxygen/60 bg-oni-oxygen/15 text-oni-oxygen'
                                          : 'border-oni-border text-oni-text-muted'
                                      }`}
                                    >
                                      {(e.aquaticGroomed ?? true) ? '水生梳理' : '未梳理'}
                                    </button>
                                  )}
                                  <span className="font-mono text-oni-text-subtle tabular-nums">
                                    {cMetrics.totalTilesNeeded}格 ·{' '}
                                    {cMetrics.eggIntervalCycles !== null
                                      ? `每${cMetrics.eggIntervalCycles.toFixed(1)}周期/枚`
                                      : '不产蛋'}
                                  </span>
                                </>
                              );
                            })()}

                            {e.nodeType === 'plant' && plt && (() => {
                              const pRates = computePlantEffectiveRates(plt, {
                                count: e.count,
                                wild: e.plantWild,
                                flowerPot: e.plantFlowerPot,
                                critterBoost: e.plantCritterBoost,
                                farmerTouch: e.plantFarmerTouch,
                              });
                              const speedPct = Math.round(pRates.growthSpeedFraction * 100);
                              return (
                                <>
                                  {pRates.wildOnly ? (
                                    <span className="text-xs font-medium text-oni-power">
                                      仅野生
                                    </span>
                                  ) : (
                                    <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateWorkbenchEntry(e, {
                                            plantWild: false,
                                            plantFlowerPot: false,
                                          })
                                        }
                                        className={`h-6 px-2 rounded whitespace-nowrap shrink-0 ${
                                          !pRates.effectiveWild && !pRates.effectiveFlowerPot
                                            ? 'bg-oni-bio/20 text-oni-bio font-medium'
                                            : 'text-oni-text-muted hover:text-oni-text-strong'
                                        }`}
                                      >
                                        培育
                                      </button>
                                      {pRates.canFlowerPot && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleUpdateWorkbenchEntry(e, {
                                              plantWild: false,
                                              plantFlowerPot: true,
                                            })
                                          }
                                          title="花盆白嫖：免固体肥料且保持 100% 培育生长速度"
                                          className={`h-6 px-2 rounded whitespace-nowrap shrink-0 ${
                                            pRates.effectiveFlowerPot
                                              ? 'bg-oni-teal/20 text-oni-teal font-medium'
                                              : 'text-oni-text-muted hover:text-oni-text-strong'
                                          }`}
                                        >
                                          花盆白嫖
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateWorkbenchEntry(e, {
                                            plantWild: true,
                                            plantFlowerPot: false,
                                            plantFarmerTouch: false,
                                          })
                                        }
                                        className={`h-6 px-2 rounded whitespace-nowrap shrink-0 ${
                                          pRates.effectiveWild
                                            ? 'bg-oni-oxygen/20 text-oni-oxygen font-medium'
                                            : 'text-oni-text-muted hover:text-oni-text-strong'
                                        }`}
                                      >
                                        野生25%
                                      </button>
                                    </div>
                                  )}
                                  <ResponsiveSelect
                                    value={pRates.critterBoost}
                                    onChange={(val) =>
                                      handleUpdateWorkbenchEntry(e, {
                                        plantCritterBoost: val as PlantCritterBoost,
                                      })
                                    }
                                    title="选择小动物授粉加成"
                                    ariaLabel="小动物授粉加成"
                                    options={PLANT_CRITTER_BOOST_OPTIONS.map((opt) => ({
                                      value: opt.id,
                                      label: opt.shortLabel,
                                    }))}
                                    className="h-7 rounded-md border border-oni-border bg-oni-surface px-2 text-xs text-oni-text-strong"
                                  />
                                  {!pRates.effectiveWild && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateWorkbenchEntry(e, {
                                          plantFarmerTouch: !pRates.effectiveFarmerTouch,
                                        })
                                      }
                                      title="农业站微肥：+100% 生长速度，消耗 5 kg/周期 肥料"
                                      className={`px-1.5 py-0.5 rounded border ${
                                        pRates.effectiveFarmerTouch
                                          ? 'border-oni-power/60 bg-oni-power/15 text-oni-power'
                                          : 'border-oni-border bg-oni-surface text-oni-text-muted'
                                      }`}
                                    >
                                      微肥+100%
                                    </button>
                                  )}
                                  <span className="font-mono text-oni-bio tabular-nums">
                                    {speedPct}%
                                  </span>
                                </>
                              );
                            })()}

                            {e.nodeType === 'geyser' && geySpec && geyMetrics && (
                              <>
                                <ResponsiveSelect
                                  value={String(e.geotunerCount || 0)}
                                  onChange={(val) =>
                                    handleUpdateWorkbenchEntry(e, {
                                      geotunerCount: Number(val),
                                    })
                                  }
                                  title="地热调谐台数量"
                                  ariaLabel="地热调谐台数量"
                                  options={[0, 1, 2, 3, 4, 5].map((n) => ({
                                    value: String(n),
                                    label: n === 0 ? '地热调谐 0台' : `调谐 ${n}台 (+${n * 20}%)`,
                                  }))}
                                  className="rounded border border-oni-power/50 bg-oni-surface px-1.5 py-0.5 font-mono text-oni-power"
                                />
                                {geySpec.twoStageDrill && (
                                  <ResponsiveSelect
                                    value={geyMetrics.fissureStageMode || 'dual_cycle'}
                                    onChange={(val) =>
                                      handleUpdateWorkbenchEntry(e, {
                                        fissureStageMode: val as FissureStageMode,
                                      })
                                    }
                                    title="气脉开采阶段"
                                    ariaLabel="气脉开采阶段"
                                    options={[
                                      { value: 'dual_cycle', label: '两段完整循环' },
                                      { value: 'gas_only', label: '仅第1段天然气' },
                                      { value: 'drill_sulfur_only', label: '仅第2段钻破产硫' },
                                    ]}
                                    className="rounded border border-oni-bio/50 bg-oni-surface px-1.5 py-0.5 text-oni-bio"
                                  />
                                )}
                                <span className="font-mono text-oni-heat">
                                  {geyMetrics.tunedTempC}°C
                                </span>
                                {geyMetrics.overallKgPerCycle > 0 && (
                                  <span className="font-mono text-oni-bio">
                                    +{formatRate(geyMetrics.overallKgPerCycle, geySpec.outputMaterialId, timeUnit)}
                                  </span>
                                )}
                                {geyMetrics.secondaryOutputMaterialId && geyMetrics.secondaryOutputKgPerCycle > 0 && (
                                  <span className="font-mono text-oni-power">
                                    +钻破{MATERIAL_MAP[geyMetrics.secondaryOutputMaterialId]?.name}{' '}
                                    {formatRate(geyMetrics.secondaryOutputKgPerCycle, geyMetrics.secondaryOutputMaterialId, timeUnit)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Power Envelope & Heat Summary */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-oni-border bg-oni-bg px-3 py-2.5">
                      <div className="text-xs text-oni-text-subtle">平均净电力与耗电范围</div>
                      <div
                        className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${
                          workbenchAnalysis.netPowerW >= 0 ? 'text-oni-power' : 'text-oni-heat'
                        }`}
                      >
                        {workbenchAnalysis.netPowerW >= 0 ? '+' : ''}
                        {Math.round(workbenchAnalysis.netPowerW).toLocaleString('en-US')} W
                      </div>
                      <div className="text-xs font-mono text-oni-text-muted tabular-nums mt-0.5">
                        耗电 {Math.round(workbenchAnalysis.powerConsumedMinW)}~
                        {Math.round(workbenchAnalysis.powerConsumedPeakW)}W ·{' '}
                        <span style={{ color: workbenchAnalysis.wireTier.color }}>
                          {workbenchAnalysis.wireTier.label}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-md border border-oni-border bg-oni-bg px-3 py-2.5">
                      <div className="text-xs text-oni-text-subtle">模块净热量</div>
                      <div className="font-mono text-sm font-bold tabular-nums text-oni-text-strong mt-0.5">
                        {workbenchAnalysis.netHeatKdtu >= 0 ? '+' : ''}
                        {workbenchAnalysis.netHeatKdtu.toFixed(1)} kDTU/s
                      </div>
                      {workbenchAnalysis.netHeatKdtu > 10 && (
                        <div className="text-xs font-mono text-oni-text-muted tabular-nums mt-0.5">
                          约需水冷机 {Math.min(100, (workbenchAnalysis.netHeatKdtu / 585.06) * 100).toFixed(0)}% 使用率
                        </div>
                      )}
                      {workbenchAnalysis.coolingAnalysis.totalHeatKdtu > 1 && (
                        <div className="text-xs font-mono text-oni-heat tabular-nums mt-0.5">
                          出料降温({workbenchAnalysis.coolingAnalysis.targetTempC}°C)：
                          {workbenchAnalysis.coolingAnalysis.totalHeatKdtu.toFixed(0)} kDTU/s ·{' '}
                          {workbenchAnalysis.coolingAnalysis.recommendedTurbines}台蒸汽机
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Compact Logistics Estimator (Gas/Liquid Pumps, Conveyor Loader, Auto-Sweeper) */}
                  {workbenchAnalysis.logistics.channels.some((c) => c.status !== 'not_needed') && (
                    <div className="rounded-md border border-oni-oxygen/35 bg-oni-bg p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-oni-oxygen flex items-center gap-1.5 min-w-0 flex-wrap">
                          <Truck className="w-3.5 h-3.5 shrink-0" />
                          <span>配套传输预估（使用率 · 耗电范围）</span>
                          {hideTransportPanel && (
                            <span className="text-xs font-normal font-mono text-oni-text-muted tabular-nums">
                              · 已隐藏 · 均{Math.round(workbenchAnalysis.logistics.totalWithRecAvgConsumedW)}W / 峰{Math.round(workbenchAnalysis.logistics.totalWithRecPeakConsumedW)}W
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!hideTransportPanel && workbenchAnalysis.logistics.hasMissingOrUnderpowered && (
                            <button
                              type="button"
                              onClick={() => {
                                const missing = buildMissingLogisticsEntries(workbenchAnalysis);
                                if (missing.length === 0) return;
                                patchActiveCustomModule((cur) => {
                                  const nextBuildings = [...cur.buildings];
                                  for (const m of missing) {
                                    const idx = nextBuildings.findIndex(
                                      (b) => b.buildingId === m.buildingId,
                                    );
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
                                setWorkbenchAddedToast('已自动补齐推荐气泵/水泵/运载清扫设备');
                                setTimeout(() => setWorkbenchAddedToast(null), 1800);
                              }}
                              className="h-7 px-2.5 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-bold text-oni-on-accent whitespace-nowrap"
                            >
                              + 一键补齐传输
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setHideTransportPanel((v) => !v)}
                            title={hideTransportPanel ? '展开配套传输预估' : '隐藏配套传输预估'}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong whitespace-nowrap"
                          >
                            {hideTransportPanel ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{hideTransportPanel ? '展开' : '隐藏'}</span>
                          </button>
                        </div>
                      </div>

                      {!hideTransportPanel && (
                        <>
                          <div className="space-y-1 text-xs font-mono tabular-nums">
                            {workbenchAnalysis.logistics.channels
                              .filter((c) => c.status !== 'not_needed')
                              .map((ch) => {
                                const recBld = activeBuildingMap[ch.recommendedBuildingId];
                                return (
                                  <div
                                    key={ch.id}
                                    className="flex flex-wrap items-center justify-between gap-1 text-oni-text-body"
                                  >
                                    <span className="font-sans">
                                      {ch.recommendedCount}× {recBld?.name}
                                      <span
                                        className="ml-1 font-mono"
                                        style={{
                                          color:
                                            ch.status === 'ok'
                                              ? '#00E676'
                                              : ch.status === 'underpowered'
                                                ? '#FF4B4B'
                                                : '#FFD600',
                                        }}
                                      >
                                        ({ch.status === 'ok' ? '已配' : ch.status === 'underpowered' ? '不足' : '未配'})
                                      </span>
                                    </span>
                                    <span className="text-oni-text-muted">
                                      使用率 <strong className="text-oni-text-strong">{ch.estimatedDutyPct.toFixed(0)}%</strong> ·{' '}
                                      <strong className="text-oni-power">均{Math.round(ch.avgPowerW)}W</strong> (0~
                                      {Math.round(ch.peakPowerW)}W)
                                    </span>
                                  </div>
                                );
                              })}
                          </div>

                          {workbenchAnalysis.logistics.hasMissingOrUnderpowered && (
                            <div className="text-xs font-mono text-oni-power border-t border-oni-border pt-1.5 tabular-nums">
                              含推荐传输总耗电：均 {Math.round(workbenchAnalysis.logistics.totalWithRecAvgConsumedW)}W · 峰{' '}
                              {Math.round(workbenchAnalysis.logistics.totalWithRecPeakConsumedW)}W
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Net External Inputs vs Net External Outputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-oni-heat/30 bg-oni-bg p-3">
                      <div className="text-xs font-semibold text-oni-heat mb-1.5">
                        模块净输入需求 ({workbenchAnalysis.netInputs.length})
                      </div>
                      {workbenchAnalysis.netInputs.length === 0 ? (
                        <div className="text-xs text-oni-bio">零外部原料输入（完全自循环）</div>
                      ) : (
                        <div className="space-y-1 font-mono text-xs tabular-nums max-h-36 overflow-y-auto">
                          {workbenchAnalysis.netInputs.map((f) => (
                            <div key={f.materialId} className="flex items-center justify-between gap-2">
                              <span className="font-sans text-oni-text-body truncate">
                                {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                              </span>
                              <span className="text-oni-heat shrink-0">
                                {formatRate(f.net, f.materialId, timeUnit, true)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-md border border-oni-bio/30 bg-oni-bg p-3">
                      <div className="text-xs font-semibold text-oni-bio mb-1.5">
                        模块最终净产出 ({workbenchAnalysis.netOutputs.length})
                      </div>
                      {workbenchAnalysis.netOutputs.length === 0 ? (
                        <div className="text-xs text-oni-text-subtle">暂无净盈余产出</div>
                      ) : (
                        <div className="space-y-1 font-mono text-xs tabular-nums max-h-36 overflow-y-auto">
                          {workbenchAnalysis.netOutputs.map((f) => (
                            <div key={f.materialId} className="flex items-center justify-between gap-2">
                              <span className="font-sans text-oni-text-body truncate">
                                {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                              </span>
                              <span className="text-oni-bio shrink-0">
                                {formatRate(f.net, f.materialId, timeUnit, true)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Internal Self-Consumed Intermediates */}
                  {workbenchAnalysis.internalFlows.length > 0 && (
                    <div className="rounded-md border border-oni-oxygen/30 bg-oni-bg p-3 space-y-1">
                      <div className="text-xs font-semibold text-oni-oxygen">
                        模块内部自消化 / 相变流转 ({workbenchAnalysis.internalFlows.length})
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                        {workbenchAnalysis.internalFlows.map((f) => (
                          <span key={f.materialId} className="text-oni-text-muted">
                            {MATERIAL_MAP[f.materialId]?.name || f.materialId}{' '}
                            <strong className="text-oni-oxygen">
                              ⇄ {formatRate(f.internalUsed, f.materialId, timeUnit)}
                            </strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Construction BOM */}
                  {workbenchAnalysis.bom.length > 0 && (
                    <div className="rounded-md border border-oni-border bg-oni-bg p-3 space-y-1.5">
                      <div className="text-xs font-semibold text-oni-text-body flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-oni-oxygen" />
                        <span>机器建造材料总计 (BOM)</span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                        {workbenchAnalysis.bom.map((b) => (
                          <span key={b.materialId} className="text-oni-text-muted">
                            {MATERIAL_MAP[b.materialId]?.name || b.materialId}{' '}
                            <strong className="text-oni-text-strong">{formatMassShort(b.amountKg)}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Focus on Canvas + Sync to Colony */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setExploreMode('workbench');
                        setPan({ x: 0, y: 0 });
                        setZoom(0.9);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-oni-bio/50 bg-oni-bio/10 hover:bg-oni-bio/20 text-xs font-semibold text-oni-bio transition-colors"
                    >
                      <span>在左侧导图聚焦此模块</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncWorkbenchToColony}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition-colors ${
                        activeWorkbenchLink?.enabled
                          ? 'border border-oni-bio/50 bg-oni-bio/15 text-oni-bio hover:bg-oni-bio/25'
                          : 'bg-oni-oxygen hover:bg-oni-oxygen-hover text-oni-on-accent'
                      }`}
                    >
                      {syncedToColony ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>已并入综合收支表</span>
                        </>
                      ) : activeWorkbenchLink?.enabled ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>已并入 (×{Number(activeWorkbenchLink.copies.toFixed(1))}套) · 查看总账</span>
                        </>
                      ) : activeWorkbenchLink && !activeWorkbenchLink.enabled ? (
                        <>
                          <span>重新启用并入</span>
                          <ArrowRight className="w-3.5 h-3.5" />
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
              )}
            </div>
          )}

          {/* ===================== TAB 2: AUTO BIDIRECTIONAL SOLVER ===================== */}
          {rightPanelMode === 'solver' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-oni-power" />
                  <h2 className="text-sm font-semibold text-oni-text-strong">双向自动配比反推</h2>
                </div>
                <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setRatioScope('full')}
                    className={`h-6 px-2 rounded transition-colors ${
                      ratioScope === 'full'
                        ? 'bg-oni-oxygen/20 text-oni-oxygen font-medium'
                        : 'text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    全 Wiki 自动寻路
                  </button>
                  <button
                    type="button"
                    onClick={() => setRatioScope('subgraph')}
                    className={`h-6 px-2 rounded transition-colors ${
                      ratioScope === 'subgraph'
                        ? 'bg-oni-oxygen/20 text-oni-oxygen font-medium'
                        : 'text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    仅当前导图内
                  </button>
                </div>
              </div>

              {/* Clear 2-Mode Switch: Want Output vs Have Input */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRatioDirection('upstream');
                    setRouteOverrides({});
                  }}
                  className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                    ratioDirection === 'upstream'
                      ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  <div className="text-ui font-semibold flex items-center gap-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-oni-oxygen" />
                    <span>逆向设计：我要产出</span>
                  </div>
                  <div className="text-xs text-oni-text-muted mt-0.5">
                    定目标产量 → 反推原料、相变/机器/动物/植物
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRatioDirection('downstream');
                    setRouteOverrides({});
                  }}
                  className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                    ratioDirection === 'downstream'
                      ? 'border-oni-bio bg-oni-bio/12 text-oni-text-strong'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  <div className="text-ui font-semibold flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-oni-bio" />
                    <span>正向设计：我有输入</span>
                  </div>
                  <div className="text-xs text-oni-text-muted mt-0.5">
                    定原料或间歇泉 → 推演能造什么与最终产出
                  </div>
                </button>
              </div>

              {/* Target Node Picker + Amount */}
              <div className="space-y-2.5 rounded-md border border-oni-border bg-oni-bg p-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-7 min-w-0">
                    <label className="block text-xs text-oni-text-muted mb-1">
                      {ratioDirection === 'upstream' ? '想要得到的目标产物 / 设备' : '手头已有的原料 / 间歇泉'}
                    </label>
                    <EntityPicker
                      options={targetNodeOptions}
                      value={ratioTargetId}
                      onChange={(id) => {
                        setRatioTargetId(id);
                        setSelectedNodeId(id);
                        setRouteOverrides({});
                        const n = nodeMap.get(id);
                        if (n && n.type !== 'material') {
                          setRatioTargetAmount(1);
                        }
                      }}
                      title={
                        ratioDirection === 'upstream'
                          ? '选择目标产物 / 设备'
                          : '选择已有原料 / 间歇泉'
                      }
                      searchPlaceholder={
                        ratioDirection === 'upstream'
                          ? '搜目标产物（精钢、天然气、盐、导热质、煤炭）...'
                          : '搜已有原料或间歇泉（盐水泉、原油、铁火山）...'
                      }
                      ariaLabel="选择推演目标"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-xs text-oni-text-muted mb-1">
                      {targetIsMaterial ? '目标量 (kg或单位/周期)' : `数量 (${selectedTargetNode?.unitLabel || '个'})`}
                    </label>
                    <NumericInput
                      min={0.1}
                      step={targetIsMaterial ? 50 : 1}
                      allowDecimal
                      defaultValue={targetIsMaterial ? 600 : 1}
                      value={ratioTargetAmount}
                      onChange={setRatioTargetAmount}
                      ariaLabel="目标量"
                      className="w-full h-8 rounded-md border border-oni-border bg-oni-surface px-2.5 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                    />
                  </div>
                </div>

                {/* Quick Presets for Common Module Designs */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                  <span className="text-oni-text-subtle">快捷示例：</span>
                  {[
                    { label: '炼精钢 1.5t', id: 'mat:steel', amt: 1500, dir: 'upstream' as const },
                    { label: '高硫气裂解天然气', id: 'mat:natural_gas', amt: 400, dir: 'upstream' as const },
                    { label: '1座盐水泉→下游', id: 'gey:salt_water_geyser', amt: 1, dir: 'downstream' as const },
                    { label: '1座铁火山→下游', id: 'gey:iron_volcano', amt: 1, dir: 'downstream' as const },
                    { label: '产塑料 300kg', id: 'mat:plastic', amt: 300, dir: 'upstream' as const },
                  ].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        setRatioDirection(q.dir);
                        setRatioScope('full');
                        setRatioTargetId(q.id);
                        setRatioTargetAmount(q.amt);
                        setRouteOverrides({});
                        setSelectedNodeId(q.id);
                      }}
                      className="h-7 px-2.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen hover:text-oni-text-strong transition-colors"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Route Branch Selector (Machine / Thermal Phase / Critter / Plant / Geyser) */}
              {ratioAnalysis && ratioAnalysis.branchChoices.length > 0 && (
                <div className="rounded-md border border-oni-border bg-oni-bg p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-oni-oxygen flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5" />
                      工艺路线切换（机器 / 热力相变 / 动物 / 植物 / 泉）
                    </span>
                    {Object.keys(routeOverrides).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setRouteOverrides({})}
                        className="text-xs text-oni-text-muted hover:text-oni-text-strong"
                      >
                        重置路线
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {ratioAnalysis.branchChoices.map((bc) => (
                      <div
                        key={bc.materialNodeId}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-oni-text-body whitespace-nowrap shrink-0">
                          {bc.materialLabel}
                        </span>
                        <ResponsiveSelect
                          value={bc.selectedConverterId}
                          onChange={(val) =>
                            setRouteOverrides((prev) => ({
                              ...prev,
                              [bc.materialNodeId]: val,
                            }))
                          }
                          title={`${bc.materialLabel} 工艺路线切换`}
                          ariaLabel={`${bc.materialLabel} 工艺路线`}
                          options={[
                            {
                              value: '__RAW__',
                              label:
                                ratioDirection === 'upstream'
                                  ? '⏹ 直接作为外部原始输入（不展开）'
                                  : '⏹ 在此停止作为最终产物（不继续加工）',
                            },
                            ...bc.options.map((opt) => ({
                              value: opt.converterId,
                              label: `${NODE_STYLE[opt.type].label} · ${opt.label} (${opt.ratePerCycle.toFixed(1)}/周期)`,
                            })),
                          ]}
                          className="flex-1 min-w-0 max-w-full sm:max-w-[260px] h-7 rounded-md border border-oni-border bg-oni-surface px-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Solution Readout */}
              {ratioAnalysis && ratioAnalysis.stages.length > 0 ? (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-oni-border bg-oni-bg px-3 py-2.5">
                      <div className="text-xs text-oni-text-subtle">模块净电力</div>
                      <div
                        className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${
                          ratioAnalysis.netPowerW >= 0 ? 'text-oni-power' : 'text-oni-heat'
                        }`}
                      >
                        {ratioAnalysis.netPowerW >= 0 ? '+' : ''}
                        {Math.round(ratioAnalysis.netPowerW).toLocaleString('en-US')} W
                      </div>
                    </div>
                    <div className="rounded-md border border-oni-border bg-oni-bg px-3 py-2.5">
                      <div className="text-xs text-oni-text-subtle">模块净热量</div>
                      <div className="font-mono text-sm font-bold tabular-nums text-oni-text-strong mt-0.5">
                        {ratioAnalysis.netHeatKdtu >= 0 ? '+' : ''}
                        {ratioAnalysis.netHeatKdtu.toFixed(1)} kDTU/s
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-oni-heat/30 bg-oni-bg p-3">
                      <div className="text-xs font-semibold text-oni-heat mb-1.5">
                        必须外部输入的原料 ({ratioAnalysis.rawInputs.length})
                      </div>
                      {ratioAnalysis.rawInputs.length === 0 ? (
                        <div className="text-xs text-oni-bio">全链自给自足</div>
                      ) : (
                        <div className="space-y-1.5 font-mono text-xs tabular-nums max-h-36 overflow-y-auto">
                          {ratioAnalysis.rawInputs.map((f) => (
                            <div key={f.materialId} className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 min-w-0 font-sans text-oni-text-body">
                                <EntityIcon
                                  category="material"
                                  entityId={f.materialId}
                                  name={MATERIAL_MAP[f.materialId]?.name || f.materialId}
                                  size={24}
                                />
                                <span className="truncate">
                                  {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                                </span>
                              </span>
                              <span className="text-oni-heat shrink-0">
                                -{formatRate(f.amountPerCycle, f.materialId, timeUnit)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-md border border-oni-bio/30 bg-oni-bg p-3">
                      <div className="text-xs font-semibold text-oni-bio mb-1.5">
                        最终净产出与副产物 ({ratioAnalysis.finalOutputs.length})
                      </div>
                      {ratioAnalysis.finalOutputs.length === 0 ? (
                        <div className="text-xs text-oni-text-subtle">无净盈余产出</div>
                      ) : (
                        <div className="space-y-1.5 font-mono text-xs tabular-nums max-h-36 overflow-y-auto">
                          {ratioAnalysis.finalOutputs.map((f) => (
                            <div key={f.materialId} className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 min-w-0 font-sans text-oni-text-body">
                                <EntityIcon
                                  category="material"
                                  entityId={f.materialId}
                                  name={MATERIAL_MAP[f.materialId]?.name || f.materialId}
                                  size={24}
                                />
                                <span className="truncate">
                                  {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                                </span>
                              </span>
                              <span className="text-oni-bio shrink-0">
                                +{formatRate(f.amountPerCycle, f.materialId, timeUnit)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Entities to Build / Ranch / Plant / Tame */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-ui font-semibold text-oni-text-strong">
                        需要建造 / 养殖 / 种植 / 接入的单元
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setExploreMode('solution');
                          setPan({ x: 0, y: 0 });
                          setZoom(0.9);
                        }}
                        className="text-xs text-oni-oxygen hover:underline"
                      >
                        在左侧画布聚焦此链路 →
                      </button>
                    </div>

                    <div className="divide-y divide-oni-border rounded-md border border-oni-border bg-oni-bg max-h-60 overflow-y-auto">
                      {[
                        ...groupedStages.geysers,
                        ...groupedStages.plants,
                        ...groupedStages.critters,
                        ...groupedStages.buildings,
                      ].map((st) => {
                        const style = NODE_STYLE[st.node.type];
                        const stIcon = resolveWikiNodeIconMeta(st.node, activeBuildingMap);
                        return (
                          <div
                            key={st.node.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-oni-surface-alt cursor-pointer"
                            onClick={() => setSelectedNodeId(st.node.id)}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <EntityIcon
                                category={stIcon.category}
                                entityId={stIcon.entityId}
                                iconKey={stIcon.iconKey}
                                name={st.node.label}
                                accentColor={style.accent}
                                size={28}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-ui font-medium text-oni-text-strong truncate">
                                    {st.node.label}
                                  </span>
                                  <span className="text-xs text-oni-text-subtle shrink-0">
                                    {style.label}
                                  </span>
                                </div>
                                {st.powerW !== 0 && (
                                  <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                                    电力 {st.powerW >= 0 ? '+' : ''}
                                    {Math.round(st.powerW)} W · 热量 {st.heatKdtu.toFixed(1)} kDTU/s
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-oni-power font-semibold">
                                {st.exactCount.toFixed(2)} {st.node.unitLabel || '个'}
                              </div>
                              <div className="text-xs text-oni-text-muted">
                                建议建 {st.ceilCount} {st.node.unitLabel || '个'}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {ratioAnalysis.constructionBom.length > 0 && (
                    <div className="rounded-md border border-oni-border bg-oni-bg p-3 space-y-1.5">
                      <div className="text-xs font-semibold text-oni-text-body flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-oni-oxygen" />
                        <span>所需机器建造材料总计 (BOM，按取整台数)</span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                        {ratioAnalysis.constructionBom.map((b) => (
                          <span key={b.materialId} className="text-oni-text-muted">
                            {MATERIAL_MAP[b.materialId]?.name || b.materialId}{' '}
                            <strong className="text-oni-text-strong">{formatMassShort(b.amountKg)}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Transfer to Workbench + Sync to Colony */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleLoadSolverToWorkbench}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-oni-bio/60 bg-oni-bio/12 hover:bg-oni-bio/22 text-xs font-semibold text-oni-bio transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>将反推结果保存为新的自定义模块继续编辑 →</span>
                    </button>

                    {groupedStages.buildings.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSyncBuildingsToColony}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors"
                      >
                        {syncedToColony ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>已将 {groupedStages.buildings.length} 组机器并入综合收支表</span>
                          </>
                        ) : (
                          <>
                            <span>将本次设计的 {groupedStages.buildings.length} 组机器并入综合收支表</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded">
                  当前目标在「{ratioDirection === 'upstream' ? '逆向溯源' : '正向推演'}」方向上无可用工艺链路。请尝试切换“逆向 / 正向”模式或开启“全 Wiki 自动寻路”。
                </div>
              )}
            </div>
          )}
        </section>
        )}
      </div>
    </div>
  );
};
