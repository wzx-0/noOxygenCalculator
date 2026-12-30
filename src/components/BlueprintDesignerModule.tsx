import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Copy,
  CopyPlus,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Gamepad2,
  GitBranch,
  Grid3X3,
  Hash,
  Keyboard,
  Map as MapIcon,
  Maximize2,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Pipette,
  Plus,
  Radar,
  Redo2,
  RefreshCw,
  RotateCw,
  Ruler,
  Scaling,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  Undo2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CONDUIT_VARIANT_SPECS,
  WIRE_TIER_SPECS,
  getBlueprintCatalog,
  getBlueprintDefMap,
  getGasVisualStyle,
  getLiquidVisualStyle,
} from '../data/blueprintCatalog';
import { BLUEPRINT_PRESETS, BLUEPRINT_PRESET_CATEGORIES } from '../data/blueprintPresets';
import { getContentPackRegistryVersion, subscribeContentPacks } from '../data/contentPackRegistry';
import { CRITTER_MAP } from '../data/critters';
import { WIKI_PLANT_MAP } from '../data/plants';
import type {
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintCategory,
  BlueprintCopySettingsScope,
  BlueprintDocument,
  BlueprintNoteColor,
  BlueprintNoteInstance,
  BlueprintOverlay,
  BlueprintPortKind,
  BlueprintPaletteShortcutItem,
  BlueprintPresetCategory,
  BlueprintRegionPayload,
  BlueprintRotation,
  BlueprintSelectedCellEntity,
  BlueprintTool,
  BlueprintUserPrefs,
  ConduitLayerType,
  ConduitVariantId,
  LiquidFillLevel,
} from '../types/blueprint';
import type { DlcId, GeyserInstance, ResolvedTheme, StochasticYieldMode, TimeUnit, UserCustomModule } from '../types/oni';
import {
  BLUEPRINT_NOTE_COLOR_STYLES,
  type BlueprintCamera,
  type BlueprintMoveGhostItem,
  type BlueprintRenderGhost,
  hitTestBlueprintNoteAtPixel,
  renderBlueprintCanvas,
} from '../utils/blueprint/canvasRenderer';
import { analyzeBlueprintConnectivity } from '../utils/blueprint/connectivityAnalyzer';
import { analyzeBlueprintRockets } from '../utils/blueprint/rocketAnalyzer';
import {
  extractAutomationSetpointTag,
  getAutomationControlSpec,
} from '../utils/blueprint/automationSettings';
import { analyzePipeFlow } from '../utils/blueprint/pipeFlowAnalyzer';
import {
  HANGING_ONLY_PLANT_IDS,
  applySeedToPlanterInDoc,
  findPlanterForPlant,
  getPlantOccupiedCells,
  getPlanterSpec,
  getSeedDisplayName,
  getSeedEntryBySeedId,
  getSeedEntryByWebPlantId,
  isSeedNativelyCompatible,
} from '../utils/blueprint/plantRegistry';
import {
  ALL_CONDUIT_LAYERS,
  BLUEPRINT_MAX_HEIGHT,
  BLUEPRINT_MAX_WIDTH,
  BLUEPRINT_MIN_HEIGHT,
  BLUEPRINT_MIN_WIDTH,
  type BlueprintResizeMargins,
  CONDUIT_OVERLAY_BUILDING_LAYERS,
  OVERVIEW_HIT_LAYER_ORDER,
  applyConduitPath,
  applyDeleteTarget,
  applyRegionPaste,
  batchEraseInRect,
  buildLiquidLockRegion,
  canPlaceGasAt,
  canPlaceLiquidAt,
  cellKey,
  collectConnectedConduitKeys,
  collectConnectedEdgesInRect,
  computeOrthogonalPath,
  computeRectCells,
  disconnectConduitEdge,
  disconnectConduitEdgesInRect,
  expandDocToCoverBounds,
  extractBlueprintRegion,
  findConnectedLayersAcrossEdge,
  getBlueprintContentBounds,
  getEffectiveDimensions,
  getOccupiedCells,
  getTransformedPorts,
  hitTestBuildingAt,
  mirrorBlueprintRegionHorizontal,
  mirrorBlueprintRegionVertical,
  mirrorSelectedBuildingsInPlace,
  nearestEdgeInCell,
  nudgeSelectedBuildings,
  parseCellKey,
  rasterizeGridLine,
  resizeBlueprintByMargins,
  resizeBlueprintToSize,
  resolveDeleteTargetAtCell,
  rotateBlueprintRegion90,
  stripReplaceableWallTiles,
  toggleConduitEdge,
  trimBlueprintToContent,
  validateBuildingPlacement,
  validateCritterPlacement,
  validatePlantPlacement,
  validateRegionPaste,
} from '../utils/blueprint/geometry';
import {
  blueprintHistoryReducer,
  createBlueprintHistoryState,
} from '../utils/blueprint/historyReducer';
import { analyzeBlueprintPower } from '../utils/blueprint/powerAnalyzer';
import { analyzeBlueprintRooms } from '../utils/blueprint/roomAnalyzer';
import { createBlankBlueprintDocument } from '../utils/blueprint/shareCode';
import {
  analyzeBlueprintWithWorkbench,
  buildPendingChecklistFromModule,
  computeBlueprintWorkbenchDiff,
} from '../utils/blueprint/workbenchSync';
import {
  resolveBuildingConstruction,
  resolveBuildingMaterialIds,
  resolveEffectiveSlotMaterialId,
} from '../data/blueprintConstruction';
import {
  COPY_SCOPE_LABEL,
  computeCopySettingsPatch,
  createDefaultCopyScope,
  getCopyableSettingsMeta,
  summarizeCopyFields,
} from '../utils/blueprint/copySettings';
import { BlueprintBuildInfoCard } from './blueprint/BlueprintBuildInfoCard';
import { BlueprintCanvasSizePopover } from './blueprint/BlueprintCanvasSizePopover';
import {
  BlueprintExportModal,
  type BlueprintExportModalTab,
} from './blueprint/BlueprintExportModal';
import { BlueprintInspector, type InspectorTab } from './blueprint/BlueprintInspector';
import { BlueprintLibraryDrawer } from './blueprint/BlueprintLibraryDrawer';
import { BlueprintMinimap } from './blueprint/BlueprintMinimap';
import {
  importFromBlueprintsV2,
  parseBlueprintsV2Payload,
} from '../utils/blueprint/blueprintsV2Codec';
import {
  type LocalBlueprintFileEntry,
  pickLocalBlueprintDirectory,
  scanLocalBlueprintDirectory,
} from '../utils/blueprint/localBlueprintDir';
import {
  BlueprintPalette,
  type LiquidLockStampKind,
  getPaletteShortcutKey,
} from './blueprint/BlueprintPalette';
import { BlueprintShortcutsModal } from './blueprint/BlueprintShortcutsModal';

interface BlueprintDesignerModuleProps {
  blueprints: BlueprintDocument[];
  activeBlueprintId: string;
  onSelectBlueprint: (id: string) => void;
  onUpdateBlueprint: (doc: BlueprintDocument) => void;
  onAddBlueprint: (doc: BlueprintDocument) => void;
  onDeleteBlueprint: (id: string) => void;
  customModules: UserCustomModule[];
  globalGeysers?: GeyserInstance[];
  enabledDlcs: DlcId[];
  stochasticYieldMode: StochasticYieldMode;
  timeUnit: TimeUnit;
  resolvedTheme: ResolvedTheme;
  onSyncBlueprintToModule: (
    doc: BlueprintDocument,
    targetModuleId: string | null,
    options?: { openWorkbench?: boolean },
  ) => void;
  onOpenWorkbenchModule: (moduleId: string) => void;
  onCopyText?: (text: string) => Promise<boolean>;
  onReadClipboard?: () => Promise<string | null>;
  hideFileDownload?: boolean;
  loadBlueprintPrefs?: () => Partial<BlueprintUserPrefs> | null;
  saveBlueprintPrefs?: (prefs: BlueprintUserPrefs) => void;
}

const PORT_KIND_META: Record<
  BlueprintPortKind,
  { badge: string; dotClass: string; badgeClass: string; defaultDesc: string }
> = {
  liquid_in: {
    badge: '进液口 · 白',
    dotClass: 'bg-white border border-sky-400',
    badgeClass: 'bg-oni-oxygen/15 text-oni-oxygen border-oni-oxygen/40',
    defaultDesc: '液体输入端口',
  },
  liquid_out: {
    badge: '出液口 · 绿',
    dotClass: 'bg-emerald-400 border border-emerald-200',
    badgeClass: 'bg-oni-bio/15 text-oni-bio border-oni-bio/40',
    defaultDesc: '液体输出端口',
  },
  gas_in: {
    badge: '进气口 · 白',
    dotClass: 'bg-white border border-teal-400',
    badgeClass: 'bg-oni-oxygen/15 text-oni-oxygen border-oni-oxygen/40',
    defaultDesc: '气体输入端口',
  },
  gas_out: {
    badge: '出气口 · 绿',
    dotClass: 'bg-emerald-400 border border-emerald-200',
    badgeClass: 'bg-oni-bio/15 text-oni-bio border-oni-bio/40',
    defaultDesc: '气体输出端口',
  },
  conveyor_in: {
    badge: '轨道入 · 白',
    dotClass: 'bg-white border border-amber-400',
    badgeClass: 'bg-oni-power/15 text-oni-power border-oni-power/40',
    defaultDesc: '固体轨道输入',
  },
  conveyor_out: {
    badge: '轨道出 · 绿',
    dotClass: 'bg-emerald-400 border border-emerald-200',
    badgeClass: 'bg-oni-bio/15 text-oni-bio border-oni-bio/40',
    defaultDesc: '固体轨道输出',
  },
  power_in: {
    badge: '电力输入',
    dotClass: 'bg-yellow-400 border border-yellow-200',
    badgeClass: 'bg-oni-power/15 text-oni-power border-oni-power/40',
    defaultDesc: '用电接口',
  },
  power_out: {
    badge: '电力输出',
    dotClass: 'bg-amber-400 border border-amber-200',
    badgeClass: 'bg-oni-power/15 text-oni-power border-oni-power/40',
    defaultDesc: '发电输出接口',
  },
  power_joint: {
    badge: '穿墙接点',
    dotClass: 'bg-yellow-300 border border-yellow-100',
    badgeClass: 'bg-oni-power/15 text-oni-power border-oni-power/40',
    defaultDesc: '高负荷电线穿墙接点',
  },
  logic_in: {
    badge: '信号输入',
    dotClass: 'bg-rose-400 border border-rose-200',
    badgeClass: 'bg-oni-heat/15 text-oni-heat border-oni-heat/40',
    defaultDesc: '自动化控制信号输入',
  },
  logic_out: {
    badge: '信号输出',
    dotClass: 'bg-lime-400 border border-lime-200',
    badgeClass: 'bg-oni-bio/15 text-oni-bio border-oni-bio/40',
    defaultDesc: '自动化信号输出',
  },
  logic_reset: {
    badge: '复位信号',
    dotClass: 'bg-amber-400 border border-amber-200',
    badgeClass: 'bg-oni-power/15 text-oni-power border-oni-power/40',
    defaultDesc: '自动化复位信号输入',
  },
};

function isPortKindMatchingOverlay(kind: BlueprintPortKind, ov: BlueprintOverlay): boolean {
  if (ov === 'liquid') return kind === 'liquid_in' || kind === 'liquid_out';
  if (ov === 'gas') return kind === 'gas_in' || kind === 'gas_out';
  if (ov === 'conveyor') return kind === 'conveyor_in' || kind === 'conveyor_out';
  if (ov === 'power') return kind === 'power_in' || kind === 'power_out' || kind === 'power_joint';
  if (ov === 'automation') return kind === 'logic_in' || kind === 'logic_out' || kind === 'logic_reset';
  return true;
}

const BLUEPRINT_PREFS_STORAGE_KEY = 'oni_blueprint_prefs_v1';

const DEFAULT_USER_PREFS: BlueprintUserPrefs = {
  favorites: [],
  recents: [],
  showGrid: true,
  showCoordinates: true,
  showMinimap: false,
  showOverlayBridgesAndPorts: true,
  showNotes: true,
  noteOpacity: 1,
  showReachOverlay: false,
  showPipeFlow: true,
  showGeyserSpouts: true,
  paletteLayout: 'sidebar',
};

function normalizeUserPrefs(raw: Partial<BlueprintUserPrefs> | null | undefined): BlueprintUserPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_USER_PREFS };
  return {
    favorites: Array.isArray(raw.favorites) ? raw.favorites.slice(0, 32) : [],
    recents: Array.isArray(raw.recents) ? raw.recents.slice(0, 8) : [],
    showGrid: raw.showGrid !== false,
    showCoordinates: raw.showCoordinates !== false,
    showMinimap: Boolean(raw.showMinimap),
    showOverlayBridgesAndPorts: raw.showOverlayBridgesAndPorts !== false,
    showNotes: raw.showNotes !== false,
    noteOpacity:
      typeof raw.noteOpacity === 'number' && Number.isFinite(raw.noteOpacity)
        ? Math.max(0.2, Math.min(1, raw.noteOpacity))
        : 1,
    showReachOverlay: Boolean(raw.showReachOverlay),
    showPipeFlow: raw.showPipeFlow !== false,
    showGeyserSpouts: raw.showGeyserSpouts !== false,
    paletteLayout: raw.paletteLayout === 'vanilla' ? 'vanilla' : 'sidebar',
    vanillaPanelWidth:
      typeof raw.vanillaPanelWidth === 'number' && Number.isFinite(raw.vanillaPanelWidth)
        ? Math.max(280, Math.min(760, Math.round(raw.vanillaPanelWidth)))
        : undefined,
    vanillaGridHeight:
      typeof raw.vanillaGridHeight === 'number' && Number.isFinite(raw.vanillaGridHeight)
        ? Math.max(140, Math.min(620, Math.round(raw.vanillaGridHeight)))
        : undefined,
    vanillaChecklistHeight:
      typeof raw.vanillaChecklistHeight === 'number' && Number.isFinite(raw.vanillaChecklistHeight)
        ? Math.max(72, Math.min(380, Math.round(raw.vanillaChecklistHeight)))
        : undefined,
    vanillaRecentsHeight:
      typeof raw.vanillaRecentsHeight === 'number' && Number.isFinite(raw.vanillaRecentsHeight)
        ? Math.max(80, Math.min(400, Math.round(raw.vanillaRecentsHeight)))
        : undefined,
  };
}

