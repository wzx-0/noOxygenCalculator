import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Home,
  Maximize2,
  Network,
  Radar,
  StickyNote,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { getActiveBuildingMap, getActiveMaterialMap } from '../../data/activeCatalog';
import {
  CONDUIT_VARIANT_SPECS,
  WIRE_TIER_SPECS,
  getBlueprintDefMap,
} from '../../data/blueprintCatalog';
import { getContentPackRegistryVersion, subscribeContentPacks } from '../../data/contentPackRegistry';
import {
  formatConstructionRecipeSummary,
  resolveBuildingConstruction,
} from '../../data/blueprintConstruction';
import { BLUEPRINT_PRESETS, BLUEPRINT_PRESET_CATEGORIES } from '../../data/blueprintPresets';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import { GEYSER_MAP } from '../../data/geysers';
import { WIKI_PLANTS } from '../../data/plants';
import type {
  BlueprintBuildingInstance,
  BlueprintDocument,
  BlueprintOverlay,
  BlueprintPresetCategory,
  ConduitLayerType,
  DetectedRoomInfo,
} from '../../types/blueprint';
import type {
  DlcId,
  GeyserInstance,
  ResolvedTheme,
  StochasticYieldMode,
  TimeUnit,
  UserCustomModule,
} from '../../types/oni';
import {
  formatStorageTagZh,
  hasAutomatableComponent,
  isTreeFilterableBuilding,
} from '../../utils/blueprint/storageFilterCatalog';
import { formatRate } from '../../utils/calculations';
import {
  type BlueprintCamera,
  hitTestBlueprintNoteAtPixel,
  renderBlueprintCanvas,
} from '../../utils/blueprint/canvasRenderer';
import { analyzeBlueprintConnectivity } from '../../utils/blueprint/connectivityAnalyzer';
import { analyzeBlueprintRockets } from '../../utils/blueprint/rocketAnalyzer';
import {
  CONDUIT_OVERLAY_BUILDING_LAYERS,
  OVERVIEW_HIT_LAYER_ORDER,
  cellKey,
  hitTestBuildingAt,
} from '../../utils/blueprint/geometry';
import { analyzePipeFlow } from '../../utils/blueprint/pipeFlowAnalyzer';
import { getSeedEntryBySeedId } from '../../utils/blueprint/plantRegistry';
import { analyzeBlueprintPower } from '../../utils/blueprint/powerAnalyzer';
import {
  analyzeBlueprintRooms,
  computeCritterRoomCapacity,
} from '../../utils/blueprint/roomAnalyzer';
import { createBlankBlueprintDocument } from '../../utils/blueprint/shareCode';
import { analyzeBlueprintWithWorkbench } from '../../utils/blueprint/workbenchSync';
import { BlueprintExportModal } from '../blueprint/BlueprintExportModal';

interface MobileBlueprintViewProps {
  blueprints: BlueprintDocument[];
  activeBlueprintId: string;
  onSelectBlueprint: (id: string) => void;
  onAddBlueprint: (bp: BlueprintDocument) => void;
  onUpdateBlueprint: (bp: BlueprintDocument) => void;
  onSyncBlueprintToModule?: (
    doc: BlueprintDocument,
    targetModuleId: string | null,
    options?: { openWorkbench?: boolean },
  ) => void;
  onOpenWorkbenchModule?: (moduleId: string) => void;
  timeUnit?: TimeUnit;
  customModules: UserCustomModule[];
  globalGeysers?: GeyserInstance[];
  enabledDlcs: DlcId[];
  stochasticYieldMode: StochasticYieldMode;
  resolvedTheme: ResolvedTheme;
  onCopyText?: (text: string) => Promise<boolean>;
  onReadClipboard?: () => Promise<string | null>;
  hideFileDownload?: boolean;
}

const MOBILE_OVERLAYS: Array<{ id: BlueprintOverlay; label: string }> = [
  { id: 'all', label: '总览' },
  { id: 'room', label: '房间 F11' },
  { id: 'gas_env', label: '气液' },
  { id: 'liquid', label: '水管' },
  { id: 'gas', label: '气管' },
  { id: 'power', label: '电线' },
  { id: 'automation', label: '自控' },
  { id: 'conveyor', label: '轨道' },
];

function formatMass(kg: number): string {
  if (kg >= 1000) return `${(kg / 1000).toFixed(2)} t`;
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return `${Math.round(kg).toLocaleString('en-US')} kg`;
}

