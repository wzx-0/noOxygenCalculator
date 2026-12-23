import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  AlertTriangle,
  CopyPlus,
  Download,
  Eraser,
  FlipHorizontal2,
  GitBranch,
  Hand,
  Maximize2,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Scissors,
  ShieldCheck,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CONDUIT_VARIANT_SPECS,
  getBlueprintCatalog,
  getBlueprintDefMap,
} from '../data/blueprintCatalog';
import { BLUEPRINT_PRESETS } from '../data/blueprintPresets';
import type {
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintCategory,
  BlueprintDocument,
  BlueprintLiquidCell,
  BlueprintOverlay,
  BlueprintRotation,
  BlueprintTool,
  ConduitLayerType,
  ConduitVariantId,
  LiquidFillLevel,
} from '../types/blueprint';
import type { DlcId, ResolvedTheme, StochasticYieldMode, TimeUnit, UserCustomModule } from '../types/oni';
import {
  type BlueprintCamera,
  type BlueprintRenderGhost,
  renderBlueprintCanvas,
} from '../utils/blueprint/canvasRenderer';
import {
  ALL_CONDUIT_LAYERS,
  applyConduitPath,
  canPlaceLiquidAt,
  cellKey,
  collectConnectedEdgesInRect,
  computeOrthogonalPath,
  disconnectConduitEdge,
  disconnectConduitEdgesInRect,
  eraseConduitCell,
  findConnectedLayersAcrossEdge,
  getEffectiveDimensions,
  getOccupiedCells,
  hitTestBuildingAt,
  nearestEdgeInCell,
  toggleConduitEdge,
  validateBuildingPlacement,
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
} from '../utils/blueprint/workbenchSync';
import { BlueprintExportModal } from './blueprint/BlueprintExportModal';
import { BlueprintInspector } from './blueprint/BlueprintInspector';
import { BlueprintPalette, type LiquidLockStampKind } from './blueprint/BlueprintPalette';