function defaultLoadPrefs(): Partial<BlueprintUserPrefs> | null {
  try {
    const raw = window.localStorage.getItem(BLUEPRINT_PREFS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<BlueprintUserPrefs>;
  } catch {
    return null;
  }
}

function defaultSavePrefs(prefs: BlueprintUserPrefs): void {
  try {
    window.localStorage.setItem(BLUEPRINT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

const OVERLAY_OPTIONS: Array<{ id: BlueprintOverlay; label: string; short: string; keyHint: string }> = [
  { id: 'all', label: '建筑总览', short: '总览', keyHint: '1' },
  { id: 'room', label: '房间空间 (F11)', short: '房间', keyHint: '2' },
  { id: 'gas_env', label: '气液分布', short: '气液', keyHint: '3' },
  { id: 'liquid', label: '液体管道', short: '水管', keyHint: '4' },
  { id: 'gas', label: '气体管道', short: '气管', keyHint: '5' },
  { id: 'power', label: '电力电网', short: '电线', keyHint: '6' },
  { id: 'automation', label: '自动化', short: '自控', keyHint: '7' },
  { id: 'conveyor', label: '运输轨道', short: '轨道', keyHint: '8' },
];

function getActiveHitLayers(overlay: BlueprintOverlay): BlueprintBuildingDef['objectLayer'][] {
  return isConduitOverlay(overlay)
    ? CONDUIT_OVERLAY_BUILDING_LAYERS[overlay]
    : OVERVIEW_HIT_LAYER_ORDER;
}

const OVERLAY_LAYER_LABEL: Record<ConduitLayerType, string> = {
  liquid: '水管',
  gas: '气管',
  power: '电线',
  automation: '信号线',
  conveyor: '轨道',
};

function isConduitOverlay(ov: BlueprintOverlay): ov is ConduitLayerType {
  return (
    ov === 'liquid' ||
    ov === 'gas' ||
    ov === 'power' ||
    ov === 'automation' ||
    ov === 'conveyor'
  );
}

function makeUid(prefix = 'b'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * For OnFloor buildings, softly snap Y to an adjacent valid floor (+1, -1, or bottom-anchored)
 * when the raw cursor cell is 1 cell off a valid floor, matching ONI's in-game placement feel.
 */
function resolveSnappedOnFloorY(
  baseDoc: BlueprintDocument,
  def: BlueprintBuildingDef,
  gx: number,
  gy: number,
  rot: BlueprintRotation,
  flip: boolean,
  defMap: Record<string, BlueprintBuildingDef>,
): number {
  if (def.buildRule !== 'OnFloor') return gy;
  const dims = getEffectiveDimensions(def, rot);
  const testY = (candY: number): boolean => {
    if (candY < 0 || candY + dims.height > baseDoc.height) return false;
    const prepared = stripReplaceableWallTiles(baseDoc, def, gx, candY, rot, defMap);
    const v = validateBuildingPlacement(prepared.doc, def, gx, candY, rot, flip, defMap);
    return v.ok && v.warnings.length === 0;
  };
  if (testY(gy)) return gy;
  const candidates = [gy + 1, gy - 1, gy - (dims.height - 1)];
  for (const cand of candidates) {
    if (cand !== gy && testY(cand)) return cand;
  }
  return gy;
}

export const BlueprintDesignerModule: React.FC<BlueprintDesignerModuleProps> = ({
  blueprints,
  activeBlueprintId,
  onSelectBlueprint,
  onUpdateBlueprint,
  onAddBlueprint,
  onDeleteBlueprint,
  customModules,
  globalGeysers = [],
  enabledDlcs,
  stochasticYieldMode,
  timeUnit,
  resolvedTheme,
  onSyncBlueprintToModule,
  onOpenWorkbenchModule,
  onCopyText,
  onReadClipboard,
  hideFileDownload = false,
  loadBlueprintPrefs,
  saveBlueprintPrefs,
}) => {
  const activeExternalDoc = useMemo(
    () => blueprints.find((b) => b.id === activeBlueprintId) || blueprints[0] || createBlankBlueprintDocument(),
    [blueprints, activeBlueprintId],
  );

  const [history, dispatchHistory] = useReducer(
    blueprintHistoryReducer,
    activeExternalDoc,
    createBlueprintHistoryState,
  );
  const doc = history.present;

  // User preferences (favorites, recents, grid/coords/minimap toggles)
  const [userPrefs, setUserPrefs] = useState<BlueprintUserPrefs>(() =>
    normalizeUserPrefs(loadBlueprintPrefs ? loadBlueprintPrefs() : defaultLoadPrefs()),
  );

  const persistPrefs = useCallback(
    (updater: (prev: BlueprintUserPrefs) => BlueprintUserPrefs) => {
      setUserPrefs((prev) => {
        const next = updater(prev);
        if (saveBlueprintPrefs) saveBlueprintPrefs(next);
        else defaultSavePrefs(next);
        return next;
      });
    },
    [saveBlueprintPrefs],
  );

  const recordRecentItem = useCallback(
    (item: BlueprintPaletteShortcutItem) => {
      const targetKey = getPaletteShortcutKey(item);
      persistPrefs((prev) => {
        const deduped = prev.recents.filter((r) => getPaletteShortcutKey(r) !== targetKey);
        return { ...prev, recents: [item, ...deduped].slice(0, 8) };
      });
    },
    [persistPrefs],
  );

  const handleToggleFavorite = useCallback(
    (item: BlueprintPaletteShortcutItem) => {
      const targetKey = getPaletteShortcutKey(item);
      persistPrefs((prev) => {
        const exists = prev.favorites.some((f) => getPaletteShortcutKey(f) === targetKey);
        return {
          ...prev,
          favorites: exists
            ? prev.favorites.filter((f) => getPaletteShortcutKey(f) !== targetKey)
            : [item, ...prev.favorites].slice(0, 32),
        };
      });
    },
    [persistPrefs],
  );

  // Sync external blueprint switching & external metadata updates (e.g. linkedModuleId after Save-to-Workbench)
  const lastExternalIdRef = useRef<string>(activeExternalDoc.id);
  useEffect(() => {
    if (activeExternalDoc.id !== lastExternalIdRef.current) {
      lastExternalIdRef.current = activeExternalDoc.id;
      dispatchHistory({ type: 'REPLACE', next: activeExternalDoc });
      setSelectedUids(new Set());
      setSelectedCellEntity(null);
      setSelectedRoomAnchor(null);
      setHighlightedCircuitIndex(null);
      setFocusMarker(null);
      setMeasureRect(null);
      setEditingNote(null);
      setConfirmDeleteBp(false);
      setIsRenamingBp(false);
    } else if (
      (activeExternalDoc.linkedModuleId ?? null) !== (doc.linkedModuleId ?? null)
    ) {
      dispatchHistory({
        type: 'SYNC_META',
        patch: {
          linkedModuleId: activeExternalDoc.linkedModuleId ?? null,
          updatedAt: activeExternalDoc.updatedAt,
        },
      });
    }
  }, [activeExternalDoc, doc.linkedModuleId]);

  // Propagate committed local changes back up to global colony state
  const commitDoc = useCallback(
    (next: BlueprintDocument) => {
      const stamped = { ...next, updatedAt: Date.now() };
      dispatchHistory({ type: 'COMMIT', next: stamped });
      onUpdateBlueprint(stamped);
    },
    [onUpdateBlueprint],
  );

  // Sync Undo/Redo result back to parent
  const prevPresentRef = useRef(doc);
  useEffect(() => {
    if (prevPresentRef.current !== doc) {
      prevPresentRef.current = doc;
      if (doc.id === activeExternalDoc.id && doc.updatedAt !== activeExternalDoc.updatedAt) {
        onUpdateBlueprint(doc);
      }
    }
  }, [doc, activeExternalDoc.id, activeExternalDoc.updatedAt, onUpdateBlueprint]);

  // Full building catalog & lookup map for active DLCs
  const contentPackVersion = useSyncExternalStore(
    subscribeContentPacks,
    getContentPackRegistryVersion,
  );
  const catalog = useMemo(
    () => getBlueprintCatalog(enabledDlcs),
    [enabledDlcs, contentPackVersion],
  );
  const defMap = useMemo(
    () => getBlueprintDefMap(enabledDlcs),
    [enabledDlcs, contentPackVersion],
  );

  // Live analyses (rooms, 5-tier power, 5-layer connectivity audit, 6-stage workbench sync)
  const roomAnalysis = useMemo(() => analyzeBlueprintRooms(doc, defMap), [doc, defMap]);
  const powerAnalysis = useMemo(() => analyzeBlueprintPower(doc, defMap), [doc, defMap]);
  const blueprintPowerTotals = useMemo(() => {
    let allLoadW = 0;
    let allGenW = 0;
    for (const b of doc.buildings) {
      const def = defMap[b.defId];
      if (!def || def.transformerCapW) continue;
      const pw = def.powerW ?? 0;
      if (pw > 0) allLoadW += pw;
      else if (pw < 0) allGenW += Math.abs(pw);
    }
    return { allLoadW, allGenW };
  }, [doc.buildings, defMap]);
  const connectivityAudit = useMemo(() => analyzeBlueprintConnectivity(doc, defMap), [doc, defMap]);
  const rocketAnalysis = useMemo(() => analyzeBlueprintRockets(doc, defMap), [doc, defMap]);

  const linkedModule = useMemo(
    () => (doc.linkedModuleId ? customModules.find((m) => m.id === doc.linkedModuleId) || null : null),
    [doc.linkedModuleId, customModules],
  );
  const availableGeyserEntries = useMemo(() => {
    const out: Array<{ instance: GeyserInstance; sourceLabel: string }> = [];
    const seen = new Set<string>();
    if (linkedModule) {
      for (const g of linkedModule.geysers) {
        if (seen.has(g.instanceId)) continue;
        seen.add(g.instanceId);
        out.push({ instance: g, sourceLabel: `模块·${linkedModule.name}` });
      }
    }
    for (const g of globalGeysers) {
      if (seen.has(g.instanceId)) continue;
      seen.add(g.instanceId);
      out.push({ instance: g, sourceLabel: '间歇泉计算器' });
    }
    return out;
  }, [linkedModule, globalGeysers]);
  const availableGeyserInstances = useMemo(
    () => availableGeyserEntries.map((e) => e.instance),
    [availableGeyserEntries],
  );
  const workbenchSync = useMemo(
    () =>
      analyzeBlueprintWithWorkbench(
        doc,
        enabledDlcs,
        linkedModule,
        stochasticYieldMode,
        availableGeyserInstances,
      ),
    [doc, enabledDlcs, linkedModule, stochasticYieldMode, availableGeyserInstances],
  );
  const pendingChecklist = useMemo(
    () => buildPendingChecklistFromModule(doc, linkedModule, enabledDlcs),
    [doc, linkedModule, enabledDlcs],
  );
  const workbenchDiff = useMemo(
    () =>
      computeBlueprintWorkbenchDiff(
        doc,
        linkedModule,
        enabledDlcs,
        availableGeyserInstances,
      ),
    [doc, linkedModule, enabledDlcs, availableGeyserInstances],
  );
  const [autoPlaceNeutronium, setAutoPlaceNeutronium] = useState(true);

  // Editor state
  const [overlay, setOverlay] = useState<BlueprintOverlay>('all');

  const isFlowOverlay = overlay === 'liquid' || overlay === 'gas' || overlay === 'conveyor';
  const showPipeFlow = userPrefs.showPipeFlow !== false;
  const pipeFlowAnalysis = useMemo(() => {
    if (overlay !== 'liquid' && overlay !== 'gas' && overlay !== 'conveyor') return null;
    return analyzePipeFlow(doc, defMap, overlay);
  }, [doc, defMap, overlay]);

  const [flowAnimPhase, setFlowAnimPhase] = useState(0);
  useEffect(() => {
    if (!isFlowOverlay || !showPipeFlow || !pipeFlowAnalysis || pipeFlowAnalysis.edges.length === 0) {
      return;
    }
    let rafId = 0;
    let lastTick = performance.now();
    const step = (now: number) => {
      if (now - lastTick >= 38) {
        lastTick = now;
        setFlowAnimPhase((now % 1100) / 1100);
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isFlowOverlay, showPipeFlow, pipeFlowAnalysis]);
  const [tool, setTool] = useState<BlueprintTool>('select');
  const [activeCategory, setActiveCategory] = useState<BlueprintCategory>('structure');
  const [selectedDefId, setSelectedDefId] = useState<string | null>('tile');
  const [selectedBuildingMaterialId, setSelectedBuildingMaterialId] = useState<string | null>(null);
  const [selectedBuildingMaterialIds, setSelectedBuildingMaterialIds] = useState<string[]>([]);
  const [copySettingsSourceUid, setCopySettingsSourceUid] = useState<string | null>(null);
  const [copySettingsScope, setCopySettingsScope] = useState<BlueprintCopySettingsScope>({
    materials: true,
    recipes: true,
    automation: true,
    storage: true,
    plant: true,
    door: true,
  });
  const [selectedConduitVariant, setSelectedConduitVariant] = useState<ConduitVariantId | null>(null);
  const [selectedConduitLayer, setSelectedConduitLayer] = useState<ConduitLayerType>('liquid');
  const [selectedConduitMaterialId, setSelectedConduitMaterialId] = useState<string | null>(null);
  const [selectedLiquidMaterialId, setSelectedLiquidMaterialId] = useState<string>('water');
  const [selectedLiquidMassKg, setSelectedLiquidMassKg] = useState<number>(300);
  const [selectedLiquidFillLevel, setSelectedLiquidFillLevel] = useState<LiquidFillLevel>('half');
  const [selectedGasMaterialId, setSelectedGasMaterialId] = useState<string>('oxygen');
  const [selectedGasMassKg, setSelectedGasMassKg] = useState<number>(1.5);
  const [selectedPlantBrush, setSelectedPlantBrush] = useState<{
    plantId: string;
    hanging: boolean;
  } | null>(null);
  const [plantWildMode, setPlantWildMode] = useState<boolean>(false);
  const [selectedCritterId, setSelectedCritterId] = useState<string | null>(null);
  const [rotation, setRotation] = useState<BlueprintRotation>(0);
  const [tileDrawMode, setTileDrawMode] = useState<'line' | 'rect' | 'hollow'>('line');
  const [flippedX, setFlippedX] = useState<boolean>(false);
  const [autoStickConduits, setAutoStickConduits] = useState<boolean>(false);
  const [strictBuildRules, setStrictBuildRules] = useState<boolean>(true);
  const [includeConduitsInCopy, setIncludeConduitsInCopy] = useState<boolean>(true);
  const [showPalette, setShowPalette] = useState<boolean>(true);
  const [showInspector, setShowInspector] = useState<boolean>(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('rooms_power');
  const [showPresetMenu, setShowPresetMenu] = useState<boolean>(false);
  const [presetCategory, setPresetCategory] = useState<BlueprintPresetCategory | 'all'>('all');
  const [presetQuery, setPresetQuery] = useState<string>('');
  const [showSizePopover, setShowSizePopover] = useState<boolean>(false);
  const [showRulesPopover, setShowRulesPopover] = useState<boolean>(false);
  const [confirmDeleteBp, setConfirmDeleteBp] = useState<boolean>(false);
  const [isRenamingBp, setIsRenamingBp] = useState<boolean>(false);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [exportModalInitialTab, setExportModalInitialTab] = useState<BlueprintExportModalTab>('png');
  const [showLibraryDrawer, setShowLibraryDrawer] = useState<boolean>(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [localDirHandle, setLocalDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [localDirFiles, setLocalDirFiles] = useState<LocalBlueprintFileEntry[]>([]);
  const [pasteForceReplace, setPasteForceReplace] = useState<boolean>(false);
  const [pasteGridSnap, setPasteGridSnap] = useState<boolean>(false);
  const [snapshotHistory, setSnapshotHistory] = useState<BlueprintRegionPayload[]>([]);
  const [isDraggingFileOver, setIsDraggingFileOver] = useState<boolean>(false);
  const lastPasteOriginRef = useRef<{ x: number; y: number } | null>(null);

  // Selection, Diagnostics Focus & Region Paste state
  const [selectedUids, setSelectedUids] = useState<Set<string>>(() => new Set());
  const [selectedCellEntity, setSelectedCellEntity] = useState<BlueprintSelectedCellEntity | null>(null);
  const [selectedRoomAnchor, setSelectedRoomAnchor] = useState<string | null>(null);
  const [highlightedCircuitIndex, setHighlightedCircuitIndex] = useState<number | null>(null);
  const [focusMarker, setFocusMarker] = useState<{ x: number; y: number; label?: string } | null>(null);
  const [activePasteRegion, setActivePasteRegion] = useState<BlueprintRegionPayload | null>(null);
  const [measureRect, setMeasureRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [editingNote, setEditingNote] = useState<{
    uid: string | null;
    x: number;
    y: number;
    text: string;
    color: BlueprintNoteColor;
  } | null>(null);
  const [lastNoteColor, setLastNoteColor] = useState<BlueprintNoteColor>('amber');
  const [hoveredCell, setHoveredCell] = useState<{ x: number; y: number } | null>(null);

  const hoveredPortEntries = useMemo(() => {
    if (!hoveredCell) return [];
    if (
      hoveredCell.x < 0 ||
      hoveredCell.y < 0 ||
      hoveredCell.x >= doc.width ||
      hoveredCell.y >= doc.height
    ) {
      return [];
    }
    const entries: Array<{
      uid: string;
      buildingName: string;
      kind: BlueprintPortKind;
      label: string;
      matchesOverlay: boolean;
      powerW?: number;
      transformerCapW?: number;
    }> = [];
    for (const inst of doc.buildings) {
      const def = defMap[inst.defId];
      if (!def || def.ports.length === 0) continue;
      const ports = getTransformedPorts(def, inst.x, inst.y, inst.rotation, inst.flippedX);
      for (const p of ports) {
        if (p.wx !== hoveredCell.x || p.wy !== hoveredCell.y) continue;
        const matchesOverlay = isPortKindMatchingOverlay(p.kind, overlay);
        entries.push({
          uid: inst.uid,
          buildingName: def.name,
          kind: p.kind,
          label: p.label || PORT_KIND_META[p.kind].defaultDesc,
          matchesOverlay,
          powerW: def.powerW,
          transformerCapW: def.transformerCapW,
        });
      }
    }
    if (entries.length === 0) return [];
    if (isConduitOverlay(overlay)) {
      const matched = entries.filter((e) => e.matchesOverlay);
      return matched.length > 0 ? matched : [];
    }
    return entries;
  }, [hoveredCell, doc.buildings, doc.width, doc.height, defMap, overlay]);
  const [hoveredUid, setHoveredUid] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const regionClipboardRef = useRef<BlueprintRegionPayload | null>(null);
  const lastMarqueeRectRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const showToast = useCallback((text: string, kind: 'info' | 'warn' = 'info') => {
    setToast({ kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1900);
  }, []);

  // Clear stale advisory toast whenever the user switches tool, overlay, or inspector tab
  useEffect(() => {
    setToast(null);
  }, [tool, overlay, inspectorTab]);

  const syncInspectorToPropsIfOpen = useCallback(() => {
    if (showInspector) setInspectorTab('props');
  }, [showInspector]);

  // Canvas, Camera, and Pointer drag refs
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewport, setViewport] = useState({ width: 800, height: 560 });
  const [camera, setCamera] = useState<BlueprintCamera>({ offsetX: 36, offsetY: 36, tileSize: 28 });
  const [spriteTick, setSpriteTick] = useState(0);
  const [ghost, setGhost] = useState<BlueprintRenderGhost | null>(null);

  const dragRef = useRef<
    | null
    | {
        kind: 'pan';
        startClientX: number;
        startClientY: number;
        startOffsetX: number;
        startOffsetY: number;
        moved: boolean;
        clearSelectionOnTap: boolean;
      }
    | {
        kind: 'conduit';
        startCell: { x: number; y: number };
        lastCell: { x: number; y: number };
        horizontalFirst: boolean | null;
        altKey: boolean;
      }
    | { kind: 'liquid_rect'; startCell: { x: number; y: number } }
    | { kind: 'gas_rect'; startCell: { x: number; y: number } }
    | { kind: 'tile_rect'; startCell: { x: number; y: number }; hollow: boolean }
    | { kind: 'erase_rect'; startCell: { x: number; y: number } }
    | { kind: 'measure'; startCell: { x: number; y: number } }
    | { kind: 'marquee'; startCell: { x: number; y: number }; moved: boolean }
    | { kind: 'copy_settings_rect'; startCell: { x: number; y: number }; moved: boolean }
    | {
        kind: 'move_buildings';
        startCell: { x: number; y: number };
        startClientX: number;
        startClientY: number;
        origPositions: Map<string, { x: number; y: number }>;
        cloneMode: boolean;
        moved: boolean;
      }
    | {
        kind: 'move_note';
        uid: string;
        origX: number;
        origY: number;
        startClientX: number;
        startClientY: number;
        moved: boolean;
        draftX: number;
        draftY: number;
      }
    | {
        kind: 'paint_tiles';
        draftDoc: BlueprintDocument;
        visited: Set<string>;
        lastCell: { x: number; y: number };
        totalOffsetX: number;
        totalOffsetY: number;
      }
    | {
        kind: 'paint_plants';
        draftDoc: BlueprintDocument;
        visited: Set<string>;
        lastCell: { x: number; y: number };
        placedCount: number;
        firstError?: string;
        firstWarning?: string;
      }
    | {
        kind: 'erase_drag';
        draftDoc: BlueprintDocument;
        visited: Set<string>;
        lastCell: { x: number; y: number };
        dirty: boolean;
      }
    | { kind: 'disconnect'; startCell: { x: number; y: number }; startFracX: number; startFracY: number }
  >(null);

  // ResizeObserver for crisp DPR canvas sizing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nextW = Math.floor(rect.width);
        const nextH = Math.floor(rect.height);
        setViewport((prev) => {
          if (prev.width === nextW && prev.height === nextH) return prev;
          const dw = nextW - prev.width;
          if (prev.width > 0 && Math.abs(dw) >= 80 && Math.abs(dw) <= 450) {
            setCamera((cam) => ({ ...cam, offsetX: Math.round(cam.offsetX + dw / 2) }));
          }
          return { width: nextW, height: nextH };
        });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clampCamera = useCallback(
    (next: BlueprintCamera, targetDoc: BlueprintDocument = doc, vp = viewport): BlueprintCamera => {
      const ts = Math.max(10, Math.min(72, next.tileSize));
      const boardW = targetDoc.width * ts;
      const boardH = targetDoc.height * ts;
      const minVisible = 80;
      const minOffsetX = minVisible - boardW;
      const maxOffsetX = vp.width - minVisible;
      const minOffsetY = minVisible - boardH;
      const maxOffsetY = vp.height - minVisible;
      return {
        tileSize: ts,
        offsetX: Math.max(minOffsetX, Math.min(maxOffsetX, next.offsetX)),
        offsetY: Math.max(minOffsetY, Math.min(maxOffsetY, next.offsetY)),
      };
    },
    [doc, viewport],
  );

  const centerCameraAtGrid = useCallback(
    (gx: number, gy: number) => {
      setCamera((prev) =>
        clampCamera({
          ...prev,
          offsetX: Math.round(viewport.width / 2 - (gx + 0.5) * prev.tileSize),
          offsetY: Math.round(viewport.height / 2 - (gy + 0.5) * prev.tileSize),
        }),
      );
    },
    [viewport, clampCamera],
  );

  const focusCameraOnCell = useCallback(
    (gx: number, gy: number, targetOverlay?: BlueprintOverlay, label?: string) => {
      if (targetOverlay) setOverlay(targetOverlay);
      centerCameraAtGrid(gx, gy);
      setFocusMarker({ x: Math.round(gx), y: Math.round(gy), label });
      if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = window.setTimeout(() => setFocusMarker(null), 2800);
    },
    [centerCameraAtGrid],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      setCamera((prev) => {
        const nextTile = Math.max(10, Math.min(72, prev.tileSize * factor));
        const worldX = (cx - prev.offsetX) / prev.tileSize;
        const worldY = (cy - prev.offsetY) / prev.tileSize;
        return clampCamera({
          tileSize: nextTile,
          offsetX: cx - worldX * nextTile,
          offsetY: cy - worldY * nextTile,
        });
      });
    },
    [viewport, clampCamera],
  );

  const fitCameraToDoc = useCallback(
    (targetDoc: BlueprintDocument = doc, vp = viewport) => {
      const pad = 44;
      const availW = Math.max(120, vp.width - pad * 2);
      const availH = Math.max(120, vp.height - pad * 2);
      const ts = Math.max(12, Math.min(44, Math.floor(Math.min(availW / targetDoc.width, availH / targetDoc.height))));
      const boardW = targetDoc.width * ts;
      const boardH = targetDoc.height * ts;
      setCamera({
        tileSize: ts,
        offsetX: Math.round((vp.width - boardW) / 2),
        offsetY: Math.round((vp.height - boardH) / 2),
      });
    },
    [doc, viewport],
  );

  // Auto-fit when blueprint changes or first measured
  const fittedKeyRef = useRef<string>('');
  useEffect(() => {
    if (viewport.width <= 0 || viewport.height <= 0) return;
    const key = `${doc.id}:${doc.width}x${doc.height}`;
    if (fittedKeyRef.current !== key) {
      fittedKeyRef.current = key;
      fitCameraToDoc(doc, viewport);
    }
  }, [doc, viewport, fitCameraToDoc]);

  const screenToGridWithFrac = useCallback(
    (clientX: number, clientY: number): { x: number; y: number; fracX: number; fracY: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const wx = (lx - camera.offsetX) / camera.tileSize;
      const wy = (ly - camera.offsetY) / camera.tileSize;
      const gx = Math.floor(wx);
      const gy = Math.floor(wy);
      return { x: gx, y: gy, fracX: wx - gx, fracY: wy - gy };
    },
    [camera],
  );

  const screenToGrid = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const res = screenToGridWithFrac(clientX, clientY);
      return res ? { x: res.x, y: res.y } : null;
    },
    [screenToGridWithFrac],
  );

  const selectedDef = selectedDefId ? defMap[selectedDefId] || null : null;

  const buildExpandPreview = useCallback(
    (
      baseDoc: BlueprintDocument,
      minX: number,
      minY: number,
      maxX: number,
      maxY: number,
    ): BlueprintRenderGhost['expandPreview'] => {
      const addLeft = minX < 0 ? -minX : 0;
      const addTop = minY < 0 ? -minY : 0;
      const addRight = maxX >= baseDoc.width ? maxX - baseDoc.width + 1 : 0;
      const addBottom = maxY >= baseDoc.height ? maxY - baseDoc.height + 1 : 0;
      if (addLeft === 0 && addTop === 0 && addRight === 0 && addBottom === 0) return undefined;
      const newWidth = baseDoc.width + addLeft + addRight;
      const newHeight = baseDoc.height + addTop + addBottom;
      if (newWidth > BLUEPRINT_MAX_WIDTH || newHeight > BLUEPRINT_MAX_HEIGHT) return undefined;
      return {
        minX: -addLeft,
        minY: -addTop,
        maxX: baseDoc.width - 1 + addRight,
        maxY: baseDoc.height - 1 + addBottom,
        newWidth,
        newHeight,
      };
    },
    [],
  );

  // Clear transient preview whenever overlay or active tool changes
  useEffect(() => {
    setGhost(null);
    if (tool !== 'measure') setMeasureRect(null);
    if (tool !== 'paste') setActivePasteRegion(null);
  }, [overlay, tool]);

  const isAutoNeutroniumTarget = useCallback(
    (def: BlueprintBuildingDef | null | undefined): boolean =>
      Boolean(
        def &&
          (Boolean(def.geyserId) || def.id === 'metal_volcano' || def.id === 'oil_well_deposit'),
      ),
    [],
  );

  const buildAutoNeutroniumTiles = useCallback(
    (
      targetDoc: BlueprintDocument,
      def: BlueprintBuildingDef,
      tx: number,
      ty: number,
      rot: BlueprintRotation,
    ): BlueprintBuildingInstance[] => {
      if (!autoPlaceNeutronium || !isAutoNeutroniumTarget(def) || !defMap['neutronium']) {
        return [];
      }
      const effDims = getEffectiveDimensions(def, rot);
      const baseW = def.neutroniumBaseWidth ?? 4;
      const originDx = def.width - 1 - Math.floor(def.width / 2);
      const baseOriginDx = baseW - 1 - Math.floor(baseW / 2);
      const baseStartX = tx + originDx - baseOriginDx;
      const baseY = ty + effDims.height;
      if (baseY < 0 || baseY >= targetDoc.height) return [];
      const occupied = new Set<string>();
      for (const b of targetDoc.buildings) {
        const bDef = defMap[b.defId];
        if (!bDef) continue;
        if (bDef.objectLayer !== 'tile' && bDef.objectLayer !== 'door' && !bDef.isSolidTile) {
          continue;
        }
        const cells = getOccupiedCells(bDef, b.x, b.y, b.rotation);
        for (const c of cells) occupied.add(cellKey(c.x, c.y));
      }
      const tiles: BlueprintBuildingInstance[] = [];
      for (let dx = 0; dx < baseW; dx++) {
        const bx = baseStartX + dx;
        if (bx < 0 || bx >= targetDoc.width) continue;
        if (occupied.has(cellKey(bx, baseY))) continue;
        tiles.push({
          uid: `b-neu-${Date.now()}-${dx}-${Math.random().toString(36).slice(2, 5)}`,
          defId: 'neutronium',
          x: bx,
          y: baseY,
          rotation: 0,
        });
      }
      return tiles;
    },
    [autoPlaceNeutronium, defMap, isAutoNeutroniumTarget],
  );

  const getPlacementExpandBounds = useCallback(
    (def: BlueprintBuildingDef, gx: number, gy: number, rot: BlueprintRotation) => {
      const dims = getEffectiveDimensions(def, rot);
      let minX = gx;
      const minY = gy;
      let maxX = gx + dims.width - 1;
      let maxY = gy + dims.height - 1;
      if (autoPlaceNeutronium && isAutoNeutroniumTarget(def) && defMap['neutronium']) {
        const baseW = def.neutroniumBaseWidth ?? 4;
        const originDx = def.width - 1 - Math.floor(def.width / 2);
        const baseOriginDx = baseW - 1 - Math.floor(baseW / 2);
        const baseStartX = gx + originDx - baseOriginDx;
        minX = Math.min(minX, baseStartX);
        maxX = Math.max(maxX, baseStartX + baseW - 1);
        maxY = Math.max(maxY, gy + dims.height);
      }
      return { minX, minY, maxX, maxY };
    },
    [autoPlaceNeutronium, defMap, isAutoNeutroniumTarget],
  );

  // Build dynamic placement, region-paste, measure, or eraser hover ghost
  const effectiveGhost = useMemo<BlueprintRenderGhost | null>(() => {
    if (ghost) return ghost;
    if (tool === 'measure' && measureRect) {
      return { kind: 'measure', rect: measureRect };
    }
    if (tool === 'paste' && activePasteRegion && hoveredCell) {
      const originX = hoveredCell.x - Math.floor(activePasteRegion.width / 2);
      const originY = hoveredCell.y - Math.floor(activePasteRegion.height / 2);
      const exp = expandDocToCoverBounds(
        doc,
        originX,
        originY,
        originX + activePasteRegion.width - 1,
        originY + activePasteRegion.height - 1,
        defMap,
      );
      const evalDoc = exp.overflowed ? doc : exp.doc;
      const preview = validateRegionPaste(
        evalDoc,
        activePasteRegion,
        originX + exp.offsetX,
        originY + exp.offsetY,
        defMap,
      );
      const conflictCells =
        exp.offsetX || exp.offsetY
          ? preview.conflictCells.map((c) => ({ x: c.x - exp.offsetX, y: c.y - exp.offsetY }))
          : preview.conflictCells;
      return {
        kind: 'region_paste',
        region: activePasteRegion,
        x: originX,
        y: originY,
        pasteConflictCells: conflictCells,
        pasteConflictCount: preview.conflictCount,
        expandPreview: exp.expanded
          ? buildExpandPreview(
              doc,
              originX,
              originY,
              originX + activePasteRegion.width - 1,
              originY + activePasteRegion.height - 1,
            )
          : undefined,
      };
    }
    if (tool === 'erase' && hoveredCell && !dragRef.current) {
      const target = resolveDeleteTargetAtCell(doc, hoveredCell.x, hoveredCell.y, overlay, defMap);
      if (target) {
        return {
          kind: 'delete_preview',
          deleteTarget: target,
          deleteHintPrefix: '点击擦除',
        };
      }
    }
    if (tool === 'note_place' && hoveredCell) {
      return {
        kind: 'note_place',
        x: hoveredCell.x,
        y: hoveredCell.y,
      };
    }
    if (tool === 'plant_place' && selectedPlantBrush && hoveredCell) {
      const validation = validatePlantPlacement(
        doc,
        selectedPlantBrush.plantId,
        hoveredCell.x,
        hoveredCell.y,
        selectedPlantBrush.hanging,
        plantWildMode,
        defMap,
      );
      return {
        kind: 'plant',
        entityId: selectedPlantBrush.plantId,
        hanging: selectedPlantBrush.hanging,
        wild: plantWildMode,
        strictMode: strictBuildRules,
        validation,
        x: hoveredCell.x,
        y: hoveredCell.y,
      };
    }
    if (tool === 'critter_place' && selectedCritterId && hoveredCell) {
      const isAquatic = Boolean(CRITTER_MAP[selectedCritterId]?.isAquatic);
      const validation = validateCritterPlacement(
        doc,
        selectedCritterId,
        hoveredCell.x,
        hoveredCell.y,
        defMap,
        isAquatic,
      );
      return {
        kind: 'critter',
        entityId: selectedCritterId,
        strictMode: strictBuildRules,
        validation,
        x: hoveredCell.x,
        y: hoveredCell.y,
        flippedX,
      };
    }
    if (tool === 'liquid_paint' && hoveredCell) {
      const ok = canPlaceLiquidAt(doc, hoveredCell.x, hoveredCell.y, defMap);
      return {
        kind: 'liquid_rect',
        rect: { x0: hoveredCell.x, y0: hoveredCell.y, x1: hoveredCell.x, y1: hoveredCell.y },
        liquidMaterialId: selectedLiquidMaterialId,
        liquidFillLevel: selectedLiquidFillLevel,
        blockedCells: ok ? undefined : [hoveredCell],
        invalidReason: ok ? undefined : '实心砖块与透气砖格内不可放置液体（网格砖允许）',
      };
    }
    if (tool === 'gas_paint' && hoveredCell) {
      const ok = canPlaceGasAt(doc, hoveredCell.x, hoveredCell.y, defMap);
      return {
        kind: 'gas_rect',
        rect: { x0: hoveredCell.x, y0: hoveredCell.y, x1: hoveredCell.x, y1: hoveredCell.y },
        gasMaterialId: selectedGasMaterialId,
        blockedCells: ok ? undefined : [hoveredCell],
        invalidReason: ok ? undefined : '实心砖块格内不可放置气体（透气砖/网格砖允许）',
      };
    }
    if (tool === 'place' && selectedDef && hoveredCell) {
      const bounds = getPlacementExpandBounds(selectedDef, hoveredCell.x, hoveredCell.y, rotation);
      const exp = expandDocToCoverBounds(
        doc,
        bounds.minX,
        bounds.minY,
        bounds.maxX,
        bounds.maxY,
        defMap,
      );
      const baseEvalDoc = exp.overflowed ? doc : exp.doc;
      const evalX = hoveredCell.x + exp.offsetX;
      const rawEvalY = hoveredCell.y + exp.offsetY;
      const evalY = resolveSnappedOnFloorY(
        baseEvalDoc,
        selectedDef,
        evalX,
        rawEvalY,
        rotation,
        flippedX,
        defMap,
      );
      const ghostDisplayY = evalY - exp.offsetY;
      const prepared = stripReplaceableWallTiles(
        baseEvalDoc,
        selectedDef,
        evalX,
        evalY,
        rotation,
        defMap,
      );
      const autoNeutronium = buildAutoNeutroniumTiles(
        prepared.doc,
        selectedDef,
        evalX,
        evalY,
        rotation,
      );
      const docForValidate =
        autoNeutronium.length > 0
          ? { ...prepared.doc, buildings: [...prepared.doc.buildings, ...autoNeutronium] }
          : prepared.doc;
      const rawValidation = validateBuildingPlacement(
        docForValidate,
        selectedDef,
        evalX,
        evalY,
        rotation,
        flippedX,
        defMap,
      );
      const validation =
        exp.offsetX || exp.offsetY
          ? {
              ...rawValidation,
              conflictCells: rawValidation.conflictCells.map((c) => ({
                x: c.x - exp.offsetX,
                y: c.y - exp.offsetY,
              })),
            }
          : rawValidation;
      return {
        kind: 'building',
        def: selectedDef,
        x: hoveredCell.x,
        y: ghostDisplayY,
        rotation,
        flippedX,
        strictMode: strictBuildRules,
        validation,
        expandPreview: exp.expanded
          ? buildExpandPreview(
              doc,
              bounds.minX,
              bounds.minY,
              bounds.maxX,
              bounds.maxY,
            )
          : undefined,
      };
    }
    return null;
  }, [
    ghost,
    tool,
    measureRect,
    activePasteRegion,
    selectedDef,
    selectedPlantBrush,
    plantWildMode,
    selectedCritterId,
    selectedLiquidMaterialId,
    selectedLiquidFillLevel,
    selectedGasMaterialId,
    strictBuildRules,
    hoveredCell,
    doc,
    overlay,
    rotation,
    flippedX,
    defMap,
    buildExpandPreview,
    getPlacementExpandBounds,
    buildAutoNeutroniumTiles,
  ]);

  // 60fps rAF Canvas Draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rafId = window.requestAnimationFrame(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, viewport.width);
      const h = Math.max(1, viewport.height);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      let renderDoc =
        dragRef.current?.kind === 'paint_tiles' ||
        dragRef.current?.kind === 'paint_plants' ||
        dragRef.current?.kind === 'erase_drag'
          ? dragRef.current.draftDoc
          : doc;
      if (dragRef.current?.kind === 'move_note' && dragRef.current.moved) {
        const moveDrag = dragRef.current;
        renderDoc = {
          ...renderDoc,
          notes: (renderDoc.notes || []).map((n) =>
            n.uid === moveDrag.uid ? { ...n, x: moveDrag.draftX, y: moveDrag.draftY } : n,
          ),
        };
      }
      const renderCamera =
        dragRef.current?.kind === 'paint_tiles' &&
        (dragRef.current.totalOffsetX !== 0 || dragRef.current.totalOffsetY !== 0)
          ? {
              ...camera,
              offsetX: camera.offsetX - dragRef.current.totalOffsetX * camera.tileSize,
              offsetY: camera.offsetY - dragRef.current.totalOffsetY * camera.tileSize,
            }
          : camera;
      renderBlueprintCanvas(ctx, {
        doc: renderDoc,
        defMap,
        overlay,
        theme: resolvedTheme,
        camera: renderCamera,
        viewportWidth: w,
        viewportHeight: h,
        selectedUids,
        selectedCellEntity,
        hoveredUid,
        hoveredCell,
        selectedRoomAnchor,
        highlightedCircuitIndex,
        focusMarker,
        roomAnalysis,
        powerAnalysis,
        connectivityAudit,
        rocketAnalysis,
        pipeFlowAnalysis,
        showPipeFlow,
        flowAnimPhase,
        ghost: effectiveGhost,
        showGrid: userPrefs.showGrid,
        showCoordinates: userPrefs.showCoordinates,
        showOverlayBridgesAndPorts: userPrefs.showOverlayBridgesAndPorts !== false,
        showNotes: userPrefs.showNotes !== false,
        noteOpacity: userPrefs.noteOpacity ?? 1,
        showReachOverlay: Boolean(userPrefs.showReachOverlay),
        showGeyserSpouts: userPrefs.showGeyserSpouts !== false,
        onSpriteLoaded: () => setSpriteTick((t) => t + 1),
      });
      ctx.restore();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    doc,
    defMap,
    overlay,
    resolvedTheme,
    camera,
    viewport,
    selectedUids,
    selectedCellEntity,
    hoveredUid,
    hoveredCell,
    selectedRoomAnchor,
    highlightedCircuitIndex,
    focusMarker,
    roomAnalysis,
    powerAnalysis,
    connectivityAudit,
    rocketAnalysis,
    pipeFlowAnalysis,
    showPipeFlow,
    flowAnimPhase,
    effectiveGhost,
    userPrefs.showGrid,
    userPrefs.showCoordinates,
    userPrefs.showOverlayBridgesAndPorts,
    userPrefs.showNotes,
    userPrefs.noteOpacity,
    userPrefs.showReachOverlay,
    userPrefs.showGeyserSpouts,
    spriteTick,
  ]);

  // Single-cell erase helper unified with visual-order delete-target resolver
  const eraseAtCell = useCallback(
    (baseDoc: BlueprintDocument, gx: number, gy: number): { next: BlueprintDocument; changed: boolean } => {
      const target = resolveDeleteTargetAtCell(baseDoc, gx, gy, overlay, defMap);
      if (!target) return { next: baseDoc, changed: false };
      return applyDeleteTarget(baseDoc, target);
    },
    [overlay, defMap],
  );

  // Canvas resize helpers (preserve viewport focus when shifting top/left)
  const applyResizeResult = useCallback(
    (res: ReturnType<typeof resizeBlueprintByMargins>) => {
      if (!res.changed) return;
      fittedKeyRef.current = `${res.next.id}:${res.next.width}x${res.next.height}`;
      if (res.offsetX !== 0 || res.offsetY !== 0) {
        setCamera((prev) =>
          clampCamera(
            {
              ...prev,
              offsetX: prev.offsetX - res.offsetX * prev.tileSize,
              offsetY: prev.offsetY - res.offsetY * prev.tileSize,
            },
            res.next,
          ),
        );
        if (selectedCellEntity && (selectedCellEntity.kind === 'liquid' || selectedCellEntity.kind === 'gas')) {
          const p = parseCellKey(selectedCellEntity.key);
          const nx = p.x + res.offsetX;
          const ny = p.y + res.offsetY;
          setSelectedCellEntity(
            nx >= 0 && ny >= 0 && nx < res.next.width && ny < res.next.height
              ? { kind: selectedCellEntity.kind, key: cellKey(nx, ny) }
              : null,
          );
        }
        if (selectedRoomAnchor) {
          const p = parseCellKey(selectedRoomAnchor);
          const nx = p.x + res.offsetX;
          const ny = p.y + res.offsetY;
          setSelectedRoomAnchor(
            nx >= 0 && ny >= 0 && nx < res.next.width && ny < res.next.height
              ? cellKey(nx, ny)
              : null,
          );
        }
      }
      commitDoc(res.next);
      showToast(
        res.clippedCount > 0
          ? `画布已调整为 ${res.next.width}×${res.next.height}（已裁剪 ${res.clippedCount} 个越界对象，Ctrl+Z 可撤销）`
          : `画布已调整为 ${res.next.width}×${res.next.height} 格`,
      );
    },
    [clampCamera, commitDoc, selectedCellEntity, selectedRoomAnchor, showToast],
  );

  const commitExpandedDoc = useCallback(
    (nextDoc: BlueprintDocument, offsetX: number, offsetY: number, announceExpand = false) => {
      fittedKeyRef.current = `${nextDoc.id}:${nextDoc.width}x${nextDoc.height}`;
      if (offsetX !== 0 || offsetY !== 0) {
        setCamera((prev) =>
          clampCamera(
            {
              ...prev,
              offsetX: prev.offsetX - offsetX * prev.tileSize,
              offsetY: prev.offsetY - offsetY * prev.tileSize,
            },
            nextDoc,
          ),
        );
      }
      commitDoc(nextDoc);
      if (announceExpand) {
        showToast(`画布已自动扩边至 ${nextDoc.width}×${nextDoc.height} 格`);
      }
    },
    [clampCamera, commitDoc, showToast],
  );

  const handleResizeByMargins = useCallback(
    (margins: BlueprintResizeMargins) => {
      const res = resizeBlueprintByMargins(doc, margins, defMap);
      applyResizeResult(res);
    },
    [doc, defMap, applyResizeResult],
  );

  const handleTrimToContent = useCallback(() => {
    const res = trimBlueprintToContent(doc, defMap, 1);
    if (!res.changed) {
      showToast('画布边缘已足够紧凑，无需裁剪');
      return;
    }
    applyResizeResult(res);
    fitCameraToDoc(res.next);
  }, [doc, defMap, applyResizeResult, fitCameraToDoc, showToast]);

  const handleResizeToSize = useCallback(
    (width: number, height: number) => {
      const res = resizeBlueprintToSize(doc, width, height, defMap);
      applyResizeResult(res);
      if (res.changed) {
        fitCameraToDoc(res.next);
      }
    },
    [doc, defMap, applyResizeResult, fitCameraToDoc],
  );

  // Direct on-canvas 4-edge drag / click expand handles
  const [draggingEdge, setDraggingEdge] = useState<'top' | 'bottom' | 'left' | 'right' | null>(null);
  const startEdgeResize = useCallback(
    (side: 'top' | 'bottom' | 'left' | 'right', e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const tileSize = camera.tileSize;
      const contentBounds = getBlueprintContentBounds(doc, defMap);
      let moved = false;
      let latestCells = 0;

      const computeClampedCells = (rawCells: number): number => {
        if (side === 'left' || side === 'right') {
          const maxExpand = BLUEPRINT_MAX_WIDTH - doc.width;
          const maxShrinkByMin = doc.width - BLUEPRINT_MIN_WIDTH;
          const maxShrinkByContent = contentBounds
            ? side === 'left'
              ? contentBounds.minX
              : doc.width - 1 - contentBounds.maxX
            : maxShrinkByMin;
          const maxShrink = Math.max(0, Math.min(maxShrinkByMin, maxShrinkByContent));
          return Math.max(-maxShrink, Math.min(maxExpand, rawCells));
        }
        const maxExpand = BLUEPRINT_MAX_HEIGHT - doc.height;
        const maxShrinkByMin = doc.height - BLUEPRINT_MIN_HEIGHT;
        const maxShrinkByContent = contentBounds
          ? side === 'top'
            ? contentBounds.minY
            : doc.height - 1 - contentBounds.maxY
          : maxShrinkByMin;
        const maxShrink = Math.max(0, Math.min(maxShrinkByMin, maxShrinkByContent));
        return Math.max(-maxShrink, Math.min(maxExpand, rawCells));
      };

      setDraggingEdge(side);

      const onMove = (ev: PointerEvent) => {
        const deltaPx =
          side === 'right'
            ? ev.clientX - startX
            : side === 'left'
              ? startX - ev.clientX
              : side === 'bottom'
                ? ev.clientY - startY
                : startY - ev.clientY;
        if (Math.abs(deltaPx) > 4) moved = true;
        if (!moved) return;
        const cells = computeClampedCells(Math.round(deltaPx / tileSize));
        latestCells = cells;
        const minX = side === 'left' ? -cells : 0;
        const maxX = side === 'right' ? doc.width - 1 + cells : doc.width - 1;
        const minY = side === 'top' ? -cells : 0;
        const maxY = side === 'bottom' ? doc.height - 1 + cells : doc.height - 1;
        const newWidth = maxX - minX + 1;
        const newHeight = maxY - minY + 1;
        const sign = cells > 0 ? `+${cells}` : `${cells}`;
        setGhost({
          kind: 'canvas_resize',
          expandPreview: {
            minX,
            minY,
            maxX,
            maxY,
            newWidth,
            newHeight,
            isShrink: cells < 0,
            label:
              cells === 0
                ? `保持 ${doc.width}×${doc.height}（拖拽向外扩边 / 向内收紧空边）`
                : `${cells > 0 ? '扩边' : '收紧'} → ${newWidth}×${newHeight} (${sign} 格)`,
          },
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setDraggingEdge(null);
        setGhost(null);
        const appliedCells = moved ? latestCells : computeClampedCells(4);
        if (appliedCells !== 0) {
          const margins: BlueprintResizeMargins =
            side === 'top'
              ? { addTop: appliedCells }
              : side === 'bottom'
                ? { addBottom: appliedCells }
                : side === 'left'
                  ? { addLeft: appliedCells }
                  : { addRight: appliedCells };
          handleResizeByMargins(margins);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [camera.tileSize, doc, defMap, handleResizeByMargins],
  );

  // Place single building or backwall into a draft doc (auto-expanding canvas if placed outside bounds)
  const applyPlaceAt = useCallback(
    (
      baseDoc: BlueprintDocument,
      def: BlueprintBuildingDef,
      gx: number,
      gy: number,
      rot: BlueprintRotation,
      flip: boolean,
    ): {
      next: BlueprintDocument;
      placed: boolean;
      offsetX: number;
      offsetY: number;
      expanded: boolean;
      message?: string;
    } => {
      const dims = getEffectiveDimensions(def, rot);
      const bounds = getPlacementExpandBounds(def, gx, gy, rot);
      const exp = expandDocToCoverBounds(
        baseDoc,
        bounds.minX,
        bounds.minY,
        bounds.maxX,
        bounds.maxY,
        defMap,
      );
      if (exp.overflowed) {
        return {
          next: baseDoc,
          placed: false,
          offsetX: 0,
          offsetY: 0,
          expanded: false,
          message: `已达画布最大上限 (${BLUEPRINT_MAX_WIDTH}×${BLUEPRINT_MAX_HEIGHT})`,
        };
      }
      const workingDoc = exp.doc;
      const tx = gx + exp.offsetX;
      const ty = gy + exp.offsetY;

      if (def.objectLayer === 'backwall' && def.width === 1 && def.height === 1) {
        const k = cellKey(tx, ty);
        const bwId =
          def.id === 'tempshift_plate' ||
          def.id === 'glass_drywall' ||
          def.id === 'pixel_pack'
            ? def.id
            : 'drywall';
        if (workingDoc.backwalls[k]?.defId === bwId) {
          return { next: baseDoc, placed: false, offsetX: 0, offsetY: 0, expanded: false };
        }
        return {
          next: {
            ...workingDoc,
            backwalls: {
              ...workingDoc.backwalls,
              [k]: { defId: bwId, materialId: def.defaultMaterialId },
            },
          },
          placed: true,
          offsetX: exp.offsetX,
          offsetY: exp.offsetY,
          expanded: exp.expanded,
        };
      }

      const snappedTy = resolveSnappedOnFloorY(workingDoc, def, tx, ty, rot, flip, defMap);
      const prepared = stripReplaceableWallTiles(workingDoc, def, tx, snappedTy, rot, defMap);
      const docForPlace = prepared.doc;
      const extraBuildings = buildAutoNeutroniumTiles(docForPlace, def, tx, snappedTy, rot);
      const docForValidate =
        extraBuildings.length > 0
          ? { ...docForPlace, buildings: [...docForPlace.buildings, ...extraBuildings] }
          : docForPlace;

      const validation = validateBuildingPlacement(docForValidate, def, tx, snappedTy, rot, flip, defMap);
      if (!validation.ok) {
        return {
          next: baseDoc,
          placed: false,
          offsetX: 0,
          offsetY: 0,
          expanded: false,
          message: validation.errors[0] || '网格占用冲突',
        };
      }
      if (strictBuildRules && validation.warnings.length > 0) {
        return {
          next: baseDoc,
          placed: false,
          offsetX: 0,
          offsetY: 0,
          expanded: false,
          message: validation.warnings[0],
        };
      }

      const resolvedSlots = resolveBuildingConstruction(def).constructionSlots;
      const placeMatIds =
        resolvedSlots.length > 1
          ? resolveBuildingMaterialIds(
              {
                materialId: selectedBuildingMaterialId ?? def.defaultMaterialId,
                materialIds: selectedBuildingMaterialIds,
              },
              resolvedSlots,
            )
          : undefined;
      const primaryMatId =
        resolvedSlots.length > 0
          ? resolveEffectiveSlotMaterialId(
              {
                materialId: selectedBuildingMaterialId ?? def.defaultMaterialId,
                materialIds: selectedBuildingMaterialIds,
              },
              0,
              resolvedSlots[0],
            )
          : selectedBuildingMaterialId ?? def.defaultMaterialId;

      const inst: BlueprintBuildingInstance = {
        uid: makeUid('b'),
        defId: def.id,
        catalogBuildingId: def.catalogBuildingId,
        x: tx,
        y: snappedTy,
        rotation: rot,
        flippedX: flip || undefined,
        materialId: primaryMatId,
        materialIds: placeMatIds,
      };

      let nextLiquids = docForPlace.liquids;
      let nextGases = docForPlace.gases;
      const solidClearCells: Array<{ x: number; y: number }> = [];
      if (def.isSolidTile || def.id === 'airflow_tile') {
        solidClearCells.push(...getOccupiedCells(def, tx, snappedTy, rot));
      }
      for (const eb of extraBuildings) {
        solidClearCells.push({ x: eb.x, y: eb.y });
      }
      if (solidClearCells.length > 0) {
        let removedLiq = false;
        const copyLiq = { ...docForPlace.liquids };
        for (const c of solidClearCells) {
          const ck = cellKey(c.x, c.y);
          if (copyLiq[ck]) {
            delete copyLiq[ck];
            removedLiq = true;
          }
        }
        if (removedLiq) nextLiquids = copyLiq;

        // Solid tiles also displace gas in that cell (airflow_tile allows gas)
        const gasClearCells =
          def.id === 'airflow_tile'
            ? extraBuildings.map((eb) => ({ x: eb.x, y: eb.y }))
            : solidClearCells;
        if (gasClearCells.length > 0 && docForPlace.gases) {
          let removedGas = false;
          const copyGas = { ...docForPlace.gases };
          for (const c of gasClearCells) {
            const ck = cellKey(c.x, c.y);
            if (copyGas[ck]) {
              delete copyGas[ck];
              removedGas = true;
            }
          }
          if (removedGas) nextGases = copyGas;
        }
      }

      return {
        next: {
          ...docForPlace,
          buildings: [...docForPlace.buildings, inst, ...extraBuildings],
          liquids: nextLiquids,
          gases: nextGases,
        },
        placed: true,
        offsetX: exp.offsetX,
        offsetY: exp.offsetY,
        expanded: exp.expanded,
        message: validation.warnings[0],
      };
    },
    [
      defMap,
      strictBuildRules,
      selectedBuildingMaterialId,
      selectedBuildingMaterialIds,
      getPlacementExpandBounds,
      buildAutoNeutroniumTiles,
    ],
  );

  // Cursor-following Water-Lock Stamp Handler
  const handleTriggerLiquidStamp = useCallback(
    (kind: LiquidLockStampKind) => {
      const region = buildLiquidLockRegion(kind, selectedLiquidMaterialId || 'water');
      setTool('paste');
      setActivePasteRegion(region);
      setGhost(null);
      showToast(`已载入${region.label}：移动光标定位，按 F 镜像，左键放置（Shift 可连放）`);
    },
    [selectedLiquidMaterialId, showToast],
  );

  // Palette selection callbacks (with automatic Recents tracking)
  const handleSelectBuildingFromPalette = useCallback(
    (def: BlueprintBuildingDef, materialOverride?: string | null, materialIdsOverride?: string[]) => {
      setSelectedDefId(def.id);
      setSelectedBuildingMaterialId(materialOverride ?? null);
      setSelectedBuildingMaterialIds(materialIdsOverride ? [...materialIdsOverride] : []);
      setSelectedConduitVariant(null);
      setSelectedConduitMaterialId(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setActivePasteRegion(null);
      setTool('place');
      setRotation(0);
      setFlippedX(false);
      recordRecentItem({ kind: 'building', defId: def.id });
      if (def.objectLayer === 'bridge_liquid' || def.objectLayer === 'pipe_sensor_liquid') {
        setOverlay('liquid');
      } else if (def.objectLayer === 'bridge_gas' || def.objectLayer === 'pipe_sensor_gas') {
        setOverlay('gas');
      } else if (def.objectLayer === 'bridge_power') {
        setOverlay('power');
      } else if (def.objectLayer === 'bridge_automation' || def.objectLayer === 'logic_node') {
        setOverlay('automation');
      } else if (def.objectLayer === 'bridge_conveyor' || def.objectLayer === 'pipe_sensor_conveyor') {
        setOverlay('conveyor');
      } else {
        setOverlay((cur) => (isConduitOverlay(cur) ? 'all' : cur));
      }
    },
    [recordRecentItem],
  );

  const handleSelectConduitFromPalette = useCallback(
    (variant: ConduitVariantId, layer: ConduitLayerType, materialOverride?: string | null) => {
      setSelectedConduitVariant(variant);
      setSelectedConduitLayer(layer);
      setSelectedConduitMaterialId(materialOverride ?? null);
      setSelectedDefId(null);
      setSelectedBuildingMaterialId(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setActivePasteRegion(null);
      setTool('conduit');
      setOverlay(layer);
      recordRecentItem({ kind: 'conduit', variant, layer });
    },
    [recordRecentItem],
  );

  // Continuous single-building / tile reuse brush (never exits back to select after 1 click)
  const handleReuseSingleBuilding = useCallback(
    (inst: BlueprintBuildingInstance) => {
      const def = defMap[inst.defId];
      if (!def) return false;
      const slots = resolveBuildingConstruction(def).constructionSlots;
      const matIds =
        slots.length > 1 ? resolveBuildingMaterialIds(inst, slots) : undefined;
      handleSelectBuildingFromPalette(
        def,
        inst.materialId ?? def.defaultMaterialId,
        matIds,
      );
      setRotation(inst.rotation);
      setFlippedX(Boolean(inst.flippedX));
      showToast(`已复用「${def.name}」，点击或拖拽连续放置（右键/Esc 退出）`);
      return true;
    },
    [defMap, handleSelectBuildingFromPalette, showToast],
  );

  // ONI-style CopyBuildingSettings tool (supports multi-slot construction material copy!)
  const handleStartCopySettings = useCallback(
    (sourceUid: string) => {
      const src = doc.buildings.find((b) => b.uid === sourceUid);
      if (!src) return;
      const srcDef = defMap[src.defId];
      if (!srcDef || src.modPrefabId) {
        showToast('此对象暂不支持复制设置', 'warn');
        return;
      }
      setCopySettingsSourceUid(sourceUid);
      setCopySettingsScope(createDefaultCopyScope(src, srcDef));
      setTool('copy_settings');
      setActivePasteRegion(null);
      setGhost(null);
      showToast(`已进入复制设置模式：点击或框选目标建筑应用「${srcDef.name}」配置（右键/Esc 退出）`);
    },
    [doc.buildings, defMap, showToast],
  );

  const handleSelectPlantFromPalette = useCallback(
    (plantId: string, hanging: boolean) => {
      setSelectedPlantBrush({ plantId, hanging });
      setSelectedCritterId(null);
      setSelectedDefId(null);
      setSelectedConduitVariant(null);
      setActivePasteRegion(null);
      setTool('plant_place');
      if (overlay !== 'all' && overlay !== 'room') setOverlay('all');
    },
    [overlay],
  );

  const handleSelectCritterFromPalette = useCallback(
    (critterId: string) => {
      setSelectedCritterId(critterId);
      setSelectedPlantBrush(null);
      setSelectedDefId(null);
      setSelectedConduitVariant(null);
      setActivePasteRegion(null);
      setFlippedX(false);
      setTool('critter_place');
      if (overlay !== 'all' && overlay !== 'room') setOverlay('all');
    },
    [overlay],
  );

  const handleReuseSelectedCellEntity = useCallback(() => {
    if (!selectedCellEntity) return false;
    if (selectedCellEntity.kind === 'conduit') {
      const c = doc.conduits[selectedCellEntity.layer]?.[selectedCellEntity.key];
      if (!c) return false;
      handleSelectConduitFromPalette(c.variant, selectedCellEntity.layer, c.materialId ?? null);
      showToast(
        `已复用「${CONDUIT_VARIANT_SPECS[c.variant]?.name || c.variant}」，拖拽连续铺设（右键/Esc 退出）`,
      );
      return true;
    }
    if (selectedCellEntity.kind === 'plant') {
      const p = (doc.plants || []).find((x) => x.uid === selectedCellEntity.uid);
      if (!p) return false;
      setPlantWildMode(Boolean(p.wild));
      handleSelectPlantFromPalette(p.plantId, Boolean(p.hanging));
      const pName = WIKI_PLANT_MAP[p.plantId]?.name.split('(')[0].trim() || p.plantId;
      showToast(
        `已复用植物「${pName}」${p.wild ? '（野生）' : ''}${p.hanging ? '（倒挂）' : ''}，点击画布连续放置`,
      );
      return true;
    }
    if (selectedCellEntity.kind === 'critter') {
      const c = (doc.critters || []).find((x) => x.uid === selectedCellEntity.uid);
      if (!c) return false;
      handleSelectCritterFromPalette(c.critterId);
      setFlippedX(Boolean(c.flippedX));
      const cName = CRITTER_MAP[c.critterId]?.name.split('(')[0].trim() || c.critterId;
      showToast(`已复用小动物「${cName}」，点击画布连续放置`);
      return true;
    }
    if (selectedCellEntity.kind === 'liquid') {
      const liq = doc.liquids[selectedCellEntity.key];
      if (!liq) return false;
      setSelectedLiquidMaterialId(liq.materialId);
      setSelectedLiquidMassKg(liq.massKg);
      setSelectedLiquidFillLevel(liq.fillLevel);
      setSelectedDefId(null);
      setSelectedConduitVariant(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setActivePasteRegion(null);
      setTool('liquid_paint');
      showToast(`已复用液体「${getLiquidVisualStyle(liq.materialId).label}」，点击或拖拽铺设`);
      return true;
    }
    if (selectedCellEntity.kind === 'gas') {
      const gas = doc.gases?.[selectedCellEntity.key];
      if (!gas) return false;
      setSelectedGasMaterialId(gas.materialId);
      setSelectedGasMassKg(gas.massKg);
      setSelectedDefId(null);
      setSelectedConduitVariant(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setActivePasteRegion(null);
      setTool('gas_paint');
      showToast(`已复用气体「${getGasVisualStyle(gas.materialId).label}」，点击或拖拽铺设`);
      return true;
    }
    return false;
  }, [
    selectedCellEntity,
    doc.plants,
    doc.critters,
    doc.liquids,
    doc.gases,
    handleSelectPlantFromPalette,
    handleSelectCritterFromPalette,
    showToast,
  ]);

  const handleSelectLiquidBrush = useCallback(
    (materialId: string, massKg: number, fillLevel: LiquidFillLevel) => {
      setSelectedLiquidMaterialId(materialId);
      setSelectedLiquidMassKg(massKg);
      setSelectedLiquidFillLevel(fillLevel);
      setSelectedConduitVariant(null);
      setSelectedDefId(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setActivePasteRegion(null);
      setTool('liquid_paint');
      recordRecentItem({ kind: 'liquid', materialId });
      if (overlay !== 'all' && overlay !== 'room' && overlay !== 'liquid' && overlay !== 'gas_env') {
        setOverlay('gas_env');
      }
    },
    [overlay, recordRecentItem],
  );

  const handleSelectGasBrush = useCallback(
    (materialId: string, massKg: number) => {
      setSelectedGasMaterialId(materialId);
      setSelectedGasMassKg(massKg);
      setSelectedConduitVariant(null);
      setSelectedDefId(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setActivePasteRegion(null);
      setTool('gas_paint');
      setOverlay('gas_env');
      recordRecentItem({ kind: 'gas', materialId });
    },
    [recordRecentItem],
  );

  const handleActivateShortcut = useCallback(
    (item: BlueprintPaletteShortcutItem) => {
      if (item.kind === 'building') {
        const def = defMap[item.defId];
        if (def) {
          setActiveCategory(def.category);
          handleSelectBuildingFromPalette(def);
        }
      } else if (item.kind === 'conduit') {
        handleSelectConduitFromPalette(item.variant, item.layer);
      } else if (item.kind === 'liquid') {
        setActiveCategory('liquid_brush');
        handleSelectLiquidBrush(item.materialId, selectedLiquidMassKg, selectedLiquidFillLevel);
      } else if (item.kind === 'gas') {
        setActiveCategory('liquid_brush');
        handleSelectGasBrush(item.materialId, selectedGasMassKg);
      }
    },
    [
      defMap,
      handleSelectBuildingFromPalette,
      handleSelectConduitFromPalette,
      handleSelectLiquidBrush,
      handleSelectGasBrush,
      selectedLiquidMassKg,
      selectedLiquidFillLevel,
      selectedGasMassKg,
    ],
  );

  // Region Copy / Paste / Duplicate / In-Place Mirror
  const handleCopySelectionAsRegion = useCallback(
    (withConduits = includeConduitsInCopy) => {
      const region = extractBlueprintRegion(doc, defMap, {
        selectedUids,
        includeMediaAndConduits: withConduits,
        explicitRect: selectedUids.size === 0 ? lastMarqueeRectRef.current : null,
      });
      if (!region) {
        showToast('请先选中建筑或框选区域后再复制', 'warn');
        return null;
      }
      regionClipboardRef.current = region;
      setSnapshotHistory((prev) => {
        const labeled: BlueprintRegionPayload = {
          ...region,
          label: region.label || `快照 ${region.width}×${region.height} (${region.buildings.length}建筑)`,
        };
        return [labeled, ...prev].slice(0, 6);
      });
      const conduitCount = ALL_CONDUIT_LAYERS.reduce(
        (sum, l) => sum + Object.keys(region.conduits[l]).length,
        0,
      );
      showToast(
        withConduits && conduitCount > 0
          ? `已复制 ${region.buildings.length} 个建筑及 ${conduitCount} 格管线（Ctrl+V 光标粘贴）`
          : `已复制 ${region.buildings.length} 个建筑（Ctrl+V 光标粘贴）`,
      );
      return region;
    },
    [doc, defMap, selectedUids, includeConduitsInCopy, showToast],
  );

  const handleMirrorSelectionInPlace = useCallback(() => {
    if (selectedUids.size === 0) return;
    const res = mirrorSelectedBuildingsInPlace(doc, selectedUids, defMap);
    if (!res.ok) {
      showToast(res.error || '整组水平镜像存在网格冲突', 'warn');
      return;
    }
    commitDoc(res.next);
    showToast(`已将选中的 ${selectedUids.size} 个建筑原地水平镜像`);
  }, [doc, selectedUids, defMap, commitDoc, showToast]);

  // Rotate / Flip / Delete active selection or brush
  const handleRotate = useCallback(() => {
    const nextStepForDef = (def: BlueprintBuildingDef, cur: BlueprintRotation): BlueprintRotation => {
      if (def.id === 'farm_tile' || def.id === 'hydroponic_tile') {
        return cur === 180 ? 0 : 180;
      }
      return ((cur + 90) % 360) as BlueprintRotation;
    };

    if (tool === 'paste' && activePasteRegion) {
      const { region: rotated } = rotateBlueprintRegion90(activePasteRegion, defMap, true);
      setActivePasteRegion(rotated);
      showToast(`已顺时针旋转 90°（${rotated.width}×${rotated.height}）`);
      return;
    }

    if (tool === 'place') {
      if (selectedDef && !selectedDef.rotatable) {
        showToast(`「${selectedDef.name}」在缺氧中不支持旋转`, 'warn');
        return;
      }
      setRotation((r) => (selectedDef ? nextStepForDef(selectedDef, r) : (((r + 90) % 360) as BlueprintRotation)));
      return;
    }
    if (selectedUids.size === 1) {
      const uid = Array.from(selectedUids)[0];
      const target = doc.buildings.find((b) => b.uid === uid);
      if (!target) return;
      const def = defMap[target.defId];
      if (!def?.rotatable) {
        showToast(`「${def?.name || target.defId}」不支持旋转`, 'warn');
        return;
      }
      const nextRot = nextStepForDef(def, target.rotation);
      const check = validateBuildingPlacement(
        doc,
        def,
        target.x,
        target.y,
        nextRot,
        target.flippedX,
        defMap,
        target.uid,
      );
      if (!check.ok) {
        showToast(check.errors[0] || '旋转后网格冲突', 'warn');
        return;
      }
      let nextDoc: BlueprintDocument = {
        ...doc,
        buildings: doc.buildings.map((b) => (b.uid === uid ? { ...b, rotation: nextRot } : b)),
      };
      // If rotating a farm_tile / hydroponic_tile (0° <-> 180°), keep synced plant consistent
      const pSpec = getPlanterSpec(def.id);
      if (pSpec?.supportsFlipV) {
        const oldAnchor = pSpec.getPlantAnchor(target.x, target.y, target.rotation);
        const curSeed = target.plantedSeedId
          ? getSeedEntryBySeedId(target.plantedSeedId)
          : (() => {
              const pl = (doc.plants || []).find(
                (p) => p.x === oldAnchor.x && p.y === oldAnchor.y && !p.wild,
              );
              return pl ? getSeedEntryByWebPlantId(pl.plantId) : null;
            })();
        const hadOldPlant = (doc.plants || []).some(
          (p) => p.x === oldAnchor.x && p.y === oldAnchor.y && !p.wild,
        );
        if (curSeed && !isSeedNativelyCompatible(def.id, nextRot, curSeed).ok) {
          nextDoc = applySeedToPlanterInDoc(
            {
              ...nextDoc,
              plants: (nextDoc.plants || []).filter(
                (p) => !(p.x === oldAnchor.x && p.y === oldAnchor.y && !p.wild),
              ),
            },
            uid,
            undefined,
          );
          showToast(
            `已切换至 ${nextRot}° 并清除不兼容的「${getSeedDisplayName(curSeed.seedId)}」`,
            'warn',
          );
        } else if (hadOldPlant && curSeed) {
          nextDoc = {
            ...nextDoc,
            plants: (nextDoc.plants || []).filter(
              (p) => !(p.x === oldAnchor.x && p.y === oldAnchor.y && !p.wild),
            ),
          };
          nextDoc = applySeedToPlanterInDoc(nextDoc, uid, curSeed.seedId);
        }
      }
      commitDoc(nextDoc);
    }
  }, [tool, activePasteRegion, selectedDef, selectedUids, doc, defMap, commitDoc, showToast]);

  const handleFlip = useCallback(() => {
    if (tool === 'paste' && activePasteRegion) {
      setActivePasteRegion((prev) =>
        prev ? mirrorBlueprintRegionHorizontal(prev, defMap) : null,
      );
      showToast('已水平镜像粘贴预览区');
      return;
    }
    if (tool === 'critter_place') {
      setFlippedX((f) => !f);
      return;
    }
    if (tool === 'place') {
      if (selectedDef && !selectedDef.flippable) {
        showToast(`「${selectedDef.name}」不支持水平翻转`, 'warn');
        return;
      }
      setFlippedX((f) => !f);
      return;
    }
    if (selectedUids.size > 1) {
      handleMirrorSelectionInPlace();
      return;
    }
    if (selectedUids.size === 1) {
      const uid = Array.from(selectedUids)[0];
      const target = doc.buildings.find((b) => b.uid === uid);
      if (!target) return;
      const def = defMap[target.defId];
      if (!def?.flippable) {
        showToast(`「${def?.name || target.defId}」不支持水平翻转`, 'warn');
        return;
      }
      commitDoc({
        ...doc,
        buildings: doc.buildings.map((b) =>
          b.uid === uid ? { ...b, flippedX: !b.flippedX || undefined } : b,
        ),
      });
      return;
    }
    if (selectedCellEntity?.kind === 'critter') {
      commitDoc({
        ...doc,
        critters: (doc.critters || []).map((c) =>
          c.uid === selectedCellEntity.uid ? { ...c, flippedX: !c.flippedX || undefined } : c,
        ),
      });
    }
  }, [
    tool,
    activePasteRegion,
    selectedDef,
    selectedUids,
    selectedCellEntity,
    doc,
    defMap,
    commitDoc,
    handleMirrorSelectionInPlace,
    showToast,
  ]);

  const toggleOverlay = useCallback((target: BlueprintOverlay) => {
    setOverlay((cur) => (cur === target && target !== 'all' ? 'all' : target));
  }, []);

  // ONI-native universal O key: rotate if rotatable, else flip if flippable
  const handleOniOrient = useCallback(() => {
    if (tool === 'paste' && activePasteRegion) {
      handleFlip();
      return;
    }
    if (tool === 'critter_place') {
      handleFlip();
      return;
    }
    if (tool === 'place' && selectedDef) {
      if (selectedDef.rotatable) {
        handleRotate();
      } else if (selectedDef.flippable) {
        handleFlip();
      } else {
        showToast(`「${selectedDef.name}」在缺氧中方向固定`, 'warn');
      }
      return;
    }
    if (selectedUids.size > 1) {
      handleFlip();
      return;
    }
    if (selectedUids.size === 1) {
      const uid = Array.from(selectedUids)[0];
      const target = doc.buildings.find((b) => b.uid === uid);
      const def = target ? defMap[target.defId] : null;
      if (def?.rotatable) {
        handleRotate();
      } else if (def?.flippable) {
        handleFlip();
      } else if (def) {
        showToast(`「${def.name}」在缺氧中方向固定`, 'warn');
      }
      return;
    }
    if (selectedCellEntity?.kind === 'critter') {
      handleFlip();
    }
  }, [
    tool,
    activePasteRegion,
    selectedDef,
    selectedUids,
    selectedCellEntity,
    doc,
    defMap,
    handleRotate,
    handleFlip,
    showToast,
  ]);

  // Unified entity sampler for both ONI B (Copy Building) and I (Eyedropper)
  const sampleAtCell = useCallback(
    (cell: { x: number; y: number }): boolean => {
      const prefer = getActiveHitLayers(overlay);
      const key = cellKey(cell.x, cell.y);
      if (isConduitOverlay(overlay) && doc.conduits[overlay][key]) {
        const c = doc.conduits[overlay][key];
        handleSelectConduitFromPalette(c.variant, overlay, c.materialId ?? null);
        showToast(`已复用：${CONDUIT_VARIANT_SPECS[c.variant]?.name || c.variant}（可连续铺设）`);
        return true;
      }
      const hit = hitTestBuildingAt(doc, cell.x, cell.y, defMap, prefer, isConduitOverlay(overlay));
      if (hit && defMap[hit.defId]) {
        handleSelectBuildingFromPalette(defMap[hit.defId], hit.materialId ?? defMap[hit.defId].defaultMaterialId);
        setRotation(hit.rotation);
        setFlippedX(Boolean(hit.flippedX));
        showToast(`已复用：${defMap[hit.defId].name}（可连续放置）`);
        return true;
      }
      // Also allow sampling exposed conduits from Overview ('all')
      if (overlay === 'all') {
        for (const l of ALL_CONDUIT_LAYERS) {
          const c = doc.conduits[l]?.[key];
          if (c) {
            handleSelectConduitFromPalette(c.variant, l, c.materialId ?? null);
            showToast(`已复用：${CONDUIT_VARIANT_SPECS[c.variant]?.name || c.variant}（可连续铺设）`);
            return true;
          }
        }
      }
      const plant = (doc.plants || []).find((p) => p.x === cell.x && p.y === cell.y);
      if (plant) {
        setActiveCategory('ranching_farm');
        handleSelectPlantFromPalette(plant.plantId, Boolean(plant.hanging));
        showToast(`已复制植物：${WIKI_PLANT_MAP[plant.plantId]?.name || plant.plantId}`);
        return true;
      }
      const critter = (doc.critters || []).find((c) => c.x === cell.x && c.y === cell.y);
      if (critter) {
        setActiveCategory('ranching_farm');
        handleSelectCritterFromPalette(critter.critterId);
        setFlippedX(Boolean(critter.flippedX));
        showToast(`已复制小动物：${CRITTER_MAP[critter.critterId]?.name || critter.critterId}`);
        return true;
      }
      const liq = doc.liquids[key];
      if (liq) {
        handleSelectLiquidBrush(liq.materialId, liq.massKg, liq.fillLevel);
        setActiveCategory('liquid_brush');
        showToast('已复制液体画笔');
        return true;
      }
      const gas = doc.gases?.[key];
      if (gas) {
        handleSelectGasBrush(gas.materialId, gas.massKg);
        setActiveCategory('liquid_brush');
        showToast('已复制气体画笔');
        return true;
      }
      const bw = doc.backwalls[key];
      if (bw && defMap[bw.defId]) {
        handleSelectBuildingFromPalette(defMap[bw.defId]);
        showToast(`已复制：${defMap[bw.defId].name}`);
        return true;
      }
      return false;
    },
    [
      overlay,
      doc,
      defMap,
      handleSelectConduitFromPalette,
      handleSelectBuildingFromPalette,
      handleSelectPlantFromPalette,
      handleSelectCritterFromPalette,
      handleSelectLiquidBrush,
      handleSelectGasBrush,
      showToast,
    ],
  );

  const handleCopyBuildingShortcut = useCallback(() => {
    if (
      hoveredCell &&
      hoveredCell.x >= 0 &&
      hoveredCell.y >= 0 &&
      hoveredCell.x < doc.width &&
      hoveredCell.y < doc.height &&
      sampleAtCell(hoveredCell)
    ) {
      return;
    }
    if (selectedUids.size === 1) {
      const uid = Array.from(selectedUids)[0];
      const b = doc.buildings.find((item) => item.uid === uid);
      if (b && defMap[b.defId]) {
        handleSelectBuildingFromPalette(defMap[b.defId], b.materialId ?? defMap[b.defId].defaultMaterialId);
        setRotation(b.rotation);
        setFlippedX(Boolean(b.flippedX));
        showToast(`已复制：${defMap[b.defId].name}`);
        return;
      }
    }
    if (selectedCellEntity?.kind === 'conduit') {
      const c = doc.conduits[selectedCellEntity.layer]?.[selectedCellEntity.key];
      if (c) {
        handleSelectConduitFromPalette(c.variant, selectedCellEntity.layer, c.materialId ?? null);
        showToast(`已复用：${CONDUIT_VARIANT_SPECS[c.variant]?.name || c.variant}（可连续铺设）`);
        return;
      }
    }
    if (selectedCellEntity?.kind === 'plant') {
      const p = (doc.plants || []).find((item) => item.uid === selectedCellEntity.uid);
      if (p) {
        setActiveCategory('ranching_farm');
        handleSelectPlantFromPalette(p.plantId, Boolean(p.hanging));
        showToast(`已复制植物：${WIKI_PLANT_MAP[p.plantId]?.name || p.plantId}`);
        return;
      }
    }
    if (selectedCellEntity?.kind === 'critter') {
      const c = (doc.critters || []).find((item) => item.uid === selectedCellEntity.uid);
      if (c) {
        setActiveCategory('ranching_farm');
        handleSelectCritterFromPalette(c.critterId);
        setFlippedX(Boolean(c.flippedX));
        showToast(`已复制小动物：${CRITTER_MAP[c.critterId]?.name || c.critterId}`);
        return;
      }
    }
    setTool('eyedropper');
    showToast('点击画布任意建筑/管线即可复制 (B)');
  }, [
    hoveredCell,
    doc,
    sampleAtCell,
    selectedUids,
    selectedCellEntity,
    defMap,
    handleSelectBuildingFromPalette,
    handleSelectPlantFromPalette,
    handleSelectCritterFromPalette,
    showToast,
  ]);

  const handleDeleteSelection = useCallback(() => {
    if (selectedUids.size > 0) {
      const removedAnchors = new Set<string>();
      for (const b of doc.buildings) {
        if (!selectedUids.has(b.uid)) continue;
        const pSpec = getPlanterSpec(b.defId);
        if (!pSpec) continue;
        const anchor = pSpec.getPlantAnchor(b.x, b.y, b.rotation);
        removedAnchors.add(cellKey(anchor.x, anchor.y));
      }
      commitDoc({
        ...doc,
        buildings: doc.buildings.filter((b) => !selectedUids.has(b.uid)),
        plants:
          removedAnchors.size > 0 && doc.plants
            ? doc.plants.filter((p) => p.wild || !removedAnchors.has(cellKey(p.x, p.y)))
            : doc.plants,
      });
      setSelectedUids(new Set());
      lastMarqueeRectRef.current = null;
      return;
    }
    if (selectedCellEntity?.kind === 'liquid' && doc.liquids[selectedCellEntity.key]) {
      const nextLiq = { ...doc.liquids };
      delete nextLiq[selectedCellEntity.key];
      commitDoc({ ...doc, liquids: nextLiq });
      setSelectedCellEntity(null);
    } else if (selectedCellEntity?.kind === 'gas' && doc.gases?.[selectedCellEntity.key]) {
      const nextGas = { ...doc.gases };
      delete nextGas[selectedCellEntity.key];
      commitDoc({ ...doc, gases: nextGas });
      setSelectedCellEntity(null);
    } else if (selectedCellEntity?.kind === 'conduit') {
      const { x, y } = parseCellKey(selectedCellEntity.key);
      const res = applyDeleteTarget(doc, {
        kind: 'conduit',
        layer: selectedCellEntity.layer,
        x,
        y,
        width: 1,
        height: 1,
        cells: [{ x, y }],
        label: CONDUIT_VARIANT_SPECS[
          doc.conduits[selectedCellEntity.layer]?.[selectedCellEntity.key]?.variant
        ]?.name || '管线',
      });
      if (res.changed) commitDoc(res.next);
      setSelectedCellEntity(null);
    } else if (selectedCellEntity?.kind === 'plant') {
      const targetPlant = (doc.plants || []).find((p) => p.uid === selectedCellEntity.uid);
      const linkedPlanter = targetPlant && !targetPlant.wild ? findPlanterForPlant(doc, targetPlant) : null;
      commitDoc({
        ...doc,
        buildings: linkedPlanter
          ? doc.buildings.map((b) =>
              b.uid === linkedPlanter.uid
                ? {
                    ...b,
                    plantedSeedId: undefined,
                    plantedFilterTag: undefined,
                    autoReplacePlant: undefined,
                  }
                : b,
            )
          : doc.buildings,
        plants: (doc.plants || []).filter((p) => p.uid !== selectedCellEntity.uid),
      });
      setSelectedCellEntity(null);
    } else if (selectedCellEntity?.kind === 'critter') {
      commitDoc({
        ...doc,
        critters: (doc.critters || []).filter((c) => c.uid !== selectedCellEntity.uid),
      });
      setSelectedCellEntity(null);
    } else if (selectedCellEntity?.kind === 'note') {
      commitDoc({
        ...doc,
        notes: (doc.notes || []).filter((n) => n.uid !== selectedCellEntity.uid),
      });
      setSelectedCellEntity(null);
    }
  }, [selectedUids, selectedCellEntity, doc, commitDoc]);

  // Keyboard shortcuts (safely ignores inputs/textareas/selects)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const isEditing =
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable);

      if (showShortcutsModal || exportModalOpen || showSizePopover || showRulesPopover) return;

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Ctrl+K works even when focused elsewhere to jump into palette search
      if (mod && key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (isEditing) return;

      // Tab mid-drag flips conduit L-bend direction live!
      if (e.key === 'Tab' && dragRef.current?.kind === 'conduit' && selectedConduitVariant) {
        e.preventDefault();
        const drag = dragRef.current;
        drag.horizontalFirst = !(drag.horizontalFirst ?? true);
        const path = computeOrthogonalPath(
          drag.startCell.x,
          drag.startCell.y,
          drag.lastCell.x,
          drag.lastCell.y,
          drag.horizontalFirst,
        );
        setGhost({
          kind: 'conduit_path',
          path,
          conduitVariant: selectedConduitVariant,
        });
        return;
      }

      if (e.key === '/' && !mod) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === '?' && !mod) {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }
      if (mod && key === 'z') {
        e.preventDefault();
        dispatchHistory({ type: e.shiftKey ? 'REDO' : 'UNDO' });
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        dispatchHistory({ type: 'REDO' });
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        const activeLayers = new Set(getActiveHitLayers(overlay));
        const allIds = new Set(
          doc.buildings
            .filter((b) => {
              const d = defMap[b.defId];
              return d && activeLayers.has(d.objectLayer);
            })
            .map((b) => b.uid),
        );
        setSelectedUids(allIds);
        setSelectedCellEntity(null);
        setTool('select');
        showToast(`已全选当前视图 ${allIds.size} 个建筑`);
        return;
      }
      if (mod && key === 'c' && (selectedUids.size > 0 || lastMarqueeRectRef.current)) {
        e.preventDefault();
        handleCopySelectionAsRegion(includeConduitsInCopy);
        return;
      }
      if (mod && key === 'd' && (selectedUids.size > 0 || selectedCellEntity)) {
        e.preventDefault();
        if (selectedUids.size === 1) {
          const singleUid = Array.from(selectedUids)[0];
          const singleInst = doc.buildings.find((b) => b.uid === singleUid);
          if (singleInst && handleReuseSingleBuilding(singleInst)) return;
        }
        if (selectedUids.size > 0) {
          const region = handleCopySelectionAsRegion(includeConduitsInCopy);
          if (region) {
            setTool('paste');
            setActivePasteRegion(region);
            setGhost(null);
          }
        } else {
          handleReuseSelectedCellEntity();
        }
        return;
      }
      if (mod && key === 'v' && regionClipboardRef.current) {
        e.preventDefault();
        setTool('paste');
        setActivePasteRegion(regionClipboardRef.current);
        setGhost(null);
        showToast('进入粘贴预览：移动光标定位，按 F 镜像，左键落地（Shift 连放）');
        return;
      }

      // Arrow-key single-cell nudge for selected buildings
      if (
        selectedUids.size > 0 &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        const res = nudgeSelectedBuildings(doc, selectedUids, dx, dy, defMap);
        if (res.ok) {
          commitDoc(res.next);
        } else if (res.error) {
          showToast(res.error, 'warn');
        }
        return;
      }

      // ONI-native WASD camera pan (when no modifier key is held)
      if (!mod && !e.altKey && (key === 'w' || key === 'a' || key === 's' || key === 'd')) {
        e.preventDefault();
        const step = Math.max(48, Math.round(camera.tileSize * 2.5));
        setCamera((prev) => ({
          ...prev,
          offsetX: prev.offsetX + (key === 'a' ? step : key === 'd' ? -step : 0),
          offsetY: prev.offsetY + (key === 'w' ? step : key === 's' ? -step : 0),
        }));
        return;
      }

      // ONI-native F-key overlays (F1 气液 / F2 电力 / Shift+F2 自控 / F6 水管 / F7 气管 / F11 房间)
      if (e.key === 'F1') {
        e.preventDefault();
        toggleOverlay('gas_env');
        return;
      } else if (e.key === 'F2') {
        e.preventDefault();
        toggleOverlay(e.shiftKey ? 'automation' : 'power');
        return;
      } else if (e.key === 'F6') {
        e.preventDefault();
        toggleOverlay('liquid');
        return;
      } else if (e.key === 'F7') {
        e.preventDefault();
        toggleOverlay('gas');
        return;
      } else if (e.key === 'F11') {
        e.preventDefault();
        toggleOverlay('room');
        return;
      }

      if (key === 'o' && !mod) {
        e.preventDefault();
        handleOniOrient();
      } else if (key === 'b' && !mod) {
        e.preventDefault();
        handleCopyBuildingShortcut();
      } else if (key === 'r') {
        e.preventDefault();
        handleRotate();
      } else if (key === 'f') {
        e.preventDefault();
        handleFlip();
      } else if (key === 'v') {
        setTool('select');
      } else if (key === 'h') {
        setTool('pan');
      } else if (key === 'x') {
        setTool('erase');
      } else if (key === 'c' && !mod) {
        setTool('disconnect');
        setGhost(null);
      } else if (key === 'i') {
        setTool('eyedropper');
      } else if (key === 'm') {
        setTool('measure');
        setGhost(null);
      } else if (key === 't' && !mod) {
        setTool('note_place');
        setGhost(null);
        if (userPrefs.showNotes === false) {
          persistPrefs((p) => ({ ...p, showNotes: true }));
        }
      } else if (key === '+' || key === '=') {
        e.preventDefault();
        zoomBy(1.18);
      } else if (key === '-') {
        e.preventDefault();
        zoomBy(0.85);
      } else if (key === 'escape') {
        if (editingNote) {
          setEditingNote(null);
          return;
        }
        const hadActiveState =
          tool !== 'select' ||
          selectedUids.size > 0 ||
          selectedCellEntity !== null ||
          activePasteRegion !== null ||
          measureRect !== null ||
          confirmDeleteBp;
        setTool('select');
        setCopySettingsSourceUid(null);
        setSelectedUids(new Set());
        setSelectedCellEntity(null);
        setActivePasteRegion(null);
        setMeasureRect(null);
        setConfirmDeleteBp(false);
      setIsRenamingBp(false);
        setGhost(null);
        lastMarqueeRectRef.current = null;
        if (!hadActiveState && overlay !== 'all') {
          setOverlay('all');
        }
      } else if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        handleDeleteSelection();
      } else if (key >= '1' && key <= '8') {
        const idx = Number(key) - 1;
        if (OVERLAY_OPTIONS[idx]) toggleOverlay(OVERLAY_OPTIONS[idx].id);
      } else if (key === '0') {
        fitCameraToDoc();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    const onWindowBlur = () => {
      setSpacePressed(false);
      setIsPanning(false);
      dragRef.current = null;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    doc,
    defMap,
    overlay,
    selectedConduitVariant,
    selectedUids,
    includeConduitsInCopy,
    commitDoc,
    handleCopySelectionAsRegion,
    handleReuseSingleBuilding,
    handleReuseSelectedCellEntity,
    selectedCellEntity,
    handleRotate,
    handleFlip,
    handleDeleteSelection,
    fitCameraToDoc,
    zoomBy,
    showToast,
    editingNote,
    showShortcutsModal,
    exportModalOpen,
    showSizePopover,
    showRulesPopover,
    tool,
    activePasteRegion,
    measureRect,
    confirmDeleteBp,
    camera.tileSize,
    toggleOverlay,
    handleOniOrient,
    handleCopyBuildingShortcut,
    userPrefs.showNotes,
    persistPrefs,
  ]);

  // Pointer Handlers on Canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    // Middle-click OR Space+Left-click OR Pan tool => Pan viewport
    if (e.button === 1 || spacePressed || tool === 'pan') {
      dragRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffsetX: camera.offsetX,
        startOffsetY: camera.offsetY,
        moved: false,
        clearSelectionOnTap: false,
      };
      setIsPanning(true);
      return;
    }

    const cell = screenToGrid(e.clientX, e.clientY);
    if (!cell) return;

    // Right-click safety state machine
    if (e.button === 2) {
      if (dragRef.current) {
        dragRef.current = null;
        setIsPanning(false);
        setGhost(null);
        showToast('已取消当前操作');
        return;
      }
      if (tool !== 'select') {
        setTool('select');
        setCopySettingsSourceUid(null);
        setActivePasteRegion(null);
        setMeasureRect(null);
        setGhost(null);
        showToast('已取消当前工具，返回选择模式');
        return;
      }
      dragRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffsetX: camera.offsetX,
        startOffsetY: camera.offsetY,
        moved: false,
        clearSelectionOnTap: true,
      };
      setIsPanning(true);
      setGhost(null);
      return;
    }

    if (e.button !== 0) return;

    // Tool: region paste / water-lock stamp (auto-expands canvas if pasted outside bounds)
    if (tool === 'paste' && activePasteRegion) {
      let originX = cell.x - Math.floor(activePasteRegion.width / 2);
      let originY = cell.y - Math.floor(activePasteRegion.height / 2);
      if (pasteGridSnap && lastPasteOriginRef.current) {
        const w = Math.max(1, activePasteRegion.width);
        const h = Math.max(1, activePasteRegion.height);
        originX = lastPasteOriginRef.current.x + Math.round((originX - lastPasteOriginRef.current.x) / w) * w;
        originY = lastPasteOriginRef.current.y + Math.round((originY - lastPasteOriginRef.current.y) / h) * h;
      }
      const exp = expandDocToCoverBounds(
        doc,
        originX,
        originY,
        originX + activePasteRegion.width - 1,
        originY + activePasteRegion.height - 1,
        defMap,
      );
      if (exp.overflowed) {
        showToast(`已达画布最大上限 (${BLUEPRINT_MAX_WIDTH}×${BLUEPRINT_MAX_HEIGHT})`, 'warn');
        return;
      }
      const res = applyRegionPaste(
        exp.doc,
        activePasteRegion,
        originX + exp.offsetX,
        originY + exp.offsetY,
        defMap,
        makeUid,
        { forceReplace: pasteForceReplace },
      );
      if (res.changed) {
        lastPasteOriginRef.current = { x: originX + exp.offsetX, y: originY + exp.offsetY };
        commitExpandedDoc(res.next, exp.offsetX, exp.offsetY, false);
        if (!e.shiftKey && !pasteGridSnap) {
          setTool('select');
          setActivePasteRegion(null);
          if (res.pastedBuildingUids.size > 0) {
            setSelectedUids(res.pastedBuildingUids);
            setSelectedCellEntity(null);
          }
        }
        const expandSuffix = exp.expanded ? `（已自动扩边至 ${res.next.width}×${res.next.height}）` : '';
        showToast(
          (res.skippedBuildings > 0
            ? `已放置区域（跳过 ${res.skippedBuildings} 个冲突建筑）`
            : activePasteRegion.label
              ? `已放置${activePasteRegion.label}`
              : `已粘贴区域（含 ${res.pastedBuildingUids.size} 个建筑）`) + expandSuffix,
        );
      } else {
        showToast('目标位置全部存在网格冲突，未能放置', 'warn');
      }
      return;
    }

    // Tool: ONI CopyBuildingSettings (click single target or drag-box multiple targets)
    if (tool === 'copy_settings') {
      dragRef.current = { kind: 'copy_settings_rect', startCell: cell, moved: false };
      return;
    }

    // Tool: measure ruler
    if (tool === 'measure') {
      dragRef.current = { kind: 'measure', startCell: cell };
      const r = { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y };
      setMeasureRect(r);
      setGhost({ kind: 'measure', rect: r });
      return;
    }

    // Tool: place/edit text note pin
    if (tool === 'note_place') {
      if (cell.x < 0 || cell.y < 0 || cell.x >= doc.width || cell.y >= doc.height) return;
      if (userPrefs.showNotes === false) {
        persistPrefs((p) => ({ ...p, showNotes: true }));
      }
      const existingAtCell = (doc.notes || []).find((n) => n.x === cell.x && n.y === cell.y);
      if (existingAtCell) {
        setSelectedUids(new Set());
        setSelectedCellEntity({ kind: 'note', uid: existingAtCell.uid });
        setEditingNote({
          uid: existingAtCell.uid,
          x: existingAtCell.x,
          y: existingAtCell.y,
          text: existingAtCell.text,
          color: existingAtCell.color || lastNoteColor,
        });
      } else {
        setEditingNote({
          uid: null,
          x: cell.x,
          y: cell.y,
          text: '',
          color: lastNoteColor,
        });
      }
      return;
    }

    if (tool === 'eyedropper') {
      sampleAtCell(cell);
      return;
    }

    if (tool === 'disconnect') {
      const withFrac = screenToGridWithFrac(e.clientX, e.clientY);
      if (!withFrac) return;
      const restrict = isConduitOverlay(overlay) ? overlay : undefined;
      const edge = nearestEdgeInCell(withFrac.fracX, withFrac.fracY, withFrac.x, withFrac.y);
      const previewEdges =
        edge && findConnectedLayersAcrossEdge(doc, edge.ax, edge.ay, edge.bx, edge.by, restrict).length > 0
          ? [
              {
                ...edge,
                layers: findConnectedLayersAcrossEdge(doc, edge.ax, edge.ay, edge.bx, edge.by, restrict),
              },
            ]
          : [];
      dragRef.current = {
        kind: 'disconnect',
        startCell: { x: withFrac.x, y: withFrac.y },
        startFracX: withFrac.fracX,
        startFracY: withFrac.fracY,
      };
      setGhost(previewEdges.length > 0 ? { kind: 'disconnect_edges', edges: previewEdges } : null);
      return;
    }

    if (tool === 'erase') {
      // Optional Shift+drag => freehand continuous brush erase
      if (e.shiftKey) {
        const { next, changed } = eraseAtCell(doc, cell.x, cell.y);
        dragRef.current = {
          kind: 'erase_drag',
          draftDoc: next,
          visited: new Set([cellKey(cell.x, cell.y)]),
          lastCell: cell,
          dirty: changed,
        };
        if (changed) setSpriteTick((t) => t + 1);
        return;
      }
      // ONI-native Deconstruct (X): click erases single cell; drag draws an overlay-isolated deconstruct box
      dragRef.current = { kind: 'erase_rect', startCell: cell };
      const count = batchEraseInRect(doc, cell.x, cell.y, cell.x, cell.y, overlay, defMap).erasedCount;
      setGhost({
        kind: 'erase_rect',
        rect: { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y },
        eraseCount: count,
      });
      return;
    }

    if (tool === 'conduit' && selectedConduitVariant) {
      dragRef.current = {
        kind: 'conduit',
        startCell: cell,
        lastCell: cell,
        horizontalFirst: null,
        altKey: e.altKey,
      };
      setGhost({
        kind: 'conduit_path',
        path: [cell],
        conduitVariant: selectedConduitVariant,
      });
      return;
    }

    if (tool === 'plant_place' && selectedPlantBrush) {
      if (cell.x < 0 || cell.y < 0 || cell.x >= doc.width || cell.y >= doc.height) return;
      let draftDoc = doc;
      let placedCount = 0;
      let firstError: string | undefined;
      let firstWarning: string | undefined;
      const validation = validatePlantPlacement(
        draftDoc,
        selectedPlantBrush.plantId,
        cell.x,
        cell.y,
        selectedPlantBrush.hanging,
        plantWildMode,
        defMap,
      );
      if (!validation.ok) {
        firstError = validation.errors[0] || '该位置不可种植';
      } else if (strictBuildRules && validation.warnings.length > 0) {
        firstError = validation.warnings[0];
      } else {
        const newPlant = {
          uid: makeUid('pl'),
          plantId: selectedPlantBrush.plantId,
          x: cell.x,
          y: cell.y,
          hanging: selectedPlantBrush.hanging || undefined,
          wild: plantWildMode || undefined,
        };
        const linkedPlanter = !plantWildMode ? findPlanterForPlant(draftDoc, newPlant) : null;
        const seedEntry = linkedPlanter ? getSeedEntryByWebPlantId(newPlant.plantId) : null;
        draftDoc = {
          ...draftDoc,
          buildings:
            linkedPlanter && seedEntry
              ? draftDoc.buildings.map((b) =>
                  b.uid === linkedPlanter.uid
                    ? {
                        ...b,
                        plantedSeedId: seedEntry.seedId,
                        plantedFilterTag: `${seedEntry.plantPrefabId}_Original`,
                      }
                    : b,
                )
              : draftDoc.buildings,
          plants: [...(draftDoc.plants || []), newPlant],
        };
        placedCount = 1;
        if (!strictBuildRules && validation.warnings.length > 0) {
          firstWarning = validation.warnings[0];
        }
        setSpriteTick((t) => t + 1);
      }
      dragRef.current = {
        kind: 'paint_plants',
        draftDoc,
        visited: new Set([cellKey(cell.x, cell.y)]),
        lastCell: cell,
        placedCount,
        firstError,
        firstWarning,
      };
      return;
    }

    if (tool === 'critter_place' && selectedCritterId) {
      if (cell.x < 0 || cell.y < 0 || cell.x >= doc.width || cell.y >= doc.height) return;
      const isAquatic = Boolean(CRITTER_MAP[selectedCritterId]?.isAquatic);
      const validation = validateCritterPlacement(
        doc,
        selectedCritterId,
        cell.x,
        cell.y,
        defMap,
        isAquatic,
      );
      if (!validation.ok) {
        showToast(validation.errors[0] || '该位置不可放置小动物', 'warn');
        return;
      }
      if (strictBuildRules && validation.warnings.length > 0) {
        showToast(validation.warnings[0], 'warn');
        return;
      }
      commitDoc({
        ...doc,
        critters: [
          ...(doc.critters || []),
          {
            uid: makeUid('cr'),
            critterId: selectedCritterId,
            x: cell.x,
            y: cell.y,
            flippedX: flippedX || undefined,
          },
        ],
      });
      if (!strictBuildRules && validation.warnings.length > 0) {
        showToast(validation.warnings[0], 'warn');
      }
      return;
    }

    if (tool === 'gas_paint') {
      dragRef.current = { kind: 'gas_rect', startCell: cell };
      setGhost({
        kind: 'gas_rect',
        rect: { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y },
        gasMaterialId: selectedGasMaterialId,
      });
      return;
    }

    if (tool === 'liquid_paint') {
      dragRef.current = { kind: 'liquid_rect', startCell: cell };
      setGhost({
        kind: 'liquid_rect',
        rect: { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y },
        liquidMaterialId: selectedLiquidMaterialId,
        liquidFillLevel: selectedLiquidFillLevel,
      });
      return;
    }

    if (tool === 'place' && selectedDef) {
      const canDragPaint =
        selectedDef.objectLayer === 'backwall' ||
        (selectedDef.width === 1 &&
          selectedDef.height === 1 &&
          (selectedDef.objectLayer === 'tile' ||
            selectedDef.id === 'ladder' ||
            selectedDef.id === 'fire_pole'));

      // Toolbar Rect/Hollow mode OR Shift+drag on 1×1 tiles/backwalls/ladders => Rect / Hollow Perimeter Fill!
      const useRectMode = canDragPaint && (e.shiftKey || tileDrawMode === 'rect' || tileDrawMode === 'hollow');
      const useHollow = tileDrawMode === 'hollow' || e.altKey;
      if (useRectMode) {
        dragRef.current = { kind: 'tile_rect', startCell: cell, hollow: useHollow };
        setGhost({
          kind: 'tile_rect',
          rect: { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y },
          hollow: useHollow,
          def: selectedDef,
        });
        return;
      }

      const res = applyPlaceAt(doc, selectedDef, cell.x, cell.y, rotation, flippedX);
      if (canDragPaint) {
        dragRef.current = {
          kind: 'paint_tiles',
          draftDoc: res.next,
          visited: new Set([cellKey(cell.x, cell.y)]),
          lastCell: cell,
          totalOffsetX: res.offsetX,
          totalOffsetY: res.offsetY,
        };
        if (res.placed) setSpriteTick((t) => t + 1);
      } else if (res.placed) {
        commitExpandedDoc(res.next, res.offsetX, res.offsetY, res.expanded && !res.message);
        if (res.message) showToast(res.message, 'warn');
      } else if (res.message) {
        showToast(res.message, 'warn');
      }
      return;
    }

    // Tool: select — prioritize clicking visible text note callout cards / pins first
    if (userPrefs.showNotes !== false && (doc.notes?.length ?? 0) > 0) {
      const rect = canvas.getBoundingClientRect();
      const hitNote = hitTestBlueprintNoteAtPixel(
        doc.notes,
        e.clientX - rect.left,
        e.clientY - rect.top,
        camera,
      );
      if (hitNote) {
        setSelectedUids(new Set());
        setSelectedCellEntity({ kind: 'note', uid: hitNote.uid });
        lastMarqueeRectRef.current = null;
        syncInspectorToPropsIfOpen();
        dragRef.current = {
          kind: 'move_note',
          uid: hitNote.uid,
          origX: hitNote.x,
          origY: hitNote.y,
          startClientX: e.clientX,
          startClientY: e.clientY,
          moved: false,
          draftX: hitNote.x,
          draftY: hitNote.y,
        };
        return;
      }
    }

    if (overlay === 'room') {
      const rIdx = roomAnalysis.cellToRoomIndex[cellKey(cell.x, cell.y)];
      if (rIdx !== undefined && roomAnalysis.rooms[rIdx]) {
        setSelectedRoomAnchor(roomAnalysis.rooms[rIdx].anchorKey);
      }
    }

    const inConduitOverlay = isConduitOverlay(overlay);
    const prefer = getActiveHitLayers(overlay);
    const hit = hitTestBuildingAt(doc, cell.x, cell.y, defMap, prefer, inConduitOverlay);
    if (hit) {
      setSelectedCellEntity(null);
      lastMarqueeRectRef.current = null;
      let nextSelected: Set<string>;
      if (e.shiftKey) {
        nextSelected = new Set(selectedUids);
        if (nextSelected.has(hit.uid)) nextSelected.delete(hit.uid);
        else nextSelected.add(hit.uid);
      } else if (selectedUids.has(hit.uid)) {
        nextSelected = new Set(selectedUids);
      } else {
        nextSelected = new Set([hit.uid]);
      }
      setSelectedUids(nextSelected);
      if (nextSelected.size > 0) syncInspectorToPropsIfOpen();

      const origPositions = new Map<string, { x: number; y: number }>();
      for (const b of doc.buildings) {
        if (nextSelected.has(b.uid)) {
          origPositions.set(b.uid, { x: b.x, y: b.y });
        }
      }
      dragRef.current = {
        kind: 'move_buildings',
        startCell: cell,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPositions,
        cloneMode: e.altKey,
        moved: false,
      };
      return;
    }

    // In conduit overlays, clicking directly on a pipe/wire/rail selects it for inspection, editing, deletion, or reuse
    const ck = cellKey(cell.x, cell.y);
    if (inConduitOverlay && doc.conduits[overlay]?.[ck]) {
      setSelectedUids(new Set());
      setSelectedCellEntity({ kind: 'conduit', layer: overlay, key: ck });
      syncInspectorToPropsIfOpen();
      return;
    }

    if (overlay === 'liquid' && doc.liquids[ck]) {
      setSelectedUids(new Set());
      setSelectedCellEntity({ kind: 'liquid', key: ck });
      syncInspectorToPropsIfOpen();
      return;
    }

    // In Overview/Room views, allow clicking critters, plants, fluids, or exposed conduits directly
    if (!inConduitOverlay) {
      const hitCritter = (doc.critters || [])
        .slice()
        .reverse()
        .find((c) => c.x === cell.x && c.y === cell.y);
      if (hitCritter) {
        setSelectedUids(new Set());
        setSelectedCellEntity({ kind: 'critter', uid: hitCritter.uid });
        syncInspectorToPropsIfOpen();
        return;
      }

      const hitPlant = (doc.plants || [])
        .slice()
        .reverse()
        .find((p) => {
          if (p.x === cell.x && p.y === cell.y) return true;
          return getPlantOccupiedCells(p.plantId, p.x, p.y, p.hanging).some(
            (oc) => oc.x === cell.x && oc.y === cell.y,
          );
        });
      if (hitPlant) {
        setSelectedUids(new Set());
        setSelectedCellEntity({ kind: 'plant', uid: hitPlant.uid });
        syncInspectorToPropsIfOpen();
        return;
      }

      if (doc.liquids[ck]) {
        setSelectedUids(new Set());
        setSelectedCellEntity({ kind: 'liquid', key: ck });
        syncInspectorToPropsIfOpen();
        return;
      }

      if (doc.gases?.[ck]) {
        setSelectedUids(new Set());
        setSelectedCellEntity({ kind: 'gas', key: ck });
        syncInspectorToPropsIfOpen();
        return;
      }

      if (overlay === 'all') {
        for (const l of ALL_CONDUIT_LAYERS) {
          if (doc.conduits[l]?.[ck]) {
            setSelectedUids(new Set());
            setSelectedCellEntity({ kind: 'conduit', layer: l, key: ck });
            syncInspectorToPropsIfOpen();
            return;
          }
        }
      }
    }

    // Empty space in select mode: left-drag => marquee box select; single click clears selection
    dragRef.current = { kind: 'marquee', startCell: cell, moved: false };
    setGhost(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;

    if (drag?.kind === 'pan') {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      setCamera((c) =>
        clampCamera({
          ...c,
          offsetX: drag.startOffsetX + dx,
          offsetY: drag.startOffsetY + dy,
        }),
      );
      return;
    }

    const withFrac = screenToGridWithFrac(e.clientX, e.clientY);
    const cell = withFrac ? { x: withFrac.x, y: withFrac.y } : null;
    if (cell) {
      setHoveredCell((prev) =>
        prev && prev.x === cell.x && prev.y === cell.y ? prev : cell,
      );
      if (!drag) {
        const hit = hitTestBuildingAt(
          doc,
          cell.x,
          cell.y,
          defMap,
          getActiveHitLayers(overlay),
          isConduitOverlay(overlay),
        );
        setHoveredUid(hit ? hit.uid : null);
        if (tool === 'disconnect' && withFrac) {
          const restrict = isConduitOverlay(overlay) ? overlay : undefined;
          const edge = nearestEdgeInCell(withFrac.fracX, withFrac.fracY, withFrac.x, withFrac.y);
          const layers = edge
            ? findConnectedLayersAcrossEdge(doc, edge.ax, edge.ay, edge.bx, edge.by, restrict)
            : [];
          if (edge && layers.length > 0) {
            setGhost({ kind: 'disconnect_edges', edges: [{ ...edge, layers }] });
          } else {
            setGhost(null);
          }
        }
      }
    }
    if (!drag || !cell) return;

    if (drag.kind === 'measure') {
      const r = { x0: drag.startCell.x, y0: drag.startCell.y, x1: cell.x, y1: cell.y };
      setMeasureRect(r);
      setGhost({ kind: 'measure', rect: r });
      return;
    }

    if (drag.kind === 'tile_rect' && selectedDef) {
      const isHollow = tileDrawMode === 'hollow' || e.altKey;
      drag.hollow = isHollow;
      const minX = Math.min(drag.startCell.x, cell.x);
      const maxX = Math.max(drag.startCell.x, cell.x);
      const minY = Math.min(drag.startCell.y, cell.y);
      const maxY = Math.max(drag.startCell.y, cell.y);
      setGhost({
        kind: 'tile_rect',
        rect: { x0: drag.startCell.x, y0: drag.startCell.y, x1: cell.x, y1: cell.y },
        hollow: isHollow,
        def: selectedDef,
        expandPreview: buildExpandPreview(doc, minX, minY, maxX, maxY),
      });
      return;
    }

    if (drag.kind === 'erase_rect') {
      const count = batchEraseInRect(
        doc,
        drag.startCell.x,
        drag.startCell.y,
        cell.x,
        cell.y,
        overlay,
        defMap,
      ).erasedCount;
      setGhost({
        kind: 'erase_rect',
        rect: { x0: drag.startCell.x, y0: drag.startCell.y, x1: cell.x, y1: cell.y },
        eraseCount: count,
      });
      return;
    }

    if (drag.kind === 'disconnect') {
      const restrict = isConduitOverlay(overlay) ? overlay : undefined;
      if (cell.x === drag.startCell.x && cell.y === drag.startCell.y && withFrac) {
        const edge = nearestEdgeInCell(withFrac.fracX, withFrac.fracY, withFrac.x, withFrac.y);
        const layers = edge
          ? findConnectedLayersAcrossEdge(doc, edge.ax, edge.ay, edge.bx, edge.by, restrict)
          : [];
        setGhost(edge && layers.length > 0 ? { kind: 'disconnect_edges', edges: [{ ...edge, layers }] } : null);
      } else {
        const edges = collectConnectedEdgesInRect(
          doc,
          drag.startCell.x,
          drag.startCell.y,
          cell.x,
          cell.y,
          restrict,
        );
        setGhost({
          kind: 'disconnect_edges',
          rect: {
            x0: drag.startCell.x,
            y0: drag.startCell.y,
            x1: cell.x,
            y1: cell.y,
          },
          edges,
        });
      }
      return;
    }

    if (drag.kind === 'conduit' && selectedConduitVariant) {
      drag.lastCell = cell;
      const dx = Math.abs(cell.x - drag.startCell.x);
      const dy = Math.abs(cell.y - drag.startCell.y);
      if (drag.horizontalFirst === null && (dx > 0 || dy > 0)) {
        drag.horizontalFirst = dx >= dy;
      }
      const path = computeOrthogonalPath(
        drag.startCell.x,
        drag.startCell.y,
        cell.x,
        cell.y,
        drag.horizontalFirst ?? true,
      );
      const pMinX = Math.min(drag.startCell.x, cell.x);
      const pMaxX = Math.max(drag.startCell.x, cell.x);
      const pMinY = Math.min(drag.startCell.y, cell.y);
      const pMaxY = Math.max(drag.startCell.y, cell.y);
      setGhost({
        kind: 'conduit_path',
        path,
        conduitVariant: selectedConduitVariant,
        expandPreview: buildExpandPreview(doc, pMinX, pMinY, pMaxX, pMaxY),
      });
    } else if (drag.kind === 'gas_rect') {
      const minX = Math.max(0, Math.min(drag.startCell.x, cell.x));
      const maxX = Math.min(doc.width - 1, Math.max(drag.startCell.x, cell.x));
      const minY = Math.max(0, Math.min(drag.startCell.y, cell.y));
      const maxY = Math.min(doc.height - 1, Math.max(drag.startCell.y, cell.y));
      const blockedCells: Array<{ x: number; y: number }> = [];
      let total = 0;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          total++;
          if (!canPlaceGasAt(doc, x, y, defMap)) blockedCells.push({ x, y });
        }
      }
      setGhost({
        kind: 'gas_rect',
        rect: {
          x0: drag.startCell.x,
          y0: drag.startCell.y,
          x1: cell.x,
          y1: cell.y,
        },
        gasMaterialId: selectedGasMaterialId,
        blockedCells: blockedCells.length > 0 ? blockedCells : undefined,
        invalidReason:
          blockedCells.length === total && total > 0
            ? '选区内均为实心砖块，不可放置气体'
            : undefined,
      });
    } else if (drag.kind === 'liquid_rect') {
      const minX = Math.max(0, Math.min(drag.startCell.x, cell.x));
      const maxX = Math.min(doc.width - 1, Math.max(drag.startCell.x, cell.x));
      const minY = Math.max(0, Math.min(drag.startCell.y, cell.y));
      const maxY = Math.min(doc.height - 1, Math.max(drag.startCell.y, cell.y));
      const blockedCells: Array<{ x: number; y: number }> = [];
      let total = 0;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          total++;
          if (!canPlaceLiquidAt(doc, x, y, defMap)) blockedCells.push({ x, y });
        }
      }
      setGhost({
        kind: 'liquid_rect',
        rect: {
          x0: drag.startCell.x,
          y0: drag.startCell.y,
          x1: cell.x,
          y1: cell.y,
        },
        liquidMaterialId: selectedLiquidMaterialId,
        liquidFillLevel: selectedLiquidFillLevel,
        blockedCells: blockedCells.length > 0 ? blockedCells : undefined,
        invalidReason:
          blockedCells.length === total && total > 0
            ? '选区内均为实心/透气砖，不可放置液体'
            : undefined,
      });
    } else if (drag.kind === 'copy_settings_rect') {
      if (cell.x !== drag.startCell.x || cell.y !== drag.startCell.y) {
        drag.moved = true;
      }
      if (drag.moved) {
        setGhost({
          kind: 'selection_rect',
          rect: {
            x0: drag.startCell.x,
            y0: drag.startCell.y,
            x1: cell.x,
            y1: cell.y,
          },
        });
      }
    } else if (drag.kind === 'marquee') {
      if (cell.x !== drag.startCell.x || cell.y !== drag.startCell.y) {
        drag.moved = true;
      }
      if (drag.moved) {
        setGhost({
          kind: 'selection_rect',
          rect: {
            x0: drag.startCell.x,
            y0: drag.startCell.y,
            x1: cell.x,
            y1: cell.y,
          },
        });
      }
    } else if (drag.kind === 'paint_plants' && selectedPlantBrush) {
      const pts = rasterizeGridLine(drag.lastCell.x, drag.lastCell.y, cell.x, cell.y);
      drag.lastCell = cell;
      let anyPlaced = false;
      for (const pt of pts) {
        if (pt.x < 0 || pt.y < 0 || pt.x >= doc.width || pt.y >= doc.height) continue;
        const ck = cellKey(pt.x, pt.y);
        if (drag.visited.has(ck)) continue;
        drag.visited.add(ck);
        const validation = validatePlantPlacement(
          drag.draftDoc,
          selectedPlantBrush.plantId,
          pt.x,
          pt.y,
          selectedPlantBrush.hanging,
          plantWildMode,
          defMap,
        );
        if (!validation.ok) continue;
        if (strictBuildRules && validation.warnings.length > 0) continue;
        const newPlant = {
          uid: makeUid('pl'),
          plantId: selectedPlantBrush.plantId,
          x: pt.x,
          y: pt.y,
          hanging: selectedPlantBrush.hanging || undefined,
          wild: plantWildMode || undefined,
        };
        const linkedPlanter = !plantWildMode ? findPlanterForPlant(drag.draftDoc, newPlant) : null;
        const seedEntry = linkedPlanter ? getSeedEntryByWebPlantId(newPlant.plantId) : null;
        drag.draftDoc = {
          ...drag.draftDoc,
          buildings:
            linkedPlanter && seedEntry
              ? drag.draftDoc.buildings.map((b) =>
                  b.uid === linkedPlanter.uid
                    ? {
                        ...b,
                        plantedSeedId: seedEntry.seedId,
                        plantedFilterTag: `${seedEntry.plantPrefabId}_Original`,
                      }
                    : b,
                )
              : drag.draftDoc.buildings,
          plants: [...(drag.draftDoc.plants || []), newPlant],
        };
        drag.placedCount++;
        anyPlaced = true;
      }
      if (anyPlaced) setSpriteTick((t) => t + 1);
    } else if (drag.kind === 'paint_tiles' && selectedDef) {
      const pts = rasterizeGridLine(drag.lastCell.x, drag.lastCell.y, cell.x, cell.y);
      drag.lastCell = cell;
      let anyPlaced = false;
      for (const pt of pts) {
        const ck = cellKey(pt.x, pt.y);
        if (drag.visited.has(ck)) continue;
        drag.visited.add(ck);
        const res = applyPlaceAt(
          drag.draftDoc,
          selectedDef,
          pt.x + drag.totalOffsetX,
          pt.y + drag.totalOffsetY,
          rotation,
          flippedX,
        );
        if (res.placed) {
          drag.draftDoc = res.next;
          drag.totalOffsetX += res.offsetX;
          drag.totalOffsetY += res.offsetY;
          anyPlaced = true;
        }
      }
      if (anyPlaced) setSpriteTick((t) => t + 1);
    } else if (drag.kind === 'erase_drag') {
      const pts = rasterizeGridLine(drag.lastCell.x, drag.lastCell.y, cell.x, cell.y);
      drag.lastCell = cell;
      let anyErased = false;
      for (const pt of pts) {
        const ck = cellKey(pt.x, pt.y);
        if (drag.visited.has(ck)) continue;
        drag.visited.add(ck);
        const { next, changed } = eraseAtCell(drag.draftDoc, pt.x, pt.y);
        if (changed) {
          drag.draftDoc = next;
          drag.dirty = true;
          anyErased = true;
        }
      }
      if (anyErased) setSpriteTick((t) => t + 1);
    } else if (drag.kind === 'move_buildings') {
      const pointerDist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      const dx = cell.x - drag.startCell.x;
      const dy = cell.y - drag.startCell.y;
      if (!drag.moved && (pointerDist < 6 || (dx === 0 && dy === 0))) {
        return;
      }
      drag.moved = true;
      const movingIds = new Set(drag.origPositions.keys());
      let minBX = Number.POSITIVE_INFINITY;
      let minBY = Number.POSITIVE_INFINITY;
      let maxBX = Number.NEGATIVE_INFINITY;
      let maxBY = Number.NEGATIVE_INFINITY;
      for (const [uid, orig] of drag.origPositions.entries()) {
        const b = doc.buildings.find((item) => item.uid === uid);
        const d = b ? defMap[b.defId] : null;
        if (!b || !d) continue;
        const dims = getEffectiveDimensions(d, b.rotation);
        minBX = Math.min(minBX, orig.x + dx);
        minBY = Math.min(minBY, orig.y + dy);
        maxBX = Math.max(maxBX, orig.x + dx + dims.width - 1);
        maxBY = Math.max(maxBY, orig.y + dy + dims.height - 1);
      }
      const exp =
        Number.isFinite(minBX)
          ? expandDocToCoverBounds(doc, minBX, minBY, maxBX, maxBY, defMap)
          : { doc, offsetX: 0, offsetY: 0, expanded: false, overflowed: false, margins: {} };
      const evalDoc = exp.overflowed ? doc : exp.doc;
      const baseBuildings = drag.cloneMode
        ? evalDoc.buildings
        : evalDoc.buildings.filter((b) => !movingIds.has(b.uid));
      const accBuildings: BlueprintBuildingInstance[] = [...baseBuildings];
      const moveItems: BlueprintMoveGhostItem[] = [];

      for (const [uid, orig] of drag.origPositions.entries()) {
        const b = doc.buildings.find((item) => item.uid === uid);
        const d = b ? defMap[b.defId] : null;
        if (!b || !d) continue;
        const nx = orig.x + dx;
        const ny = orig.y + dy;
        const val = validateBuildingPlacement(
          { ...evalDoc, buildings: accBuildings },
          d,
          nx + exp.offsetX,
          ny + exp.offsetY,
          b.rotation,
          b.flippedX,
          defMap,
        );
        moveItems.push({
          inst: b,
          def: d,
          nx,
          ny,
          ok: val.ok,
          conflictCells:
            exp.offsetX || exp.offsetY
              ? val.conflictCells.map((c) => ({ x: c.x - exp.offsetX, y: c.y - exp.offsetY }))
              : val.conflictCells,
        });
        if (val.ok) {
          accBuildings.push({
            ...b,
            uid: `${b.uid}-ghost`,
            x: nx + exp.offsetX,
            y: ny + exp.offsetY,
          });
        }
      }

      setGhost({
        kind: 'move_group',
        moveItems,
        expandPreview: exp.expanded ? buildExpandPreview(doc, minBX, minBY, maxBX, maxBY) : undefined,
      });
    } else if (drag.kind === 'move_note') {
      const pointerDist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      const nx = Math.max(0, Math.min(doc.width - 1, cell.x));
      const ny = Math.max(0, Math.min(doc.height - 1, cell.y));
      if (!drag.moved && (pointerDist < 5 || (nx === drag.origX && ny === drag.origY))) {
        return;
      }
      drag.moved = true;
      if (drag.draftX !== nx || drag.draftY !== ny) {
        drag.draftX = nx;
        drag.draftY = ny;
        setSpriteTick((t) => t + 1);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (isPanning) setIsPanning(false);
    if (!drag) return;

    if (drag.kind === 'measure') {
      setGhost(null);
      return;
    }

    if (drag.kind === 'pan') {
      if (!drag.moved && drag.clearSelectionOnTap) {
        setSelectedUids(new Set());
        setSelectedCellEntity(null);
        lastMarqueeRectRef.current = null;
      }
      setGhost(null);
      return;
    }

    const cell = screenToGrid(e.clientX, e.clientY);

    if (drag.kind === 'tile_rect' && selectedDef && cell) {
      const minX = Math.min(drag.startCell.x, cell.x);
      const maxX = Math.max(drag.startCell.x, cell.x);
      const minY = Math.min(drag.startCell.y, cell.y);
      const maxY = Math.max(drag.startCell.y, cell.y);
      const exp = expandDocToCoverBounds(doc, minX, minY, maxX, maxY, defMap);
      if (exp.overflowed) {
        showToast(`已达画布最大上限 (${BLUEPRINT_MAX_WIDTH}×${BLUEPRINT_MAX_HEIGHT})`, 'warn');
        setGhost(null);
        return;
      }
      const cells = computeRectCells(
        drag.startCell.x + exp.offsetX,
        drag.startCell.y + exp.offsetY,
        cell.x + exp.offsetX,
        cell.y + exp.offsetY,
        drag.hollow,
      );
      let draft = exp.doc;
      let placedCount = 0;
      for (const c of cells) {
        const res = applyPlaceAt(draft, selectedDef, c.x, c.y, rotation, flippedX);
        if (res.placed) {
          draft = res.next;
          placedCount++;
        }
      }
      if (placedCount > 0) {
        commitExpandedDoc(draft, exp.offsetX, exp.offsetY, false);
        const expandSuffix = exp.expanded ? ` · 画布扩至 ${draft.width}×${draft.height}` : '';
        showToast(
          (drag.hollow
            ? `已铺设 ${placedCount} 格空心外框「${selectedDef.name}」`
            : `已矩形填充 ${placedCount} 格「${selectedDef.name}」`) + expandSuffix,
        );
      }
      setGhost(null);
      return;
    }

    if (drag.kind === 'erase_rect' && cell) {
      const isSingleCell = cell.x === drag.startCell.x && cell.y === drag.startCell.y;
      if (isSingleCell) {
        const { next, changed } = eraseAtCell(doc, cell.x, cell.y);
        if (changed) {
          commitDoc(next);
        } else if (isConduitOverlay(overlay)) {
          const anyOverviewTarget = resolveDeleteTargetAtCell(doc, cell.x, cell.y, 'all', defMap);
          if (anyOverviewTarget) {
            const ovLabel = OVERLAY_OPTIONS.find((o) => o.id === overlay)?.short || overlay;
            showToast(`当前为「${ovLabel}」视图，拆除仅作用于该层管线；再按一次视图键或 Esc 回「总览」可拆「${anyOverviewTarget.label}」`, 'warn');
          }
        }
        setGhost(null);
        return;
      }
      const res = batchEraseInRect(
        doc,
        drag.startCell.x,
        drag.startCell.y,
        cell.x,
        cell.y,
        overlay,
        defMap,
      );
      if (res.erasedCount > 0) {
        commitDoc(res.next);
        showToast(`已框选拆除 ${res.erasedCount} 项（Ctrl+Z 可撤销）`);
      }
      setGhost(null);
      return;
    }

    if (drag.kind === 'disconnect') {
      const restrict = isConduitOverlay(overlay) ? overlay : undefined;
      const targetLayers = restrict ? [restrict] : ALL_CONDUIT_LAYERS;
      const sameCell = !cell || (cell.x === drag.startCell.x && cell.y === drag.startCell.y);
      const nextConduits = { ...doc.conduits };
      const touchedLayers = new Set<ConduitLayerType>();
      let totalCuts = 0;

      if (sameCell) {
        const withFrac = screenToGridWithFrac(e.clientX, e.clientY);
        const edge = nearestEdgeInCell(
          withFrac?.fracX ?? drag.startFracX,
          withFrac?.fracY ?? drag.startFracY,
          drag.startCell.x,
          drag.startCell.y,
        );
        if (edge) {
          for (const layer of targetLayers) {
            const updated = disconnectConduitEdge(
              nextConduits[layer],
              edge.ax,
              edge.ay,
              edge.bx,
              edge.by,
            );
            if (updated !== nextConduits[layer]) {
              nextConduits[layer] = updated;
              touchedLayers.add(layer);
              totalCuts++;
            }
          }
        }
      } else if (cell) {
        for (const layer of targetLayers) {
          const { next, cutCount } = disconnectConduitEdgesInRect(
            nextConduits[layer],
            drag.startCell.x,
            drag.startCell.y,
            cell.x,
            cell.y,
          );
          if (cutCount > 0) {
            nextConduits[layer] = next;
            touchedLayers.add(layer);
            totalCuts += cutCount;
          }
        }
      }

      if (totalCuts > 0) {
        commitDoc({ ...doc, conduits: nextConduits });
        const layerNames = Array.from(touchedLayers)
          .map((l) => OVERLAY_LAYER_LABEL[l])
          .join('/');
        showToast(
          totalCuts === 1
            ? `已断开 1 处${layerNames}连接`
            : `已断开 ${totalCuts} 处${layerNames}连接`,
        );
      } else {
        showToast(
          restrict
            ? `该位置未发现可断开的${OVERLAY_LAYER_LABEL[restrict]}连接`
            : '请点击或拖拽经过已连接的管线接缝',
          'warn',
        );
      }
      setGhost(null);
      return;
    }

    if (drag.kind === 'conduit' && selectedConduitVariant && cell) {
      const dist = Math.abs(cell.x - drag.startCell.x) + Math.abs(cell.y - drag.startCell.y);
      if (e.shiftKey && dist === 1) {
        const nextLayer = toggleConduitEdge(
          doc.conduits[selectedConduitLayer],
          drag.startCell.x,
          drag.startCell.y,
          cell.x,
          cell.y,
        );
        if (nextLayer !== doc.conduits[selectedConduitLayer]) {
          commitDoc({
            ...doc,
            conduits: { ...doc.conduits, [selectedConduitLayer]: nextLayer },
          });
          showToast('已切换相邻管线接口的连通/断开状态');
        }
      } else {
        const pMinX = Math.min(drag.startCell.x, cell.x);
        const pMaxX = Math.max(drag.startCell.x, cell.x);
        const pMinY = Math.min(drag.startCell.y, cell.y);
        const pMaxY = Math.max(drag.startCell.y, cell.y);
        const exp = expandDocToCoverBounds(doc, pMinX, pMinY, pMaxX, pMaxY, defMap);
        if (exp.overflowed) {
          showToast(`已达画布最大上限 (${BLUEPRINT_MAX_WIDTH}×${BLUEPRINT_MAX_HEIGHT})`, 'warn');
          setGhost(null);
          return;
        }
        const path = computeOrthogonalPath(
          drag.startCell.x + exp.offsetX,
          drag.startCell.y + exp.offsetY,
          cell.x + exp.offsetX,
          cell.y + exp.offsetY,
          drag.horizontalFirst ?? true,
        );
        const spec = CONDUIT_VARIANT_SPECS[selectedConduitVariant];
        const autoConnect = autoStickConduits && !(drag.altKey || e.altKey);
        const nextLayer = applyConduitPath(
          exp.doc.conduits[selectedConduitLayer],
          path,
          selectedConduitVariant,
          selectedConduitMaterialId ?? spec?.defaultMaterialId,
          exp.doc.width,
          exp.doc.height,
          autoConnect,
        );
        commitExpandedDoc(
          {
            ...exp.doc,
            conduits: { ...exp.doc.conduits, [selectedConduitLayer]: nextLayer },
          },
          exp.offsetX,
          exp.offsetY,
          exp.expanded,
        );
      }
    } else if (drag.kind === 'gas_rect' && cell) {
      const minX = Math.max(0, Math.min(drag.startCell.x, cell.x));
      const maxX = Math.min(doc.width - 1, Math.max(drag.startCell.x, cell.x));
      const minY = Math.max(0, Math.min(drag.startCell.y, cell.y));
      const maxY = Math.min(doc.height - 1, Math.max(drag.startCell.y, cell.y));
      const nextGases = { ...(doc.gases || {}) };
      const nextLiquids = { ...doc.liquids };
      let added = 0;
      let blocked = 0;
      let displacedLiquid = false;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (canPlaceGasAt(doc, x, y, defMap)) {
            const ck = cellKey(x, y);
            nextGases[ck] = {
              materialId: selectedGasMaterialId,
              massKg: selectedGasMassKg,
            };
            // ONI single-element-per-cell rule: painting gas clears any liquid in the same cell
            if (nextLiquids[ck]) {
              delete nextLiquids[ck];
              displacedLiquid = true;
            }
            added++;
          } else {
            blocked++;
          }
        }
      }
      if (added > 0) {
        commitDoc({
          ...doc,
          gases: nextGases,
          liquids: displacedLiquid ? nextLiquids : doc.liquids,
        });
      } else if (blocked > 0) {
        showToast('实心砖块格内不可直接放置气体（透气砖/网格砖允许）', 'warn');
      }
    } else if (drag.kind === 'liquid_rect' && cell) {
      const minX = Math.max(0, Math.min(drag.startCell.x, cell.x));
      const maxX = Math.min(doc.width - 1, Math.max(drag.startCell.x, cell.x));
      const minY = Math.max(0, Math.min(drag.startCell.y, cell.y));
      const maxY = Math.min(doc.height - 1, Math.max(drag.startCell.y, cell.y));
      const nextLiquids = { ...doc.liquids };
      const nextGases = { ...(doc.gases || {}) };
      let added = 0;
      let blocked = 0;
      let displacedGas = false;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (canPlaceLiquidAt(doc, x, y, defMap)) {
            const ck = cellKey(x, y);
            nextLiquids[ck] = {
              materialId: selectedLiquidMaterialId,
              massKg: selectedLiquidMassKg,
              fillLevel: selectedLiquidFillLevel,
            };
            // ONI single-element-per-cell rule: painting liquid clears any gas in the same cell
            if (nextGases[ck]) {
              delete nextGases[ck];
              displacedGas = true;
            }
            added++;
          } else {
            blocked++;
          }
        }
      }
      if (added > 0) {
        commitDoc({
          ...doc,
          liquids: nextLiquids,
          gases: displacedGas ? nextGases : doc.gases,
        });
      } else if (blocked > 0) {
        showToast('实心砖块与透气砖格内不可直接放置液体（网格砖允许）', 'warn');
      }
    } else if (drag.kind === 'copy_settings_rect' && cell) {
      const src = copySettingsSourceUid
        ? doc.buildings.find((b) => b.uid === copySettingsSourceUid)
        : null;
      if (!src) {
        setTool('select');
        setCopySettingsSourceUid(null);
        showToast('源建筑已不存在，已退出复制设置', 'warn');
        setGhost(null);
        return;
      }
      const targetBuildings: BlueprintBuildingInstance[] = [];
      if (!drag.moved) {
        const hit = hitTestBuildingAt(
          doc,
          cell.x,
          cell.y,
          defMap,
          OVERVIEW_HIT_LAYER_ORDER,
          false,
        );
        if (hit) targetBuildings.push(hit);
      } else {
        const minX = Math.min(drag.startCell.x, cell.x);
        const maxX = Math.max(drag.startCell.x, cell.x);
        const minY = Math.min(drag.startCell.y, cell.y);
        const maxY = Math.max(drag.startCell.y, cell.y);
        for (const b of doc.buildings) {
          if (b.uid === src.uid) continue;
          const d = defMap[b.defId];
          if (!d) continue;
          const { width, height } = getEffectiveDimensions(d, b.rotation);
          const overlaps =
            b.x < maxX + 1 && b.x + width > minX && b.y < maxY + 1 && b.y + height > minY;
          if (overlaps) targetBuildings.push(b);
        }
      }
      if (targetBuildings.length === 0) {
        setGhost(null);
        return;
      }
      const patchByUid = new Map<string, Partial<BlueprintBuildingInstance>>();
      const allFields = new Set<keyof BlueprintCopySettingsScope>();
      let skippedCount = 0;
      let lastSkipReason: string | undefined;
      for (const tgt of targetBuildings) {
        const res = computeCopySettingsPatch(src, tgt, defMap, copySettingsScope);
        if (res.applied) {
          patchByUid.set(tgt.uid, res.patch);
          for (const f of res.appliedFields) allFields.add(f);
        } else {
          skippedCount++;
          lastSkipReason = res.skippedReason;
        }
      }
      if (patchByUid.size > 0) {
        commitDoc({
          ...doc,
          buildings: doc.buildings.map((b) => {
            const p = patchByUid.get(b.uid);
            return p ? { ...b, ...p } : b;
          }),
        });
        setSpriteTick((t) => t + 1);
        const fieldSummary = summarizeCopyFields(Array.from(allFields));
        const skipHint = skippedCount > 0 ? `（跳过 ${skippedCount} 个不兼容）` : '';
        showToast(`已复制「${fieldSummary}」至 ${patchByUid.size} 个建筑${skipHint}`);
      } else {
        showToast(lastSkipReason || '目标建筑不兼容当前复制项', 'warn');
      }
      setGhost(null);
      return;
    } else if (drag.kind === 'marquee') {
      if (!drag.moved || !cell) {
        setSelectedUids(new Set());
        setSelectedCellEntity(null);
        lastMarqueeRectRef.current = null;
      } else {
        const minX = Math.min(drag.startCell.x, cell.x);
        const maxX = Math.max(drag.startCell.x, cell.x);
        const minY = Math.min(drag.startCell.y, cell.y);
        const maxY = Math.max(drag.startCell.y, cell.y);
        lastMarqueeRectRef.current = { x0: minX, y0: minY, x1: maxX, y1: maxY };
        const nextSel = new Set<string>();
        for (const b of doc.buildings) {
          const d = defMap[b.defId];
          if (!d) continue;
          const { width, height } = getEffectiveDimensions(d, b.rotation);
          const overlaps =
            b.x < maxX + 1 && b.x + width > minX && b.y < maxY + 1 && b.y + height > minY;
          if (overlaps) nextSel.add(b.uid);
        }
        setSelectedUids(nextSel);
        setSelectedCellEntity(null);
        if (nextSel.size > 0) syncInspectorToPropsIfOpen();
      }
    } else if (drag.kind === 'paint_plants') {
      if (drag.placedCount > 0) {
        commitDoc(drag.draftDoc);
        if (drag.firstWarning) showToast(drag.firstWarning, 'warn');
      } else if (drag.firstError) {
        showToast(drag.firstError, 'warn');
      }
    } else if (drag.kind === 'paint_tiles') {
      if (drag.draftDoc !== doc) {
        const expanded = drag.draftDoc.width !== doc.width || drag.draftDoc.height !== doc.height;
        commitExpandedDoc(drag.draftDoc, drag.totalOffsetX, drag.totalOffsetY, expanded);
      }
    } else if (drag.kind === 'erase_drag') {
      if (drag.dirty) {
        commitDoc(drag.draftDoc);
      }
    } else if (drag.kind === 'move_buildings' && drag.moved && cell) {
      const dx = cell.x - drag.startCell.x;
      const dy = cell.y - drag.startCell.y;
      if (dx !== 0 || dy !== 0) {
        const movingIds = new Set(drag.origPositions.keys());
        let minBX = Number.POSITIVE_INFINITY;
        let minBY = Number.POSITIVE_INFINITY;
        let maxBX = Number.NEGATIVE_INFINITY;
        let maxBY = Number.NEGATIVE_INFINITY;
        for (const b of doc.buildings) {
          if (!movingIds.has(b.uid)) continue;
          const d = defMap[b.defId];
          if (!d) continue;
          const dims = getEffectiveDimensions(d, b.rotation);
          minBX = Math.min(minBX, b.x + dx);
          minBY = Math.min(minBY, b.y + dy);
          maxBX = Math.max(maxBX, b.x + dx + dims.width - 1);
          maxBY = Math.max(maxBY, b.y + dy + dims.height - 1);
        }
        const exp = Number.isFinite(minBX)
          ? expandDocToCoverBounds(doc, minBX, minBY, maxBX, maxBY, defMap)
          : { doc, offsetX: 0, offsetY: 0, expanded: false, overflowed: false, margins: {} };
        if (exp.overflowed) {
          showToast(`已达画布最大上限 (${BLUEPRINT_MAX_WIDTH}×${BLUEPRINT_MAX_HEIGHT})`, 'warn');
          setGhost(null);
          return;
        }
        const baseBuildings = drag.cloneMode
          ? exp.doc.buildings
          : exp.doc.buildings.filter((b) => !movingIds.has(b.uid));
        const baseDoc: BlueprintDocument = { ...exp.doc, buildings: baseBuildings };
        let allOk = true;
        const placedBuildings: BlueprintBuildingInstance[] = [];
        for (const b of doc.buildings) {
          if (!movingIds.has(b.uid)) continue;
          const d = defMap[b.defId];
          if (!d) continue;
          const nx = b.x + dx + exp.offsetX;
          const ny = b.y + dy + exp.offsetY;
          const check = validateBuildingPlacement(
            { ...baseDoc, buildings: [...baseDoc.buildings, ...placedBuildings] },
            d,
            nx,
            ny,
            b.rotation,
            b.flippedX,
            defMap,
          );
          if (!check.ok) {
            allOk = false;
            showToast(
              check.errors[0] || (drag.cloneMode ? '克隆目标位置存在网格冲突' : '移动目标位置存在网格冲突'),
              'warn',
            );
            break;
          }
          placedBuildings.push(
            drag.cloneMode ? { ...b, uid: makeUid('cl'), x: nx, y: ny } : { ...b, x: nx, y: ny },
          );
        }
        if (allOk) {
          // Keep synced non-wild plants aligned with moved/cloned planters
          const movedAnchorShifts = new Map<string, { dx: number; dy: number }>();
          for (const b of doc.buildings) {
            if (!movingIds.has(b.uid)) continue;
            const pSpec = getPlanterSpec(b.defId);
            if (!pSpec) continue;
            const a = pSpec.getPlantAnchor(b.x, b.y, b.rotation);
            movedAnchorShifts.set(cellKey(a.x, a.y), { dx, dy });
          }
          let nextPlants = exp.doc.plants;
          if (movedAnchorShifts.size > 0 && exp.doc.plants && exp.doc.plants.length > 0) {
            if (drag.cloneMode) {
              const cloned = [...exp.doc.plants];
              for (const p of exp.doc.plants) {
                if (p.wild) continue;
                const shift = movedAnchorShifts.get(
                  cellKey(p.x - exp.offsetX, p.y - exp.offsetY),
                );
                if (shift) {
                  cloned.push({
                    ...p,
                    uid: makeUid('pl'),
                    x: p.x + shift.dx,
                    y: p.y + shift.dy,
                  });
                }
              }
              nextPlants = cloned;
            } else {
              nextPlants = exp.doc.plants.map((p) => {
                if (p.wild) return p;
                const shift = movedAnchorShifts.get(
                  cellKey(p.x - exp.offsetX, p.y - exp.offsetY),
                );
                return shift ? { ...p, x: p.x + shift.dx, y: p.y + shift.dy } : p;
              });
            }
          }
          commitExpandedDoc(
            {
              ...exp.doc,
              buildings: [...baseDoc.buildings, ...placedBuildings],
              plants: nextPlants,
            },
            exp.offsetX,
            exp.offsetY,
            exp.expanded && !drag.cloneMode,
          );
          if (drag.cloneMode) {
            setSelectedUids(new Set(placedBuildings.map((b) => b.uid)));
            showToast(
              `已克隆 ${placedBuildings.length} 个建筑` +
                (exp.expanded ? `（画布已自动扩至 ${exp.doc.width}×${exp.doc.height}）` : ''),
            );
          }
        }
      }
    } else if (drag.kind === 'move_note' && drag.moved) {
      if (drag.draftX !== drag.origX || drag.draftY !== drag.origY) {
        commitDoc({
          ...doc,
          notes: (doc.notes || []).map((n) =>
            n.uid === drag.uid ? { ...n, x: drag.draftX, y: drag.draftY } : n,
          ),
        });
        showToast(`已移动备注标签至 (${drag.draftX}, ${drag.draftY})`);
      }
    }

    setGhost(null);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'select' || userPrefs.showNotes === false) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const hitNote = hitTestBlueprintNoteAtPixel(
      doc.notes,
      e.clientX - rect.left,
      e.clientY - rect.top,
      camera,
    );
    if (hitNote) {
      setSelectedUids(new Set());
      setSelectedCellEntity({ kind: 'note', uid: hitNote.uid });
      setEditingNote({
        uid: hitNote.uid,
        x: hitNote.x,
        y: hitNote.y,
        text: hitNote.text,
        color: hitNote.color || lastNoteColor,
      });
    }
  };

  const handleSaveEditingNote = () => {
    if (!editingNote) return;
    const trimmed = editingNote.text.trim().slice(0, 120);
    if (!trimmed) {
      if (editingNote.uid) {
        commitDoc({
          ...doc,
          notes: (doc.notes || []).filter((n) => n.uid !== editingNote.uid),
        });
        setSelectedCellEntity(null);
        showToast('已删除空白备注标签');
      }
      setEditingNote(null);
      return;
    }
    setLastNoteColor(editingNote.color);
    if (editingNote.uid) {
      commitDoc({
        ...doc,
        notes: (doc.notes || []).map((n) =>
          n.uid === editingNote.uid
            ? { ...n, text: trimmed, color: editingNote.color }
            : n,
        ),
      });
      setSelectedCellEntity({ kind: 'note', uid: editingNote.uid });
      showToast('已更新备注标签');
    } else {
      const nextNote: BlueprintNoteInstance = {
        uid: makeUid('nt'),
        x: editingNote.x,
        y: editingNote.y,
        text: trimmed,
        color: editingNote.color,
      };
      commitDoc({
        ...doc,
        notes: [...(doc.notes || []), nextNote],
      });
      setSelectedUids(new Set());
      setSelectedCellEntity({ kind: 'note', uid: nextNote.uid });
      showToast('已添加画布备注标签');
    }
    setEditingNote(null);
  };

  // Native non-passive wheel listener: zoom around cursor OR Shift/trackpad pan smoothly
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const isPanScroll =
        !e.ctrlKey &&
        !e.metaKey &&
        (e.shiftKey || (Math.abs(e.deltaX) > 0 && Math.abs(e.deltaX) >= Math.abs(e.deltaY) * 0.5));
      if (isPanScroll) {
        const dx = e.shiftKey && e.deltaX === 0 ? -e.deltaY : -e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : -e.deltaY;
        setCamera((prev) =>
          clampCamera({
            ...prev,
            offsetX: prev.offsetX + dx,
            offsetY: prev.offsetY + dy,
          }),
        );
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      setCamera((prev) => {
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextTile = Math.max(10, Math.min(72, prev.tileSize * factor));
        const worldX = (mx - prev.offsetX) / prev.tileSize;
        const worldY = (my - prev.offsetY) / prev.tileSize;
        return clampCamera({
          tileSize: nextTile,
          offsetX: mx - worldX * nextTile,
          offsetY: my - worldY * nextTile,
        });
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [clampCamera]);

  const selectedBuildingsList = useMemo(
    () => doc.buildings.filter((b) => selectedUids.has(b.uid)),
    [doc.buildings, selectedUids],
  );

  const singleSelectedBuilding = useMemo(
    () => (selectedBuildingsList.length === 1 ? selectedBuildingsList[0] : null),
    [selectedBuildingsList],
  );

  const hoveredPowerCircuit = useMemo(() => {
    if (overlay !== 'power' || !hoveredCell) return null;
    if (
      hoveredCell.x < 0 ||
      hoveredCell.y < 0 ||
      hoveredCell.x >= doc.width ||
      hoveredCell.y >= doc.height
    ) {
      return null;
    }
    const cIdx = powerAnalysis.cellToCircuitIndex[cellKey(hoveredCell.x, hoveredCell.y)];
    if (cIdx === undefined) return null;
    return powerAnalysis.circuits[cIdx] ?? null;
  }, [overlay, hoveredCell, doc.width, doc.height, powerAnalysis]);

  const hoveredRoom = useMemo(() => {
    if (!hoveredCell) return null;
    const idx = roomAnalysis.cellToRoomIndex[cellKey(hoveredCell.x, hoveredCell.y)];
    return idx !== undefined ? roomAnalysis.rooms[idx] || null : null;
  }, [hoveredCell, roomAnalysis]);

  const hoveredBuildingDef = useMemo(() => {
    if (!hoveredUid) return null;
    const b = doc.buildings.find((item) => item.uid === hoveredUid);
    return b ? defMap[b.defId] || null : null;
  }, [hoveredUid, doc.buildings, defMap]);

  const diagnosticAlertCount =
    powerAnalysis.overloadedCircuitCount +
    roomAnalysis.rooms.filter((r) => r.isOversized).length +
    connectivityAudit.totalCount +
    rocketAnalysis.issueCount;

  const selectionSummaryLabel = useMemo(() => {
    if (selectedBuildingsList.length > 1) return `已选 ${selectedBuildingsList.length} 建筑`;
    if (singleSelectedBuilding) return defMap[singleSelectedBuilding.defId]?.name || '已选建筑';
    if (selectedCellEntity?.kind === 'conduit') {
      const c = doc.conduits[selectedCellEntity.layer]?.[selectedCellEntity.key];
      const name = c ? CONDUIT_VARIANT_SPECS[c.variant]?.name || c.variant : '管线';
      return `${name} (${selectedCellEntity.key})`;
    }
    if (selectedCellEntity?.kind === 'liquid') return `液体格 (${selectedCellEntity.key})`;
    if (selectedCellEntity?.kind === 'gas') return `气体格 (${selectedCellEntity.key})`;
    if (selectedCellEntity?.kind === 'plant') return '已选植物';
    if (selectedCellEntity?.kind === 'critter') return '已选小动物';
    if (selectedCellEntity?.kind === 'note') return '备注标签';
    return null;
  }, [selectedBuildingsList.length, singleSelectedBuilding, defMap, selectedCellEntity, doc.conduits]);

  const hoveredFluidReadout = useMemo(() => {
    if (!hoveredCell) return null;
    const ck = cellKey(hoveredCell.x, hoveredCell.y);
    const liq = doc.liquids[ck];
    const gas = doc.gases?.[ck];
    const fmt = (kg: number) =>
      kg < 1
        ? `${Math.round(kg * 1000)}g`
        : kg >= 1000
          ? `${Number((kg / 1000).toFixed(1))}t`
          : `${Number(kg.toFixed(1))}kg`;
    // Single-element-per-cell rule: liquid occupies cell exclusively over gas
    if (liq) return `${getLiquidVisualStyle(liq.materialId).label} ${fmt(liq.massKg)}`;
    if (gas) return `${getGasVisualStyle(gas.materialId).label} ${fmt(gas.massKg)}`;
    return null;
  }, [hoveredCell, doc.liquids, doc.gases]);

  const handleDuplicateBlueprint = () => {
    const copy: BlueprintDocument = {
      ...doc,
      id: `bp-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `${doc.name} (副本)`,
      updatedAt: Date.now(),
    };
    onAddBlueprint(copy);
    showToast(`已复制蓝图「${copy.name}」`);
  };

  const handleCreateBlank = (width = 36, height = 24) => {
    const blank = createBlankBlueprintDocument(`新模块蓝图 ${blueprints.length + 1}`, width, height);
    onAddBlueprint(blank);
    setShowPresetMenu(false);
    showToast(`已创建空白蓝图画布 (${width}×${height})`);
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = BLUEPRINT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const built = preset.build();
    built.id = `bp-pre-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    onAddBlueprint(built);
    setShowPresetMenu(false);
    showToast(`已载入示范蓝图「${built.name}」`);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full w-full rounded-xl border border-oni-border bg-oni-surface overflow-hidden">
      {/* Top Engineering CAD Toolbar */}
      <header className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 border-b border-oni-border bg-oni-bg/70 shrink-0">
        {/* Left: Library Drawer Trigger, Blueprint Switcher, Canvas Resize Popover & Create/Preset */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowLibraryDrawer(true)}
            title="打开蓝图库管理器（文件夹 / 搜索 / 关联游戏 blueprints/ 目录）"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">蓝图库</span>
            <span className="font-mono text-[10px] opacity-80">{blueprints.length}</span>
          </button>

          {isRenamingBp ? (
            <input
              type="text"
              autoFocus
              aria-label="重命名当前蓝图"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => {
                const nextName = renameDraft.trim();
                if (nextName && nextName !== doc.name) {
                  commitDoc({ ...doc, name: nextName, updatedAt: Date.now() });
                  showToast(`已重命名为「${nextName}」`);
                }
                setIsRenamingBp(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setIsRenamingBp(false);
                }
              }}
              className="w-[165px] px-2.5 py-1.5 rounded-md border border-oni-oxygen bg-oni-bg text-xs font-semibold text-oni-text-strong focus:outline-none"
            />
          ) : (
            <div className="inline-flex items-center gap-0.5 shrink-0">
              <select
                aria-label="选择当前蓝图"
                value={doc.id}
                onChange={(e) => onSelectBlueprint(e.target.value)}
                className="max-w-[165px] px-2.5 py-1.5 rounded-md border border-oni-border bg-oni-surface text-xs font-semibold text-oni-text-strong truncate"
              >
                {blueprints.map((bp) => (
                  <option key={bp.id} value={bp.id}>
                    {bp.folder ? `[${bp.folder}] ` : ''}
                    {bp.name} ({bp.width}×{bp.height})
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="重命名当前蓝图"
                title="重命名当前蓝图"
                onClick={() => {
                  setRenameDraft(doc.name);
                  setIsRenamingBp(true);
                }}
                className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:border-oni-oxygen hover:text-oni-oxygen transition-colors shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setExportModalInitialTab('mod');
              setExportModalOpen(true);
            }}
            title="与游戏 Blueprints Expanded Mod 双向导入导出（剪贴板 / .blueprint / 目录热重载）"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-xs font-semibold text-oni-oxygen hover:bg-oni-oxygen/20 transition-colors whitespace-nowrap shrink-0"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Mod 互通</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowSizePopover((v) => !v);
                setShowPresetMenu(false);
                setConfirmDeleteBp(false);
      setIsRenamingBp(false);
              }}
              title="自定义画布尺寸 / 上下左右四向扩边"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                showSizePopover
                  ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                  : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen'
              }`}
            >
              <Scaling className="w-3.5 h-3.5" />
              <span>{doc.width}×{doc.height}</span>
            </button>
            <BlueprintCanvasSizePopover
              open={showSizePopover}
              onClose={() => setShowSizePopover(false)}
              doc={doc}
              defMap={defMap}
              onApplyMargins={handleResizeByMargins}
              onApplyExactSize={handleResizeToSize}
              onTrimToContent={handleTrimToContent}
            />
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowPresetMenu((v) => !v);
                setShowSizePopover(false);
                setConfirmDeleteBp(false);
      setIsRenamingBp(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{BLUEPRINT_PRESETS.length > 0 ? '新建/示范' : '新建画布'}</span>
            </button>
            {showPresetMenu && (() => {
              const q = presetQuery.trim().toLowerCase();
              const filteredPresets = BLUEPRINT_PRESETS.filter((p) => {
                if (presetCategory !== 'all' && p.category !== presetCategory) return false;
                if (!q) return true;
                return (
                  p.name.toLowerCase().includes(q) ||
                  p.subtitle.toLowerCase().includes(q) ||
                  p.id.toLowerCase().includes(q)
                );
              });
              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-0 top-full mt-1 z-30 w-[340px] rounded-lg border border-oni-border bg-oni-surface shadow-xl p-2 space-y-2"
                >
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-oni-text-subtle px-0.5">
                      新建空白蓝图画布（可随时四向扩边）
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { w: 18, h: 18, tag: '紧凑' },
                          { w: 24, h: 16, tag: '标准' },
                          { w: 36, h: 24, tag: '宽幅' },
                        ] as const
                      ).map((sz) => (
                        <button
                          key={`${sz.w}x${sz.h}`}
                          type="button"
                          onClick={() => handleCreateBlank(sz.w, sz.h)}
                          className="px-2 py-1.5 rounded-md border border-dashed border-oni-border hover:border-oni-oxygen hover:bg-oni-surface-hover text-left transition-colors"
                        >
                          <div className="text-xs font-mono font-semibold text-oni-text-strong">
                            {sz.w}×{sz.h}
                          </div>
                          <div className="text-[10px] text-oni-text-subtle">{sz.tag}画布</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {BLUEPRINT_PRESETS.length > 0 && (
                    <>
                      <div className="space-y-1.5 pt-1 border-t border-oni-border">
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-semibold text-oni-text-subtle">
                            内置示范蓝图 ({BLUEPRINT_PRESETS.length} 套 JSON)
                          </span>
                          <span className="text-[10px] text-oni-text-subtle font-mono">
                            即插即用
                          </span>
                        </div>
                        <input
                          type="text"
                          value={presetQuery}
                          onChange={(e) => setPresetQuery(e.target.value)}
                          placeholder="搜示范模块（如 炼钢 / 哈奇 / 反应堆）…"
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-oni-border bg-oni-bg text-oni-text placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                        />
                        <div className="flex flex-wrap gap-1">
                          {BLUEPRINT_PRESET_CATEGORIES.map((cat) => {
                            const count =
                              cat.id === 'all'
                                ? BLUEPRINT_PRESETS.length
                                : BLUEPRINT_PRESETS.filter((p) => p.category === cat.id).length;
                            const active = presetCategory === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setPresetCategory(cat.id)}
                                className={`px-2 py-0.5 rounded text-[11px] border transition-colors whitespace-nowrap ${
                                  active
                                    ? 'bg-oni-oxygen/15 border-oni-oxygen/60 text-oni-oxygen font-semibold'
                                    : 'bg-oni-bg/60 border-transparent text-oni-text-muted hover:text-oni-text-strong'
                                }`}
                              >
                                {cat.shortLabel} {count}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="max-h-72 overflow-y-auto space-y-1 pr-0.5">
                        {filteredPresets.length === 0 ? (
                          <div className="py-5 text-center text-xs text-oni-text-subtle">
                            没有匹配的示范蓝图
                          </div>
                        ) : (
                          filteredPresets.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleLoadPreset(p.id)}
                              className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-oni-surface-hover border border-transparent hover:border-oni-border/70 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-oni-text-strong truncate">
                                  {p.name}
                                </span>
                                <span className="text-[10px] font-mono tabular-nums text-oni-text-subtle shrink-0">
                                  {p.width}×{p.height}
                                </span>
                              </div>
                              <div className="text-[11px] text-oni-text-subtle truncate">
                                {p.subtitle}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}
          </div>

          <button
            type="button"
            onClick={handleDuplicateBlueprint}
            title="复制当前蓝图"
            className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen shrink-0"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>

          {blueprints.length > 1 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteBp((v) => !v);
                  setShowPresetMenu(false);
                  setShowSizePopover(false);
                }}
                title="删除当前蓝图（需二次确认）"
                className={`p-1.5 rounded-md border transition-colors shrink-0 ${
                  confirmDeleteBp
                    ? 'border-oni-heat bg-oni-heat/15 text-oni-heat'
                    : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-heat hover:border-oni-heat'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              {confirmDeleteBp && (
                <div className="absolute left-0 top-full mt-1 z-30 w-56 rounded-lg border border-oni-heat/60 bg-oni-surface shadow-xl p-2.5 space-y-2">
                  <div className="text-xs font-semibold text-oni-text-strong">
                    确认删除「{doc.name}」？
                  </div>
                  <div className="text-[11px] text-oni-text-subtle leading-snug">
                    删除后不可从撤销栈恢复，如需保留请先复制蓝图或导出分享码。
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBp(false)}
                      className="px-2 py-1 rounded border border-oni-border text-xs text-oni-text-muted hover:text-oni-text-strong"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteBp(false);
      setIsRenamingBp(false);
                        onDeleteBlueprint(doc.id);
                      }}
                      className="px-2.5 py-1 rounded bg-oni-heat text-white text-xs font-semibold hover:opacity-90"
                    >
                      确认删除
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Center: 8 Engineering Overlays + Conduit Bridges/Ports Toggle */}
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg border border-oni-border bg-oni-surface">
            <span className="hidden xl:inline text-[10px] font-medium text-oni-text-subtle px-1.5 select-none">
              视图
            </span>
            {OVERLAY_OPTIONS.map((ov) => {
              const active = overlay === ov.id;
              return (
                <button
                  key={ov.id}
                  type="button"
                  title={`${ov.label} (快捷键 ${ov.keyHint}，再按/再点返回总览)`}
                  onClick={() => toggleOverlay(ov.id)}
                  className={`px-2 py-1 rounded text-xs transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-oni-oxygen text-oni-on-accent font-semibold'
                      : 'text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover'
                  }`}
                >
                  {ov.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: CAD Tools, Undo/Redo, Strict Rules, Shortcuts, Export */}
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-0.5 p-0.5 rounded-md border border-oni-border bg-oni-surface">
            <button
              type="button"
              onClick={() => setTool('select')}
              title="选择与移动建筑（空白处拖拽框选 / 右键或中键拖拽平移 / Alt+拖拽克隆）(V)"
              className={`p-1.5 rounded ${
                tool === 'select'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('erase');
                setGhost(null);
              }}
              title="拆除 / 擦除 (X，单击拆单格，拖拽按当前视图框选批量拆除)"
              className={`p-1.5 rounded ${
                tool === 'erase'
                  ? 'bg-oni-heat/15 text-oni-heat'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('disconnect');
                setGhost(null);
              }}
              title="断开连接 / 原版剪刀 (C，点击接缝或拖拽框选切断管线连接)"
              className={`p-1.5 rounded ${
                tool === 'disconnect'
                  ? 'bg-oni-heat/15 text-oni-heat'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTool('eyedropper')}
              title="复制建筑 / 吸管取样 (B 直接复制光标下建筑，I 吸管)"
              className={`p-1.5 rounded ${
                tool === 'eyedropper'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Pipette className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('measure');
                setGhost(null);
              }}
              title="工程标尺测距（实时读数宽×高、面积与 64/96/120 房间基准）(M)"
              className={`p-1.5 rounded ${
                tool === 'measure'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('note_place');
                setGhost(null);
                if (userPrefs.showNotes === false) {
                  persistPrefs((p) => ({ ...p, showNotes: true }));
                }
              }}
              title="画布文字备注标签（点击任意坐标添加/编辑备注，选择模式下可拖拽移动）(T)"
              className={`p-1.5 rounded ${
                tool === 'note_place'
                  ? 'bg-amber-500/20 text-amber-500'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleOniOrient}
            title="旋转 / 翻转方向（缺氧原版 O 键，自动适配可旋转或可翻转建筑；也可按 R 旋转 / F 镜像）"
            className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen shrink-0"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFlip}
            title="水平翻转 / 多选原地镜像 (F)"
            className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen shrink-0"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-0.5 ml-0.5">
            <button
              type="button"
              onClick={() => dispatchHistory({ type: 'UNDO' })}
              disabled={history.past.length === 0}
              title="撤销 (Ctrl+Z)"
              className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => dispatchHistory({ type: 'REDO' })}
              disabled={history.future.length === 0}
              title="重做 (Ctrl+Shift+Z)"
              className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            {/* Collapsible Rules & Conduit Preferences Popover (defaults match ONI rules) */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowRulesPopover((v) => !v);
                  setShowPresetMenu(false);
                  setShowSizePopover(false);
                }}
                title="建造规则与管线选项（默认与缺氧原版规则一致）"
                className={`relative p-1.5 rounded-md border transition-colors ${
                  showRulesPopover
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                    : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {(autoStickConduits || !strictBuildRules) && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
              {showRulesPopover && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 mt-1.5 w-64 rounded-lg border border-oni-border bg-oni-surface shadow-xl p-2.5 space-y-2 z-30 text-xs"
                >
                  <div className="text-[11px] font-semibold text-oni-text-subtle">
                    建造规则与管线设置
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStrictBuildRules((v) => {
                        const next = !v;
                        showToast(
                          next
                            ? '已开启严格缺氧放置规则（拦截悬空/倒挂/实心冲突）'
                            : '已切换自由草图模式（仅提示，不拦截非致命支撑规则）',
                        );
                        return next;
                      });
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                      strictBuildRules
                        ? 'border-oni-bio/50 bg-oni-bio/10 text-oni-bio'
                        : 'border-amber-500/60 bg-amber-500/10 text-amber-500'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{strictBuildRules ? '严格缺氧规则' : '自由草图模式'}</span>
                    </span>
                    <span className="text-[10px] opacity-80">
                      {strictBuildRules ? '默认' : '已放宽'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoStickConduits((v) => !v)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                      autoStickConduits
                        ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                        : 'border-oni-border bg-oni-bg/60 text-oni-text-body hover:border-oni-oxygen/50'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <GitBranch className="w-3.5 h-3.5 shrink-0" />
                      <span>{autoStickConduits ? '管线自动粘连' : '原版定向连接'}</span>
                    </span>
                    <span className="text-[10px] opacity-80">
                      {autoStickConduits ? '已开启' : '默认'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowShortcutsModal(true)}
              title="快捷键与高效操作速查 (?)"
              className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowInspector(true);
              setInspectorTab('calc');
            }}
            title={
              linkedModule
                ? workbenchDiff?.isSynced
                  ? `已关联工作台模块「${linkedModule.name}」（实体已同步），点击查看核算与联动`
                  : `已关联工作台模块「${linkedModule.name}」（存在 ${workbenchDiff?.totalDiffItems || 0} 项数量差异），点击查看差异并同步`
                : '将当前蓝图关联或同步到模块工作台进行精准平衡核算'
            }
            className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              linkedModule
                ? workbenchDiff && !workbenchDiff.isSynced
                  ? 'border-oni-power/60 bg-oni-power/10 text-oni-power hover:bg-oni-power/15'
                  : 'border-oni-bio/50 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/15'
                : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
            {linkedModule ? (
              <>
                <span className="max-w-[96px] truncate">{linkedModule.name}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono tabular-nums text-[10px] font-bold ${
                    workbenchDiff && !workbenchDiff.isSynced
                      ? 'bg-oni-power/20 text-oni-power'
                      : 'bg-oni-bio/20 text-oni-bio'
                  }`}
                >
                  {workbenchDiff && !workbenchDiff.isSynced
                    ? `差异 ${workbenchDiff.totalDiffItems}`
                    : '已同步'}
                </span>
              </>
            ) : (
              <span>关联工作台</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出 / 分享</span>
          </button>
        </div>

        {/* Far-Right Pinned Inspector Panel Toggle */}
        <button
          type="button"
          onClick={() => {
            setShowInspector((v) => {
              const next = !v;
              if (next && diagnosticAlertCount > 0) {
                setInspectorTab('rooms_power');
              }
              return next;
            });
          }}
          title={showInspector ? '收起右侧属性/核算/诊断与BOM检验栏' : '展开右侧属性/核算/诊断与BOM检验栏'}
          className={`ml-auto shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
            showInspector
              ? 'border-oni-oxygen/60 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/15'
              : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen'
          }`}
        >
          {showInspector ? (
            <>
              <PanelRightClose className="w-3.5 h-3.5" />
              <span>收起检验栏</span>
            </>
          ) : (
            <>
              <PanelRightOpen className="w-3.5 h-3.5" />
              <span>展开检验栏</span>
              {diagnosticAlertCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-oni-heat/15 font-mono tabular-nums text-[10px] font-bold text-oni-heat">
                  {diagnosticAlertCount}
                </span>
              )}
            </>
          )}
        </button>
      </header>

      {/* Main 3-Column CAD Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Palette (sidebar mode only) */}
        {showPalette && userPrefs.paletteLayout !== 'vanilla' && (
          <BlueprintPalette
          layoutMode="sidebar"
          onChangeLayoutMode={(mode) =>
            persistPrefs((p) => ({ ...p, paletteLayout: mode }))
          }
          catalog={catalog}
          enabledDlcs={enabledDlcs}
          activeCategory={activeCategory}
          onChangeCategory={setActiveCategory}
          selectedDefId={tool === 'place' ? selectedDefId : null}
          onSelectBuilding={handleSelectBuildingFromPalette}
          selectedConduitVariant={tool === 'conduit' ? selectedConduitVariant : null}
          onSelectConduit={handleSelectConduitFromPalette}
          selectedLiquidMaterialId={selectedLiquidMaterialId}
          selectedLiquidMassKg={selectedLiquidMassKg}
          selectedLiquidFillLevel={selectedLiquidFillLevel}
          isLiquidToolActive={tool === 'liquid_paint'}
          onSelectLiquidBrush={handleSelectLiquidBrush}
          onTriggerLiquidStamp={handleTriggerLiquidStamp}
          selectedGasMaterialId={selectedGasMaterialId}
          selectedGasMassKg={selectedGasMassKg}
          isGasToolActive={tool === 'gas_paint'}
          onSelectGasBrush={handleSelectGasBrush}
          selectedPlantId={tool === 'plant_place' ? selectedPlantBrush?.plantId || null : null}
          plantWildMode={plantWildMode}
          onTogglePlantWildMode={setPlantWildMode}
          onSelectPlant={handleSelectPlantFromPalette}
          selectedCritterId={tool === 'critter_place' ? selectedCritterId : null}
          onSelectCritter={handleSelectCritterFromPalette}
          pendingChecklist={pendingChecklist}
          linkedModuleName={linkedModule?.name}
          workbenchDiffCount={workbenchDiff?.totalDiffItems ?? 0}
          onOpenCalcSync={() => {
            setShowInspector(true);
            setInspectorTab('calc');
          }}
          onJumpSelectChecklistDef={(defId) => {
            if (defId.startsWith('plant:')) {
              const plantId = defId.slice('plant:'.length);
              setActiveCategory('ranching_farm');
              handleSelectPlantFromPalette(plantId, HANGING_ONLY_PLANT_IDS.has(plantId));
              return;
            }
            if (defId.startsWith('critter:')) {
              const critterId = defId.slice('critter:'.length);
              setActiveCategory('ranching_farm');
              handleSelectCritterFromPalette(critterId);
              return;
            }
            const def = defMap[defId];
            if (def) {
              setActiveCategory(def.category);
              handleSelectBuildingFromPalette(def);
            }
          }}
          searchInputRef={searchInputRef}
          favorites={userPrefs.favorites}
          recents={userPrefs.recents}
          onToggleFavorite={handleToggleFavorite}
          onActivateShortcut={handleActivateShortcut}
          autoPlaceNeutronium={autoPlaceNeutronium}
          onToggleAutoPlaceNeutronium={setAutoPlaceNeutronium}
          showGeyserSpouts={userPrefs.showGeyserSpouts !== false}
          onToggleShowGeyserSpouts={(next) =>
            persistPrefs((p) => ({ ...p, showGeyserSpouts: next }))
          }
          />
        )}

        {/* Edge Collapse Handle (< / >) for Blueprint Left Palette (sidebar mode only) */}
        {userPrefs.paletteLayout !== 'vanilla' && (
        <div className="relative w-0 shrink-0 z-30">
          <button
            type="button"
            data-testid="bp-toggle-palette"
            onClick={() => setShowPalette((v) => !v)}
            title={showPalette ? '收起左侧组件栏' : '展开左侧组件栏'}
            aria-label={showPalette ? '收起左侧组件栏' : '展开左侧组件栏'}
            className={`absolute top-1/2 -translate-y-1/2 flex items-center justify-center w-3.5 h-16 border border-oni-border bg-oni-surface/95 text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/70 hover:bg-oni-surface shadow-sm transition-colors cursor-pointer ${
              showPalette
                ? 'left-0 -translate-x-1/2 rounded-full'
                : 'left-0 rounded-r-md border-l-0'
            }`}
          >
            {showPalette ? (
              <ChevronLeft className="w-3 h-3 shrink-0" />
            ) : (
              <ChevronRight className="w-3 h-3 shrink-0" />
            )}
          </button>
        </div>
        )}

        {/* Center High-FPS Canvas Viewport */}
        <div
          ref={containerRef}
          className="flex-1 relative min-w-0 h-full overflow-hidden select-none"
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              setIsDraggingFileOver(true);
            }
          }}
          onDragLeave={() => setIsDraggingFileOver(false)}
          onDrop={(e) => {
            setIsDraggingFileOver(false);
            const files = Array.from(e.dataTransfer.files).filter(
              (f) => f.name.endsWith('.blueprint') || f.name.endsWith('.json'),
            );
            if (files.length === 0) return;
            e.preventDefault();
            void (async () => {
              let importedCount = 0;
              let skippedModTotal = 0;
              for (const f of files) {
                try {
                  const text = await f.text();
                  const parsed = await parseBlueprintsV2Payload(text);
                  const res = importFromBlueprintsV2(parsed, defMap, {
                    preserveModBuildings: false,
                    fallbackName: f.name.replace(/\.(blueprint|json)$/i, ''),
                  });
                  onAddBlueprint(res.doc);
                  onSelectBlueprint(res.doc.id);
                  importedCount++;
                  skippedModTotal += res.report.skippedModBuildings.reduce((s, x) => s + x.count, 0);
                } catch (err) {
                  showToast(`导入 ${f.name} 失败：${err instanceof Error ? err.message : '格式错误'}`, 'warn');
                }
              }
              if (importedCount > 0) {
                showToast(
                  skippedModTotal > 0
                    ? `已拖入导入 ${importedCount} 份游戏蓝图（跳过 ${skippedModTotal} 个第三方 Mod 建筑）`
                    : `已拖入导入 ${importedCount} 份游戏蓝图`,
                );
              }
            })();
          }}
          onClick={() => {
            if (showPresetMenu) setShowPresetMenu(false);
            if (showSizePopover) setShowSizePopover(false);
            if (showRulesPopover) setShowRulesPopover(false);
            if (confirmDeleteBp) setConfirmDeleteBp(false);
          }}
        >
          {isDraggingFileOver && (
            <div className="absolute inset-3 z-40 rounded-xl border-2 border-dashed border-oni-oxygen bg-oni-bg/85 backdrop-blur-xs flex items-center justify-center pointer-events-none">
              <div className="text-center space-y-1">
                <div className="text-sm font-bold text-oni-oxygen">松开鼠标导入 .blueprint 游戏蓝图</div>
                <div className="text-xs text-oni-text-muted">默认仅导入原版与 DLC 建筑，自动跳过第三方 Mod 建筑</div>
              </div>
            </div>
          )}

          {/* Floating Paste & Snapshot Controls Toolbar */}
          {tool === 'paste' && activePasteRegion && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg border border-oni-oxygen/60 bg-oni-surface/95 backdrop-blur-sm shadow-lg text-[11px]"
            >
              <button
                type="button"
                onClick={() => {
                  const { region: rotated } = rotateBlueprintRegion90(activePasteRegion, defMap, true);
                  setActivePasteRegion(rotated);
                }}
                title="顺时针旋转 90° (R)"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-strong"
              >
                <RotateCw className="w-3 h-3" />
                <span>旋转</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePasteRegion(mirrorBlueprintRegionHorizontal(activePasteRegion, defMap))}
                title="水平镜像 (F)"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-strong"
              >
                <FlipHorizontal2 className="w-3 h-3" />
                <span>水平</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const { region: flipped } = mirrorBlueprintRegionVertical(activePasteRegion, defMap);
                  setActivePasteRegion(flipped);
                }}
                title="垂直翻转"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-strong"
              >
                <FlipVertical2 className="w-3 h-3" />
                <span>垂直</span>
              </button>
              <button
                type="button"
                onClick={() => setPasteForceReplace((v) => !v)}
                title="覆盖冲突位置的旧同层建筑/砖块（可撤销）"
                className={`px-1.5 py-0.5 rounded border ${
                  pasteForceReplace
                    ? 'border-amber-400 bg-amber-500/15 text-amber-300 font-semibold'
                    : 'border-oni-border text-oni-text-muted'
                }`}
              >
                强制覆盖
              </button>
              <button
                type="button"
                onClick={() => setPasteGridSnap((v) => !v)}
                title="连续放置时按选区宽×高对齐网格平铺"
                className={`px-1.5 py-0.5 rounded border ${
                  pasteGridSnap
                    ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                    : 'border-oni-border text-oni-text-muted'
                }`}
              >
                网格平铺
              </button>
              {snapshotHistory.length > 1 && (
                <select
                  aria-label="切换历史快照"
                  value=""
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    if (Number.isInteger(idx) && snapshotHistory[idx]) {
                      setActivePasteRegion(snapshotHistory[idx]);
                    }
                  }}
                  className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg text-[10px] text-oni-text-body max-w-[120px]"
                >
                  <option value="">快照 ({snapshotHistory.length})</option>
                  {snapshotHistory.map((snap, idx) => (
                    <option key={`${snap.label}-${idx}`} value={idx}>
                      #{idx + 1} {snap.label || `${snap.width}×${snap.height}`}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => {
                  setActivePasteRegion(null);
                  setTool('select');
                }}
                title="取消粘贴 (Esc)"
                className="p-0.5 rounded text-oni-text-subtle hover:text-oni-heat"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleCanvasDoubleClick}
            onLostPointerCapture={() => {
              if (dragRef.current?.kind === 'pan') setIsPanning(false);
              dragRef.current = null;
              setGhost(null);
            }}
            onPointerLeave={() => {
              setHoveredCell(null);
              setHoveredUid(null);
              if (tool === 'disconnect' && !dragRef.current) setGhost(null);
            }}
            onContextMenu={(e) => e.preventDefault()}
            className={`block w-full h-full touch-none ${
              isPanning
                ? 'cursor-grabbing'
                : spacePressed || tool === 'pan'
                  ? 'cursor-grab'
                  : tool === 'erase' ||
                      tool === 'disconnect' ||
                      tool === 'measure' ||
                      tool === 'note_place' ||
                      tool === 'paste'
                    ? 'cursor-crosshair'
                    : tool === 'select'
                      ? hoveredUid
                        ? 'cursor-move'
                        : 'cursor-default'
                      : 'cursor-crosshair'
            }`}
          />

          {/* Floating Copy Settings Control Bar (ONI CopyBuildingSettings) */}
          {tool === 'copy_settings' && (() => {
            const src = copySettingsSourceUid
              ? doc.buildings.find((b) => b.uid === copySettingsSourceUid)
              : null;
            const srcDef = src ? defMap[src.defId] : null;
            if (!src || !srcDef) return null;
            const meta = getCopyableSettingsMeta(src, srcDef);
            const scopeItems: Array<{ key: keyof BlueprintCopySettingsScope; visible: boolean }> = [
              { key: 'materials', visible: meta.hasMaterials },
              { key: 'recipes', visible: meta.hasRecipes },
              { key: 'automation', visible: meta.hasAutomation },
              { key: 'storage', visible: meta.hasStorage },
              { key: 'plant', visible: meta.hasPlant },
              { key: 'door', visible: meta.hasDoor },
            ];
            return (
              <div
                data-testid="bp-copy-settings-bar"
                onClick={(e) => e.stopPropagation()}
                className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-oni-oxygen/60 bg-oni-surface/95 shadow-xl backdrop-blur-sm text-xs max-w-[calc(100%-24px)]"
              >
                <span className="inline-flex items-center gap-1 font-semibold text-oni-oxygen whitespace-nowrap">
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>复制「{srcDef.name}」设置</span>
                </span>
                <span className="w-px h-4 bg-oni-border" />
                {scopeItems
                  .filter((i) => i.visible)
                  .map((i) => {
                    const checked = copySettingsScope[i.key];
                    return (
                      <label
                        key={i.key}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border cursor-pointer whitespace-nowrap transition-colors ${
                          checked
                            ? 'border-oni-oxygen/60 bg-oni-oxygen/15 text-oni-oxygen font-medium'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setCopySettingsScope((prev) => ({
                              ...prev,
                              [i.key]: e.target.checked,
                            }))
                          }
                          className="rounded border-oni-border"
                        />
                        <span>{COPY_SCOPE_LABEL[i.key]}</span>
                      </label>
                    );
                  })}
                <span className="text-[11px] text-oni-text-subtle hidden md:inline whitespace-nowrap">
                  点击或框选目标应用
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    setCopySettingsSourceUid(null);
                  }}
                  className="px-2 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[11px] text-oni-text-strong whitespace-nowrap"
                >
                  完成 (Esc)
                </button>
              </div>
            );
          })()}

          {/* Vanilla ONI Bottom Build Menu (categories at bottom, 3×3 grid top-left, details top-right) */}
          {userPrefs.paletteLayout === 'vanilla' && (
            <BlueprintPalette
              layoutMode="vanilla"
              onChangeLayoutMode={(mode) =>
                persistPrefs((p) => ({ ...p, paletteLayout: mode }))
              }
              vanillaPanelSize={{
                width: userPrefs.vanillaPanelWidth ?? 376,
                gridHeight: userPrefs.vanillaGridHeight ?? 296,
                checklistHeight: userPrefs.vanillaChecklistHeight ?? 144,
                recentsHeight: userPrefs.vanillaRecentsHeight ?? 168,
              }}
              onChangeVanillaPanelSize={(next) =>
                persistPrefs((p) => ({
                  ...p,
                  vanillaPanelWidth: next.width,
                  vanillaGridHeight: next.gridHeight,
                  vanillaChecklistHeight: next.checklistHeight,
                  vanillaRecentsHeight: next.recentsHeight,
                }))
              }
              catalog={catalog}
              enabledDlcs={enabledDlcs}
              activeCategory={activeCategory}
              onChangeCategory={setActiveCategory}
              selectedDefId={tool === 'place' ? selectedDefId : null}
              onSelectBuilding={handleSelectBuildingFromPalette}
              selectedConduitVariant={tool === 'conduit' ? selectedConduitVariant : null}
              onSelectConduit={handleSelectConduitFromPalette}
              selectedLiquidMaterialId={selectedLiquidMaterialId}
              selectedLiquidMassKg={selectedLiquidMassKg}
              selectedLiquidFillLevel={selectedLiquidFillLevel}
              isLiquidToolActive={tool === 'liquid_paint'}
              onSelectLiquidBrush={handleSelectLiquidBrush}
              onTriggerLiquidStamp={handleTriggerLiquidStamp}
              selectedGasMaterialId={selectedGasMaterialId}
              selectedGasMassKg={selectedGasMassKg}
              isGasToolActive={tool === 'gas_paint'}
              onSelectGasBrush={handleSelectGasBrush}
              selectedPlantId={tool === 'plant_place' ? selectedPlantBrush?.plantId || null : null}
              plantWildMode={plantWildMode}
              onTogglePlantWildMode={setPlantWildMode}
              onSelectPlant={handleSelectPlantFromPalette}
              selectedCritterId={tool === 'critter_place' ? selectedCritterId : null}
              onSelectCritter={handleSelectCritterFromPalette}
              pendingChecklist={pendingChecklist}
              linkedModuleName={linkedModule?.name}
              workbenchDiffCount={workbenchDiff?.totalDiffItems ?? 0}
              onOpenCalcSync={() => {
                setShowInspector(true);
                setInspectorTab('calc');
              }}
              onJumpSelectChecklistDef={(defId) => {
                if (defId.startsWith('plant:')) {
                  const plantId = defId.slice('plant:'.length);
                  setActiveCategory('ranching_farm');
                  handleSelectPlantFromPalette(plantId, HANGING_ONLY_PLANT_IDS.has(plantId));
                  return;
                }
                if (defId.startsWith('critter:')) {
                  const critterId = defId.slice('critter:'.length);
                  setActiveCategory('ranching_farm');
                  handleSelectCritterFromPalette(critterId);
                  return;
                }
                const def = defMap[defId];
                if (def) {
                  setActiveCategory(def.category);
                  handleSelectBuildingFromPalette(def);
                }
              }}
              searchInputRef={searchInputRef}
              favorites={userPrefs.favorites}
              recents={userPrefs.recents}
              onToggleFavorite={handleToggleFavorite}
              onActivateShortcut={handleActivateShortcut}
              autoPlaceNeutronium={autoPlaceNeutronium}
              onToggleAutoPlaceNeutronium={setAutoPlaceNeutronium}
              showGeyserSpouts={userPrefs.showGeyserSpouts !== false}
              onToggleShowGeyserSpouts={(next) =>
                persistPrefs((p) => ({ ...p, showGeyserSpouts: next }))
              }
              vanillaDetailNode={
                tool === 'place' && selectedDef ? (
                  <BlueprintBuildInfoCard
                    inline
                    def={selectedDef}
                    enabledDlcs={enabledDlcs}
                    selectedMaterialIds={selectedBuildingMaterialIds}
                    onChangeSlotMaterial={(slotIdx, nextMatId) => {
                      const slots = resolveBuildingConstruction(selectedDef).constructionSlots;
                      const base = resolveBuildingMaterialIds(
                        {
                          materialId: selectedBuildingMaterialId ?? selectedDef.defaultMaterialId,
                          materialIds: selectedBuildingMaterialIds,
                        },
                        slots,
                      );
                      base[slotIdx] = nextMatId;
                      setSelectedBuildingMaterialIds(base);
                      if (slotIdx === 0) setSelectedBuildingMaterialId(nextMatId);
                    }}
                    onDismiss={() => {
                      setTool('select');
                      setGhost(null);
                    }}
                  />
                ) : null
              }
            />
          )}

          {/* Floating Pre-placement Build Info & Multi-Material Selector Card (sidebar mode only) */}
          {userPrefs.paletteLayout !== 'vanilla' && tool === 'place' && selectedDef && (
            <BlueprintBuildInfoCard
              def={selectedDef}
              enabledDlcs={enabledDlcs}
              selectedMaterialIds={selectedBuildingMaterialIds}
              onChangeSlotMaterial={(slotIdx, nextMatId) => {
                const slots = resolveBuildingConstruction(selectedDef).constructionSlots;
                const base = resolveBuildingMaterialIds(
                  {
                    materialId: selectedBuildingMaterialId ?? selectedDef.defaultMaterialId,
                    materialIds: selectedBuildingMaterialIds,
                  },
                  slots,
                );
                base[slotIdx] = nextMatId;
                setSelectedBuildingMaterialIds(base);
                if (slotIdx === 0) setSelectedBuildingMaterialId(nextMatId);
              }}
              onDismiss={() => {
                setTool('select');
                setGhost(null);
              }}
            />
          )}

          {/* Floating Selection Action Bar */}
          {selectionSummaryLabel && !toast && tool === 'select' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 px-2 py-1 rounded-lg border border-oni-border bg-oni-surface/95 shadow-lg backdrop-blur-sm text-xs"
            >
              <span className="px-1.5 font-semibold text-oni-text-strong whitespace-nowrap">
                {selectionSummaryLabel}
              </span>
              <span className="w-px h-4 bg-oni-border" />
              {singleSelectedBuilding && defMap[singleSelectedBuilding.defId]?.rotatable && (
                <button
                  type="button"
                  onClick={handleRotate}
                  title="旋转 90° (R)"
                  className="p-1 rounded hover:bg-oni-surface-hover text-oni-text-muted hover:text-oni-oxygen"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              )}
              {(selectedBuildingsList.length > 1 ||
                (singleSelectedBuilding && defMap[singleSelectedBuilding.defId]?.flippable) ||
                selectedCellEntity?.kind === 'critter') && (
                <button
                  type="button"
                  onClick={handleFlip}
                  title={selectedBuildingsList.length > 1 ? '整组原地水平镜像 (F)' : '水平翻转 (F)'}
                  className="p-1 rounded hover:bg-oni-surface-hover text-oni-text-muted hover:text-oni-oxygen"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
              )}
              {singleSelectedBuilding && !singleSelectedBuilding.modPrefabId && (
                <button
                  type="button"
                  data-testid="bp-float-copy-settings"
                  onClick={() => handleStartCopySettings(singleSelectedBuilding.uid)}
                  title="复制设置（含建造材料、配方队列与参数）并点击/框选其他建筑应用"
                  className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-oni-surface-hover text-oni-text-body hover:text-oni-oxygen whitespace-nowrap"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>复制设置</span>
                </button>
              )}
              {selectedBuildingsList.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedBuildingsList.length === 1) {
                        handleReuseSingleBuilding(selectedBuildingsList[0]);
                        return;
                      }
                      const region = handleCopySelectionAsRegion(includeConduitsInCopy);
                      if (region) {
                        setTool('paste');
                        setActivePasteRegion(region);
                      }
                    }}
                    title={
                      selectedBuildingsList.length === 1
                        ? '复用该建筑/砖块（含材质与朝向），进入连续画笔 (Ctrl+D)'
                        : '复用选中区域并进入光标跟随粘贴（按住 Shift 可连续放置）(Ctrl+D)'
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-oni-surface-hover text-oni-text-body hover:text-oni-oxygen whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>复用</span>
                  </button>
                  <label
                    title="复制/复用时是否一并包含选区内的 5 层管线、背景墙与液气"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] text-oni-text-muted cursor-pointer whitespace-nowrap"
                  >
                    <input
                      type="checkbox"
                      checked={includeConduitsInCopy}
                      onChange={(e) => setIncludeConduitsInCopy(e.target.checked)}
                      className="rounded border-oni-border"
                    />
                    <span>含管线</span>
                  </label>
                </>
              )}
              {selectedBuildingsList.length === 0 &&
                selectedCellEntity &&
                (selectedCellEntity.kind === 'conduit' ||
                  selectedCellEntity.kind === 'plant' ||
                  selectedCellEntity.kind === 'critter' ||
                  selectedCellEntity.kind === 'liquid' ||
                  selectedCellEntity.kind === 'gas') && (
                  <button
                    type="button"
                    onClick={handleReuseSelectedCellEntity}
                    title="复用选中对象并切换画笔连续放置 (Ctrl+D)"
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-oni-surface-hover text-oni-text-body hover:text-oni-oxygen whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>复用</span>
                  </button>
                )}
              {selectedCellEntity?.kind === 'note' && (
                <button
                  type="button"
                  onClick={() => {
                    const nt = (doc.notes || []).find((n) => n.uid === selectedCellEntity.uid);
                    if (nt) {
                      setEditingNote({
                        uid: nt.uid,
                        x: nt.x,
                        y: nt.y,
                        text: nt.text,
                        color: nt.color || lastNoteColor,
                      });
                    }
                  }}
                  title="编辑备注文字与颜色"
                  className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-oni-surface-hover text-oni-text-body hover:text-oni-oxygen whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>编辑</span>
                </button>
              )}
              {(() => {
                const isConfigurable =
                  singleSelectedBuilding && Boolean(getAutomationControlSpec(singleSelectedBuilding.defId));
                const liveTag =
                  isConfigurable && singleSelectedBuilding && defMap[singleSelectedBuilding.defId]
                    ? extractAutomationSetpointTag(
                        defMap[singleSelectedBuilding.defId],
                        singleSelectedBuilding.note,
                      )
                    : null;
                return (
                  <button
                    type="button"
                    data-testid="bp-float-open-props"
                    onClick={() => {
                      setShowInspector(true);
                      setInspectorTab('props');
                    }}
                    title={isConfigurable ? '在右侧设置传感器/节流器自动化参数' : '在右侧打开属性编辑栏'}
                    className={`inline-flex items-center gap-1 px-1.5 py-1 rounded whitespace-nowrap transition-colors ${
                      isConfigurable
                        ? 'bg-oni-oxygen/15 text-oni-oxygen hover:bg-oni-oxygen/25 font-medium'
                        : 'hover:bg-oni-surface-hover text-oni-text-body hover:text-oni-oxygen'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{isConfigurable ? (liveTag ? `设参数 (${liveTag})` : '设参数') : '属性'}</span>
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={handleDeleteSelection}
                title="删除选中项 (Del)"
                className="p-1 rounded hover:bg-oni-heat/15 text-oni-text-muted hover:text-oni-heat"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Inline Floating Text Note Editor Popover */}
          {editingNote && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                left: Math.max(
                  12,
                  Math.min(
                    viewport.width - 276,
                    Math.round(camera.offsetX + (editingNote.x + 0.5) * camera.tileSize - 132),
                  ),
                ),
                top: Math.max(
                  12,
                  Math.min(
                    viewport.height - 168,
                    Math.round(camera.offsetY + (editingNote.y + 0.5) * camera.tileSize + 14),
                  ),
                ),
              }}
              className="absolute z-30 w-[264px] rounded-xl border border-oni-border bg-oni-surface/98 shadow-2xl backdrop-blur-sm p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-oni-text-strong flex items-center gap-1">
                  <StickyNote className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {editingNote.uid ? '编辑备注' : '添加备注'} ({editingNote.x}, {editingNote.y})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  className="p-0.5 rounded text-oni-text-muted hover:text-oni-text-strong"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                autoFocus
                rows={2}
                maxLength={120}
                value={editingNote.text}
                onChange={(e) =>
                  setEditingNote((prev) => (prev ? { ...prev, text: e.target.value } : null))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditingNote(null);
                  } else if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSaveEditingNote();
                  }
                }}
                placeholder="输入备注文字（Enter 确认，Shift+Enter 换行）"
                className="w-full px-2 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(Object.keys(BLUEPRINT_NOTE_COLOR_STYLES) as BlueprintNoteColor[]).map((ck) => {
                    const st = BLUEPRINT_NOTE_COLOR_STYLES[ck];
                    const active = editingNote.color === ck;
                    return (
                      <button
                        key={ck}
                        type="button"
                        onClick={() =>
                          setEditingNote((prev) => (prev ? { ...prev, color: ck } : null))
                        }
                        title={st.label}
                        className={`w-5 h-5 rounded-full flex items-center justify-center border transition-transform ${
                          active
                            ? 'border-white scale-110 ring-2 ring-oni-oxygen/60'
                            : 'border-black/20 opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: st.accent }}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center gap-1">
                  {editingNote.uid && (
                    <button
                      type="button"
                      onClick={() => {
                        commitDoc({
                          ...doc,
                          notes: (doc.notes || []).filter((n) => n.uid !== editingNote.uid),
                        });
                        setSelectedCellEntity(null);
                        setEditingNote(null);
                        showToast('已删除备注标签');
                      }}
                      title="删除此备注"
                      className="p-1.5 rounded-md border border-oni-border text-oni-text-muted hover:text-oni-heat hover:border-oni-heat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveEditingNote}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>保存</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Top-center quiet advisory toast */}
          {toast && (
            <div
              className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs shadow-lg backdrop-blur-sm ${
                toast.kind === 'warn'
                  ? 'bg-oni-surface/95 border-oni-heat/60 text-oni-heat'
                  : 'bg-oni-surface/95 border-oni-oxygen/50 text-oni-text-strong'
              }`}
            >
              {toast.kind === 'warn' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
              <span>{toast.text}</span>
            </div>
          )}

          {/* Direct On-Canvas 4-Edge Drag/Click Expand Handles (click +4 / drag to resize freely) */}
          {!isPanning && !draggingEdge && viewport.width > 0 && viewport.height > 0 && (() => {
            const bLeft = camera.offsetX;
            const bTop = camera.offsetY;
            const bRight = camera.offsetX + doc.width * camera.tileSize;
            const bBottom = camera.offsetY + doc.height * camera.tileSize;
            const midX = Math.max(72, Math.min(viewport.width - 72, (bLeft + bRight) / 2));
            const midY = Math.max(72, Math.min(viewport.height - 72, (bTop + bBottom) / 2));
            const handles: Array<{
              side: 'top' | 'bottom' | 'left' | 'right';
              visible: boolean;
              style: React.CSSProperties;
              cursor: string;
              label: string;
            }> = [
              {
                side: 'top',
                visible: bTop > 34 && bTop < viewport.height - 20 && bRight > 40 && bLeft < viewport.width - 40,
                style: { left: midX, top: bTop - 24, transform: 'translate(-50%, -50%)' },
                cursor: 'cursor-ns-resize',
                label: '向上扩缩画布：单击 +4 行 / 拖拽自由调整（向内收紧自动避开已有建筑）',
              },
              {
                side: 'bottom',
                visible: bBottom > 20 && bBottom < viewport.height - 46 && bRight > 40 && bLeft < viewport.width - 40,
                style: { left: midX, top: bBottom + 14, transform: 'translate(-50%, -50%)' },
                cursor: 'cursor-ns-resize',
                label: '向下扩缩画布：单击 +4 行 / 拖拽自由调整（向内收紧自动避开已有建筑）',
              },
              {
                side: 'left',
                visible: bLeft > 36 && bLeft < viewport.width - 20 && bBottom > 40 && bTop < viewport.height - 40,
                style: { left: bLeft - 24, top: midY, transform: 'translate(-50%, -50%)' },
                cursor: 'cursor-ew-resize',
                label: '向左扩缩画布：单击 +4 列 / 拖拽自由调整（向内收紧自动避开已有建筑）',
              },
              {
                side: 'right',
                visible: bRight > 20 && bRight < viewport.width - 28 && bBottom > 40 && bTop < viewport.height - 40,
                style: { left: bRight + 14, top: midY, transform: 'translate(-50%, -50%)' },
                cursor: 'cursor-ew-resize',
                label: '向右扩缩画布：单击 +4 列 / 拖拽自由调整（向内收紧自动避开已有建筑）',
              },
            ];
            return handles.map((h) =>
              h.visible ? (
                <button
                  key={h.side}
                  type="button"
                  title={h.label}
                  aria-label={h.label}
                  onPointerDown={(e) => startEdgeResize(h.side, e)}
                  style={h.style}
                  className={`absolute z-10 ${h.cursor} inline-flex items-center justify-center rounded-full border border-oni-border/90 bg-oni-surface/85 hover:bg-oni-oxygen hover:text-oni-on-accent hover:border-oni-oxygen text-oni-text-muted shadow-sm backdrop-blur-sm opacity-60 hover:opacity-100 transition-all ${
                    h.side === 'top' || h.side === 'bottom' ? 'h-5 px-2.5' : 'w-5 py-2.5'
                  }`}
                >
                  <Plus className="w-3 h-3 shrink-0" />
                </button>
              ) : null,
            );
          })()}

          {/* Top-Left Contextual Canvas HUD (keeps top toolbar height constant without wrapping/jumping canvas) */}
          {(isConduitOverlay(overlay) ||
            (tool === 'place' &&
              selectedDef &&
              (selectedDef.objectLayer === 'backwall' ||
                (selectedDef.width === 1 &&
                  selectedDef.height === 1 &&
                  (selectedDef.objectLayer === 'tile' ||
                    selectedDef.id === 'ladder' ||
                    selectedDef.id === 'fire_pole'))))) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5"
            >
              {tool === 'place' &&
                selectedDef &&
                (selectedDef.objectLayer === 'backwall' ||
                  (selectedDef.width === 1 &&
                    selectedDef.height === 1 &&
                    (selectedDef.objectLayer === 'tile' ||
                      selectedDef.id === 'ladder' ||
                      selectedDef.id === 'fire_pole'))) && (
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-md border border-oni-border/90 bg-oni-surface/95 backdrop-blur-sm shadow-sm"
                    title="砖块/梯子/背景墙绘制模式"
                  >
                    <span className="text-[10px] text-oni-text-subtle px-1.5 select-none">绘制</span>
                    {(
                      [
                        { id: 'line', label: '单格', tip: '拖拽连画单格（按住 Shift 临时矩形）' },
                        { id: 'rect', label: '实心', tip: '拖拽实心矩形填砖' },
                        { id: 'hollow', label: '空心框', tip: '拖拽画空心围墙并实时显示内空尺寸' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTileDrawMode(m.id)}
                        title={m.tip}
                        className={`px-2 py-1 rounded text-[11px] transition-colors whitespace-nowrap ${
                          tileDrawMode === m.id
                            ? 'bg-oni-oxygen text-oni-on-accent font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}
              {overlay === 'power' && (() => {
                const loadW = Math.round(blueprintPowerTotals.allLoadW);
                const genW = Math.round(blueprintPowerTotals.allGenW);
                const netW = genW - loadW;
                const wiredLoadW = Math.round(powerAnalysis.totalPeakLoadW);
                const wiredGenW = Math.round(powerAnalysis.totalGenerationW);
                const hasUnwired = wiredLoadW !== loadW || wiredGenW !== genW;
                return (
                  <div
                    data-testid="bp-power-summary-hud"
                    title={
                      hasUnwired
                        ? `全图上限：耗电 ${loadW.toLocaleString('en-US')} W / 发电 ${genW.toLocaleString('en-US')} W（已接线回路：耗电 ${wiredLoadW.toLocaleString('en-US')} W / 发电 ${wiredGenW.toLocaleString('en-US')} W）`
                        : `最大耗电 ${loadW.toLocaleString('en-US')} W / 最大发电 ${genW.toLocaleString('en-US')} W`
                    }
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-oni-border/90 bg-oni-surface/95 backdrop-blur-sm shadow-sm text-xs font-mono tabular-nums whitespace-nowrap"
                  >
                    <span className="inline-flex items-center gap-1 text-oni-text-muted font-sans">
                      <Zap className="w-3.5 h-3.5 text-oni-power" />
                      <span>最大耗电</span>
                      <span
                        className={`font-mono font-bold ${
                          powerAnalysis.overloadedCircuitCount > 0
                            ? 'text-oni-heat'
                            : 'text-oni-power'
                        }`}
                      >
                        {loadW.toLocaleString('en-US')} W
                      </span>
                    </span>
                    <span className="w-px h-3.5 bg-oni-border" />
                    <span className="inline-flex items-center gap-1 text-oni-text-muted font-sans">
                      <span>最大发电</span>
                      <span className="font-mono font-bold text-emerald-500">
                        {genW.toLocaleString('en-US')} W
                      </span>
                    </span>
                    {(loadW > 0 || genW > 0) && (
                      <>
                        <span className="w-px h-3.5 bg-oni-border hidden sm:inline-block" />
                        <span
                          className={`hidden sm:inline font-bold ${
                            netW >= 0 ? 'text-emerald-500' : 'text-oni-heat'
                          }`}
                        >
                          净 {netW >= 0 ? '+' : ''}
                          {netW.toLocaleString('en-US')} W
                        </span>
                      </>
                    )}
                    {powerAnalysis.overloadedCircuitCount > 0 && (
                      <span className="px-1.5 py-0 rounded bg-oni-heat/15 border border-oni-heat/40 text-oni-heat font-sans text-[10px] font-semibold">
                        过载 {powerAnalysis.overloadedCircuitCount}
                      </span>
                    )}
                  </div>
                );
              })()}
              {isConduitOverlay(overlay) && (
                <button
                  type="button"
                  onClick={() =>
                    persistPrefs((p) => ({
                      ...p,
                      showOverlayBridgesAndPorts: !(p.showOverlayBridgesAndPorts !== false),
                    }))
                  }
                  title={
                    userPrefs.showOverlayBridgesAndPorts !== false
                      ? '点击隐藏管桥与端口图标，便于查看完整管道路线'
                      : '当前已隐藏管桥与端口图标，点击恢复显示'
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs backdrop-blur-sm shadow-sm transition-colors whitespace-nowrap ${
                    userPrefs.showOverlayBridgesAndPorts !== false
                      ? 'border-oni-border/90 bg-oni-surface/95 text-oni-text-body hover:text-oni-text-strong hover:border-oni-oxygen/60'
                      : 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                  }`}
                >
                  {userPrefs.showOverlayBridgesAndPorts !== false ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>显示桥/口</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>仅看管路</span>
                    </>
                  )}
                </button>
              )}
              {isFlowOverlay && (
                <button
                  type="button"
                  data-testid="bp-toggle-pipe-flow"
                  onClick={() =>
                    persistPrefs((p) => ({
                      ...p,
                      showPipeFlow: !(p.showPipeFlow !== false),
                    }))
                  }
                  title={
                    showPipeFlow
                      ? '已开启管道流向与闭环循环示意图（绿出→白入动画箭头、青色闭环高亮、红色冲突预警），点击关闭'
                      : '点击开启管道流向与闭环循环示意图'
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs backdrop-blur-sm shadow-sm transition-colors whitespace-nowrap ${
                    showPipeFlow
                      ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                      : 'border-oni-border/90 bg-oni-surface/95 text-oni-text-body hover:text-oni-text-strong hover:border-oni-oxygen/60'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${showPipeFlow && pipeFlowAnalysis && pipeFlowAnalysis.loopCount > 0 ? 'animate-spin [animation-duration:6s]' : ''}`} />
                  <span>循环示意</span>
                  {showPipeFlow && pipeFlowAnalysis && pipeFlowAnalysis.loopCount > 0 && (
                    <span className="px-1 py-0.2 rounded bg-oni-oxygen/20 text-oni-oxygen text-[10px] font-mono">
                      {pipeFlowAnalysis.loopCount}回路
                    </span>
                  )}
                  {showPipeFlow && pipeFlowAnalysis && pipeFlowAnalysis.conflictEdgeCount > 0 && (
                    <span className="px-1 py-0.2 rounded bg-oni-heat/20 text-oni-heat text-[10px] font-mono">
                      冲突{pipeFlowAnalysis.conflictEdgeCount}
                    </span>
                  )}
                </button>
              )}
              {isFlowOverlay && showPipeFlow && pipeFlowAnalysis && (
                <div
                  data-testid="bp-pipe-flow-legend"
                  className="inline-flex items-center gap-2 px-2 py-1 rounded-md border border-oni-border/80 bg-oni-surface/90 backdrop-blur-sm text-[10px] text-oni-text-muted shadow-sm whitespace-nowrap"
                >
                  {pipeFlowAnalysis.activeEdgeCount > 0 ||
                  pipeFlowAnalysis.loopCount > 0 ||
                  pipeFlowAnalysis.conflictEdgeCount > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        流向 {pipeFlowAnalysis.activeEdgeCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                        回路 {pipeFlowAnalysis.loopCount}
                      </span>
                      {pipeFlowAnalysis.conflictEdgeCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-oni-heat font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                          冲突 {pipeFlowAnalysis.conflictEdgeCount}
                        </span>
                      )}
                    </>
                  ) : (
                    <span>暂无连通流向（需连通 绿口→白口）</span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Floating Conduit Port & Power Circuit Hover Tooltip */}
          {hoveredCell &&
            (hoveredPortEntries.length > 0 || Boolean(hoveredPowerCircuit)) &&
            !dragRef.current &&
            !editingNote && (
              <div
                data-testid="bp-port-tooltip"
                style={{
                  left: Math.max(
                    12,
                    Math.min(
                      viewport.width - 268,
                      Math.round(camera.offsetX + (hoveredCell.x + 1) * camera.tileSize + 10),
                    ),
                  ),
                  top: Math.max(
                    12,
                    Math.min(
                      viewport.height -
                        (44 + hoveredPortEntries.length * 48 + (hoveredPowerCircuit ? 60 : 0)),
                      Math.round(camera.offsetY + hoveredCell.y * camera.tileSize - 6),
                    ),
                  ),
                }}
                className="absolute z-30 pointer-events-none w-[256px] rounded-lg border border-oni-border/90 bg-oni-surface/95 shadow-xl backdrop-blur-md px-2.5 py-2 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px] text-oni-text-muted font-mono border-b border-oni-border/60 pb-1">
                  <span>{hoveredPortEntries.length > 0 ? '端口说明' : '电路信息'}</span>
                  <span>
                    ({hoveredCell.x}, {hoveredCell.y})
                  </span>
                </div>
                {hoveredPortEntries.map((entry, idx) => {
                  const meta = PORT_KIND_META[entry.kind];
                  const isPowerPort =
                    entry.kind === 'power_in' ||
                    entry.kind === 'power_out' ||
                    entry.kind === 'power_joint';
                  const powerHint = isPowerPort
                    ? entry.transformerCapW
                      ? `额定 ${entry.transformerCapW.toLocaleString('en-US')} W`
                      : entry.powerW && entry.powerW > 0
                        ? `消耗 ${Math.round(entry.powerW).toLocaleString('en-US')} W`
                        : entry.powerW && entry.powerW < 0
                          ? `发电 ${Math.round(Math.abs(entry.powerW)).toLocaleString('en-US')} W`
                          : null
                    : null;
                  return (
                    <div key={`${entry.uid}-${entry.kind}-${idx}`} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-semibold text-oni-text-strong truncate">
                          {entry.buildingName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${meta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.badge}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-oni-text-body leading-snug">
                        <span className="truncate">{entry.label}</span>
                        {powerHint && (
                          <span
                            className={`font-mono tabular-nums font-bold shrink-0 ${
                              entry.powerW && entry.powerW < 0
                                ? 'text-emerald-500'
                                : entry.transformerCapW
                                  ? 'text-oni-oxygen'
                                  : 'text-oni-power'
                            }`}
                          >
                            {powerHint}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {hoveredPowerCircuit && (
                  <div
                    className={`rounded-md border px-2 py-1.5 space-y-1 text-[11px] ${
                      hoveredPowerCircuit.isOverloaded
                        ? 'border-oni-heat/50 bg-oni-heat/10'
                        : 'border-oni-border/70 bg-oni-bg/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="font-sans font-semibold text-oni-text-strong">
                        回路 #{hoveredPowerCircuit.index} · {WIRE_TIER_SPECS[hoveredPowerCircuit.minTier].shortName}
                      </span>
                      <span className="text-oni-text-subtle">
                        上限 {hoveredPowerCircuit.minWireCapW.toLocaleString('en-US')} W
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                      <span
                        className={`font-bold ${
                          hoveredPowerCircuit.isOverloaded ? 'text-oni-heat' : 'text-oni-power'
                        }`}
                      >
                        消耗 {Math.round(hoveredPowerCircuit.peakLoadW).toLocaleString('en-US')} W
                      </span>
                      <span className="font-bold text-emerald-500">
                        产出 {Math.round(hoveredPowerCircuit.generationW).toLocaleString('en-US')} W
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* Bottom-left minimal monospace CAD HUD */}
          <div className="absolute bottom-2.5 left-2.5 pointer-events-none flex items-center gap-x-2.5 px-2.5 py-1 rounded-md border border-oni-border/80 bg-oni-surface/90 backdrop-blur-sm text-[11px] font-mono tabular-nums text-oni-text-muted max-w-[calc(100%-340px)] overflow-hidden whitespace-nowrap">
            <span>
              {hoveredCell &&
              hoveredCell.x >= 0 &&
              hoveredCell.y >= 0 &&
              hoveredCell.x < doc.width &&
              hoveredCell.y < doc.height
                ? `(${hoveredCell.x}, ${hoveredCell.y})`
                : `${doc.width}×${doc.height}`}
            </span>
            <span>{Math.round((camera.tileSize / 28) * 100)}%</span>
            <span className="text-oni-text-strong">
              {OVERLAY_OPTIONS.find((o) => o.id === overlay)?.label}
            </span>
            {hoveredBuildingDef && (
              <span className="text-oni-oxygen">
                {hoveredBuildingDef.name} ({hoveredBuildingDef.width}×{hoveredBuildingDef.height})
              </span>
            )}
            {hoveredRoom && (
              <span className={hoveredRoom.isOversized ? 'text-oni-heat' : 'text-oni-bio'}>
                {hoveredRoom.roomTypeName} · {hoveredRoom.tileCount} 格
              </span>
            )}
            {hoveredFluidReadout && (
              <span className="text-oni-oxygen font-semibold">{hoveredFluidReadout}</span>
            )}
            <span className={`${showInspector ? 'hidden xl:inline' : 'hidden md:inline'} text-oni-text-subtle truncate min-w-0`}>
              {tool === 'paste'
                ? '粘贴模式：移动定位 · F 水平镜像 · 左键落地（Shift 可连放）· 右键/Esc 取消'
                : tool === 'measure'
                  ? '标尺测距(M)：拖拽量取矩形尺寸、面积与房间基准 · 右键/Esc 返回'
                  : tool === 'note_place'
                    ? '文字备注(T)：点击任意格添加/编辑备注标签 · 选择模式下双击编辑、拖拽移动 · 右键/Esc 返回'
                    : tool === 'conduit'
                      ? '铺设管线：拖拽正交走线 · 拖拽中按 Tab 切换拐角方向 · Shift+拖1格切通断'
                      : tool === 'disconnect'
                        ? '剪刀断管(C)：点击接缝或拖拽框选切断连接 · 右键或Esc取消'
                        : tool === 'erase'
                          ? '拆除模式(X)：单击拆单格 · 拖拽按当前视图框选拆除 · Shift+拖连擦 · 右键/Esc 返回'
                          : tool === 'place'
                            ? '放置模式：O旋转/翻转 · F镜像 · 左上可切单格/实心/空心框 · 右键/Esc 取消'
                            : tool === 'plant_place'
                              ? '种植模式：点击或按住左键拖涂整排农耕砖 · 右键/Esc 返回'
                              : '选择模式：B复制光标建筑 · X拆除 · WASD/右键拖平移 · F1/F2/F6/F7/F11切视图 · ? 快捷键'}
            </span>
          </div>

          {/* Bottom-right Canvas Display Toggles & Optional Interactive Minimap */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-2.5 right-2.5 z-10 flex flex-col items-end gap-1.5"
          >
            {userPrefs.showMinimap && (
              <BlueprintMinimap
                doc={doc}
                defMap={defMap}
                camera={camera}
                viewportWidth={viewport.width}
                viewportHeight={viewport.height}
                theme={resolvedTheme}
                onCenterAtGrid={centerCameraAtGrid}
              />
            )}
            <div className="flex items-center gap-0.5 p-0.5 rounded-md border border-oni-border/80 bg-oni-surface/90 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => zoomBy(0.84)}
                title="缩小画布 (-)"
                className="p-1.5 rounded text-oni-text-muted hover:text-oni-oxygen transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(1.19)}
                title="放大画布 (+)"
                className="p-1.5 rounded text-oni-text-muted hover:text-oni-oxygen transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => fitCameraToDoc()}
                title="自适应居中视图 (0)"
                className="p-1.5 rounded text-oni-text-muted hover:text-oni-oxygen transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-3.5 bg-oni-border mx-0.5" />
              <button
                type="button"
                onClick={() => persistPrefs((p) => ({ ...p, showGrid: !p.showGrid }))}
                title={userPrefs.showGrid ? '隐藏网格线' : '显示网格线'}
                className={`p-1.5 rounded transition-colors ${
                  userPrefs.showGrid
                    ? 'bg-oni-oxygen/15 text-oni-oxygen'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => persistPrefs((p) => ({ ...p, showCoordinates: !p.showCoordinates }))}
                title={userPrefs.showCoordinates ? '隐藏坐标标尺' : '显示坐标标尺'}
                className={`p-1.5 rounded transition-colors ${
                  userPrefs.showCoordinates
                    ? 'bg-oni-oxygen/15 text-oni-oxygen'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => persistPrefs((p) => ({ ...p, showReachOverlay: !p.showReachOverlay }))}
                title={
                  userPrefs.showReachOverlay
                    ? '隐藏全部清扫器 9×9 / 照明覆盖范围'
                    : '常驻显示全部清扫器 9×9 / 照明覆盖范围'
                }
                className={`p-1.5 rounded transition-colors ${
                  userPrefs.showReachOverlay
                    ? 'bg-oni-oxygen/15 text-oni-oxygen'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Radar className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  persistPrefs((p) => ({
                    ...p,
                    showGeyserSpouts: !(p.showGeyserSpouts !== false),
                  }))
                }
                title={
                  userPrefs.showGeyserSpouts !== false
                    ? '隐藏间歇泉喷口格与附着点预览'
                    : '显示间歇泉喷口格与附着点预览'
                }
                className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors whitespace-nowrap ${
                  userPrefs.showGeyserSpouts !== false
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                喷口
              </button>
              <button
                type="button"
                onClick={() => persistPrefs((p) => ({ ...p, showNotes: !(p.showNotes !== false) }))}
                title={userPrefs.showNotes !== false ? '隐藏画布备注标签' : '显示画布备注标签'}
                className={`p-1.5 rounded transition-colors ${
                  userPrefs.showNotes !== false
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <StickyNote className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => persistPrefs((p) => ({ ...p, showMinimap: !p.showMinimap }))}
                title={userPrefs.showMinimap ? '隐藏画布导航小地图' : '开启画布导航小地图'}
                className={`p-1.5 rounded transition-colors ${
                  userPrefs.showMinimap
                    ? 'bg-oni-oxygen/15 text-oni-oxygen'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right 4-Tab Inspector */}
        {showInspector && (
          <BlueprintInspector
            doc={doc}
            defMap={defMap}
            enabledDlcs={enabledDlcs}
            timeUnit={timeUnit}
            selectedBuilding={singleSelectedBuilding}
            selectedBuildings={selectedBuildingsList}
            selectedLiquidKey={
              selectedCellEntity?.kind === 'liquid' ? selectedCellEntity.key : null
            }
            selectedCellEntity={selectedCellEntity}
            selectedRoomAnchor={selectedRoomAnchor}
            onSelectRoomAnchor={(anchor) => {
              setSelectedRoomAnchor(anchor);
              if (anchor) setOverlay('room');
            }}
            onUpdateBuilding={(uid, patch) => {
              commitDoc({
                ...doc,
                buildings: doc.buildings.map((b) => (b.uid === uid ? { ...b, ...patch } : b)),
              });
            }}
            onBatchUpdateBuildings={(uids, patch) => {
              commitDoc({
                ...doc,
                buildings: doc.buildings.map((b) => (uids.has(b.uid) ? { ...b, ...patch } : b)),
              });
              showToast(`已批量更新 ${uids.size} 个建筑的材质`);
            }}
            onSetPlanterSeed={(uid, seedId, opts) => {
              const next = applySeedToPlanterInDoc(doc, uid, seedId, opts);
              commitDoc(next);
              setSpriteTick((t) => t + 1);
            }}
            onBatchSetPlanterSeed={(uids, seedId) => {
              let next = doc;
              for (const uid of uids) {
                next = applySeedToPlanterInDoc(next, uid, seedId);
              }
              commitDoc(next);
              setSpriteTick((t) => t + 1);
              showToast(
                seedId
                  ? `已为 ${uids.size} 个种植位设置「${getSeedDisplayName(seedId)}」`
                  : `已清空 ${uids.size} 个种植位的植物`,
              );
            }}
            onRotateSelected={handleRotate}
            onFlipSelected={handleFlip}
            onMirrorSelectionInPlace={handleMirrorSelectionInPlace}
            onCopySelectionAsRegion={() => {
              if (selectedBuildingsList.length === 1) {
                handleReuseSingleBuilding(selectedBuildingsList[0]);
                return;
              }
              const region = handleCopySelectionAsRegion(includeConduitsInCopy);
              if (region) {
                setTool('paste');
                setActivePasteRegion(region);
              }
            }}
            onStartCopySettings={handleStartCopySettings}
            onReuseSelectedEntity={handleReuseSelectedCellEntity}
            onDeleteSelected={handleDeleteSelection}
            onUpdateLiquidCell={(k, patch) => {
              const cur = doc.liquids[k];
              if (!cur) return;
              commitDoc({
                ...doc,
                liquids: { ...doc.liquids, [k]: { ...cur, ...patch } },
              });
            }}
            onDeleteLiquidCell={(k) => {
              const nextLiq = { ...doc.liquids };
              delete nextLiq[k];
              commitDoc({ ...doc, liquids: nextLiq });
              setSelectedCellEntity(null);
            }}
            onUpdateGasCell={(k, patch) => {
              const cur = doc.gases?.[k];
              if (!cur) return;
              commitDoc({
                ...doc,
                gases: { ...(doc.gases || {}), [k]: { ...cur, ...patch } },
              });
            }}
            onDeleteGasCell={(k) => {
              const nextGas = { ...(doc.gases || {}) };
              delete nextGas[k];
              commitDoc({ ...doc, gases: nextGas });
              setSelectedCellEntity(null);
            }}
            onUpdateConduitCell={(layer, k, patch, applyToConnected) => {
              const curMap = doc.conduits[layer];
              if (!curMap || !curMap[k]) return;
              const targetKeys = applyToConnected
                ? collectConnectedConduitKeys(curMap, k)
                : [k];
              const nextMap = { ...curMap };
              for (const tk of targetKeys) {
                if (nextMap[tk]) nextMap[tk] = { ...nextMap[tk], ...patch };
              }
              commitDoc({
                ...doc,
                conduits: { ...doc.conduits, [layer]: nextMap },
              });
              if (applyToConnected) {
                showToast(`已将类型与材质应用到连通的 ${targetKeys.length} 格管线`);
              }
            }}
            onDeleteConduitCell={(layer, k) => {
              const { x, y } = parseCellKey(k);
              const res = applyDeleteTarget(doc, {
                kind: 'conduit',
                layer,
                x,
                y,
                width: 1,
                height: 1,
                cells: [{ x, y }],
                label: CONDUIT_VARIANT_SPECS[doc.conduits[layer]?.[k]?.variant]?.name || '管线',
              });
              if (res.changed) commitDoc(res.next);
              setSelectedCellEntity(null);
            }}
            onUpdatePlant={(uid, patch) => {
              const target = (doc.plants || []).find((p) => p.uid === uid);
              const nextPlant = target ? { ...target, ...patch } : null;
              const prevPlanter = target && !target.wild ? findPlanterForPlant(doc, target) : null;
              const nextPlanter = nextPlant && !nextPlant.wild ? findPlanterForPlant(doc, nextPlant) : null;
              const nextEntry = nextPlant ? getSeedEntryByWebPlantId(nextPlant.plantId) : null;
              const nextBuildings =
                prevPlanter || nextPlanter
                  ? doc.buildings.map((b) => {
                      if (nextPlanter && b.uid === nextPlanter.uid && nextEntry) {
                        return {
                          ...b,
                          plantedSeedId: nextEntry.seedId,
                          plantedFilterTag: `${nextEntry.plantPrefabId}_Original`,
                        };
                      }
                      if (prevPlanter && b.uid === prevPlanter.uid) {
                        return {
                          ...b,
                          plantedSeedId: undefined,
                          plantedFilterTag: undefined,
                          autoReplacePlant: undefined,
                        };
                      }
                      return b;
                    })
                  : doc.buildings;
              commitDoc({
                ...doc,
                buildings: nextBuildings,
                plants: (doc.plants || []).map((p) => (p.uid === uid ? { ...p, ...patch } : p)),
              });
              setSpriteTick((t) => t + 1);
            }}
            onDeletePlant={(uid) => {
              const target = (doc.plants || []).find((p) => p.uid === uid);
              const linkedPlanter = target && !target.wild ? findPlanterForPlant(doc, target) : null;
              commitDoc({
                ...doc,
                buildings: linkedPlanter
                  ? doc.buildings.map((b) =>
                      b.uid === linkedPlanter.uid
                        ? {
                            ...b,
                            plantedSeedId: undefined,
                            plantedFilterTag: undefined,
                            autoReplacePlant: undefined,
                          }
                        : b,
                    )
                  : doc.buildings,
                plants: (doc.plants || []).filter((p) => p.uid !== uid),
              });
              setSelectedCellEntity(null);
            }}
            onUpdateCritter={(uid, patch) => {
              commitDoc({
                ...doc,
                critters: (doc.critters || []).map((c) => (c.uid === uid ? { ...c, ...patch } : c)),
              });
            }}
            onDeleteCritter={(uid) => {
              commitDoc({
                ...doc,
                critters: (doc.critters || []).filter((c) => c.uid !== uid),
              });
              setSelectedCellEntity(null);
            }}
            onUpdateNote={(uid, patch) => {
              commitDoc({
                ...doc,
                notes: (doc.notes || []).map((n) => (n.uid === uid ? { ...n, ...patch } : n)),
              });
            }}
            onDeleteNote={(uid) => {
              commitDoc({
                ...doc,
                notes: (doc.notes || []).filter((n) => n.uid !== uid),
              });
              setSelectedCellEntity(null);
            }}
            onUpdateDocMeta={(patch) => commitDoc({ ...doc, ...patch })}
            onReplaceDoc={(next, notice) => {
              commitDoc(next);
              if (notice) showToast(notice);
            }}
            onSaveMaterialVariant={(variantDoc) => {
              onAddBlueprint(variantDoc);
              showToast(`已另存材质副本「${variantDoc.name}」`);
            }}
            onSelectUids={(uids) => {
              setTool('select');
              setSelectedUids(uids);
              setSelectedCellEntity(null);
              showToast(`已选中 ${uids.size} 个同类建筑`);
            }}
            noteOpacity={userPrefs.noteOpacity ?? 1}
            onChangeNoteOpacity={(val) => persistPrefs((p) => ({ ...p, noteOpacity: val }))}
            onResizeCanvas={handleResizeToSize}
            onSetRoomCritterPref={(anchorKey, critterId) => {
              commitDoc({
                ...doc,
                roomCritterPrefs: { ...(doc.roomCritterPrefs || {}), [anchorKey]: critterId },
              });
            }}
            roomAnalysis={roomAnalysis}
            powerAnalysis={powerAnalysis}
            connectivityAudit={connectivityAudit}
            rocketAnalysis={rocketAnalysis}
            highlightedCircuitIndex={highlightedCircuitIndex}
            onSelectCircuit={(idx) => {
              setHighlightedCircuitIndex(idx);
              if (idx !== null) setOverlay('power');
            }}
            onFocusCoordinate={focusCameraOnCell}
            workbenchSync={workbenchSync}
            workbenchDiff={workbenchDiff}
            customModules={customModules}
            availableGeysers={availableGeyserEntries}
            onLinkModule={(moduleId) => commitDoc({ ...doc, linkedModuleId: moduleId })}
            onSyncToLinkedModule={() => {
              onSyncBlueprintToModule(doc, doc.linkedModuleId || null);
            }}
            onSyncAndOpenLinkedModule={() => {
              onSyncBlueprintToModule(doc, doc.linkedModuleId || null, { openWorkbench: true });
            }}
            onSaveAsNewModule={() => {
              onSyncBlueprintToModule(doc, null);
            }}
            onSaveAndOpenWorkbench={() => {
              onSyncBlueprintToModule(doc, null, { openWorkbench: true });
            }}
            onOpenWorkbenchModule={onOpenWorkbenchModule}
            onCopyText={onCopyText}
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
          />
        )}
      </div>

      {/* PNG, BlueprintsV2 Mod & ONIBP2 Share Code Export/Import Modal */}
      <BlueprintExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        initialTab={exportModalInitialTab}
        doc={doc}
        defMap={defMap}
        activeOverlay={overlay}
        theme={resolvedTheme}
        roomAnalysis={roomAnalysis}
        powerAnalysis={powerAnalysis}
        bomRows={workbenchSync.bomRows}
        netPowerW={workbenchSync.analysis.netPowerW}
        netHeatKdtu={workbenchSync.analysis.netHeatKdtu}
        onImportBlueprint={(bp) => {
          onAddBlueprint(bp);
          showToast(`已导入蓝图「${bp.name}」`);
        }}
        onCopyText={onCopyText}
        onReadClipboard={onReadClipboard}
        hideFileDownload={hideFileDownload}
        localDirHandle={localDirHandle}
        onLocalDirSaved={(relPath) => {
          showToast(`已写回游戏目录：${relPath}`);
          if (localDirHandle) {
            void scanLocalBlueprintDirectory(localDirHandle).then(setLocalDirFiles).catch(() => {});
          }
        }}
        onRequestConnectLocalDir={() => {
          setShowLibraryDrawer(true);
          void (async () => {
            try {
              const h = await pickLocalBlueprintDirectory();
              if (!h) return;
              setLocalDirHandle(h);
              const list = await scanLocalBlueprintDirectory(h);
              setLocalDirFiles(list);
              showToast(`已关联本地目录「${h.name}」（扫描到 ${list.length} 份蓝图）`);
            } catch (e) {
              showToast(`无法打开目录：${e instanceof Error ? e.message : '权限被拒绝'}`, 'warn');
            }
          })();
        }}
      />

      {/* Blueprint Library Manager Drawer (Folders / Search / Local Game Dir Sync) */}
      <BlueprintLibraryDrawer
        open={showLibraryDrawer}
        onClose={() => setShowLibraryDrawer(false)}
        blueprints={blueprints}
        activeBlueprintId={doc.id}
        defMap={defMap}
        onSelectBlueprint={onSelectBlueprint}
        onUpdateBlueprint={(next) => onUpdateBlueprint(next)}
        onAddBlueprint={(bp) => {
          onAddBlueprint(bp);
          showToast(`已添加蓝图「${bp.name}」`);
        }}
        onDeleteBlueprint={onDeleteBlueprint}
        localDirHandle={localDirHandle}
        localFiles={localDirFiles}
        onConnectLocalDir={async () => {
          try {
            const h = await pickLocalBlueprintDirectory();
            if (!h) return;
            setLocalDirHandle(h);
            const list = await scanLocalBlueprintDirectory(h);
            setLocalDirFiles(list);
            showToast(`已关联本地目录「${h.name}」（扫描到 ${list.length} 份蓝图）`);
          } catch (e) {
            showToast(`无法打开目录：${e instanceof Error ? e.message : '权限被拒绝'}`, 'warn');
          }
        }}
        onRefreshLocalDir={async () => {
          if (!localDirHandle) return;
          try {
            const list = await scanLocalBlueprintDirectory(localDirHandle);
            setLocalDirFiles(list);
            showToast(`已刷新目录（共 ${list.length} 份蓝图）`);
          } catch (e) {
            showToast(`刷新失败：${e instanceof Error ? e.message : '未知错误'}`, 'warn');
          }
        }}
        onToast={(msg) => showToast(msg)}
      />

      {/* Keyboard Shortcuts Reference Modal */}
      <BlueprintShortcutsModal
        open={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />
    </div>
  );
};