export const MobileBlueprintView: React.FC<MobileBlueprintViewProps> = ({
  blueprints,
  activeBlueprintId,
  onSelectBlueprint,
  onAddBlueprint,
  onUpdateBlueprint,
  onSyncBlueprintToModule,
  onOpenWorkbenchModule,
  timeUnit = 'kg_per_cycle',
  customModules,
  globalGeysers = [],
  enabledDlcs,
  stochasticYieldMode,
  resolvedTheme,
  onCopyText,
  onReadClipboard,
  hideFileDownload = false,
}) => {
  const doc = useMemo(
    () => blueprints.find((b) => b.id === activeBlueprintId) || blueprints[0] || createBlankBlueprintDocument(),
    [blueprints, activeBlueprintId],
  );

  const packVersion = useSyncExternalStore(
    subscribeContentPacks,
    getContentPackRegistryVersion,
    getContentPackRegistryVersion,
  );
  const defMap = useMemo(() => getBlueprintDefMap(enabledDlcs), [enabledDlcs, packVersion]);
  const matMap = useMemo(() => getActiveMaterialMap(enabledDlcs), [enabledDlcs, packVersion]);
  const activeBuildingMap = useMemo(
    () => getActiveBuildingMap(enabledDlcs),
    [enabledDlcs, packVersion],
  );
  const plantNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of WIKI_PLANTS) map[p.id] = p.name;
    return map;
  }, []);
  const roomAnalysis = useMemo(() => analyzeBlueprintRooms(doc, defMap), [doc, defMap]);
  const powerAnalysis = useMemo(() => analyzeBlueprintPower(doc, defMap), [doc, defMap]);
  const connectivityAudit = useMemo(() => analyzeBlueprintConnectivity(doc, defMap), [doc, defMap]);
  const rocketAnalysis = useMemo(() => analyzeBlueprintRockets(doc, defMap), [doc, defMap]);
  const linkedModule = useMemo(
    () => (doc.linkedModuleId ? customModules.find((m) => m.id === doc.linkedModuleId) || null : null),
    [doc.linkedModuleId, customModules],
  );
  const availableGeyserInstances = useMemo(() => {
    const out: GeyserInstance[] = [];
    const seen = new Set<string>();
    for (const g of [...(linkedModule?.geysers ?? []), ...globalGeysers]) {
      if (seen.has(g.instanceId)) continue;
      seen.add(g.instanceId);
      out.push(g);
    }
    return out;
  }, [linkedModule, globalGeysers]);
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
  const enabledDlcSet = useMemo(() => new Set(enabledDlcs), [enabledDlcs]);
  const activeCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcSet.has(c.dlc)),
    [enabledDlcSet],
  );

  const [overlay, setOverlay] = useState<BlueprintOverlay>('all');
  const [showOverlayBridgesAndPorts, setShowOverlayBridgesAndPorts] = useState(true);
  const [showPipeFlow, setShowPipeFlow] = useState(true);
  const [flowAnimPhase, setFlowAnimPhase] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [showReachOverlay, setShowReachOverlay] = useState(false);
  const [showGeyserSpouts, setShowGeyserSpouts] = useState(true);

  const isFlowOverlay = overlay === 'liquid' || overlay === 'gas' || overlay === 'conveyor';
  const pipeFlowAnalysis = useMemo(
    () => (isFlowOverlay ? analyzePipeFlow(doc, defMap, overlay) : null),
    [isFlowOverlay, doc, defMap, overlay],
  );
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

  useEffect(() => {
    if (!showPipeFlow || !pipeFlowAnalysis || pipeFlowAnalysis.edges.length === 0) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setFlowAnimPhase((p) => (p + dt * 0.72) % 1);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [showPipeFlow, pipeFlowAnalysis]);
  const hasGeyserEntities = useMemo(
    () =>
      doc.buildings.some((b) => {
        const d = defMap[b.defId];
        return Boolean(d && (d.eruptionOffset || d.secondarySpoutOffsets));
      }),
    [doc.buildings, defMap],
  );
  const hasReachEntities = useMemo(
    () =>
      doc.buildings.some((b) => {
        const d = defMap[b.defId];
        return Boolean(
          d &&
            (d.sweepRadius ||
              d.id === 'ceiling_light' ||
              d.id === 'glass_ceiling_light' ||
              d.id === 'mercury_ceiling_light'),
        );
      }),
    [doc.buildings, defMap],
  );
  const [selectedBuilding, setSelectedBuilding] = useState<BlueprintBuildingInstance | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<DetectedRoomInfo | null>(null);
  const [selectedCellReadout, setSelectedCellReadout] = useState<{
    title: string;
    subtitle: string;
    detail?: string;
  } | null>(null);
  const [highlightedCircuitIndex, setHighlightedCircuitIndex] = useState<number | null>(null);
  const [focusMarker, setFocusMarker] = useState<{ x: number; y: number; label?: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [presetSheetOpen, setPresetSheetOpen] = useState(false);
  const [mobilePresetCat, setMobilePresetCat] = useState<BlueprintPresetCategory | 'all'>('all');
  const [spriteTick, setSpriteTick] = useState(0);
  const focusTimerRef = useRef<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewport, setViewport] = useState({ width: 350, height: 340 });
  const [camera, setCamera] = useState<BlueprintCamera>({ offsetX: 16, offsetY: 16, tileSize: 18 });

  // Multi-touch gesture tracking (pan + pinch zoom)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    startDist: number;
    startTileSize: number;
    startOffsetX: number;
    startOffsetY: number;
    startMidX: number;
    startMidY: number;
    moved: boolean;
    tapClientX: number;
    tapClientY: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitCamera = useCallback(
    (targetDoc = doc, vp = viewport) => {
      const pad = 20;
      const availW = Math.max(100, vp.width - pad * 2);
      const availH = Math.max(100, vp.height - pad * 2);
      const ts = Math.max(8, Math.min(34, Math.floor(Math.min(availW / targetDoc.width, availH / targetDoc.height))));
      setCamera({
        tileSize: ts,
        offsetX: Math.round((vp.width - targetDoc.width * ts) / 2),
        offsetY: Math.round((vp.height - targetDoc.height * ts) / 2),
      });
    },
    [doc, viewport],
  );

  const fittedIdRef = useRef('');
  useEffect(() => {
    if (viewport.width <= 0 || viewport.height <= 0) return;
    const key = `${doc.id}:${doc.width}x${doc.height}`;
    if (fittedIdRef.current !== key) {
      fittedIdRef.current = key;
      fitCamera(doc, viewport);
    }
  }, [doc, viewport, fitCamera]);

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
      renderBlueprintCanvas(ctx, {
        doc,
        defMap,
        overlay,
        theme: resolvedTheme,
        camera,
        viewportWidth: w,
        viewportHeight: h,
        selectedUids: selectedBuilding ? new Set([selectedBuilding.uid]) : undefined,
        selectedRoomAnchor: selectedRoom?.anchorKey,
        highlightedCircuitIndex,
        focusMarker,
        roomAnalysis,
        powerAnalysis,
        connectivityAudit,
        rocketAnalysis,
        showGrid: true,
        showCoordinates: false,
        showOverlayBridgesAndPorts,
        showPipeFlow,
        pipeFlowAnalysis,
        flowAnimPhase,
        showNotes,
        showReachOverlay,
        showGeyserSpouts,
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
    selectedBuilding,
    selectedRoom,
    highlightedCircuitIndex,
    focusMarker,
    roomAnalysis,
    powerAnalysis,
    connectivityAudit,
    rocketAnalysis,
    showOverlayBridgesAndPorts,
    showPipeFlow,
    pipeFlowAnalysis,
    flowAnimPhase,
    showNotes,
    showReachOverlay,
    showGeyserSpouts,
    spriteTick,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      gestureRef.current = {
        startDist: 0,
        startTileSize: camera.tileSize,
        startOffsetX: camera.offsetX,
        startOffsetY: camera.offsetY,
        startMidX: pts[0].x,
        startMidY: pts[0].y,
        moved: false,
        tapClientX: pts[0].x,
        tapClientY: pts[0].y,
      };
    } else if (pts.length === 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      gestureRef.current = {
        startDist: Math.max(10, dist),
        startTileSize: camera.tileSize,
        startOffsetX: camera.offsetX,
        startOffsetY: camera.offsetY,
        startMidX: midX,
        startMidY: midY,
        moved: true,
        tapClientX: midX,
        tapClientY: midY,
      };
    }
  };

  const clampCamera = useCallback(
    (next: BlueprintCamera, targetDoc = doc, vp = viewport): BlueprintCamera => {
      const ts = Math.max(8, Math.min(54, next.tileSize));
      const boardW = targetDoc.width * ts;
      const boardH = targetDoc.height * ts;
      const minVisible = 56;
      return {
        tileSize: ts,
        offsetX: Math.max(minVisible - boardW, Math.min(vp.width - minVisible, next.offsetX)),
        offsetY: Math.max(minVisible - boardH, Math.min(vp.height - minVisible, next.offsetY)),
      };
    },
    [doc, viewport],
  );

  const focusCell = useCallback(
    (gx: number, gy: number, targetOverlay?: BlueprintOverlay, label?: string) => {
      if (targetOverlay) setOverlay(targetOverlay);
      setCamera((prev) =>
        clampCamera({
          ...prev,
          offsetX: Math.round(viewport.width / 2 - (gx + 0.5) * prev.tileSize),
          offsetY: Math.round(viewport.height / 2 - (gy + 0.5) * prev.tileSize),
        }),
      );
      setFocusMarker({ x: Math.round(gx), y: Math.round(gy), label });
      if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = window.setTimeout(() => setFocusMarker(null), 2600);
    },
    [viewport, clampCamera],
  );

  // Native non-passive wheel listener for smooth zoom/pan when previewing mobile view on desktop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!e.ctrlKey && !e.metaKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5)) {
        const dx = e.shiftKey && e.deltaX === 0 ? -e.deltaY : -e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : -e.deltaY;
        setCamera((prev) => clampCamera({ ...prev, offsetX: prev.offsetX + dx, offsetY: prev.offsetY + dy }));
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setCamera((prev) => {
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextTs = Math.max(8, Math.min(54, prev.tileSize * factor));
        const wx = (mx - prev.offsetX) / prev.tileSize;
        const wy = (my - prev.offsetY) / prev.tileSize;
        return clampCamera({ tileSize: nextTs, offsetX: mx - wx * nextTs, offsetY: my - wy * nextTs });
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [clampCamera]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;
    if (!g) return;
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      const dx = pts[0].x - g.startMidX;
      const dy = pts[0].y - g.startMidY;
      if (Math.hypot(dx, dy) > 6) g.moved = true;
      setCamera((c) =>
        clampCamera({
          ...c,
          offsetX: g.startOffsetX + dx,
          offsetY: g.startOffsetY + dy,
        }),
      );
    } else if (pts.length >= 2 && g.startDist > 0) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const nextTs = Math.max(8, Math.min(54, g.startTileSize * (dist / g.startDist)));
      const localStartMidX = g.startMidX - rect.left;
      const localStartMidY = g.startMidY - rect.top;
      const worldX = (localStartMidX - g.startOffsetX) / g.startTileSize;
      const worldY = (localStartMidY - g.startOffsetY) / g.startTileSize;
      const localMidX = midX - rect.left;
      const localMidY = midY - rect.top;
      setCamera(
        clampCamera({
          tileSize: nextTs,
          offsetX: localMidX - worldX * nextTs,
          offsetY: localMidY - worldY * nextTs,
        }),
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    const g = gestureRef.current;
    // Transition cleanly from 2-finger pinch down to 1 finger without jumping
    if (pointersRef.current.size === 1 && g) {
      const [remaining] = Array.from(pointersRef.current.values());
      gestureRef.current = {
        startDist: 0,
        startTileSize: camera.tileSize,
        startOffsetX: camera.offsetX,
        startOffsetY: camera.offsetY,
        startMidX: remaining.x,
        startMidY: remaining.y,
        moved: true,
        tapClientX: remaining.x,
        tapClientY: remaining.y,
      };
      return;
    }
    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
      if (g && !g.moved) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const localX = g.tapClientX - rect.left;
          const localY = g.tapClientY - rect.top;
          const gx = Math.floor((localX - camera.offsetX) / camera.tileSize);
          const gy = Math.floor((localY - camera.offsetY) / camera.tileSize);
          if (showNotes) {
            const hitNote = hitTestBlueprintNoteAtPixel(doc.notes, localX, localY, camera);
            if (hitNote) {
              setSelectedBuilding(null);
              setSelectedRoom(null);
              setSelectedCellReadout({
                title: '备注标签',
                subtitle: `锚点坐标 (${hitNote.x}, ${hitNote.y})`,
                detail: hitNote.text,
              });
              return;
            }
          }
          if (overlay === 'room') {
            const rIdx = roomAnalysis.cellToRoomIndex[cellKey(gx, gy)];
            if (rIdx !== undefined && roomAnalysis.rooms[rIdx]) {
              setSelectedRoom(roomAnalysis.rooms[rIdx]);
              setSelectedBuilding(null);
              return;
            }
          }
          const isConduitOv =
            overlay === 'liquid' ||
            overlay === 'gas' ||
            overlay === 'power' ||
            overlay === 'automation' ||
            overlay === 'conveyor';
          const preferLayers = isConduitOv
            ? CONDUIT_OVERLAY_BUILDING_LAYERS[overlay]
            : OVERVIEW_HIT_LAYER_ORDER;
          const ck = cellKey(gx, gy);
          const hit = hitTestBuildingAt(doc, gx, gy, defMap, preferLayers, isConduitOv);
          if (hit) {
            setSelectedBuilding(hit);
            setSelectedRoom(null);
            setSelectedCellReadout(null);
          } else if (isConduitOv && doc.conduits[overlay]?.[ck]) {
            const c = doc.conduits[overlay][ck];
            const spec = CONDUIT_VARIANT_SPECS[c.variant];
            const matName = c.materialId ? matMap[c.materialId]?.name || c.materialId : '默认材质';
            const cIdx =
              overlay === 'power' ? powerAnalysis.cellToCircuitIndex[ck] : undefined;
            const circ = cIdx !== undefined ? powerAnalysis.circuits[cIdx] : null;
            setSelectedBuilding(null);
            setSelectedRoom(null);
            setSelectedCellReadout({
              title: spec?.name || c.variant,
              subtitle: `坐标 (${gx}, ${gy}) · 材质 ${matName}`,
              detail: circ
                ? `回路 #${circ.index} · 最大耗电 ${Math.round(circ.peakLoadW)} W / 上限 ${circ.minWireCapW} W · 最大发电 ${Math.round(circ.generationW)} W`
                : undefined,
            });
          } else {
            const hitCritter = (doc.critters || [])
              .slice()
              .reverse()
              .find((c) => c.x === gx && c.y === gy);
            const hitPlant = (doc.plants || [])
              .slice()
              .reverse()
              .find((p) => p.x === gx && p.y === gy);
            const liq = doc.liquids[ck];
            const gas = doc.gases?.[ck];
            if (hitCritter) {
              const spec = CRITTER_MAP[hitCritter.critterId];
              setSelectedBuilding(null);
              setSelectedRoom(null);
              setSelectedCellReadout({
                title: `小动物 · ${spec?.name || hitCritter.critterId}`,
                subtitle: `坐标 (${gx}, ${gy})`,
                detail: spec
                  ? `空间需求：每只 ${spec.tilesPerCritter} 格${spec.isAquatic ? '水体' : '房间空间'}`
                  : undefined,
              });
            } else if (hitPlant) {
              setSelectedBuilding(null);
              setSelectedRoom(null);
              setSelectedCellReadout({
                title: `植物 · ${plantNameMap[hitPlant.plantId] || hitPlant.plantId}`,
                subtitle: `坐标 (${gx}, ${gy}) · ${hitPlant.wild ? '野生种植' : '人工栽培'}`,
                detail: hitPlant.hanging ? '吊顶倒挂生长' : '直立种植',
              });
            } else if (liq) {
              setSelectedBuilding(null);
              setSelectedRoom(null);
              setSelectedCellReadout({
                title: `液体格 · ${matMap[liq.materialId]?.name || liq.materialId}`,
                subtitle: `坐标 (${gx}, ${gy})`,
                detail: `单格质量：${formatMass(liq.massKg)}`,
              });
            } else if (gas) {
              setSelectedBuilding(null);
              setSelectedRoom(null);
              setSelectedCellReadout({
                title: `气体格 · ${matMap[gas.materialId]?.name || gas.materialId}`,
                subtitle: `坐标 (${gx}, ${gy})`,
                detail: `单格质量：${formatMass(gas.massKg)}`,
              });
            } else {
              const rIdx = roomAnalysis.cellToRoomIndex[ck];
              if (rIdx !== undefined && roomAnalysis.rooms[rIdx]) {
                setSelectedRoom(roomAnalysis.rooms[rIdx]);
                setSelectedBuilding(null);
                setSelectedCellReadout(null);
              } else {
                setSelectedBuilding(null);
                setSelectedRoom(null);
                setSelectedCellReadout(null);
              }
            }
          }
        }
      }
    }
  };

  const selectedDef = selectedBuilding ? defMap[selectedBuilding.defId] : null;
  const activeRoomCritterId = selectedRoom
    ? doc.roomCritterPrefs?.[selectedRoom.anchorKey] ||
      (selectedRoom.maxLiquidPoolTiles >= 8 ? 'pacu' : 'hatch')
    : 'hatch';
  const activeCritterSpec = CRITTER_MAP[activeRoomCritterId] || activeCritters[0];
  const activeRoomCap =
    selectedRoom && activeCritterSpec
      ? computeCritterRoomCapacity(selectedRoom, activeCritterSpec)
      : null;

  return (
    <div className="space-y-3 pb-2">
      {/* Compact Top Control Row (Single Row, >=44px Touch Targets) */}
      <div className="flex items-center gap-2">
        <select
          aria-label="选择蓝图"
          value={doc.id}
          onChange={(e) => onSelectBlueprint(e.target.value)}
          className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-oni-border bg-oni-surface text-xs font-semibold text-oni-text-strong truncate"
        >
          {blueprints.map((bp) => (
            <option key={bp.id} value={bp.id}>
              {bp.folder ? `[${bp.folder}] ` : ''}
              {bp.name} ({bp.width}×{bp.height})
            </option>
          ))}
        </select>
        {BLUEPRINT_PRESETS.length > 0 && (
          <button
            type="button"
            onClick={() => setPresetSheetOpen(true)}
            aria-label="载入示范蓝图"
            className="inline-flex items-center justify-center gap-1 px-2.5 h-11 rounded-xl border border-oni-border bg-oni-surface text-oni-text-body active:text-oni-oxygen text-xs font-medium shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            <span>示范</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => fitCamera()}
          aria-label="居中适配画面"
          className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-oni-border bg-oni-surface text-oni-text-muted active:text-oni-oxygen shrink-0"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          aria-label="分享码与图纸导出"
          className="inline-flex items-center justify-center gap-1 px-3 h-11 rounded-xl bg-oni-oxygen text-oni-on-accent text-xs font-semibold shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>分享</span>
        </button>
      </div>

      {/* Touch-Enabled Blueprint Canvas */}
      <div className="rounded-2xl border border-oni-border bg-oni-surface overflow-hidden">
        <div
          ref={containerRef}
          className="relative w-full h-[50dvh] min-h-[300px] max-h-[480px] overflow-hidden select-none"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="block w-full h-full touch-none"
          />
          <div className="absolute bottom-2 left-2 pointer-events-none px-2 py-1 rounded-md bg-oni-surface/90 border border-oni-border/80 text-[11px] font-mono tabular-nums text-oni-text-muted">
            单指拖动 · 双指缩放 · 点选建筑/房间看详情
          </div>
        </div>

        {/* 8-Overlay Fixed 4x2 Grid (zero horizontal scrolling, zero layout jumping) */}
        <div className="border-t border-oni-border bg-oni-bg/70 p-2 space-y-1.5">
          <div className="grid grid-cols-4 gap-1.5">
            {MOBILE_OVERLAYS.map((ov) => {
              const active = overlay === ov.id;
              return (
                <button
                  key={ov.id}
                  type="button"
                  onClick={() => setOverlay(ov.id)}
                  className={`min-h-[38px] px-1 rounded-lg text-[11px] whitespace-nowrap border transition-colors ${
                    active
                      ? 'border-oni-oxygen bg-oni-oxygen text-oni-on-accent font-semibold shadow-sm'
                      : 'border-oni-border bg-oni-surface text-oni-text-muted active:bg-oni-surface-hover'
                  }`}
                >
                  {ov.label}
                </button>
              );
            })}
          </div>

          {/* Contextual Auxiliary Toggles (never shifts overlay tabs above) */}
          {(overlay === 'liquid' ||
            overlay === 'gas' ||
            overlay === 'power' ||
            overlay === 'automation' ||
            overlay === 'conveyor' ||
            hasReachEntities ||
            (doc.notes?.length ?? 0) > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {isFlowOverlay && (
                <button
                  type="button"
                  onClick={() => setShowPipeFlow((v) => !v)}
                  className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg text-[11px] whitespace-nowrap border transition-colors ${
                    showPipeFlow
                      ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                      : 'border-oni-border bg-oni-surface text-oni-text-muted'
                  }`}
                >
                  <Waves className="w-3.5 h-3.5" />
                  <span>{showPipeFlow ? '流向/循环' : '隐藏流向'}</span>
                  {showPipeFlow && pipeFlowAnalysis && pipeFlowAnalysis.loopCount > 0 && (
                    <span className="font-mono text-[10px] px-1 rounded bg-oni-oxygen/20">
                      环 {pipeFlowAnalysis.loopCount}
                    </span>
                  )}
                  {showPipeFlow && pipeFlowAnalysis && pipeFlowAnalysis.conflictEdgeCount > 0 && (
                    <span className="font-mono text-[10px] px-1 rounded bg-oni-heat/20 text-oni-heat">
                      冲 {pipeFlowAnalysis.conflictEdgeCount}
                    </span>
                  )}
                </button>
              )}
              {(overlay === 'liquid' ||
                overlay === 'gas' ||
                overlay === 'power' ||
                overlay === 'automation' ||
                overlay === 'conveyor') && (
                <button
                  type="button"
                  onClick={() => setShowOverlayBridgesAndPorts((v) => !v)}
                  className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg text-[11px] whitespace-nowrap border transition-colors ${
                    showOverlayBridgesAndPorts
                      ? 'border-oni-border bg-oni-surface text-oni-text-body'
                      : 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                  }`}
                >
                  {showOverlayBridgesAndPorts ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>桥/口</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>仅管路</span>
                    </>
                  )}
                </button>
              )}
              {hasReachEntities && (
                <button
                  type="button"
                  onClick={() => setShowReachOverlay((v) => !v)}
                  className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg text-[11px] whitespace-nowrap border transition-colors ${
                    showReachOverlay
                      ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                      : 'border-oni-border bg-oni-surface text-oni-text-body'
                  }`}
                >
                  <Radar className="w-3.5 h-3.5" />
                  <span>范围</span>
                </button>
              )}
              {hasGeyserEntities && (
                <button
                  type="button"
                  onClick={() => setShowGeyserSpouts((v) => !v)}
                  className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg text-[11px] whitespace-nowrap border transition-colors ${
                    showGeyserSpouts
                      ? 'border-amber-500 bg-amber-500/15 text-amber-500 font-semibold'
                      : 'border-oni-border bg-oni-surface text-oni-text-body'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>喷口</span>
                </button>
              )}
              {(doc.notes?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setShowNotes((v) => !v)}
                  className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg text-[11px] whitespace-nowrap border transition-colors ${
                    showNotes
                      ? 'border-oni-border bg-oni-surface text-oni-text-body'
                      : 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5" />
                  <span>{showNotes ? '备注' : '隐备注'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quick Telemetry Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3 rounded-xl border border-oni-border bg-oni-surface">
          <div className="text-xs text-oni-text-subtle flex items-center gap-1">
            <Home className="w-3.5 h-3.5 text-oni-bio" />
            <span>密闭房间 / 液池</span>
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-oni-text-strong mt-1">
            {roomAnalysis.rooms.length} 间 · {roomAnalysis.totalLiquidTiles} 格液
          </div>
        </div>
        <div className="p-3 rounded-xl border border-oni-border bg-oni-surface">
          <div className="text-xs text-oni-text-subtle flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-oni-power" />
            <span>最大耗电 / 最大发电</span>
          </div>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums text-xs font-bold mt-1">
            <span
              className={
                powerAnalysis.overloadedCircuitCount > 0 ? 'text-oni-heat' : 'text-oni-power'
              }
            >
              耗 {Math.round(blueprintPowerTotals.allLoadW).toLocaleString('en-US')}W
            </span>
            <span className="text-oni-text-subtle">·</span>
            <span className="text-emerald-500">
              产 {Math.round(blueprintPowerTotals.allGenW).toLocaleString('en-US')}W
            </span>
          </div>
        </div>
      </div>

      {/* Overloaded Circuit Alert if any */}
      {powerAnalysis.overloadedCircuitCount > 0 && (
        <div className="p-3 rounded-xl border border-oni-heat/50 bg-oni-heat/10 flex items-start gap-2 text-xs text-oni-heat">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            检测到 {powerAnalysis.overloadedCircuitCount} 条电网回路过载，建议切至「电线」视图查看并升级至 2kW / 4kW 绝缘导线或加装变压器。
          </span>
        </div>
      )}

      {/* Workbench Recognition & One-Tap Sync Card */}
      <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-oni-text-strong flex items-center gap-1.5">
            <ArrowRightLeft className="w-3.5 h-3.5 text-oni-oxygen" />
            <span>工作台识别与同步</span>
          </span>
          <span className="font-mono tabular-nums text-[11px] text-oni-text-subtle">
            {workbenchSync.catalogMachineCount}机 · {workbenchSync.critterCount}兽 ·{' '}
            {workbenchSync.plantCount}植 · {workbenchSync.geyserCount}泉
          </span>
        </div>

        {workbenchSync.inferences.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {workbenchSync.inferences.map((inf) => (
              <span
                key={inf.id}
                className="px-2 py-0.5 rounded-md bg-oni-oxygen/10 border border-oni-oxygen/30 text-[11px] text-oni-oxygen"
              >
                {inf.label}
              </span>
            ))}
          </div>
        )}

        {workbenchSync.totalRecognizedCount > 0 && (() => {
          const sortedBuildings = [...workbenchSync.syntheticModule.buildings].sort((a, b) => {
            const aLog = activeBuildingMap[a.buildingId]?.logisticsSpec ? 1 : 0;
            const bLog = activeBuildingMap[b.buildingId]?.logisticsSpec ? 1 : 0;
            if (aLog !== bLog) return aLog - bLog;
            return b.count - a.count;
          });
          const visibleBuildings = sortedBuildings.slice(0, 8);
          const hiddenBuildingCount = sortedBuildings.length - visibleBuildings.length;
          return (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {visibleBuildings.map((b) => (
                <span
                  key={b.instanceId}
                  className="px-2 py-0.5 rounded-md border border-oni-border bg-oni-bg/60 text-oni-text-body"
                >
                  {activeBuildingMap[b.buildingId]?.name || b.buildingId} ×{b.count}
                </span>
              ))}
              {hiddenBuildingCount > 0 && (
                <span className="px-2 py-0.5 rounded-md border border-oni-border/70 bg-oni-bg/30 text-oni-text-subtle">
                  +{hiddenBuildingCount} 项设备
                </span>
              )}
              {workbenchSync.syntheticModule.critters.map((c) => (
                <span
                  key={c.uid}
                  className="px-2 py-0.5 rounded-md border border-oni-bio/35 bg-oni-bio/10 text-oni-bio"
                >
                  {CRITTER_MAP[c.critterId]?.name || c.critterId} ×{c.count}
                </span>
              ))}
              {workbenchSync.syntheticModule.plants.map((p) => (
                <span
                  key={p.uid}
                  className="px-2 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                >
                  {plantNameMap[p.plantId] || p.plantId} ×{p.count}
                </span>
              ))}
              {workbenchSync.syntheticModule.geysers.map((g) => (
                <span
                  key={g.instanceId}
                  className="px-2 py-0.5 rounded-md border border-oni-heat/35 bg-oni-heat/10 text-oni-heat"
                >
                  {GEYSER_MAP[g.geyserId]?.name || g.geyserId} ×{g.count}
                </span>
              ))}
            </div>
          );
        })()}

        {workbenchSync.analysis.allRows.filter((r) => Math.abs(r.net) > 0.001).length > 0 && (
          <div className="divide-y divide-oni-border/50 rounded-lg border border-oni-border/80 bg-oni-bg/40 overflow-hidden">
            {workbenchSync.analysis.allRows
              .filter((r) => Math.abs(r.net) > 0.001)
              .slice(0, 6)
              .map((row) => (
                <div
                  key={row.materialId}
                  className="flex items-center justify-between px-2.5 py-1.5 text-xs"
                >
                  <span className="text-oni-text-body truncate pr-2">
                    {matMap[row.materialId]?.name || row.materialId}
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold shrink-0 ${
                      row.net > 0.001 ? 'text-oni-bio' : 'text-oni-heat'
                    }`}
                  >
                    {formatRate(row.net, row.materialId, timeUnit, true)}
                  </span>
                </div>
              ))}
          </div>
        )}

        {onSyncBlueprintToModule && (
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            {doc.linkedModuleId ? (
              <button
                type="button"
                disabled={workbenchSync.totalRecognizedCount === 0}
                onClick={() => onSyncBlueprintToModule(doc, doc.linkedModuleId || null)}
                className="min-h-[44px] px-3 rounded-xl bg-oni-oxygen text-oni-on-accent text-xs font-semibold disabled:opacity-40"
              >
                同步写回工作台
              </button>
            ) : (
              <button
                type="button"
                disabled={workbenchSync.totalRecognizedCount === 0}
                onClick={() => onSyncBlueprintToModule(doc, null)}
                className="min-h-[44px] px-3 rounded-xl bg-oni-oxygen text-oni-on-accent text-xs font-semibold disabled:opacity-40"
              >
                存为工作台模块
              </button>
            )}
            {doc.linkedModuleId && onOpenWorkbenchModule ? (
              <button
                type="button"
                onClick={() => onOpenWorkbenchModule(doc.linkedModuleId!)}
                className="min-h-[44px] px-3 rounded-xl border border-oni-border bg-oni-bg text-oni-text-strong text-xs font-semibold"
              >
                去工作台精调
              </button>
            ) : (
              <button
                type="button"
                disabled={workbenchSync.totalRecognizedCount === 0}
                onClick={() => onSyncBlueprintToModule(doc, null, { openWorkbench: true })}
                className="min-h-[44px] px-3 rounded-xl border border-oni-border bg-oni-bg text-oni-text-strong text-xs font-semibold disabled:opacity-40"
              >
                同步并去工作台
              </button>
            )}
          </div>
        )}
      </div>

      {/* Room & Circuit Compact Readout */}
      {roomAnalysis.rooms.length > 0 && (
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
          <div className="text-xs font-semibold text-oni-text-strong">房间空间速览（点击查看养殖上限）</div>
          <div className="space-y-1.5">
            {roomAnalysis.rooms.map((r, idx) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setOverlay('room');
                  setSelectedRoom(r);
                  setSelectedBuilding(null);
                }}
                className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-lg border border-oni-border bg-oni-bg/50 text-left"
              >
                <span className="text-xs font-semibold text-oni-text-strong truncate">
                  #{idx + 1} {r.roomTypeName}
                  {r.maxLiquidPoolTiles > 0 ? ` · 液池 ${r.maxLiquidPoolTiles} 格` : ''}
                </span>
                <span
                  className={`font-mono tabular-nums text-xs font-bold shrink-0 ml-2 ${
                    r.isOversized ? 'text-oni-heat' : 'text-oni-oxygen'
                  }`}
                >
                  {r.tileCount} 格
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Power Circuits Summary (Tappable Highlight & Focus) */}
      {powerAnalysis.circuits.length > 0 && (
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-1.5">
          <div className="text-xs font-semibold text-oni-text-strong">
            5 档电网诊断（点选高亮对应回路）
          </div>
          <div className="space-y-1.5">
            {powerAnalysis.circuits.map((c) => {
              const zeroIdx = c.index - 1;
              const active = highlightedCircuitIndex === zeroIdx;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    const next = active ? null : zeroIdx;
                    setHighlightedCircuitIndex(next);
                    if (next !== null && c.cells.length > 0) {
                      const avgX = c.cells.reduce((s, cell) => s + cell.x, 0) / c.cells.length;
                      const avgY = c.cells.reduce((s, cell) => s + cell.y, 0) / c.cells.length;
                      focusCell(avgX, avgY, 'power', `回路 #${c.index}`);
                    }
                  }}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors ${
                    active
                      ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong'
                      : c.isOverloaded
                        ? 'border-oni-heat/50 bg-oni-heat/8 text-oni-text-body'
                        : 'border-oni-border bg-oni-bg/50 text-oni-text-body'
                  }`}
                >
                  <span className="truncate">
                    回路 #{c.index} · {WIRE_TIER_SPECS[c.minTier].shortName}
                    {active ? ' · 已高亮' : ''}
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold shrink-0 ml-2 ${
                      c.isOverloaded ? 'text-oni-heat' : 'text-oni-power'
                    }`}
                  >
                    {Math.round(c.peakLoadW)} / {c.minWireCapW} W
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Rocket Assembly Diagnostics Card (Tappable Focus) */}
      {rocketAnalysis.rockets.length > 0 && (
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-oni-text-strong">火箭装配体检</span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                rocketAnalysis.issueCount > 0 ? 'text-oni-heat' : 'text-oni-bio'
              }`}
            >
              {rocketAnalysis.issueCount > 0 ? `${rocketAnalysis.issueCount} 项待核查` : '发射就绪'}
            </span>
          </div>
          <div className="space-y-1.5">
            {rocketAnalysis.rockets.map((r, idx) => (
              <div
                key={r.id}
                className="rounded-lg border border-oni-border bg-oni-bg/50 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-oni-text-strong">
                    火箭 #{idx + 1} · {r.engineName || '未装引擎'}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      r.isHeightExceeded ? 'text-oni-heat font-semibold' : 'text-oni-text-muted'
                    }`}
                  >
                    {r.totalHeight}/{r.maxHeight} 格
                  </span>
                </div>
                {r.issues.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => focusCell(issue.x, issue.y, undefined, issue.title)}
                    className="w-full min-h-[36px] text-left text-[11px] text-oni-text-muted flex items-start gap-1.5 pt-0.5"
                  >
                    <span className={issue.severity === 'error' ? 'text-oni-heat shrink-0' : 'text-oni-warm shrink-0'}>
                      ●
                    </span>
                    <span className="min-w-0 flex-1">{issue.message}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Connectivity Audit Summary Card (Tappable Focus) */}
      {connectivityAudit.totalCount > 0 && (
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-oni-text-strong flex items-center gap-1.5">
              <Network className="w-3.5 h-3.5 text-oni-oxygen" />
              管口与管网连通巡检
            </span>
            <span className="font-mono tabular-nums text-oni-warm font-semibold">
              {connectivityAudit.totalCount} 项待核查
            </span>
          </div>
          <div className="space-y-1.5">
            {connectivityAudit.issues.slice(0, 8).map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() =>
                  focusCell(issue.x, issue.y, issue.layer as ConduitLayerType, issue.title)
                }
                className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-oni-border bg-oni-bg/50 text-left"
              >
                <div className="min-w-0">
                  <div
                    className={`text-xs font-semibold truncate ${
                      issue.severity === 'error' ? 'text-oni-heat' : 'text-oni-text-strong'
                    }`}
                  >
                    {issue.title}
                  </div>
                  <div className="text-[11px] text-oni-text-subtle truncate">{issue.message}</div>
                </div>
                <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-[11px] text-oni-oxygen shrink-0">
                  <Crosshair className="w-3.5 h-3.5" />
                  ({issue.x},{issue.y})
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Full BOM Summary Card */}
      {workbenchSync.bomRows.length > 0 && (
        <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-oni-text-strong">
              全量建造材料清单（含液池）
            </span>
            <span className="text-[11px] font-mono tabular-nums text-oni-text-subtle">
              共 {workbenchSync.bomRows.length} 项
            </span>
          </div>
          {(
            [
              { key: 'building', label: '设备' },
              { key: 'structure', label: '结构' },
              { key: 'conduit', label: '管线' },
              { key: 'liquid', label: '液池' },
            ] as const
          ).map((sec) => {
            const rows = workbenchSync.bomRows.filter((r) => r.category === sec.key);
            if (rows.length === 0) return null;
            return (
              <div key={sec.key} className="space-y-0.5">
                <div className="text-[11px] font-semibold text-oni-text-subtle">{sec.label}</div>
                {rows.map((r) => (
                  <div
                    key={`${r.category}-${r.materialId}`}
                    className="flex items-center justify-between text-xs py-1 border-b border-oni-border/50 last:border-0"
                  >
                    <span className="text-oni-text-body truncate pr-2">{r.name}</span>
                    <span className="font-mono tabular-nums font-semibold text-oni-text-strong shrink-0">
                      {formatMass(r.massKg)}
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      <div className="text-center text-xs text-oni-text-subtle px-2">
        移动端提供流畅预览、切图层、查房间养殖容量与导入导出；完整网格拖拽设计请使用 Web 桌面端或小黑盒 PC 端。
      </div>

      {/* Tap Detail Bottom Sheet (Building OR Room OR Cell Entity) */}
      {(selectedDef || selectedRoom || selectedCellReadout) && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-[2px]"
          onClick={() => {
            setSelectedBuilding(null);
            setSelectedRoom(null);
            setSelectedCellReadout(null);
          }}
        >
          <div
            className="w-full max-h-[75dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface p-4 space-y-3 overflow-y-auto pb-safe-hb"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-oni-text-strong">
                {selectedDef
                  ? selectedDef.name
                  : selectedRoom
                    ? `${selectedRoom.roomTypeName} · ${selectedRoom.tileCount} 格`
                    : selectedCellReadout?.title || ''}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedBuilding(null);
                  setSelectedRoom(null);
                  setSelectedCellReadout(null);
                }}
                aria-label="关闭详情"
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-oni-text-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedCellReadout && !selectedDef && !selectedRoom && (
              <div className="space-y-1.5 text-xs text-oni-text-body">
                <div className="font-mono tabular-nums text-oni-text-subtle">
                  {selectedCellReadout.subtitle}
                </div>
                {selectedCellReadout.detail && <div>{selectedCellReadout.detail}</div>}
              </div>
            )}

            {selectedDef && selectedBuilding && (
              <div className="space-y-2 text-xs text-oni-text-body">
                <div className="font-mono tabular-nums text-oni-text-subtle">
                  尺寸 {selectedDef.width}×{selectedDef.height} · 坐标 ({selectedBuilding.x},{' '}
                  {selectedBuilding.y}) · 建造规则 {selectedDef.buildRule}
                </div>
                {selectedDef.powerW ? (
                  <div>
                    功率：
                    <span className="font-mono font-semibold text-oni-power">
                      {selectedDef.powerW > 0 ? `${selectedDef.powerW} W` : `+${Math.abs(selectedDef.powerW)} W`}
                    </span>
                  </div>
                ) : null}
                <div>
                  建造配方：
                  <span className="text-oni-text-strong font-medium">
                    {formatConstructionRecipeSummary(
                      resolveBuildingConstruction(selectedDef).constructionSlots,
                      selectedBuilding.materialId,
                      matMap,
                      selectedBuilding.materialIds,
                    )}
                  </span>
                </div>
                {selectedBuilding.recipeQueue && selectedBuilding.recipeQueue.length > 0 && (() => {
                  const activeBMap = getActiveBuildingMap(enabledDlcs);
                  return (
                    <div className="space-y-1 rounded-lg border border-oni-oxygen/30 bg-oni-oxygen/5 p-2">
                      <div className="text-[11px] font-semibold text-oni-oxygen">
                        配方队列（{selectedBuilding.recipeQueue.filter((q) => q.enabled !== false).length} 项启用）
                      </div>
                      <div className="space-y-0.5 text-[11px]">
                        {selectedBuilding.recipeQueue.map((q) => {
                          const r = activeBMap[q.catalogBuildingId];
                          const label = r?.recipeLabel || r?.name || q.catalogBuildingId;
                          return (
                            <div
                              key={q.id}
                              className={`flex items-center justify-between gap-2 ${
                                q.enabled === false ? 'opacity-50 line-through' : ''
                              }`}
                            >
                              <span className="truncate">{label}</span>
                              <span className="font-mono text-[10px] shrink-0 text-oni-text-muted">
                                {q.mode === 'forever' ? '循环 ∞' : `${q.count} 次`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
                {selectedBuilding.plantedSeedId && (
                  <div>
                    已选植物：
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {getSeedEntryBySeedId(selectedBuilding.plantedSeedId)?.nameZh ||
                        selectedBuilding.plantedSeedId}
                    </span>
                  </div>
                )}
                {isTreeFilterableBuilding(selectedDef.id) &&
                  ((selectedBuilding.storageFilterTags &&
                    selectedBuilding.storageFilterTags.length > 0) ||
                    (hasAutomatableComponent(selectedDef.id) &&
                      selectedBuilding.automationOnly === false) ||
                    selectedBuilding.onlyFetchMarkedItems) && (
                    <div className="space-y-1 rounded-lg border border-oni-bio/30 bg-oni-bio/5 p-2">
                      <div className="text-[11px] font-semibold text-oni-bio flex items-center justify-between gap-2">
                        <span>物品筛选（同步 Mod）</span>
                        <span className="font-normal text-[10px] text-oni-text-muted">
                          {[
                            hasAutomatableComponent(selectedDef.id)
                              ? selectedBuilding.automationOnly === false
                                ? '允许人工搬运'
                                : '仅机械臂'
                              : null,
                            selectedBuilding.onlyFetchMarkedItems ? '仅扫地' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                      {selectedBuilding.storageFilterTags &&
                        selectedBuilding.storageFilterTags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {selectedBuilding.storageFilterTags.slice(0, 12).map((tag) => (
                              <span
                                key={tag}
                                className="px-1.5 py-0.5 rounded bg-oni-bg border border-oni-border text-[10px]"
                              >
                                {formatStorageTagZh(tag)}
                              </span>
                            ))}
                            {selectedBuilding.storageFilterTags.length > 12 && (
                              <span className="text-[10px] text-oni-text-subtle">
                                +{selectedBuilding.storageFilterTags.length - 12} 项
                              </span>
                            )}
                          </div>
                        )}
                    </div>
                  )}
                {(selectedDef.eruptionOffset || selectedDef.secondarySpoutOffsets) && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 space-y-0.5 text-[11px]">
                    <div className="font-semibold text-amber-500">间歇泉喷口信息</div>
                    {selectedDef.eruptionOffset && (
                      <div className="font-mono tabular-nums text-oni-text-body">
                        主喷口格：({selectedBuilding.x + selectedDef.eruptionOffset.dx},{' '}
                        {selectedBuilding.y + selectedDef.eruptionOffset.dy})
                        {selectedDef.eruptionMaxPressureKg
                          ? ` · 超压 ${selectedDef.eruptionMaxPressureKg}kg`
                          : ''}
                      </div>
                    )}
                    {selectedDef.emitRange === 2 && (
                      <div className="text-[10px] text-oni-text-muted">
                        5格十字优先顺序：1中 → 2下 → 3左 → 4右 → 5上
                      </div>
                    )}
                    {selectedBuilding.boundGeyserInstanceId && (() => {
                      const bound = availableGeyserInstances.find(
                        (g) => g.instanceId === selectedBuilding.boundGeyserInstanceId,
                      );
                      if (!bound) return null;
                      return (
                        <div className="text-oni-text-muted">
                          已绑定：{bound.customLabel || GEYSER_MAP[bound.geyserId]?.name || bound.geyserId}
                          （{bound.eruptionRateGs}g/s · {bound.geotunerCount}调谐）
                        </div>
                      );
                    })()}
                  </div>
                )}
                {selectedDef.objectLayer === 'door' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-oni-text-muted">门状态：</span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextOpen = !selectedBuilding.isOpen;
                        const updated = {
                          ...selectedBuilding,
                          isOpen: nextOpen || undefined,
                        };
                        setSelectedBuilding(updated);
                        onUpdateBlueprint({
                          ...doc,
                          buildings: doc.buildings.map((b) =>
                            b.uid === selectedBuilding.uid ? updated : b,
                          ),
                        });
                      }}
                      className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors ${
                        selectedBuilding.isOpen
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'border-oni-border bg-oni-bg text-oni-text-muted'
                      }`}
                    >
                      {selectedBuilding.isOpen ? '保持开启' : '默认 / 自动'}
                    </button>
                  </div>
                )}
                {selectedDef.note && <div className="text-oni-text-muted">{selectedDef.note}</div>}
              </div>
            )}

            {selectedRoom && (
              <div className="space-y-3 text-xs">
                <div className="font-mono tabular-nums text-oni-text-subtle">
                  包围盒 {selectedRoom.width}×{selectedRoom.height} · 空间 {selectedRoom.tileCount} 格
                  {selectedRoom.maxLiquidPoolTiles > 0
                    ? ` · 连续液池 ${selectedRoom.maxLiquidPoolTiles} 格`
                    : ''}
                </div>
                <div className="space-y-1.5">
                  <label className="block text-oni-text-muted font-semibold">切换养殖物种试算</label>
                  <select
                    value={activeRoomCritterId}
                    onChange={(e) =>
                      onUpdateBlueprint({
                        ...doc,
                        roomCritterPrefs: {
                          ...(doc.roomCritterPrefs || {}),
                          [selectedRoom.anchorKey]: e.target.value,
                        },
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-oni-border bg-oni-bg text-xs text-oni-text"
                  >
                    {activeCritters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.tilesPerCritter}格{c.isAquatic ? '水' : ''})
                      </option>
                    ))}
                  </select>
                </div>
                {activeRoomCap && (
                  <div className="p-3 rounded-xl border border-oni-border bg-oni-bg/60 flex items-center justify-between">
                    <span className="text-oni-text-muted">{activeRoomCap.basisLabel}</span>
                    <span className="text-base font-bold font-mono tabular-nums text-oni-bio">
                      满载 {activeRoomCap.maxCritters} 只
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {presetSheetOpen && BLUEPRINT_PRESETS.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center p-2"
          onClick={() => setPresetSheetOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[75dvh] rounded-2xl border border-oni-border bg-oni-surface shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-oni-border shrink-0">
              <div className="text-sm font-semibold text-oni-text-strong">
                内置示范蓝图 ({BLUEPRINT_PRESETS.length})
              </div>
              <button
                type="button"
                onClick={() => setPresetSheetOpen(false)}
                className="p-1.5 rounded-lg text-oni-text-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2 border-b border-oni-border shrink-0">
              {BLUEPRINT_PRESET_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setMobilePresetCat(cat.id)}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs whitespace-nowrap border ${
                    mobilePresetCat === cat.id
                      ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                      : 'bg-oni-bg border-oni-border text-oni-text-muted'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {BLUEPRINT_PRESETS.filter(
                (p) => mobilePresetCat === 'all' || p.category === mobilePresetCat,
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const built = p.build();
                    built.id = `bp-pre-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
                    onAddBlueprint(built);
                    setPresetSheetOpen(false);
                  }}
                  className="w-full text-left p-3 rounded-xl border border-oni-border bg-oni-bg/60 active:border-oni-oxygen"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-oni-text-strong truncate">
                      {p.name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-oni-text-subtle shrink-0">
                      {p.width}×{p.height}
                    </span>
                  </div>
                  <div className="text-[11px] text-oni-text-subtle mt-0.5 line-clamp-2">
                    {p.subtitle}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <BlueprintExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        doc={doc}
        defMap={defMap}
        activeOverlay={overlay}
        theme={resolvedTheme}
        roomAnalysis={roomAnalysis}
        powerAnalysis={powerAnalysis}
        bomRows={workbenchSync.bomRows}
        netPowerW={workbenchSync.analysis.netPowerW}
        netHeatKdtu={workbenchSync.analysis.netHeatKdtu}
        onImportBlueprint={onAddBlueprint}
        onCopyText={onCopyText}
        onReadClipboard={onReadClipboard}
        hideFileDownload={hideFileDownload}
      />
    </div>
  );
};