interface BlueprintDesignerModuleProps {
  blueprints: BlueprintDocument[];
  activeBlueprintId: string;
  onSelectBlueprint: (id: string) => void;
  onUpdateBlueprint: (doc: BlueprintDocument) => void;
  onAddBlueprint: (doc: BlueprintDocument) => void;
  onDeleteBlueprint: (id: string) => void;
  customModules: UserCustomModule[];
  enabledDlcs: DlcId[];
  stochasticYieldMode: StochasticYieldMode;
  timeUnit: TimeUnit;
  resolvedTheme: ResolvedTheme;
  onSyncBlueprintToModule: (doc: BlueprintDocument, targetModuleId: string | null) => void;
  onOpenWorkbenchModule: (moduleId: string) => void;
  onCopyText?: (text: string) => Promise<boolean>;
  onReadClipboard?: () => Promise<string | null>;
  hideFileDownload?: boolean;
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

const OVERLAY_PREFER_LAYERS: Partial<Record<BlueprintOverlay, BlueprintBuildingDef['objectLayer'][]>> = {
  liquid: ['bridge_liquid', 'pipe_sensor_liquid'],
  gas: ['bridge_gas', 'pipe_sensor_gas'],
  power: ['bridge_power'],
  automation: ['bridge_automation', 'logic_node', 'pipe_sensor_liquid', 'pipe_sensor_gas', 'pipe_sensor_conveyor'],
  conveyor: ['bridge_conveyor', 'pipe_sensor_conveyor'],
};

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

export const BlueprintDesignerModule: React.FC<BlueprintDesignerModuleProps> = ({
  blueprints,
  activeBlueprintId,
  onSelectBlueprint,
  onUpdateBlueprint,
  onAddBlueprint,
  onDeleteBlueprint,
  customModules,
  enabledDlcs,
  stochasticYieldMode,
  timeUnit,
  resolvedTheme,
  onSyncBlueprintToModule,
  onOpenWorkbenchModule,
  onCopyText,
  onReadClipboard,
  hideFileDownload = false,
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

  // Sync external blueprint switching into local undo/redo history
  const lastExternalIdRef = useRef<string>(activeExternalDoc.id);
  useEffect(() => {
    if (activeExternalDoc.id !== lastExternalIdRef.current) {
      lastExternalIdRef.current = activeExternalDoc.id;
      dispatchHistory({ type: 'REPLACE', next: activeExternalDoc });
      setSelectedUids(new Set());
      setSelectedLiquidKey(null);
      setSelectedRoomAnchor(null);
    }
  }, [activeExternalDoc]);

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
  const catalog = useMemo(() => getBlueprintCatalog(enabledDlcs), [enabledDlcs]);
  const defMap = useMemo(() => getBlueprintDefMap(enabledDlcs), [enabledDlcs]);

  // Live analyses
  const roomAnalysis = useMemo(() => analyzeBlueprintRooms(doc, defMap), [doc, defMap]);
  const powerAnalysis = useMemo(() => analyzeBlueprintPower(doc, defMap), [doc, defMap]);
  const linkedModule = useMemo(
    () => (doc.linkedModuleId ? customModules.find((m) => m.id === doc.linkedModuleId) || null : null),
    [doc.linkedModuleId, customModules],
  );
  const workbenchSync = useMemo(
    () => analyzeBlueprintWithWorkbench(doc, enabledDlcs, linkedModule, stochasticYieldMode),
    [doc, enabledDlcs, linkedModule, stochasticYieldMode],
  );
  const pendingChecklist = useMemo(
    () => buildPendingChecklistFromModule(doc, linkedModule, enabledDlcs),
    [doc, linkedModule, enabledDlcs],
  );

  // Editor state
  const [overlay, setOverlay] = useState<BlueprintOverlay>('all');
  const [tool, setTool] = useState<BlueprintTool>('select');
  const [activeCategory, setActiveCategory] = useState<BlueprintCategory>('structure');
  const [selectedDefId, setSelectedDefId] = useState<string | null>('tile');
  const [selectedConduitVariant, setSelectedConduitVariant] = useState<ConduitVariantId | null>(null);
  const [selectedConduitLayer, setSelectedConduitLayer] = useState<ConduitLayerType>('liquid');
  const [selectedLiquidMaterialId, setSelectedLiquidMaterialId] = useState<string>('water');
  const [selectedLiquidMassKg, setSelectedLiquidMassKg] = useState<number>(300);
  const [selectedLiquidFillLevel, setSelectedLiquidFillLevel] = useState<LiquidFillLevel>('half');
  const [selectedGasMaterialId, setSelectedGasMaterialId] = useState<string>('oxygen');
  const [selectedGasMassKg, setSelectedGasMassKg] = useState<number>(1.5);
  const [selectedPlantBrush, setSelectedPlantBrush] = useState<{ plantId: string; hanging: boolean } | null>(null);
  const [selectedCritterId, setSelectedCritterId] = useState<string | null>(null);
  const [rotation, setRotation] = useState<BlueprintRotation>(0);
  const [flippedX, setFlippedX] = useState<boolean>(false);
  const [autoStickConduits, setAutoStickConduits] = useState<boolean>(false);
  const [strictBuildRules, setStrictBuildRules] = useState<boolean>(false);
  const [showInspector, setShowInspector] = useState<boolean>(true);
  const [showPresetMenu, setShowPresetMenu] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);

  // Selection & hover state
  const [selectedUids, setSelectedUids] = useState<Set<string>>(() => new Set());
  const [selectedLiquidKey, setSelectedLiquidKey] = useState<string | null>(null);
  const [selectedRoomAnchor, setSelectedRoomAnchor] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ x: number; y: number } | null>(null);
  const [hoveredUid, setHoveredUid] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((text: string, kind: 'info' | 'warn' = 'info') => {
    setToast({ kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Clipboard for Ctrl+C / Ctrl+V buildings
  const clipboardRef = useRef<BlueprintBuildingInstance[]>([]);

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
    | { kind: 'conduit'; startCell: { x: number; y: number }; horizontalFirst: boolean | null; altKey: boolean }
    | { kind: 'liquid_rect'; startCell: { x: number; y: number } }
    | { kind: 'gas_rect'; startCell: { x: number; y: number } }
    | { kind: 'marquee'; startCell: { x: number; y: number } }
    | {
        kind: 'move_buildings';
        startCell: { x: number; y: number };
        origPositions: Map<string, { x: number; y: number }>;
        moved: boolean;
      }
    | { kind: 'paint_tiles'; draftDoc: BlueprintDocument; visited: Set<string> }
    | { kind: 'erase_drag'; draftDoc: BlueprintDocument; visited: Set<string>; dirty: boolean }
    | { kind: 'disconnect'; startCell: { x: number; y: number }; startFracX: number; startFracY: number }
  >(null);

  // ResizeObserver for crisp DPR canvas sizing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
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

  // Clear transient scissor preview whenever overlay or active tool changes
  useEffect(() => {
    setGhost(null);
  }, [overlay, tool]);

  // Build dynamic placement hover ghost
  const effectiveGhost = useMemo<BlueprintRenderGhost | null>(() => {
    if (ghost) return ghost;
    if (tool === 'plant_place' && selectedPlantBrush && hoveredCell) {
      return {
        kind: 'plant',
        entityId: selectedPlantBrush.plantId,
        hanging: selectedPlantBrush.hanging,
        x: hoveredCell.x,
        y: hoveredCell.y,
      };
    }
    if (tool === 'critter_place' && selectedCritterId && hoveredCell) {
      return {
        kind: 'critter',
        entityId: selectedCritterId,
        x: hoveredCell.x,
        y: hoveredCell.y,
        flippedX,
      };
    }
    if (tool === 'place' && selectedDef && hoveredCell) {
      const validation = validateBuildingPlacement(
        doc,
        selectedDef,
        hoveredCell.x,
        hoveredCell.y,
        rotation,
        flippedX,
        defMap,
      );
      return {
        kind: 'building',
        def: selectedDef,
        x: hoveredCell.x,
        y: hoveredCell.y,
        rotation,
        flippedX,
        validation,
      };
    }
    return null;
  }, [ghost, tool, selectedDef, selectedPlantBrush, selectedCritterId, hoveredCell, doc, rotation, flippedX, defMap]);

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
      const renderDoc =
        dragRef.current?.kind === 'paint_tiles' || dragRef.current?.kind === 'erase_drag'
          ? dragRef.current.draftDoc
          : doc;
      renderBlueprintCanvas(ctx, {
        doc: renderDoc,
        defMap,
        overlay,
        theme: resolvedTheme,
        camera,
        viewportWidth: w,
        viewportHeight: h,
        selectedUids,
        hoveredUid,
        hoveredCell,
        selectedRoomAnchor,
        roomAnalysis,
        powerAnalysis,
        ghost: effectiveGhost,
        showGrid: true,
        showCoordinates: true,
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
    hoveredUid,
    hoveredCell,
    selectedRoomAnchor,
    roomAnalysis,
    powerAnalysis,
    effectiveGhost,
    spriteTick,
  ]);

  // Single-cell erase helper (respects active conduit overlay!)
  const eraseAtCell = useCallback(
    (baseDoc: BlueprintDocument, gx: number, gy: number): { next: BlueprintDocument; changed: boolean } => {
      if (gx < 0 || gy < 0 || gx >= baseDoc.width || gy >= baseDoc.height) {
        return { next: baseDoc, changed: false };
      }
      const k = cellKey(gx, gy);

      // In a conduit overlay, prioritize erasing that conduit layer & its overlay-specific bridge/sensor
      if (isConduitOverlay(overlay)) {
        if (baseDoc.conduits[overlay][k]) {
          return {
            next: {
              ...baseDoc,
              conduits: {
                ...baseDoc.conduits,
                [overlay]: eraseConduitCell(baseDoc.conduits[overlay], gx, gy),
              },
            },
            changed: true,
          };
        }
        const prefer = OVERLAY_PREFER_LAYERS[overlay];
        const hit = hitTestBuildingAt(baseDoc, gx, gy, defMap, prefer);
        if (hit && prefer?.includes(defMap[hit.defId]?.objectLayer)) {
          return {
            next: {
              ...baseDoc,
              buildings: baseDoc.buildings.filter((b) => b.uid !== hit.uid),
            },
            changed: true,
          };
        }
        // In liquid/gas_env overlay, also allow erasing liquid or gas cells directly
        if (overlay === 'liquid' && baseDoc.liquids[k]) {
          const nextLiq = { ...baseDoc.liquids };
          delete nextLiq[k];
          return { next: { ...baseDoc, liquids: nextLiq }, changed: true };
        }
        return { next: baseDoc, changed: false };
      }

      if (overlay === 'gas_env') {
        if (baseDoc.liquids[k]) {
          const nextLiq = { ...baseDoc.liquids };
          delete nextLiq[k];
          return { next: { ...baseDoc, liquids: nextLiq }, changed: true };
        }
        if (baseDoc.gases?.[k]) {
          const nextGas = { ...baseDoc.gases };
          delete nextGas[k];
          return { next: { ...baseDoc, gases: nextGas }, changed: true };
        }
        return { next: baseDoc, changed: false };
      }

      // Overview / Room overlay: erase topmost critter -> plant -> building -> liquid -> backwall -> any conduit
      if (baseDoc.critters && baseDoc.critters.some((c) => c.x === gx && c.y === gy)) {
        const idx = [...baseDoc.critters].map((c, i) => ({ c, i })).reverse().find((item) => item.c.x === gx && item.c.y === gy)!.i;
        return {
          next: {
            ...baseDoc,
            critters: baseDoc.critters.filter((_, i) => i !== idx),
          },
          changed: true,
        };
      }
      if (baseDoc.plants && baseDoc.plants.some((p) => p.x === gx && p.y === gy)) {
        const idx = [...baseDoc.plants].map((p, i) => ({ p, i })).reverse().find((item) => item.p.x === gx && item.p.y === gy)!.i;
        return {
          next: {
            ...baseDoc,
            plants: baseDoc.plants.filter((_, i) => i !== idx),
          },
          changed: true,
        };
      }
      const hit = hitTestBuildingAt(baseDoc, gx, gy, defMap);
      if (hit) {
        return {
          next: {
            ...baseDoc,
            buildings: baseDoc.buildings.filter((b) => b.uid !== hit.uid),
          },
          changed: true,
        };
      }
      if (baseDoc.liquids[k]) {
        const nextLiq = { ...baseDoc.liquids };
        delete nextLiq[k];
        return { next: { ...baseDoc, liquids: nextLiq }, changed: true };
      }
      if (baseDoc.gases?.[k]) {
        const nextGas = { ...baseDoc.gases };
        delete nextGas[k];
        return { next: { ...baseDoc, gases: nextGas }, changed: true };
      }
      if (baseDoc.backwalls[k]) {
        const nextBw = { ...baseDoc.backwalls };
        delete nextBw[k];
        return { next: { ...baseDoc, backwalls: nextBw }, changed: true };
      }
      for (const layer of ['power', 'liquid', 'gas', 'automation', 'conveyor'] as ConduitLayerType[]) {
        if (baseDoc.conduits[layer][k]) {
          return {
            next: {
              ...baseDoc,
              conduits: {
                ...baseDoc.conduits,
                [layer]: eraseConduitCell(baseDoc.conduits[layer], gx, gy),
              },
            },
            changed: true,
          };
        }
      }
      return { next: baseDoc, changed: false };
    },
    [overlay, defMap],
  );

  // Place single building or backwall into a draft doc
  const applyPlaceAt = useCallback(
    (
      baseDoc: BlueprintDocument,
      def: BlueprintBuildingDef,
      gx: number,
      gy: number,
      rot: BlueprintRotation,
      flip: boolean,
    ): { next: BlueprintDocument; placed: boolean; message?: string } => {
      if (gx < 0 || gy < 0 || gx >= baseDoc.width || gy >= baseDoc.height) {
        return { next: baseDoc, placed: false, message: '超出蓝图画布边界' };
      }
      if (def.objectLayer === 'backwall' && def.width === 1 && def.height === 1) {
        const k = cellKey(gx, gy);
        const bwId =
          def.id === 'tempshift_plate' ||
          def.id === 'glass_drywall' ||
          def.id === 'pixel_pack'
            ? def.id
            : 'drywall';
        if (baseDoc.backwalls[k]?.defId === bwId) {
          return { next: baseDoc, placed: false };
        }
        return {
          next: {
            ...baseDoc,
            backwalls: {
              ...baseDoc.backwalls,
              [k]: { defId: bwId, materialId: def.defaultMaterialId },
            },
          },
          placed: true,
        };
      }

      const validation = validateBuildingPlacement(baseDoc, def, gx, gy, rot, flip, defMap);
      if (!validation.ok) {
        return { next: baseDoc, placed: false, message: validation.errors[0] || '网格占用冲突' };
      }
      if (strictBuildRules && validation.warnings.length > 0) {
        return { next: baseDoc, placed: false, message: validation.warnings[0] };
      }

      const inst: BlueprintBuildingInstance = {
        uid: makeUid('b'),
        defId: def.id,
        catalogBuildingId: def.catalogBuildingId,
        x: gx,
        y: gy,
        rotation: rot,
        flippedX: flip || undefined,
        materialId: def.defaultMaterialId,
      };

      // Placing a solid tile automatically displaces/clears liquids in those cells
      let nextLiquids = baseDoc.liquids;
      if (def.isSolidTile || def.id === 'airflow_tile') {
        const cells = getOccupiedCells(def, gx, gy, rot);
        let removedAny = false;
        const copy = { ...baseDoc.liquids };
        for (const c of cells) {
          const ck = cellKey(c.x, c.y);
          if (copy[ck]) {
            delete copy[ck];
            removedAny = true;
          }
        }
        if (removedAny) nextLiquids = copy;
      }

      return {
        next: {
          ...baseDoc,
          buildings: [...baseDoc.buildings, inst],
          liquids: nextLiquids,
        },
        placed: true,
        message: validation.warnings[0],
      };
    },
    [defMap, strictBuildRules],
  );

  // Liquid Lock Stamp Handler (T-Lock / Step-Lock placed cleanly at viewport center)
  const handleTriggerLiquidStamp = useCallback(
    (kind: LiquidLockStampKind) => {
      const centerGridX = Math.max(
        2,
        Math.min(
          doc.width - 7,
          Math.floor((viewport.width / 2 - camera.offsetX) / camera.tileSize) - 2,
        ),
      );
      const centerGridY = Math.max(
        2,
        Math.min(
          doc.height - 6,
          Math.floor((viewport.height / 2 - camera.offsetY) / camera.tileSize) - 2,
        ),
      );

      // Clear stamp footprint first so the template always lands cleanly
      const stampW = kind === 't_lock' ? 5 : 6;
      const stampH = 4;
      const clearSet = new Set<string>();
      for (let dy = 0; dy < stampH; dy++) {
        for (let dx = 0; dx < stampW; dx++) {
          clearSet.add(cellKey(centerGridX + dx, centerGridY + dy));
        }
      }

      const nextBuildings = doc.buildings.filter((b) => {
        const d = defMap[b.defId];
        if (!d) return true;
        return !getOccupiedCells(d, b.x, b.y, b.rotation).some((c) => clearSet.has(cellKey(c.x, c.y)));
      });
      const nextLiquids: Record<string, BlueprintLiquidCell> = { ...doc.liquids };
      for (const ck of clearSet) delete nextLiquids[ck];

      const pushTile = (dx: number, dy: number) => {
        nextBuildings.push({
          uid: makeUid('lock'),
          defId: 'insulated_tile',
          x: centerGridX + dx,
          y: centerGridY + dy,
          rotation: 0,
          materialId: 'igneous_rock',
        });
      };

      const matId = selectedLiquidMaterialId || 'water';
      if (kind === 't_lock') {
        // Classic 3-tile T-shape liquid lock: floor row + top pinch tile + 4 liquid cells
        for (let dx = 0; dx < 5; dx++) pushTile(dx, 3);
        pushTile(2, 0);
        nextLiquids[cellKey(centerGridX + 2, centerGridY + 1)] = {
          materialId: matId,
          massKg: 35,
          fillLevel: 'drop',
        };
        nextLiquids[cellKey(centerGridX + 1, centerGridY + 2)] = {
          materialId: matId,
          massKg: 300,
          fillLevel: 'half',
        };
        nextLiquids[cellKey(centerGridX + 2, centerGridY + 2)] = {
          materialId: matId,
          massKg: 1000,
          fillLevel: 'full',
        };
        nextLiquids[cellKey(centerGridX + 3, centerGridY + 2)] = {
          materialId: matId,
          massKg: 300,
          fillLevel: 'half',
        };
        commitDoc({ ...doc, buildings: nextBuildings, liquids: nextLiquids });
        showToast('已在画布中央放入 T 型水门模板（可直接框选微调）');
      } else {
        // Classic 3-step deep V liquid lock
        pushTile(0, 2);
        pushTile(1, 3);
        pushTile(2, 3);
        pushTile(3, 3);
        pushTile(4, 3);
        pushTile(5, 2);
        pushTile(2, 0);
        pushTile(3, 0);
        nextLiquids[cellKey(centerGridX + 2, centerGridY + 1)] = {
          materialId: matId,
          massKg: 300,
          fillLevel: 'half',
        };
        nextLiquids[cellKey(centerGridX + 3, centerGridY + 1)] = {
          materialId: matId,
          massKg: 300,
          fillLevel: 'half',
        };
        for (let dx = 1; dx <= 4; dx++) {
          nextLiquids[cellKey(centerGridX + dx, centerGridY + 2)] = {
            materialId: matId,
            massKg: 1000,
            fillLevel: 'full',
          };
        }
        commitDoc({ ...doc, buildings: nextBuildings, liquids: nextLiquids });
        showToast('已在画布中央放入阶梯双格深水门模板');
      }
    },
    [doc, defMap, viewport, camera, selectedLiquidMaterialId, commitDoc, showToast],
  );

  // Palette selection callbacks
  const handleSelectBuildingFromPalette = useCallback((def: BlueprintBuildingDef) => {
    setSelectedDefId(def.id);
    setSelectedConduitVariant(null);
    setSelectedPlantBrush(null);
    setSelectedCritterId(null);
    setTool('place');
    setRotation(0);
    setFlippedX(false);
    // Automatically switch to the matching overlay if placing an overlay-specific bridge/sensor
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
    }
  }, []);

  const handleSelectConduitFromPalette = useCallback(
    (variant: ConduitVariantId, layer: ConduitLayerType) => {
      setSelectedConduitVariant(variant);
      setSelectedConduitLayer(layer);
      setSelectedDefId(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setTool('conduit');
      setOverlay(layer);
    },
    [],
  );

  const handleSelectPlantFromPalette = useCallback((plantId: string, hanging: boolean) => {
    setSelectedPlantBrush({ plantId, hanging });
    setSelectedCritterId(null);
    setSelectedDefId(null);
    setSelectedConduitVariant(null);
    setTool('plant_place');
    if (overlay !== 'all' && overlay !== 'room') setOverlay('all');
  }, [overlay]);

  const handleSelectCritterFromPalette = useCallback((critterId: string) => {
    setSelectedCritterId(critterId);
    setSelectedPlantBrush(null);
    setSelectedDefId(null);
    setSelectedConduitVariant(null);
    setFlippedX(false);
    setTool('critter_place');
    if (overlay !== 'all' && overlay !== 'room') setOverlay('all');
  }, [overlay]);

  const handleSelectLiquidBrush = useCallback(
    (materialId: string, massKg: number, fillLevel: LiquidFillLevel) => {
      setSelectedLiquidMaterialId(materialId);
      setSelectedLiquidMassKg(massKg);
      setSelectedLiquidFillLevel(fillLevel);
      setSelectedConduitVariant(null);
      setSelectedDefId(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setTool('liquid_paint');
      if (overlay !== 'all' && overlay !== 'room' && overlay !== 'liquid' && overlay !== 'gas_env') {
        setOverlay('gas_env');
      }
    },
    [overlay],
  );

  const handleSelectGasBrush = useCallback(
    (materialId: string, massKg: number) => {
      setSelectedGasMaterialId(materialId);
      setSelectedGasMassKg(massKg);
      setSelectedConduitVariant(null);
      setSelectedDefId(null);
      setSelectedPlantBrush(null);
      setSelectedCritterId(null);
      setTool('gas_paint');
      setOverlay('gas_env');
    },
    [],
  );

  // Rotate / Flip / Delete active selection or brush
  const handleRotate = useCallback(() => {
    if (tool === 'place') {
      if (selectedDef && !selectedDef.rotatable) {
        showToast(`「${selectedDef.name}」在缺氧中不支持旋转`, 'warn');
        return;
      }
      setRotation((r) => (((r + 90) % 360) as BlueprintRotation));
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
      const nextRot = ((target.rotation + 90) % 360) as BlueprintRotation;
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
      commitDoc({
        ...doc,
        buildings: doc.buildings.map((b) => (b.uid === uid ? { ...b, rotation: nextRot } : b)),
      });
    }
  }, [tool, selectedDef, selectedUids, doc, defMap, commitDoc, showToast]);

  const handleFlip = useCallback(() => {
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
    }
  }, [tool, selectedDef, selectedUids, doc, defMap, commitDoc, showToast]);

  const handleDeleteSelection = useCallback(() => {
    if (selectedUids.size > 0) {
      commitDoc({
        ...doc,
        buildings: doc.buildings.filter((b) => !selectedUids.has(b.uid)),
      });
      setSelectedUids(new Set());
      return;
    }
    if (selectedLiquidKey && doc.liquids[selectedLiquidKey]) {
      const nextLiq = { ...doc.liquids };
      delete nextLiq[selectedLiquidKey];
      commitDoc({ ...doc, liquids: nextLiq });
      setSelectedLiquidKey(null);
    }
  }, [selectedUids, selectedLiquidKey, doc, commitDoc]);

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
      if (isEditing) return;

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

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
      if (mod && key === 'c' && selectedUids.size > 0) {
        e.preventDefault();
        clipboardRef.current = doc.buildings.filter((b) => selectedUids.has(b.uid));
        showToast(`已复制 ${clipboardRef.current.length} 个建筑`);
        return;
      }
      if (mod && key === 'v' && clipboardRef.current.length > 0) {
        e.preventDefault();
        const items = clipboardRef.current;
        const minX = Math.min(...items.map((b) => b.x));
        const minY = Math.min(...items.map((b) => b.y));
        const anchor = hoveredCell || { x: minX + 2, y: minY + 2 };
        let draft = doc;
        const pastedUids = new Set<string>();
        let skipped = 0;
        for (const item of items) {
          const def = defMap[item.defId];
          if (!def) continue;
          const tx = anchor.x + (item.x - minX);
          const ty = anchor.y + (item.y - minY);
          const check = validateBuildingPlacement(draft, def, tx, ty, item.rotation, item.flippedX, defMap);
          if (!check.ok) {
            skipped++;
            continue;
          }
          const copy: BlueprintBuildingInstance = { ...item, uid: makeUid('p'), x: tx, y: ty };
          draft = { ...draft, buildings: [...draft.buildings, copy] };
          pastedUids.add(copy.uid);
        }
        if (pastedUids.size > 0) {
          commitDoc(draft);
          setSelectedUids(pastedUids);
          showToast(
            skipped > 0
              ? `已粘贴 ${pastedUids.size} 个建筑（跳过 ${skipped} 个冲突项）`
              : `已粘贴 ${pastedUids.size} 个建筑`,
          );
        } else {
          showToast('目标位置全部存在网格冲突，未能粘贴', 'warn');
        }
        return;
      }

      if (key === 'r') {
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
      } else if (key === '+' || key === '=') {
        e.preventDefault();
        zoomBy(1.18);
      } else if (key === '-') {
        e.preventDefault();
        zoomBy(0.85);
      } else if (key === 'escape') {
        setTool('select');
        setSelectedUids(new Set());
        setSelectedLiquidKey(null);
        setGhost(null);
      } else if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        handleDeleteSelection();
      } else if (key >= '1' && key <= '8') {
        const idx = Number(key) - 1;
        if (OVERLAY_OPTIONS[idx]) setOverlay(OVERLAY_OPTIONS[idx].id);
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
    hoveredCell,
    selectedUids,
    commitDoc,
    handleRotate,
    handleFlip,
    handleDeleteSelection,
    fitCameraToDoc,
    zoomBy,
    showToast,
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

    // Right-click => quick erase at cursor!
    if (e.button === 2) {
      const { next, changed } = eraseAtCell(doc, cell.x, cell.y);
      dragRef.current = {
        kind: 'erase_drag',
        draftDoc: next,
        visited: new Set([cellKey(cell.x, cell.y)]),
        dirty: changed,
      };
      if (changed) setSpriteTick((t) => t + 1);
      return;
    }

    if (e.button !== 0) return;

    if (tool === 'eyedropper') {
      const prefer = OVERLAY_PREFER_LAYERS[overlay];
      if (isConduitOverlay(overlay) && doc.conduits[overlay][cellKey(cell.x, cell.y)]) {
        const c = doc.conduits[overlay][cellKey(cell.x, cell.y)];
        handleSelectConduitFromPalette(c.variant, overlay);
        showToast(`已吸取：${CONDUIT_VARIANT_SPECS[c.variant]?.name || c.variant}`);
        return;
      }
      const hit = hitTestBuildingAt(doc, cell.x, cell.y, defMap, prefer);
      if (hit && defMap[hit.defId]) {
        handleSelectBuildingFromPalette(defMap[hit.defId]);
        setRotation(hit.rotation);
        setFlippedX(Boolean(hit.flippedX));
        showToast(`已吸取：${defMap[hit.defId].name}`);
        return;
      }
      const liq = doc.liquids[cellKey(cell.x, cell.y)];
      if (liq) {
        handleSelectLiquidBrush(liq.materialId, liq.massKg, liq.fillLevel);
        setActiveCategory('liquid_brush');
        showToast('已吸取液体画笔');
        return;
      }
      const bw = doc.backwalls[cellKey(cell.x, cell.y)];
      if (bw && defMap[bw.defId]) {
        handleSelectBuildingFromPalette(defMap[bw.defId]);
        showToast(`已吸取：${defMap[bw.defId].name}`);
      }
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
      const { next, changed } = eraseAtCell(doc, cell.x, cell.y);
      dragRef.current = {
        kind: 'erase_drag',
        draftDoc: next,
        visited: new Set([cellKey(cell.x, cell.y)]),
        dirty: changed,
      };
      if (changed) setSpriteTick((t) => t + 1);
      return;
    }

    if (tool === 'conduit' && selectedConduitVariant) {
      dragRef.current = {
        kind: 'conduit',
        startCell: cell,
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
      const existing = doc.plants || [];
      const already = existing.some((p) => p.x === cell.x && p.y === cell.y && p.plantId === selectedPlantBrush.plantId);
      if (!already) {
        commitDoc({
          ...doc,
          plants: [
            ...existing,
            {
              uid: makeUid('pl'),
              plantId: selectedPlantBrush.plantId,
              x: cell.x,
              y: cell.y,
              hanging: selectedPlantBrush.hanging || undefined,
            },
          ],
        });
      }
      return;
    }

    if (tool === 'critter_place' && selectedCritterId) {
      if (cell.x < 0 || cell.y < 0 || cell.x >= doc.width || cell.y >= doc.height) return;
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
      return;
    }

    if (tool === 'gas_paint') {
      dragRef.current = {
        kind: 'gas_rect',
        startCell: cell,
      };
      setGhost({
        kind: 'gas_rect',
        rect: { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y },
        gasMaterialId: selectedGasMaterialId,
      });
      return;
    }

    if (tool === 'liquid_paint') {
      dragRef.current = {
        kind: 'liquid_rect',
        startCell: cell,
      };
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

      const res = applyPlaceAt(doc, selectedDef, cell.x, cell.y, rotation, flippedX);
      if (canDragPaint) {
        dragRef.current = {
          kind: 'paint_tiles',
          draftDoc: res.next,
          visited: new Set([cellKey(cell.x, cell.y)]),
        };
        if (res.placed) setSpriteTick((t) => t + 1);
      } else if (res.placed) {
        commitDoc(res.next);
        if (res.message) showToast(res.message, 'warn');
      } else if (res.message) {
        showToast(res.message, 'warn');
      }
      return;
    }

    // Tool: select
    if (overlay === 'room') {
      const rIdx = roomAnalysis.cellToRoomIndex[cellKey(cell.x, cell.y)];
      if (rIdx !== undefined && roomAnalysis.rooms[rIdx]) {
        setSelectedRoomAnchor(roomAnalysis.rooms[rIdx].anchorKey);
      }
    }

    const prefer = OVERLAY_PREFER_LAYERS[overlay];
    const hit = hitTestBuildingAt(doc, cell.x, cell.y, defMap, prefer);
    if (hit) {
      setSelectedLiquidKey(null);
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

      const origPositions = new Map<string, { x: number; y: number }>();
      for (const b of doc.buildings) {
        if (nextSelected.has(b.uid)) {
          origPositions.set(b.uid, { x: b.x, y: b.y });
        }
      }
      dragRef.current = {
        kind: 'move_buildings',
        startCell: cell,
        origPositions,
        moved: false,
      };
      return;
    }

    // Clicked liquid cell?
    const ck = cellKey(cell.x, cell.y);
    if (doc.liquids[ck]) {
      setSelectedUids(new Set());
      setSelectedLiquidKey(ck);
      return;
    }

    // Empty space: Shift+drag => marquee box select; plain drag => smooth pan (click clears selection)
    if (e.shiftKey) {
      dragRef.current = { kind: 'marquee', startCell: cell };
      setGhost({
        kind: 'selection_rect',
        rect: { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y },
      });
    } else {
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
    }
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
        const hit = hitTestBuildingAt(doc, cell.x, cell.y, defMap, OVERLAY_PREFER_LAYERS[overlay]);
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
      setGhost({
        kind: 'conduit_path',
        path,
        conduitVariant: selectedConduitVariant,
      });
    } else if (drag.kind === 'gas_rect') {
      setGhost({
        kind: 'gas_rect',
        rect: {
          x0: drag.startCell.x,
          y0: drag.startCell.y,
          x1: cell.x,
          y1: cell.y,
        },
        gasMaterialId: selectedGasMaterialId,
      });
    } else if (drag.kind === 'liquid_rect') {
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
      });
    } else if (drag.kind === 'marquee') {
      setGhost({
        kind: 'selection_rect',
        rect: {
          x0: drag.startCell.x,
          y0: drag.startCell.y,
          x1: cell.x,
          y1: cell.y,
        },
      });
    } else if (drag.kind === 'paint_tiles' && selectedDef) {
      const ck = cellKey(cell.x, cell.y);
      if (!drag.visited.has(ck)) {
        drag.visited.add(ck);
        const res = applyPlaceAt(drag.draftDoc, selectedDef, cell.x, cell.y, rotation, flippedX);
        if (res.placed) {
          drag.draftDoc = res.next;
          setSpriteTick((t) => t + 1);
        }
      }
    } else if (drag.kind === 'erase_drag') {
      const ck = cellKey(cell.x, cell.y);
      if (!drag.visited.has(ck)) {
        drag.visited.add(ck);
        const { next, changed } = eraseAtCell(drag.draftDoc, cell.x, cell.y);
        if (changed) {
          drag.draftDoc = next;
          drag.dirty = true;
          setSpriteTick((t) => t + 1);
        }
      }
    } else if (drag.kind === 'move_buildings') {
      const dx = cell.x - drag.startCell.x;
      const dy = cell.y - drag.startCell.y;
      if (dx !== 0 || dy !== 0) drag.moved = true;
      if (drag.origPositions.size === 1) {
        const [uid, orig] = Array.from(drag.origPositions.entries())[0];
        const b = doc.buildings.find((item) => item.uid === uid);
        const d = b ? defMap[b.defId] : null;
        if (b && d) {
          const val = validateBuildingPlacement(
            doc,
            d,
            orig.x + dx,
            orig.y + dy,
            b.rotation,
            b.flippedX,
            defMap,
            b.uid,
          );
          setGhost({
            kind: 'building',
            def: d,
            x: orig.x + dx,
            y: orig.y + dy,
            rotation: b.rotation,
            flippedX: b.flippedX,
            validation: val,
          });
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (isPanning) setIsPanning(false);
    if (!drag) return;

    if (drag.kind === 'pan') {
      if (!drag.moved && drag.clearSelectionOnTap) {
        setSelectedUids(new Set());
        setSelectedLiquidKey(null);
      }
      setGhost(null);
      return;
    }

    const cell = screenToGrid(e.clientX, e.clientY);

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
      // Shift + 1-tile drag between adjacent existing cells toggles/disconnects that edge!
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
        const path = computeOrthogonalPath(
          drag.startCell.x,
          drag.startCell.y,
          cell.x,
          cell.y,
          drag.horizontalFirst ?? true,
        );
        const spec = CONDUIT_VARIANT_SPECS[selectedConduitVariant];
        const autoConnect = autoStickConduits && !(drag.altKey || e.altKey);
        const nextLayer = applyConduitPath(
          doc.conduits[selectedConduitLayer],
          path,
          selectedConduitVariant,
          spec?.defaultMaterialId,
          doc.width,
          doc.height,
          autoConnect,
        );
        commitDoc({
          ...doc,
          conduits: { ...doc.conduits, [selectedConduitLayer]: nextLayer },
        });
      }
    } else if (drag.kind === 'gas_rect' && cell) {
      const minX = Math.max(0, Math.min(drag.startCell.x, cell.x));
      const maxX = Math.min(doc.width - 1, Math.max(drag.startCell.x, cell.x));
      const minY = Math.max(0, Math.min(drag.startCell.y, cell.y));
      const maxY = Math.min(doc.height - 1, Math.max(drag.startCell.y, cell.y));
      const nextGases = { ...(doc.gases || {}) };
      let added = 0;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (canPlaceLiquidAt(doc, x, y, defMap)) {
            nextGases[cellKey(x, y)] = {
              materialId: selectedGasMaterialId,
              massKg: selectedGasMassKg,
            };
            added++;
          }
        }
      }
      if (added > 0) {
        commitDoc({ ...doc, gases: nextGases });
      }
    } else if (drag.kind === 'liquid_rect' && cell) {
      const minX = Math.max(0, Math.min(drag.startCell.x, cell.x));
      const maxX = Math.min(doc.width - 1, Math.max(drag.startCell.x, cell.x));
      const minY = Math.max(0, Math.min(drag.startCell.y, cell.y));
      const maxY = Math.min(doc.height - 1, Math.max(drag.startCell.y, cell.y));
      const nextLiquids = { ...doc.liquids };
      let added = 0;
      let blocked = 0;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (canPlaceLiquidAt(doc, x, y, defMap)) {
            nextLiquids[cellKey(x, y)] = {
              materialId: selectedLiquidMaterialId,
              massKg: selectedLiquidMassKg,
              fillLevel: selectedLiquidFillLevel,
            };
            added++;
          } else {
            blocked++;
          }
        }
      }
      if (added > 0) {
        commitDoc({ ...doc, liquids: nextLiquids });
      } else if (blocked > 0) {
        showToast('实心砖块与透气砖格内不可直接放置液体（网格砖允许）', 'warn');
      }
    } else if (drag.kind === 'marquee' && cell) {
      const minX = Math.min(drag.startCell.x, cell.x);
      const maxX = Math.max(drag.startCell.x, cell.x);
      const minY = Math.min(drag.startCell.y, cell.y);
      const maxY = Math.max(drag.startCell.y, cell.y);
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
    } else if (drag.kind === 'paint_tiles') {
      if (drag.draftDoc !== doc) {
        commitDoc(drag.draftDoc);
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
        const staticDoc: BlueprintDocument = {
          ...doc,
          buildings: doc.buildings.filter((b) => !movingIds.has(b.uid)),
        };
        let allOk = true;
        const movedBuildings: BlueprintBuildingInstance[] = [];
        for (const b of doc.buildings) {
          if (!movingIds.has(b.uid)) continue;
          const d = defMap[b.defId];
          if (!d) continue;
          const nx = b.x + dx;
          const ny = b.y + dy;
          const check = validateBuildingPlacement(
            { ...staticDoc, buildings: [...staticDoc.buildings, ...movedBuildings] },
            d,
            nx,
            ny,
            b.rotation,
            b.flippedX,
            defMap,
          );
          if (!check.ok) {
            allOk = false;
            showToast(check.errors[0] || '移动目标位置存在网格冲突', 'warn');
            break;
          }
          movedBuildings.push({ ...b, x: nx, y: ny });
        }
        if (allOk) {
          commitDoc({
            ...doc,
            buildings: [...staticDoc.buildings, ...movedBuildings],
          });
        }
      }
    }

    setGhost(null);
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

  const singleSelectedBuilding = useMemo(() => {
    if (selectedUids.size !== 1) return null;
    const uid = Array.from(selectedUids)[0];
    return doc.buildings.find((b) => b.uid === uid) || null;
  }, [selectedUids, doc.buildings]);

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

  const handleCreateBlank = () => {
    const blank = createBlankBlueprintDocument(`新模块蓝图 ${blueprints.length + 1}`);
    onAddBlueprint(blank);
    setShowPresetMenu(false);
    showToast('已创建空白蓝图画布');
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
      <header className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-oni-border bg-oni-bg/70 shrink-0">
        {/* Left: Blueprint Switcher & Create/Preset */}
        <div className="flex items-center gap-1.5 min-w-0">
          <select
            aria-label="选择当前蓝图"
            value={doc.id}
            onChange={(e) => onSelectBlueprint(e.target.value)}
            className="max-w-[200px] px-2.5 py-1.5 rounded-md border border-oni-border bg-oni-surface text-xs font-semibold text-oni-text-strong truncate"
          >
            {blueprints.map((bp) => (
              <option key={bp.id} value={bp.id}>
                {bp.name} ({bp.width}×{bp.height})
              </option>
            ))}
          </select>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPresetMenu((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建/示范</span>
            </button>
            {showPresetMenu && (
              <div className="absolute left-0 top-full mt-1 z-30 w-64 rounded-lg border border-oni-border bg-oni-surface shadow-xl p-1.5 space-y-1">
                <button
                  type="button"
                  onClick={handleCreateBlank}
                  className="w-full text-left px-2.5 py-2 rounded-md hover:bg-oni-surface-hover transition-colors"
                >
                  <div className="text-xs font-semibold text-oni-text-strong">空白蓝图画布 (36×24)</div>
                  <div className="text-[11px] text-oni-text-subtle">从零开始自由设计缺氧模块</div>
                </button>
                <div className="h-px bg-oni-border my-1" />
                <div className="px-2 py-0.5 text-[10px] font-semibold text-oni-text-subtle">
                  内置示范蓝图
                </div>
                {BLUEPRINT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleLoadPreset(p.id)}
                    className="w-full text-left px-2.5 py-2 rounded-md hover:bg-oni-surface-hover transition-colors"
                  >
                    <div className="text-xs font-semibold text-oni-text-strong truncate">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-oni-text-subtle truncate">{p.subtitle}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDuplicateBlueprint}
            title="复制当前蓝图"
            className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>
          {blueprints.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteBlueprint(doc.id)}
              title="删除当前蓝图"
              className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-heat hover:border-oni-heat"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Center: 7 Engineering Overlays (Overview + F11 Room + 5 Conduit Overlays) */}
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg border border-oni-border bg-oni-surface">
          {OVERLAY_OPTIONS.map((ov) => {
            const active = overlay === ov.id;
            return (
              <button
                key={ov.id}
                type="button"
                title={`${ov.label} (快捷键 ${ov.keyHint})`}
                onClick={() => setOverlay(ov.id)}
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

        {/* Right: CAD Tools, Undo/Redo, Strict Rules, Export */}
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-0.5 p-0.5 rounded-md border border-oni-border bg-oni-surface">
            <button
              type="button"
              onClick={() => setTool('select')}
              title="选择与移动建筑（空白处拖拽平移 / Shift+拖拽框选）(V)"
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
              onClick={() => setTool('pan')}
              title="抓手平移图纸（任意位置左键拖拽 / 中键 / Space+拖拽 / Shift+滚轮）(H)"
              className={`p-1.5 rounded ${
                tool === 'pan'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('erase');
                setGhost(null);
              }}
              title="擦除工具 (X，画布上也可直接右键擦除)"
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
              title="断开连接 / 原版剪刀 (C，点击接缝或拖拽框选切断水管/气管/电线/自控/轨道连接)"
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
              title="吸管取样 (I)"
              className={`p-1.5 rounded ${
                tool === 'eyedropper'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Pipette className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRotate}
            title="顺时针旋转 90° (R)"
            className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFlip}
            title="水平翻转 (F)"
            className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setAutoStickConduits((v) => !v)}
            title="自动粘连相邻管线（默认关闭，与原版一致：仅按拖拽方向连接；开启后会自动吸附起点/终点相邻管线）"
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-[11px] transition-colors ${
              autoStickConduits
                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{autoStickConduits ? '自动粘连' : '定向连接'}</span>
          </button>

          <button
            type="button"
            onClick={() => setStrictBuildRules((v) => !v)}
            title="严格缺氧建造支撑校验（开启后强制禁止悬空放置落地/吊顶建筑）"
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-[11px] transition-colors ${
              strictBuildRules
                ? 'border-oni-bio bg-oni-bio/12 text-oni-bio font-semibold'
                : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">严格支撑</span>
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
            <button
              type="button"
              onClick={() => zoomBy(0.84)}
              title="缩小画布 (-)"
              className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoomBy(1.19)}
              title="放大画布 (+)"
              className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitCameraToDoc()}
              title="自适应居中视图 (0)"
              className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出 / 分享</span>
          </button>

          <button
            type="button"
            onClick={() => setShowInspector((v) => !v)}
            title={showInspector ? '收起右侧检验面板' : '展开右侧检验面板'}
            className="p-1.5 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong"
          >
            {showInspector ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Main 3-Column CAD Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Palette */}
        <BlueprintPalette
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
          onSelectPlant={handleSelectPlantFromPalette}
          selectedCritterId={tool === 'critter_place' ? selectedCritterId : null}
          onSelectCritter={handleSelectCritterFromPalette}
          pendingChecklist={pendingChecklist}
          linkedModuleName={linkedModule?.name}
          onJumpSelectChecklistDef={(defId) => {
            const def = defMap[defId];
            if (def) {
              setActiveCategory(def.category);
              handleSelectBuildingFromPalette(def);
            }
          }}
        />

        {/* Center High-FPS Canvas Viewport */}
        <div
          ref={containerRef}
          className="flex-1 relative min-w-0 h-full overflow-hidden select-none"
          onClick={() => {
            if (showPresetMenu) setShowPresetMenu(false);
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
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
                  : tool === 'erase' || tool === 'disconnect'
                    ? 'cursor-crosshair'
                    : tool === 'select'
                      ? hoveredUid
                        ? 'cursor-move'
                        : 'cursor-grab'
                      : 'cursor-crosshair'
            }`}
          />

          {/* Top-center quiet advisory toast */}
          {toast && (
            <div
              className={`absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs shadow-lg backdrop-blur-sm ${
                toast.kind === 'warn'
                  ? 'bg-oni-surface/95 border-oni-heat/60 text-oni-heat'
                  : 'bg-oni-surface/95 border-oni-oxygen/50 text-oni-text-strong'
              }`}
            >
              {toast.kind === 'warn' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
              <span>{toast.text}</span>
            </div>
          )}

          {/* Bottom-left minimal monospace CAD HUD */}
          <div className="absolute bottom-2.5 left-2.5 pointer-events-none flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1 rounded-md border border-oni-border/80 bg-oni-surface/90 backdrop-blur-sm text-[11px] font-mono tabular-nums text-oni-text-muted">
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
            <span className="hidden lg:inline text-oni-text-subtle">
              {tool === 'disconnect'
                ? '剪刀断管：点击管线接缝或拖拽框选切断连接（当前视图限定图层，总览下切全部） · Esc退出'
                : '拖拽空白/抓手(H)/中键/Space平移 · 剪刀(C)断管 · Shift+拖拽框选 · 滚轮缩放 · 右键速删 · R旋转'}
            </span>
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
            selectedLiquidKey={selectedLiquidKey}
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
            onRotateSelected={handleRotate}
            onFlipSelected={handleFlip}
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
              setSelectedLiquidKey(null);
            }}
            onUpdateDocMeta={(patch) => commitDoc({ ...doc, ...patch })}
            onSetRoomCritterPref={(anchorKey, critterId) => {
              commitDoc({
                ...doc,
                roomCritterPrefs: { ...(doc.roomCritterPrefs || {}), [anchorKey]: critterId },
              });
            }}
            roomAnalysis={roomAnalysis}
            powerAnalysis={powerAnalysis}
            workbenchSync={workbenchSync}
            customModules={customModules}
            onLinkModule={(moduleId) => commitDoc({ ...doc, linkedModuleId: moduleId })}
            onSyncToLinkedModule={() => {
              onSyncBlueprintToModule(doc, doc.linkedModuleId || null);
              showToast('已将蓝图生产设备同步写回模块工作台');
            }}
            onSaveAsNewModule={() => {
              onSyncBlueprintToModule(doc, null);
              showToast('已将蓝图保存为新的工作台模块并完成绑定');
            }}
            onOpenWorkbenchModule={onOpenWorkbenchModule}
            onCopyText={onCopyText}
          />
        )}
      </div>

      {/* PNG & ONIBP2 Share Code Export/Import Modal */}
      <BlueprintExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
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
      />
    </div>
  );
};
