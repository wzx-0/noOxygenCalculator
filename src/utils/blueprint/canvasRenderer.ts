import rawBpAtlasMap from '../../../shared/runtime/bp-atlas-map.json';
import {
  CONDUIT_VARIANT_SPECS,
  WIRE_TIER_SPECS,
  getGasVisualStyle,
  getLiquidVisualStyle,
} from '../../data/blueprintCatalog';
import {
  type BlueprintBuildingDef,
  type BlueprintBuildingInstance,
  type BlueprintConnectivityAudit,
  type BlueprintDocument,
  type BlueprintNoteColor,
  type BlueprintNoteInstance,
  type BlueprintOverlay,
  type BlueprintPlacementValidation,
  type BlueprintPortKind,
  type BlueprintRegionPayload,
  type BlueprintRotation,
  type BlueprintSelectedCellEntity,
  type ConduitLayerType,
  type ConduitVariantId,
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  type LiquidFillLevel,
} from '../../types/blueprint';
import type { ResolvedTheme } from '../../types/oni';
import { resolveEntityIcon } from '../entityIcons';
import {
  type BlueprintConduitEdge,
  type BlueprintDeleteTarget,
  cellKey,
  getEffectiveDimensions,
  getSolidCells,
  getTransformedPorts,
  isBlueprintBridgeLayer,
  isBlueprintSurfaceSensorLayer,
  parseCellKey,
  resolveModPlaceholderDef,
} from './geometry';
import {
  extractAutomationSetpointTag,
  getAutomationControlSpec,
  shouldShowSetpointPillInOverlay,
} from './automationSettings';
import {
  getPlantFootprint,
  getPlantOccupiedCells,
  getPlantRadiationSpec,
  getPlanterSpec,
  getSeedDisplayName,
  getSeedEntryBySeedId,
} from './plantRegistry';
import { formatStorageFilterBadge, isTreeFilterableBuilding } from './storageFilterCatalog';
import type { PipeFlowAnalysis } from './pipeFlowAnalyzer';

export { extractAutomationSetpointTag };
import type { BlueprintPowerAnalysis } from './powerAnalyzer';
import { type BlueprintRoomAnalysis, getRoomVisualStyle } from './roomAnalyzer';
import type { BlueprintRocketAnalysis } from './rocketAnalyzer';

export interface BlueprintCamera {
  offsetX: number;
  offsetY: number;
  tileSize: number;
}

export interface BlueprintMoveGhostItem {
  inst: BlueprintBuildingInstance;
  def: BlueprintBuildingDef;
  nx: number;
  ny: number;
  ok: boolean;
  conflictCells: Array<{ x: number; y: number }>;
}

export interface BlueprintRenderGhost {
  kind:
    | 'building'
    | 'conduit_path'
    | 'liquid_rect'
    | 'gas_rect'
    | 'tile_rect'
    | 'erase_rect'
    | 'selection_rect'
    | 'disconnect_edges'
    | 'plant'
    | 'critter'
    | 'delete_preview'
    | 'move_group'
    | 'region_paste'
    | 'measure'
    | 'note_place'
    | 'canvas_resize';
  def?: BlueprintBuildingDef;
  x?: number;
  y?: number;
  rotation?: BlueprintRotation;
  flippedX?: boolean;
  validation?: BlueprintPlacementValidation;
  path?: Array<{ x: number; y: number }>;
  conduitVariant?: ConduitVariantId;
  rect?: { x0: number; y0: number; x1: number; y1: number };
  hollow?: boolean;
  eraseCount?: number;
  liquidMaterialId?: string;
  liquidFillLevel?: LiquidFillLevel;
  gasMaterialId?: string;
  edges?: BlueprintConduitEdge[];
  entityId?: string;
  hanging?: boolean;
  wild?: boolean;
  strictMode?: boolean;
  blockedCells?: Array<{ x: number; y: number }>;
  invalidReason?: string;
  deleteTarget?: BlueprintDeleteTarget;
  deleteHintPrefix?: string;
  moveItems?: BlueprintMoveGhostItem[];
  region?: BlueprintRegionPayload;
  pasteConflictCells?: Array<{ x: number; y: number }>;
  pasteConflictCount?: number;
  /** Preview of automatic or dragged canvas boundary expansion/resize (in current doc grid coordinates) */
  expandPreview?: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    newWidth: number;
    newHeight: number;
    label?: string;
    isShrink?: boolean;
  };
}

export interface BlueprintRenderOptions {
  doc: BlueprintDocument;
  defMap: Record<string, BlueprintBuildingDef>;
  overlay: BlueprintOverlay;
  theme: ResolvedTheme;
  camera: BlueprintCamera;
  viewportWidth: number;
  viewportHeight: number;
  selectedUids?: Set<string>;
  selectedCellEntity?: BlueprintSelectedCellEntity | null;
  hoveredUid?: string | null;
  hoveredCell?: { x: number; y: number } | null;
  selectedRoomAnchor?: string | null;
  highlightedCircuitIndex?: number | null;
  focusMarker?: { x: number; y: number; label?: string } | null;
  roomAnalysis?: BlueprintRoomAnalysis | null;
  powerAnalysis?: BlueprintPowerAnalysis | null;
  connectivityAudit?: BlueprintConnectivityAudit | null;
  rocketAnalysis?: BlueprintRocketAnalysis | null;
  pipeFlowAnalysis?: PipeFlowAnalysis | null;
  /** When true in liquid/gas/conveyor overlays, render ONI-style animated pipe flow & closed-loop arrows */
  showPipeFlow?: boolean;
  /** Continuous animation phase [0, 1) for gliding pipe flow chevrons */
  flowAnimPhase?: number;
  ghost?: BlueprintRenderGhost | null;
  showGrid?: boolean;
  showCoordinates?: boolean;
  /** When false in conduit overlays (liquid/gas/power/automation/conveyor), hide bridges, pipe sensors, and port icons to reveal unobstructed routing lines */
  showOverlayBridgesAndPorts?: boolean;
  /** When false, hide custom canvas text remark tags */
  showNotes?: boolean;
  /** Opacity multiplier [0.15..1] for canvas text notes */
  noteOpacity?: number;
  showReachOverlay?: boolean;
  /** When true, draw geyser eruption spout cells, emitRange hints, and attach points (default true) */
  showGeyserSpouts?: boolean;
  onSpriteLoaded?: () => void;
}

// Shared sprite image cache across Canvas instances and offscreen PNG export
interface TrimmedSpriteMeta {
  img: HTMLImageElement;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

interface BpAtlasGridMeta {
  img: HTMLImageElement;
  ox: number;
  oy: number;
  cellPx: number;
}

interface BpAtlasMapDoc {
  schemaVersion: string;
  sheets: Array<{ url: string; w: number; h: number; v?: string }>;
  structSheet: { url: string; w: number; h: number; tilePx: number; cellPx: number; v?: string };
  sprites: Record<string, [number, number, number, number, number]>;
  tiles: Record<string, [number, number]>;
  conduits: Record<string, [number, number]>;
  ports: Record<string, [number, number, number, number]>;
}

const BP_ATLAS_MAP = rawBpAtlasMap as unknown as BpAtlasMapDoc;
const BP_ATLAS_REV = String(Object.keys(BP_ATLAS_MAP.sprites || {}).length);

function resolveBpSheetUrl(sheet: { url: string; w: number; h: number; v?: string }): string {
  const base = `./${sheet.url.replace(/^\/+/, '')}`;
  const tag = sheet.v ?? `${BP_ATLAS_REV}_${sheet.w}x${sheet.h}`;
  return `${base}?v=${encodeURIComponent(tag)}`;
}
const SPRITE_CACHE = new Map<string, TrimmedSpriteMeta | 'loading' | 'error'>();
const RAW_IMAGE_CACHE = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const SPRITE_LISTENERS = new Set<() => void>();

// Reusable offscreen buffer for compositing semi-transparent auto-tiled walls without double-alpha bleed seams
let TILE_LAYER_CANVAS: HTMLCanvasElement | null = null;
function getTileLayerCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || width <= 0 || height <= 0) return null;
  if (!TILE_LAYER_CANVAS) {
    TILE_LAYER_CANVAS = document.createElement('canvas');
  }
  if (TILE_LAYER_CANVAS.width !== width || TILE_LAYER_CANVAS.height !== height) {
    TILE_LAYER_CANVAS.width = width;
    TILE_LAYER_CANVAS.height = height;
  }
  return TILE_LAYER_CANVAS;
}

function notifySpriteListeners() {
  for (const cb of SPRITE_LISTENERS) cb();
  SPRITE_LISTENERS.clear();
}

function getOrLoadRawImage(url: string, onLoaded?: () => void): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const cached = RAW_IMAGE_CACHE.get(url);
  if (cached && cached !== 'loading' && cached !== 'error') {
    return cached;
  }
  if (onLoaded) SPRITE_LISTENERS.add(onLoaded);
  if (cached === 'loading' || cached === 'error') return null;
  RAW_IMAGE_CACHE.set(url, 'loading');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    RAW_IMAGE_CACHE.set(url, img);
    notifySpriteListeners();
  };
  img.onerror = () => {
    RAW_IMAGE_CACHE.set(url, 'error');
  };
  img.src = url;
  return null;
}

/** Load real-frame kanim building sprite from packed blueprint atlas (./a/bp0.webp, ./a/bp1.webp). */
function getOrLoadBpSprite(
  def: BlueprintBuildingDef | undefined,
  onLoaded?: () => void,
): TrimmedSpriteMeta | null {
  if (!def) return null;
  const entry = BP_ATLAS_MAP.sprites[def.id];
  if (!entry) return null;
  const [sheetIdx, sx, sy, sw, sh] = entry;
  const sheet = BP_ATLAS_MAP.sheets[sheetIdx];
  if (!sheet) return null;
  const img = getOrLoadRawImage(resolveBpSheetUrl(sheet), onLoaded);
  if (!img) return null;
  return { img, sx, sy, sw: Math.max(1, sw), sh: Math.max(1, sh) };
}

/** Load real ONI 4x4 auto-tile wall sub-atlas from packed ./a/bps.webp. */
function getOrLoadBpTileAtlas(
  def: BlueprintBuildingDef | undefined,
  onLoaded?: () => void,
): BpAtlasGridMeta | null {
  if (!def) return null;
  const entry = BP_ATLAS_MAP.tiles[def.id];
  if (!entry) return null;
  const img = getOrLoadRawImage(resolveBpSheetUrl(BP_ATLAS_MAP.structSheet), onLoaded);
  if (!img) return null;
  return { img, ox: entry[0], oy: entry[1], cellPx: BP_ATLAS_MAP.structSheet.cellPx };
}

/** Load real ONI 16-state (4x4 NESW) conduit/wire/ribbon/rail sub-atlas from packed ./a/bps.webp. */
function getOrLoadBpConduitAtlas(
  variant: ConduitVariantId,
  onLoaded?: () => void,
): BpAtlasGridMeta | null {
  const entry = BP_ATLAS_MAP.conduits[variant];
  if (!entry) return null;
  const img = getOrLoadRawImage(resolveBpSheetUrl(BP_ATLAS_MAP.structSheet), onLoaded);
  if (!img) return null;
  return { img, ox: entry[0], oy: entry[1], cellPx: BP_ATLAS_MAP.structSheet.cellPx };
}

/** Load authentic vanilla ONI overlay port sprite sub-rect from packed ./a/bps.webp. */
function getOrLoadBpPortIcon(
  kind: BlueprintPortKind,
  onLoaded?: () => void,
): TrimmedSpriteMeta | null {
  const key =
    kind === 'liquid_in' || kind === 'gas_in' || kind === 'conveyor_in'
      ? 'in'
      : kind === 'liquid_out' || kind === 'gas_out' || kind === 'conveyor_out'
        ? 'out'
        : kind;
  const entry = BP_ATLAS_MAP.ports[key];
  if (!entry) return null;
  const img = getOrLoadRawImage(resolveBpSheetUrl(BP_ATLAS_MAP.structSheet), onLoaded);
  if (!img) return null;
  return { img, sx: entry[0], sy: entry[1], sw: entry[2], sh: entry[3] };
}

/**
 * Compute tight opaque bounding box (alpha >= 180) once per loaded icon so ONI's
 * transparent UI margins and soft 30%-opacity oval drop shadow are excluded.
 */
function computeTrimmedSprite(img: HTMLImageElement): TrimmedSpriteMeta {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (w <= 0 || h <= 0 || typeof document === 'undefined') {
    return { img, sx: 0, sy: 0, sw: Math.max(1, w), sh: Math.max(1, h) };
  }
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return { img, sx: 0, sy: 0, sw: w, sh: h };
    g.drawImage(img, 0, 0, w, h);
    const data = g.getImageData(0, 0, w, h).data;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowOff + x * 4 + 3] >= 180) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX >= minX && maxY >= minY) {
      return { img, sx: minX, sy: minY, sw: maxX - minX + 1, sh: maxY - minY + 1 };
    }
  } catch {
    // Tainted/unsupported canvas fallback: draw full image
  }
  return { img, sx: 0, sy: 0, sw: w, sh: h };
}

function getOrLoadResolvedSprite(
  category: 'building' | 'plant' | 'critter' | 'geyser',
  id: string,
  explicitIconKey: string | undefined,
  onLoaded?: () => void,
): TrimmedSpriteMeta | null {
  if (!id || typeof Image === 'undefined') return null;
  const resolved = resolveEntityIcon(category, id, explicitIconKey);
  if (!resolved.url) return null;

  if (resolved.atlas) {
    const a = resolved.atlas;
    const img = getOrLoadRawImage(a.url, onLoaded);
    if (!img) return null;
    if (a.trim) {
      return {
        img,
        sx: a.x + a.trim[0],
        sy: a.y + a.trim[1],
        sw: Math.max(1, a.trim[2]),
        sh: Math.max(1, a.trim[3]),
      };
    }
    return { img, sx: a.x, sy: a.y, sw: Math.max(1, a.w), sh: Math.max(1, a.h) };
  }

  const cacheKey = resolved.iconKey;
  const cached = SPRITE_CACHE.get(cacheKey);
  if (cached && cached !== 'loading' && cached !== 'error') {
    return cached;
  }
  if (onLoaded) SPRITE_LISTENERS.add(onLoaded);
  if (cached === 'loading' || cached === 'error') return null;

  SPRITE_CACHE.set(cacheKey, 'loading');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    SPRITE_CACHE.set(cacheKey, computeTrimmedSprite(img));
    notifySpriteListeners();
  };
  img.onerror = () => {
    SPRITE_CACHE.set(cacheKey, 'error');
  };
  img.src = resolved.url;
  return null;
}

// Buildings whose icon atlas sprite is cleaner / truer in proportion than the narrow kanim frame
const PREFER_ICON_SPRITE_IDS = new Set<string>(['underwater_milk_feeder']);

function getOrLoadTrimmedSprite(
  def: BlueprintBuildingDef | undefined,
  onLoaded?: () => void,
): TrimmedSpriteMeta | null {
  if (!def || typeof Image === 'undefined') return null;
  if (PREFER_ICON_SPRITE_IDS.has(def.id)) {
    const iconMeta = getOrLoadResolvedSprite('building', def.id, def.iconKey, onLoaded);
    if (iconMeta) return iconMeta;
  }
  // Prefer authentic in-world kanim animation frame when extracted
  const bpMeta = getOrLoadBpSprite(def, onLoaded);
  if (bpMeta) return bpMeta;
  if (def.geyserId) {
    return getOrLoadResolvedSprite('geyser', def.geyserId, def.iconKey, onLoaded);
  }
  return getOrLoadResolvedSprite('building', def.id, def.iconKey, onLoaded);
}

function getOrLoadTrimmedEntityIcon(
  kind: 'plant' | 'critter',
  id: string,
  onLoaded?: () => void,
): TrimmedSpriteMeta | null {
  return getOrLoadResolvedSprite(kind, id, undefined, onLoaded);
}

const TALL_PLANT_HEIGHT_TILES: Record<string, number> = {
  plant_lura: 1.85,
  plant_pincha_pepper: 2.88,
  plant_dasha_saltvine: 1.82,
  plant_dewdripper: 1.82,
  plant_sleet_wheat: 1.08,
  plant_bristle_blossom: 1.85,
  plant_mealwood: 1.85,
  plant_dusk_cap: 1.78,
  plant_bog_bucket: 1.82,
  plant_nosh_sprout: 1.84,
  plant_mimika_bud: 1.72,
  plant_aquatic_kelp: 1.86,
  plant_tublia: 1.48,
  plant_wheezewort: 1.86,
  plant_sweatcorn: 1.82,
  plant_pikeapple_bush: 1.72,
  plant_thimble_reed: 2.76,
  plant_balm_lily: 1.80,
  plant_oxyfern: 1.62,
  plant_sodicane: 1.82,
  plant_plume_squash: 1.78,
  plant_ovagro_vine: 1.55,
  plant_waterweed: 1.72,
  plant_seakomb: 1.55,
  plant_hydrocactus: 1.38,
  plant_grubfruit: 1.48,
  plant_spindly_grubfruit: 1.48,
  plant_alveo_vera: 1.08,
  plant_gas_grass: 1.08,
  plant_sherberry: 1.06,
  plant_snactus: 1.06,
  plant_mussel_sprout: 1.04,
};

// Multi-tile plants whose sprite spans >1 tile horizontally/vertically
const MULTI_TILE_PLANT_SPECS: Record<
  string,
  { widthTiles: number; heightTiles: number; anchor: 'bottom_left' | 'bottom_center' }
> = {
  // 2×2 Starnacle / Urchin anchored on bottom-left cell of 2×2 Large Backwall Planter Box
  plant_starnacle: { widthTiles: 1.92, heightTiles: 1.92, anchor: 'bottom_left' },
  plant_pinpoket: { widthTiles: 1.92, heightTiles: 1.92, anchor: 'bottom_left' },
  // 3×2/3×3/3×4 large plants anchored on center cell of 3×1 Wide Hydroponic Tile
  plant_flue_coral: { widthTiles: 2.85, heightTiles: 1.85, anchor: 'bottom_center' },
  plant_clampum: { widthTiles: 2.65, heightTiles: 2.75, anchor: 'bottom_center' },
  plant_gum_palm: { widthTiles: 2.85, heightTiles: 3.75, anchor: 'bottom_center' },
  plant_megafrond: { widthTiles: 2.75, heightTiles: 2.80, anchor: 'bottom_center' },
  // 3×3 trees anchored at center trunk cell
  plant_arbor_tree: { widthTiles: 2.90, heightTiles: 2.85, anchor: 'bottom_center' },
  plant_bonbon_tree: { widthTiles: 2.90, heightTiles: 2.90, anchor: 'bottom_center' },
};

// Authentic visual tile dimensions for critters (especially 2-tile / aquatic / large species)
const CRITTER_VISUAL_SIZE_TILES: Record<string, { w: number; h: number }> = {
  pacu: { w: 1.0, h: 0.95 },
  tropical_pacu: { w: 1.0, h: 0.95 },
  gulp_fish: { w: 1.0, h: 0.95 },
  glo_squid: { w: 1.45, h: 1.85 },
  beakon: { w: 1.38, h: 1.18 },
  slogo: { w: 1.18, h: 0.92 },
  glidgo: { w: 1.18, h: 0.92 },
  spigot_seal: { w: 1.55, h: 1.12 },
  bammoth: { w: 1.88, h: 1.88 },
  regal_bammoth: { w: 1.88, h: 1.88 },
  lumb: { w: 1.88, h: 1.55 },
  leafy_lumb: { w: 1.88, h: 1.55 },
  rhex: { w: 1.78, h: 1.78 },
  jawbo: { w: 1.88, h: 1.48 },
};

function drawPlantRadiationPreview(
  ctx: CanvasRenderingContext2D,
  plantId: string,
  gx: number,
  gy: number,
  camera: BlueprintCamera,
  theme: 'light' | 'dark',
) {
  const radSpec = getPlantRadiationSpec(plantId);
  if (!radSpec) return;
  const ts = camera.tileSize;
  const cx = camera.offsetX + (gx + 0.5) * ts;
  const cy = camera.offsetY + (gy + 0.5) * ts;
  const rx = (radSpec.radiusX + 0.5) * ts;
  const ry = (radSpec.radiusY + 0.5) * ts;

  ctx.save();
  // Soft radial falloff halo matching ONI ColdBreather RadiationEmitter (emitRadius = 6, 480 rads)
  const grad = ctx.createRadialGradient(cx, cy, ts * 0.25, cx, cy, Math.max(rx, ry));
  if (theme === 'dark') {
    grad.addColorStop(0, 'rgba(132, 204, 22, 0.22)');
    grad.addColorStop(0.55, 'rgba(132, 204, 22, 0.10)');
    grad.addColorStop(1, 'rgba(132, 204, 22, 0.01)');
  } else {
    grad.addColorStop(0, 'rgba(101, 163, 13, 0.20)');
    grad.addColorStop(0.55, 'rgba(101, 163, 13, 0.08)');
    grad.addColorStop(1, 'rgba(101, 163, 13, 0.01)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme === 'dark' ? 'rgba(163, 230, 53, 0.72)' : 'rgba(77, 124, 15, 0.68)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (ts >= 18) {
    const label = `辐射 ${radSpec.emitRads} rad · 半径 ${radSpec.radiusX} 格`;
    ctx.font = '600 10px "JetBrains Mono", "PingFang SC", sans-serif';
    const tw = ctx.measureText(label).width + 10;
    const th = 16;
    const lx = cx - tw / 2;
    const ly = cy - ry + 4;
    ctx.fillStyle = theme === 'dark' ? 'rgba(15, 23, 10, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = theme === 'dark' ? 'rgba(163, 230, 53, 0.55)' : 'rgba(77, 124, 15, 0.5)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, lx, ly, tw, th, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme === 'dark' ? '#BEF264' : '#3F6212';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, ly + th / 2 + 0.5);
  }
  ctx.restore();
}

function getPlantBoundsRect(
  plantId: string,
  gx: number,
  gy: number,
  hanging: boolean | undefined,
  cellsOverride?: Array<{ x: number; y: number }>,
): { minX: number; minY: number; w: number; h: number } {
  const cells =
    cellsOverride && cellsOverride.length > 0
      ? cellsOverride
      : getPlantOccupiedCells(plantId, gx, gy, hanging);
  let minX = cells[0].x;
  let maxX = cells[0].x;
  let minY = cells[0].y;
  let maxY = cells[0].y;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }
  return { minX, minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function drawPlantPreview(
  ctx: CanvasRenderingContext2D,
  plantId: string,
  gx: number,
  gy: number,
  camera: BlueprintCamera,
  alpha: number,
  hanging?: boolean,
  wild?: boolean,
  onLoaded?: () => void,
) {
  const ts = camera.tileSize;
  const meta = getOrLoadTrimmedEntityIcon('plant', plantId, onLoaded);
  ctx.save();
  ctx.globalAlpha = alpha;
  const px = camera.offsetX + gx * ts;
  const py = camera.offsetY + gy * ts;

  if (meta) {
    const multiSpec = MULTI_TILE_PLANT_SPECS[plantId];
    if (multiSpec) {
      const boxW = multiSpec.widthTiles * ts;
      const boxH = multiSpec.heightTiles * ts;
      const scale = Math.min(boxW / meta.sw, boxH / meta.sh);
      const dw = meta.sw * scale;
      const dh = meta.sh * scale;
      if (multiSpec.anchor === 'bottom_left') {
        // Anchored at bottom-left cell (gx, gy) of a 2×2 box spanning [gx..gx+2, gy-1..gy+1]
        const spanW = Math.ceil(multiSpec.widthTiles) * ts;
        const spanH = Math.ceil(multiSpec.heightTiles) * ts;
        const dx = px + (spanW - dw) / 2;
        const dy = py + ts - spanH + (spanH - dh) / 2;
        ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, dx, dy, dw, dh);
      } else {
        const dx = px + (ts - dw) / 2;
        const dy = hanging ? py : py + ts - dh;
        ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, dx, dy, dw, dh);
      }
    } else {
      const fp = getPlantFootprint(plantId);
      const heightTiles = TALL_PLANT_HEIGHT_TILES[plantId] ?? Math.max(1.05, fp.heightTiles - 0.14);
      const maxH = heightTiles * ts;
      const maxW =
        (fp.heightTiles >= 3 ? 1.55 : fp.heightTiles >= 2 ? 1.28 : 1.05) * ts;
      const scale = Math.min(maxW / meta.sw, maxH / meta.sh);
      const dw = meta.sw * scale;
      const dh = meta.sh * scale;
      const dx = px + (ts - dw) / 2;
      const dy = hanging ? py : py + ts - dh;
      ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, dx, dy, dw, dh);
    }
  } else {
    ctx.fillStyle = wild ? '#65A30D' : '#16A34A';
    ctx.beginPath();
    ctx.arc(px + ts * 0.5, py + ts * 0.5, Math.max(4, ts * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCritterPreview(
  ctx: CanvasRenderingContext2D,
  critterId: string,
  gx: number,
  gy: number,
  camera: BlueprintCamera,
  alpha: number,
  flippedX?: boolean,
  onLoaded?: () => void,
) {
  const ts = camera.tileSize;
  const meta = getOrLoadTrimmedEntityIcon('critter', critterId, onLoaded);
  ctx.save();
  ctx.globalAlpha = alpha;
  const px = camera.offsetX + gx * ts;
  const py = camera.offsetY + gy * ts;

  if (meta) {
    const sizeSpec = CRITTER_VISUAL_SIZE_TILES[critterId] ?? { w: 0.92, h: 0.92 };
    const maxW = sizeSpec.w * ts;
    const maxH = sizeSpec.h * ts;
    const scale = Math.min(maxW / meta.sw, maxH / meta.sh);
    const dw = meta.sw * scale;
    const dh = meta.sh * scale;
    const cx = px + ts * 0.5;
    const cy = py + ts - Math.max(1, ts * 0.04) - dh / 2;
    ctx.translate(cx, cy);
    if (flippedX) ctx.scale(-1, 1);
    ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(px + ts * 0.5, py + ts * 0.62, Math.max(4, ts * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function getOrLoadBuildingSprite(
  def: BlueprintBuildingDef,
  onLoaded?: () => void,
): HTMLImageElement | null {
  return getOrLoadTrimmedSprite(def, onLoaded)?.img ?? null;
}

function getThemePalette(theme: ResolvedTheme) {
  if (theme === 'dark') {
    return {
      canvasBg: '#0D1118',
      boardBg: '#121721',
      gridMinor: 'rgba(148, 163, 184, 0.11)',
      gridMajor: 'rgba(148, 163, 184, 0.24)',
      boardBorder: '#3E4A5F',
      coordText: '#7B8AA3',
      textStrong: '#F8FAFC',
      textMuted: '#94A3B8',
      cardFill: 'rgba(30, 36, 46, 0.90)',
      cardStroke: 'rgba(148, 163, 184, 0.35)',
      dimOverlay: 0.24,
    };
  }
  return {
    canvasBg: '#E8EEF5',
    boardBg: '#F8FAFC',
    gridMinor: 'rgba(15, 23, 42, 0.08)',
    gridMajor: 'rgba(15, 23, 42, 0.18)',
    boardBorder: '#94A3B8',
    coordText: '#64748B',
    textStrong: '#0F172A',
    textMuted: '#475569',
    cardFill: 'rgba(255, 255, 255, 0.92)',
    cardStroke: 'rgba(15, 23, 42, 0.24)',
    dimOverlay: 0.26,
  };
}

function isPortRelevantToOverlay(kind: BlueprintPortKind, overlay: BlueprintOverlay): boolean {
  if (overlay === 'all' || overlay === 'room') return false;
  if (overlay === 'liquid') return kind === 'liquid_in' || kind === 'liquid_out';
  if (overlay === 'gas') return kind === 'gas_in' || kind === 'gas_out';
  if (overlay === 'power')
    return kind === 'power_in' || kind === 'power_out' || kind === 'power_joint';
  if (overlay === 'automation')
    return kind === 'logic_in' || kind === 'logic_out' || kind === 'logic_reset';
  if (overlay === 'conveyor') return kind === 'conveyor_in' || kind === 'conveyor_out';
  return false;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawTileVisual(
  ctx: CanvasRenderingContext2D,
  def: BlueprintBuildingDef,
  px: number,
  py: number,
  w: number,
  h: number,
  ts: number,
  theme: ResolvedTheme,
) {
  const pad = Math.max(0.5, ts * 0.03);
  const x = px + pad;
  const y = py + pad;
  const sw = w * ts - pad * 2;
  const sh = h * ts - pad * 2;
  const s = sw;

  if (def.id === 'mesh_tile') {
    ctx.strokeStyle = theme === 'dark' ? '#94A3B8' : '#475569';
    ctx.lineWidth = Math.max(1.2, ts * 0.07);
    ctx.strokeRect(x, y, s, s);
    ctx.strokeStyle = theme === 'dark' ? 'rgba(148,163,184,0.55)' : 'rgba(71,85,105,0.55)';
    ctx.lineWidth = Math.max(0.8, ts * 0.04);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + s, y + s);
    ctx.moveTo(x + s, y);
    ctx.lineTo(x, y + s);
    ctx.stroke();
    return;
  }

  if (def.id === 'airflow_tile') {
    ctx.fillStyle = theme === 'dark' ? 'rgba(13, 148, 136, 0.35)' : 'rgba(13, 148, 136, 0.25)';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = '#0D9488';
    ctx.lineWidth = Math.max(1.2, ts * 0.06);
    ctx.strokeRect(x, y, s, s);
    // 4 circular air holes
    ctx.fillStyle = theme === 'dark' ? '#0D1118' : '#F8FAFC';
    const r = Math.max(1.2, s * 0.12);
    for (const ox of [0.3, 0.7]) {
      for (const oy of [0.3, 0.7]) {
        ctx.beginPath();
        ctx.arc(x + s * ox, y + s * oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (def.id === 'insulated_tile') {
    ctx.fillStyle = theme === 'dark' ? '#78350F' : '#B45309';
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = theme === 'dark' ? '#92400E' : '#D97706';
    const inset = s * 0.16;
    ctx.fillRect(x + inset, y + inset, s - inset * 2, s - inset * 2);
    ctx.strokeStyle = theme === 'dark' ? '#F59E0B' : '#78350F';
    ctx.lineWidth = Math.max(1, ts * 0.05);
    ctx.strokeRect(x, y, s, s);
    return;
  }

  if (def.id === 'metal_tile') {
    ctx.fillStyle = theme === 'dark' ? '#1E3A5F' : '#0284C7';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = Math.max(1, ts * 0.05);
    ctx.strokeRect(x, y, s, s);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.2, y + s * 0.8);
    ctx.lineTo(x + s * 0.8, y + s * 0.2);
    ctx.stroke();
    return;
  }

  if (def.id === 'window_tile') {
    ctx.fillStyle = theme === 'dark' ? 'rgba(56, 189, 248, 0.28)' : 'rgba(56, 189, 248, 0.32)';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = Math.max(1.2, ts * 0.06);
    ctx.strokeRect(x, y, s, s);
    return;
  }

  if (def.id === 'farm_tile' || def.id === 'hydroponic_tile' || def.id === 'wide_farm_tile') {
    ctx.fillStyle = def.id === 'farm_tile' ? '#4D7C0F' : '#15803D';
    ctx.fillRect(x, y, sw, sh * 0.42);
    ctx.fillStyle = theme === 'dark' ? '#334155' : '#64748B';
    ctx.fillRect(x, y + sh * 0.42, sw, sh * 0.58);
    ctx.strokeStyle = theme === 'dark' ? '#94A3B8' : '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'snow_tile') {
    ctx.fillStyle = theme === 'dark' ? '#CBD5E1' : '#E2E8F0';
    ctx.fillRect(x, y, sw, sh);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'wood_tile') {
    ctx.fillStyle = theme === 'dark' ? '#78350F' : '#B45309';
    ctx.fillRect(x, y, sw, sh);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'rubber_tile') {
    ctx.fillStyle = theme === 'dark' ? '#3F3F46' : '#52525B';
    ctx.fillRect(x, y, sw, sh);
    ctx.strokeStyle = '#A1A1AA';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'plastic_tile') {
    ctx.fillStyle = theme === 'dark' ? '#1E293B' : '#CBD5E1';
    ctx.fillRect(x, y, sw, sh);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = Math.max(1, ts * 0.05);
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'carpet_tile') {
    ctx.fillStyle = theme === 'dark' ? '#881337' : '#BE123C';
    ctx.fillRect(x, y, sw, sh * 0.35);
    ctx.fillStyle = theme === 'dark' ? '#475569' : '#94A3B8';
    ctx.fillRect(x, y + sh * 0.35, sw, sh * 0.65);
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'storage_tile') {
    ctx.fillStyle = theme === 'dark' ? '#334155' : '#64748B';
    ctx.fillRect(x, y, sw, sh);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + sw * 0.16, y + sh * 0.16, sw * 0.68, sh * 0.68);
    return;
  }

  if (def.id === 'floor_switch') {
    ctx.fillStyle = theme === 'dark' ? '#1E293B' : '#475569';
    ctx.fillRect(x, y, sw, sh);
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(x + sw * 0.15, y, sw * 0.7, Math.max(2.5, sh * 0.22));
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'hep_bridge_tile' || def.id === 'travel_tube_wall_bridge') {
    ctx.fillStyle = theme === 'dark' ? '#334155' : '#64748B';
    ctx.fillRect(x, y, sw, sh);
    ctx.strokeStyle = def.id === 'hep_bridge_tile' ? '#4ADE80' : '#38BDF8';
    ctx.lineWidth = Math.max(1.2, ts * 0.06);
    ctx.strokeRect(x, y, sw, sh);
    return;
  }

  if (def.id === 'heavi_joint_plate_20kw' || def.id === 'heavi_joint_plate_50kw') {
    ctx.fillStyle = def.id === 'heavi_joint_plate_50kw' ? '#7C2D12' : '#9A3412';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = Math.max(1.2, ts * 0.07);
    ctx.strokeRect(x + s * 0.15, y + s * 0.15, s * 0.7, s * 0.7);
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.5, Math.max(2, s * 0.16), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (def.id === 'natural_tile') {
    ctx.fillStyle = theme === 'dark' ? '#78350F' : '#A16207';
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = theme === 'dark' ? 'rgba(217, 119, 6, 0.28)' : 'rgba(120, 53, 15, 0.22)';
    ctx.fillRect(x + s * 0.14, y + s * 0.18, s * 0.28, s * 0.22);
    ctx.fillRect(x + s * 0.58, y + s * 0.56, s * 0.26, s * 0.24);
    ctx.fillStyle = theme === 'dark' ? 'rgba(254, 243, 199, 0.18)' : 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x + s * 0.52, y + s * 0.2, s * 0.2, s * 0.16);
    ctx.strokeStyle = theme === 'dark' ? '#B45309' : '#78350F';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    return;
  }

  if (def.id === 'neutronium') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = Math.max(1, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.15, y + s * 0.85);
    ctx.lineTo(x + s * 0.85, y + s * 0.15);
    ctx.moveTo(x + s * 0.15, y + s * 0.45);
    ctx.lineTo(x + s * 0.45, y + s * 0.15);
    ctx.moveTo(x + s * 0.55, y + s * 0.85);
    ctx.lineTo(x + s * 0.85, y + s * 0.55);
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    return;
  }

  // Default solid tile (stone/bunker)
  ctx.fillStyle =
    def.id === 'bunker_tile'
      ? theme === 'dark'
        ? '#334155'
        : '#475569'
      : theme === 'dark'
        ? '#475569'
        : '#94A3B8';
  ctx.fillRect(x, y, s, s);
  ctx.strokeStyle = theme === 'dark' ? '#64748B' : '#475569';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, s, s);
  // Subtle brick seam
  ctx.strokeStyle = theme === 'dark' ? 'rgba(15,23,42,0.4)' : 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.5);
  ctx.lineTo(x + s, y + s * 0.5);
  ctx.stroke();
}

function drawDoorVisual(
  ctx: CanvasRenderingContext2D,
  def: BlueprintBuildingDef,
  px: number,
  py: number,
  w: number,
  h: number,
  ts: number,
  theme: ResolvedTheme,
  isOpen?: boolean,
) {
  const pw = w * ts;
  const ph = h * ts;
  const pad = Math.max(1.5, ts * 0.08);
  const color = isOpen ? '#10B981' : def.schematicColor || '#0EA5E9';

  if (isOpen) {
    ctx.fillStyle =
      theme === 'dark' ? 'rgba(16, 185, 129, 0.09)' : 'rgba(16, 185, 129, 0.08)';
    ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

    ctx.strokeStyle = theme === 'dark' ? 'rgba(16, 185, 129, 0.5)' : 'rgba(5, 150, 105, 0.48)';
    ctx.lineWidth = Math.max(1, ts * 0.05);
    ctx.save();
    ctx.setLineDash([Math.max(2, ts * 0.14), Math.max(2, ts * 0.12)]);
    ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
    ctx.restore();

    ctx.fillStyle = color;
    if (h >= w) {
      const capH = Math.max(3, ts * 0.2);
      ctx.fillRect(px + pad * 0.6, py + pad * 0.4, pw - pad * 1.2, capH);
      ctx.fillRect(px + pad * 0.6, py + ph - pad * 0.4 - capH, pw - pad * 1.2, capH);
    } else {
      const capW = Math.max(3, ts * 0.2);
      ctx.fillRect(px + pad * 0.4, py + pad * 0.6, capW, ph - pad * 1.2);
      ctx.fillRect(px + pw - pad * 0.4 - capW, py + pad * 0.6, capW, ph - pad * 1.2);
    }
    return;
  }

  ctx.fillStyle =
    def.id === 'pneumatic_door'
      ? theme === 'dark'
        ? 'rgba(14, 165, 233, 0.18)'
        : 'rgba(14, 165, 233, 0.16)'
      : theme === 'dark'
        ? 'rgba(217, 119, 6, 0.35)'
        : 'rgba(217, 119, 6, 0.28)';
  ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, ts * 0.08);
  ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);

  // Horizontal/vertical door bars
  ctx.strokeStyle = theme === 'dark' ? 'rgba(226,232,240,0.65)' : 'rgba(15,23,42,0.5)';
  ctx.lineWidth = Math.max(1, ts * 0.04);
  if (h >= w) {
    const bars = 4;
    for (let i = 1; i < bars; i++) {
      const by = py + (ph * i) / bars;
      ctx.beginPath();
      ctx.moveTo(px + pad * 1.6, by);
      ctx.lineTo(px + pw - pad * 1.6, by);
      ctx.stroke();
    }
  } else {
    const bars = 4;
    for (let i = 1; i < bars; i++) {
      const bx = px + (pw * i) / bars;
      ctx.beginPath();
      ctx.moveTo(bx, py + pad * 1.6);
      ctx.lineTo(bx, py + ph - pad * 1.6);
      ctx.stroke();
    }
  }
}

function drawPortBadge(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  kind: BlueprintPortKind,
  camera: BlueprintCamera,
  emphasized: boolean,
  onSpriteLoaded?: () => void,
) {
  const ts = camera.tileSize;
  const cx = camera.offsetX + (wx + 0.5) * ts;
  const cy = camera.offsetY + (wy + 0.5) * ts;
  const size = Math.max(10, ts * (emphasized ? 0.62 : 0.44));
  const left = cx - size / 2;
  const top = cy - size / 2;

  ctx.save();
  const portMeta = getOrLoadBpPortIcon(kind, onSpriteLoaded);
  if (portMeta) {
    ctx.drawImage(
      portMeta.img,
      portMeta.sx,
      portMeta.sy,
      portMeta.sw,
      portMeta.sh,
      left,
      top,
      size,
      size,
    );
    // Crisp dark hairline around white/light outer frame so it pops on light backgrounds
    ctx.strokeStyle =
      kind === 'liquid_in' || kind === 'gas_in' || kind === 'conveyor_in'
        ? 'rgba(15, 23, 42, 0.72)'
        : 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = Math.max(0.8, size * 0.04);
    ctx.strokeRect(left, top, size, size);
    ctx.restore();
    return;
  }

  // Crisp vanilla-style fallback while port icon loads
  const isIn = kind === 'liquid_in' || kind === 'gas_in' || kind === 'conveyor_in';
  const isOut = kind === 'liquid_out' || kind === 'gas_out' || kind === 'conveyor_out';
  const frameColor = isIn
    ? '#FFFFFF'
    : isOut || kind === 'power_out' || kind === 'logic_out'
      ? '#4AE07A'
      : kind === 'power_in'
        ? '#FACC15'
        : kind === 'power_joint'
          ? '#FB923C'
          : '#F25555';

  ctx.fillStyle = '#080A0C';
  ctx.strokeStyle = frameColor;
  ctx.lineWidth = Math.max(1.5, size * 0.11);
  ctx.fillRect(left, top, size, size);
  ctx.strokeRect(left, top, size, size);
  if (isIn) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(left - 0.5, top - 0.5, size + 1, size + 1);
  }
  ctx.fillStyle = frameColor;
  if (isIn || isOut) {
    const aw = size * 0.28;
    ctx.beginPath();
    if (isIn) {
      ctx.moveTo(cx, cy + size * 0.16);
      ctx.lineTo(cx - aw, cy - size * 0.12);
      ctx.lineTo(cx + aw, cy - size * 0.12);
    } else {
      ctx.moveTo(cx, cy - size * 0.24);
      ctx.lineTo(cx - aw, cy + size * 0.06);
      ctx.lineTo(cx + aw, cy + size * 0.06);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawConduitLayer(
  ctx: CanvasRenderingContext2D,
  doc: BlueprintDocument,
  layer: ConduitLayerType,
  camera: BlueprintCamera,
  alpha: number,
  powerAnalysis?: BlueprintPowerAnalysis | null,
  highlightOverload?: boolean,
  onSpriteLoaded?: () => void,
  highlightedCircuitIndex?: number | null,
) {
  const cells = doc.conduits[layer];
  if (!cells) return;
  const entries = Object.entries(cells);
  if (entries.length === 0) return;

  const ts = camera.tileSize;
  const scale = ts / 32;
  const hasCircuitFilter =
    layer === 'power' &&
    highlightedCircuitIndex !== null &&
    highlightedCircuitIndex !== undefined &&
    Boolean(powerAnalysis);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const [k, cell] of entries) {
    const spec = CONDUIT_VARIANT_SPECS[cell.variant];
    if (!spec) continue;
    const { x, y } = parseCellKey(k);
    const cx = camera.offsetX + (x + 0.5) * ts;
    const cy = camera.offsetY + (y + 0.5) * ts;
    const half = ts * 0.5;
    const lw = Math.max(1.8, spec.lineWidth * scale);

    const cellCircuitIdx =
      hasCircuitFilter && powerAnalysis ? powerAnalysis.cellToCircuitIndex[k] : undefined;
    const isHighlightedCircuitCell =
      hasCircuitFilter && cellCircuitIdx === highlightedCircuitIndex;
    ctx.globalAlpha = hasCircuitFilter ? (isHighlightedCircuitCell ? 1.0 : alpha * 0.28) : alpha;

    const drawSegments = (strokeStyle: string, width: number, dashed?: number[]) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = width;
      ctx.setLineDash(dashed || []);
      ctx.beginPath();
      const mask = cell.connections;
      if (mask === 0) {
        ctx.arc(cx, cy, width * 0.42, 0, Math.PI * 2);
      } else {
        if (mask & DIR_N) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, cy - half);
        }
        if (mask & DIR_E) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + half, cy);
        }
        if (mask & DIR_S) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, cy + half);
        }
        if (mask & DIR_W) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx - half, cy);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // Highlighted circuit luminous halo
    if (isHighlightedCircuitCell) {
      drawSegments('rgba(0, 210, 255, 0.72)', lw + 7 * scale);
    }

    // Overload red halo on Power overlay
    if (layer === 'power' && highlightOverload && powerAnalysis) {
      const cIdx = powerAnalysis.cellToCircuitIndex[k];
      if (cIdx !== undefined && powerAnalysis.circuits[cIdx]?.isOverloaded) {
        drawSegments('rgba(239, 68, 68, 0.55)', lw + 5 * scale);
      }
    }

    // Prefer authentic 16-state ONI conduit/wire/ribbon/rail sub-atlas when loaded
    const atlas = getOrLoadBpConduitAtlas(cell.variant, onSpriteLoaded);
    if (atlas) {
      const mask = cell.connections & 15;
      const col = mask & 3;
      const row = (mask >> 2) & 3;
      const { cellPx } = atlas;
      const tx = camera.offsetX + x * ts;
      const ty = camera.offsetY + y * ts;
      ctx.drawImage(
        atlas.img,
        atlas.ox + col * cellPx,
        atlas.oy + row * cellPx,
        cellPx,
        cellPx,
        tx,
        ty,
        ts,
        ts,
      );
      continue;
    }

    // Vector fallback while atlas is loading
    if (cell.variant === 'wire_4kw_insulated') {
      const tier = WIRE_TIER_SPECS.wire_4kw_insulated;
      drawSegments(tier.jacketColor || '#0EA5E9', lw + 2.8 * scale);
      drawSegments(tier.strokeColor, Math.max(1.5, lw * 0.58));
    } else if (
      cell.variant === 'heavi_20kw' ||
      cell.variant === 'heavi_50kw' ||
      cell.variant === 'insulated_liquid_pipe' ||
      cell.variant === 'insulated_gas_pipe'
    ) {
      if (spec.accentColor) {
        drawSegments(spec.accentColor, lw + 2.2 * scale);
      }
      drawSegments(spec.color, Math.max(1.5, lw * 0.72));
    } else if (
      cell.variant === 'radiant_liquid_pipe' ||
      cell.variant === 'radiant_gas_pipe' ||
      cell.variant === 'hp_radiant_liquid_pipe' ||
      cell.variant === 'hp_radiant_gas_pipe'
    ) {
      drawSegments(spec.color, lw);
      if (spec.accentColor) {
        drawSegments(spec.accentColor, Math.max(1, lw * 0.38), [3 * scale, 3 * scale]);
      }
    } else if (cell.variant === 'logic_ribbon') {
      drawSegments('#14532D', lw + 1.6 * scale);
      drawSegments(spec.color, Math.max(1.6, lw * 0.74));
      if (spec.accentColor) {
        drawSegments(spec.accentColor, Math.max(1, lw * 0.26), [3 * scale, 2.5 * scale]);
      }
    } else if (layer === 'conveyor') {
      drawSegments('#475569', lw + 1.4 * scale);
      drawSegments(spec.color, Math.max(1.5, lw * 0.58), [4 * scale, 3 * scale]);
    } else {
      drawSegments(spec.color, lw);
    }

    // Joint center dot for crisp corners & isolated nodes
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.4, lw * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function formatWattsCompact(watts: number): string {
  const abs = Math.abs(watts);
  if (abs >= 1000) {
    const kw = watts / 1000;
    const str = Number.isInteger(kw) ? String(kw) : kw.toFixed(1).replace(/\.0$/, '');
    return `${str}kW`;
  }
  return `${Math.round(watts)}W`;
}

function drawPowerOverlayBadges(
  ctx: CanvasRenderingContext2D,
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  powerAnalysis: BlueprintPowerAnalysis,
  camera: BlueprintCamera,
  theme: ResolvedTheme,
  highlightedCircuitIndex?: number | null,
) {
  const ts = camera.tileSize;
  if (ts < 12) return;
  const isDark = theme === 'dark';

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 1) Per-building peak consumption / generation / transformer rating pills
  // Anchored directly to the building's actual power port cell so labels stay glued to the plug
  // (never floating far above tall machines and never hidden behind 1×1 ceiling-light icons).
  if (ts >= 20) {
    const fontSize = Math.max(8.5, Math.min(10.5, Math.round(ts * 0.24)));
    ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    const overloadedUids = new Set<string>();
    for (const c of powerAnalysis.circuits) {
      if (c.isOverloaded) {
        for (const uid of c.consumerBuildingUids) overloadedUids.add(uid);
      }
    }

    for (const inst of doc.buildings) {
      const def = defMap[inst.defId];
      if (!def) continue;
      let label: string | null = null;
      let textColor = '#FBBF24';
      let borderColor = 'rgba(245, 158, 11, 0.72)';

      if (def.transformerCapW) {
        label = `变 ${formatWattsCompact(def.transformerCapW)}`;
        textColor = isDark ? '#7DD3FC' : '#0369A1';
        borderColor = isDark ? 'rgba(56, 189, 248, 0.75)' : 'rgba(2, 132, 199, 0.72)';
      } else if (def.powerW && def.powerW > 0) {
        label = `-${formatWattsCompact(def.powerW)}`;
        const isOver = overloadedUids.has(inst.uid);
        textColor = isOver
          ? (isDark ? '#FCA5A5' : '#DC2626')
          : (isDark ? '#FDE68A' : '#B45309');
        borderColor = isOver
          ? 'rgba(239, 68, 68, 0.85)'
          : (isDark ? 'rgba(245, 158, 11, 0.75)' : 'rgba(217, 119, 6, 0.65)');
      } else if (def.powerW && def.powerW < 0) {
        label = `+${formatWattsCompact(Math.abs(def.powerW))}`;
        textColor = isDark ? '#6EE7B7' : '#047857';
        borderColor = isDark ? 'rgba(16, 185, 129, 0.78)' : 'rgba(5, 150, 105, 0.7)';
      }
      if (!label) continue;

      const ports = getTransformedPorts(def, inst.x, inst.y, inst.rotation, inst.flippedX);
      const pPort = ports.find(
        (p) => p.kind === 'power_out' || p.kind === 'power_in' || p.kind === 'power_joint',
      );
      const tw = ctx.measureText(label).width;
      const pw = tw + 7;
      const ph = fontSize + 4;

      let cx: number;
      let cy: number;
      if (pPort) {
        cx = camera.offsetX + (pPort.wx + 0.5) * ts;
        // Ceiling fixtures & top-edge ports sit above the plug; floor machines tuck cleanly onto the plug's bottom edge
        const isCeiling = def.buildRule === 'OnCeiling';
        cy = isCeiling
          ? camera.offsetY + pPort.wy * ts - ph * 0.5 - 2
          : camera.offsetY + (pPort.wy + 1) * ts - ph * 0.35;
      } else {
        const { width, height } = getEffectiveDimensions(def, inst.rotation);
        cx = camera.offsetX + (inst.x + width / 2) * ts;
        cy = camera.offsetY + (inst.y + height) * ts - ph * 0.5;
      }

      const rx = cx - pw / 2;
      const ry = cy - ph / 2;

      ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.95)';
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1.15;
      drawRoundedRect(ctx, rx, ry, pw, ph, 3.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.fillText(label, cx, cy + 0.5);
    }
  }

  // 2) Per-circuit summary pill (peak consumption / wire cap · peak generation)
  if (ts >= 14) {
    const fontSize = Math.max(9.5, Math.min(11.5, Math.round(ts * 0.3)));
    ctx.font = `700 ${fontSize}px "JetBrains Mono", "PingFang SC", sans-serif`;

    for (let i = 0; i < powerAnalysis.circuits.length; i++) {
      const circ = powerAnalysis.circuits[i];
      if (circ.peakLoadW <= 0 && circ.generationW <= 0 && !circ.isOverloaded) continue;
      if (circ.cells.length === 0) continue;

      // Anchor pill at the topmost cell of the circuit (tie-break by leftmost x)
      let anchor = circ.cells[0];
      for (const cell of circ.cells) {
        if (cell.y < anchor.y || (cell.y === anchor.y && cell.x < anchor.x)) {
          anchor = cell;
        }
      }

      const parts: string[] = [`#${circ.index}`];
      if (circ.peakLoadW > 0 || circ.isOverloaded) {
        parts.push(`耗 ${formatWattsCompact(circ.peakLoadW)}/${formatWattsCompact(circ.minWireCapW)}`);
      }
      if (circ.generationW > 0) {
        parts.push(`产 ${formatWattsCompact(circ.generationW)}`);
      }
      const text = parts.join(' · ');

      const cx = camera.offsetX + (anchor.x + 0.5) * ts;
      // Lift cleanly above any ceiling-light wattage pill row
      const cy = Math.max(16, camera.offsetY + anchor.y * ts - fontSize * 2.5 - 6);
      const tw = ctx.measureText(text).width;
      const pw = tw + 12;
      const ph = fontSize + 7;
      const isFocused = highlightedCircuitIndex === i;

      ctx.fillStyle = isDark ? 'rgba(9, 14, 24, 0.92)' : 'rgba(255, 255, 255, 0.95)';
      ctx.strokeStyle = circ.isOverloaded
        ? '#EF4444'
        : isFocused
          ? '#00D2FF'
          : isDark
            ? 'rgba(250, 204, 21, 0.72)'
            : 'rgba(217, 119, 6, 0.7)';
      ctx.lineWidth = isFocused || circ.isOverloaded ? 1.8 : 1.25;
      drawRoundedRect(ctx, cx - pw / 2, cy - ph / 2, pw, ph, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = circ.isOverloaded
        ? (isDark ? '#FCA5A5' : '#DC2626')
        : isFocused
          ? (isDark ? '#7DD3FC' : '#0284C7')
          : (isDark ? '#FDE68A' : '#92400E');
      ctx.fillText(text, cx, cy + 0.5);
    }
  }

  ctx.restore();
}

function drawFlowChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  fillColor: string,
  outlineColor: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size * 0.72, 0);
  ctx.lineTo(-size * 0.45, -size * 0.56);
  ctx.lineTo(-size * 0.16, 0);
  ctx.lineTo(-size * 0.45, size * 0.56);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = Math.max(1.2, size * 0.28);
  ctx.stroke();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.restore();
}

function drawPipeFlowOverlay(
  ctx: CanvasRenderingContext2D,
  analysis: PipeFlowAnalysis,
  camera: BlueprintCamera,
  phase: number,
  overlay: 'liquid' | 'gas' | 'conveyor',
) {
  if (analysis.edges.length === 0) return;
  const ts = camera.tileSize;
  if (ts < 10) return;
  const scale = ts / 32;
  const p = ((phase % 1) + 1) % 1;

  const palette =
    overlay === 'liquid'
      ? {
          flowFill: '#F0F9FF',
          flowOutline: 'rgba(12, 74, 110, 0.92)',
          loopGlow: 'rgba(34, 211, 238, 0.36)',
          loopFill: '#67E8F9',
          loopOutline: 'rgba(8, 51, 68, 0.95)',
        }
      : overlay === 'gas'
        ? {
            flowFill: '#ECFDF5',
            flowOutline: 'rgba(6, 78, 59, 0.92)',
            loopGlow: 'rgba(52, 211, 153, 0.36)',
            loopFill: '#6EE7B7',
            loopOutline: 'rgba(2, 44, 34, 0.95)',
          }
        : {
            flowFill: '#FFFBEB',
            flowOutline: 'rgba(120, 53, 15, 0.92)',
            loopGlow: 'rgba(251, 191, 36, 0.36)',
            loopFill: '#FDE68A',
            loopOutline: 'rgba(69, 26, 3, 0.95)',
          };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass A: Luminous loop highlight tracks & conflict warning tracks
  for (const edge of analysis.edges) {
    const x1 = camera.offsetX + (edge.fromX + 0.5) * ts;
    const y1 = camera.offsetY + (edge.fromY + 0.5) * ts;
    const x2 = camera.offsetX + (edge.toX + 0.5) * ts;
    const y2 = camera.offsetY + (edge.toY + 0.5) * ts;

    if (edge.status === 'conflict') {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.52)';
      ctx.lineWidth = Math.max(4, 10 * scale);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (edge.status === 'loop' && !edge.isBridgeJump) {
      ctx.strokeStyle = palette.loopGlow;
      ctx.lineWidth = Math.max(4, 11 * scale);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (edge.isBridgeJump) {
      ctx.strokeStyle =
        edge.status === 'loop' ? 'rgba(34, 211, 238, 0.78)' : 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = Math.max(1.4, 2.2 * scale);
      ctx.setLineDash([4 * scale, 3 * scale]);
      ctx.lineDashOffset = -p * 14 * scale;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Pass B: Gliding directional chevrons & opposing conflict arrows
  const chevronSize = Math.max(3.6, Math.min(8.5, ts * 0.24));
  for (const edge of analysis.edges) {
    const x1 = camera.offsetX + (edge.fromX + 0.5) * ts;
    const y1 = camera.offsetY + (edge.fromY + 0.5) * ts;
    const x2 = camera.offsetX + (edge.toX + 0.5) * ts;
    const y2 = camera.offsetY + (edge.toY + 0.5) * ts;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const angle = Math.atan2(dy, dx);

    if (edge.status === 'conflict') {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const ux = dx / (Math.hypot(dx, dy) || 1);
      const uy = dy / (Math.hypot(dx, dy) || 1);
      const off = chevronSize * 0.65;
      drawFlowChevron(ctx, mx - ux * off, my - uy * off, angle, chevronSize * 0.85, '#FCA5A5', '#7F1D1D');
      drawFlowChevron(ctx, mx + ux * off, my + uy * off, angle + Math.PI, chevronSize * 0.85, '#FCA5A5', '#7F1D1D');
      continue;
    }

    const fill = edge.status === 'loop' ? palette.loopFill : palette.flowFill;
    const outline = edge.status === 'loop' ? palette.loopOutline : palette.flowOutline;

    if (edge.isBridgeJump) {
      for (const offset of [0, 0.5]) {
        const t = (p + offset) % 1;
        const px = x1 + dx * (0.14 + t * 0.72);
        const py = y1 + dy * (0.14 + t * 0.72);
        drawFlowChevron(ctx, px, py, angle, chevronSize * 0.92, fill, outline);
      }
    } else {
      const px = x1 + dx * p;
      const py = y1 + dy * p;
      drawFlowChevron(ctx, px, py, angle, chevronSize, fill, outline);
    }
  }

  ctx.restore();
}

function formatFluidMass(massKg: number): string {
  if (massKg < 1) return `${Math.round(massKg * 1000)}g`;
  if (massKg >= 1000) return `${Number((massKg / 1000).toFixed(1))}t`;
  if (massKg >= 10) return `${Math.round(massKg)}kg`;
  return `${Number(massKg.toFixed(1))}kg`;
}

interface FluidRegionCluster {
  materialId: string;
  cells: Array<{ x: number; y: number }>;
  cellSet: Set<string>;
  avgMassKg: number;
  anchorX: number;
  anchorY: number;
  spanCols: number;
  spanRows: number;
}

function groupContiguousFluidRegions<T extends { materialId: string; massKg: number }>(
  map: Record<string, T>,
  skipKey?: (k: string) => boolean,
): FluidRegionCluster[] {
  const visited = new Set<string>();
  const clusters: FluidRegionCluster[] = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (const [startKey, startCell] of Object.entries(map)) {
    if (visited.has(startKey)) continue;
    if (skipKey && skipKey(startKey)) continue;

    const matId = startCell.materialId;
    const queue = [startKey];
    visited.add(startKey);
    let head = 0;
    const cells: Array<{ x: number; y: number }> = [];
    const cellSet = new Set<string>();
    let massSum = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    while (head < queue.length) {
      const ck = queue[head++];
      const cur = map[ck];
      if (!cur) continue;
      const p = parseCellKey(ck);
      cells.push(p);
      cellSet.add(ck);
      massSum += cur.massKg;
      sumX += p.x;
      sumY += p.y;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;

      for (const [dx, dy] of dirs) {
        const nk = cellKey(p.x + dx, p.y + dy);
        if (visited.has(nk)) continue;
        if (skipKey && skipKey(nk)) continue;
        const neighbor = map[nk];
        if (neighbor && neighbor.materialId === matId) {
          visited.add(nk);
          queue.push(nk);
        }
      }
    }

    if (cells.length === 0) continue;
    const cx = sumX / cells.length;
    const cy = sumY / cells.length;
    // Choose cell closest to region centroid so labels always sit inside L/U-shaped pockets
    let best = cells[0];
    let bestDist = Infinity;
    for (const c of cells) {
      const d = (c.x - cx) * (c.x - cx) + (c.y - cy) * (c.y - cy);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }

    clusters.push({
      materialId: matId,
      cells,
      cellSet,
      avgMassKg: massSum / cells.length,
      anchorX: best.x,
      anchorY: best.y,
      spanCols: maxX - minX + 1,
      spanRows: maxY - minY + 1,
    });
  }

  return clusters;
}

function drawFluidRegionBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  swatchColor: string,
  borderColor: string,
  theme: ResolvedTheme,
  maxWidthPx: number,
) {
  ctx.save();
  const fontSize = maxWidthPx < 56 ? 9 : 10;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", "JetBrains Mono", sans-serif`;
  const textW = ctx.measureText(text).width;
  const dotR = 3;
  const padX = 6;
  const gap = 5;
  const pillW = Math.ceil(padX * 2 + dotR * 2 + gap + textW);
  const pillH = fontSize + 8;
  const left = Math.round(cx - pillW / 2);
  const top = Math.round(cy - pillH / 2);

  ctx.globalAlpha = 0.94;
  ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.86)' : 'rgba(15, 23, 42, 0.84)';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.1;
  drawRoundedRect(ctx, left, top, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();

  // Colored element dot
  ctx.fillStyle = swatchColor;
  ctx.beginPath();
  ctx.arc(left + padX + dotR, top + pillH / 2, dotR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp light label
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + padX + dotR * 2 + gap, top + pillH / 2 + 0.5);
  ctx.restore();
}

const GAS_TILE_CANVAS_CACHE = new Map<string, HTMLCanvasElement>();
const LIQUID_TILE_CANVAS_CACHE = new Map<string, HTMLCanvasElement>();

/**
 * Generate a seamless 128×128 toroidal billowing cloud tile for ONI gas atmospheres.
 * Wrapping every puff across ±128px guarantees zero tile grid seams across arbitrary canvas areas.
 */
function getGasCloudTileCanvas(materialId: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = GAS_TILE_CANVAS_CACHE.get(materialId);
  if (cached) return cached;

  const size = 128;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const gctx = off.getContext('2d');
  if (!gctx) return null;

  const style = getGasVisualStyle(materialId);
  // Deterministic PRNG seeded by materialId so every gas has a consistent organic texture
  let seed = 2166136261;
  for (let i = 0; i < materialId.length; i++) {
    seed = Math.imul(seed ^ materialId.charCodeAt(i), 16777619);
  }
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^ (seed >>> 16)) >>> 0) / 4294967296;
  };

  const drawWrappedPuff = (
    cx: number,
    cy: number,
    r: number,
    color: string,
    innerAlpha: number,
  ) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const x = cx + ox;
        const y = cy + oy;
        if (x + r < 0 || x - r > size || y + r < 0 || y - r > size) continue;
        const grad = gctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, color);
        grad.addColorStop(0.55, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        gctx.save();
        gctx.globalAlpha = innerAlpha;
        gctx.fillStyle = grad;
        gctx.beginPath();
        gctx.arc(x, y, r, 0, Math.PI * 2);
        gctx.fill();
        gctx.restore();
      }
    }
  };

  // Layer 1: Deeper atmospheric billow pockets
  for (let i = 0; i < 10; i++) {
    drawWrappedPuff(rand() * size, rand() * size, 22 + rand() * 24, style.stroke, 0.22);
  }
  // Layer 2: Soft bright ONI gas cloud puffs
  for (let i = 0; i < 14; i++) {
    drawWrappedPuff(rand() * size, rand() * size, 16 + rand() * 22, style.mist, 0.34);
  }
  // Layer 3: Crisp airy highlight wisps & fine suspended motes
  for (let i = 0; i < 12; i++) {
    drawWrappedPuff(rand() * size, rand() * size, 6 + rand() * 10, '#FFFFFF', 0.24);
  }
  gctx.save();
  gctx.fillStyle = style.mist;
  for (let i = 0; i < 22; i++) {
    const mx = rand() * size;
    const my = rand() * size;
    const mr = 0.9 + rand() * 1.6;
    gctx.globalAlpha = 0.2 + rand() * 0.3;
    gctx.beginPath();
    gctx.arc(mx, my, mr, 0, Math.PI * 2);
    gctx.fill();
  }
  gctx.restore();

  GAS_TILE_CANVAS_CACHE.set(materialId, off);
  return off;
}

/**
 * Generate a seamless 128×128 toroidal liquid body texture tailored to each ONI fluid's
 * physical character (clear caustics, murky polluted flecks, oily sheen, molten veins, luminous streaks).
 */
function getLiquidBodyTileCanvas(materialId: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = LIQUID_TILE_CANVAS_CACHE.get(materialId);
  if (cached) return cached;

  const size = 128;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const lctx = off.getContext('2d');
  if (!lctx) return null;

  const style = getLiquidVisualStyle(materialId);
  let seed = 1865811235;
  for (let i = 0; i < materialId.length; i++) {
    seed = Math.imul(seed ^ materialId.charCodeAt(i), 16777619);
  }
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^ (seed >>> 16)) >>> 0) / 4294967296;
  };

  // Seamless wavy horizontal caustic ribbons (tileable horizontally & vertically)
  const bandCount = style.texture === 'molten' ? 7 : style.texture === 'oily' ? 5 : 6;
  for (let b = 0; b < bandCount; b++) {
    const baseY = ((b + 0.35 + rand() * 0.3) / bandCount) * size;
    const amp = style.texture === 'oily' ? 4.5 : 3.2;
    const freq = b % 2 === 0 ? 2 : 3;
    const phase = rand() * Math.PI * 2;
    const isLight = b % 2 === 0;
    const color = isLight ? style.surface : style.deep;
    const lineW =
      style.texture === 'molten'
        ? 5.5 + rand() * 4
        : style.texture === 'oily'
          ? 7 + rand() * 5
          : 4.5 + rand() * 4;
    const bandAlpha =
      style.texture === 'molten'
        ? isLight
          ? 0.42
          : 0.35
        : style.texture === 'luminous'
          ? isLight
            ? 0.34
            : 0.2
          : isLight
            ? 0.24
            : 0.22;

    for (const oy of [-size, 0, size]) {
      lctx.save();
      lctx.globalAlpha = bandAlpha;
      lctx.strokeStyle = color;
      lctx.lineWidth = lineW;
      lctx.lineCap = 'round';
      lctx.beginPath();
      for (let x = -4; x <= size + 4; x += 4) {
        const y = baseY + oy + Math.sin((x / size) * Math.PI * 2 * freq + phase) * amp;
        if (x === -4) lctx.moveTo(x, y);
        else lctx.lineTo(x, y);
      }
      lctx.stroke();
      lctx.restore();
    }
  }

  // Texture-specific micro-details
  if (style.texture === 'murky') {
    // Polluted Water / Polluted Brine organic sediment mottles & dark flecks
    for (let i = 0; i < 16; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 6 + rand() * 12;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const x = cx + ox;
          const y = cy + oy;
          if (x + r < 0 || x - r > size || y + r < 0 || y - r > size) continue;
          const grad = lctx.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, i % 3 === 0 ? style.surface : style.deep);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          lctx.save();
          lctx.globalAlpha = 0.28;
          lctx.fillStyle = grad;
          lctx.beginPath();
          lctx.arc(x, y, r, 0, Math.PI * 2);
          lctx.fill();
          lctx.restore();
        }
      }
    }
    lctx.save();
    lctx.fillStyle = style.deep;
    for (let i = 0; i < 24; i++) {
      lctx.globalAlpha = 0.28 + rand() * 0.22;
      lctx.beginPath();
      lctx.arc(rand() * size, rand() * size, 1.2 + rand() * 1.8, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.restore();
  } else if (style.texture === 'molten') {
    // Incandescent bright lava core hotspots
    for (let i = 0; i < 10; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 8 + rand() * 14;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const x = cx + ox;
          const y = cy + oy;
          if (x + r < 0 || x - r > size || y + r < 0 || y - r > size) continue;
          const grad = lctx.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, '#FFF3B0');
          grad.addColorStop(0.45, style.surface);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          lctx.save();
          lctx.globalAlpha = 0.42;
          lctx.fillStyle = grad;
          lctx.beginPath();
          lctx.arc(x, y, r, 0, Math.PI * 2);
          lctx.fill();
          lctx.restore();
        }
      }
    }
  } else {
    // Delicate bubbles / specular glints (clear, oily, luminous, creamy)
    lctx.save();
    const bubbleCount = style.texture === 'luminous' ? 24 : 16;
    for (let i = 0; i < bubbleCount; i++) {
      const bx = rand() * size;
      const by = rand() * size;
      const br = 1.1 + rand() * 2.1;
      lctx.globalAlpha = style.texture === 'luminous' ? 0.42 : 0.26;
      lctx.strokeStyle = '#FFFFFF';
      lctx.lineWidth = 0.9;
      lctx.beginPath();
      lctx.arc(bx, by, br, 0, Math.PI * 2);
      lctx.stroke();
      lctx.globalAlpha = 0.35;
      lctx.fillStyle = style.surface;
      lctx.beginPath();
      lctx.arc(bx - br * 0.25, by - br * 0.25, Math.max(0.6, br * 0.35), 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.restore();
  }

  LIQUID_TILE_CANVAS_CACHE.set(materialId, off);
  return off;
}

function drawGasLayer(
  ctx: CanvasRenderingContext2D,
  doc: BlueprintDocument,
  camera: BlueprintCamera,
  alpha: number,
  showRegionBadges: boolean,
  theme: ResolvedTheme,
) {
  if (!doc.gases) return;
  const entries = Object.entries(doc.gases);
  if (entries.length === 0) return;
  const ts = camera.tileSize;
  const gasMap = doc.gases;

  // ONI single-element-per-cell rule: liquid and gas never coexist in the same cell
  const hasLiquidAtCell = (k: string) => Boolean(doc.liquids[k]);
  const clusters = groupContiguousFluidRegions(gasMap, hasLiquidAtCell);

  ctx.save();
  for (const cluster of clusters) {
    const style = getGasVisualStyle(cluster.materialId);

    // Compute vertical bounds of this contiguous gas pocket for realistic atmospheric gradient
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of cluster.cells) {
      if (c.y < minY) minY = c.y;
      if (c.y > maxY) maxY = c.y;
    }
    const topPx = camera.offsetY + minY * ts;
    const botPx = camera.offsetY + (maxY + 1) * ts;

    // 1. Unified clipped region fill + world-aligned seamless ONI cloud pattern (zero tile grid seams!)
    ctx.save();
    ctx.beginPath();
    for (const c of cluster.cells) {
      ctx.rect(camera.offsetX + c.x * ts, camera.offsetY + c.y * ts, ts + 0.4, ts + 0.4);
    }
    ctx.clip();

    const grad = ctx.createLinearGradient(0, topPx, 0, Math.max(topPx + 1, botPx));
    if (style.density === 'light') {
      grad.addColorStop(0, style.mist);
      grad.addColorStop(0.55, style.fill);
      grad.addColorStop(1, style.fill);
    } else if (style.density === 'heavy') {
      grad.addColorStop(0, style.fill);
      grad.addColorStop(0.6, style.fill);
      grad.addColorStop(1, style.stroke);
    } else {
      grad.addColorStop(0, style.mist);
      grad.addColorStop(0.28, style.fill);
      grad.addColorStop(1, style.fill);
    }

    const baseFillAlpha =
      style.density === 'heavy'
        ? showRegionBadges
          ? 0.46
          : 0.34
        : showRegionBadges
          ? 0.4
          : 0.28;
    ctx.globalAlpha = alpha * baseFillAlpha;
    ctx.fillStyle = grad;
    ctx.fillRect(
      camera.offsetX,
      topPx,
      doc.width * ts + ts,
      botPx - topPx + 1,
    );

    // Seamless billowing ONI cloud pattern mapped smoothly in world coordinates
    const cloudTile = getGasCloudTileCanvas(cluster.materialId);
    if (cloudTile) {
      const pattern = ctx.createPattern(cloudTile, 'repeat');
      if (pattern) {
        const scale = Math.max(0.45, Math.min(1.6, ts / 34));
        ctx.save();
        ctx.translate(camera.offsetX, camera.offsetY);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha * (showRegionBadges ? 0.78 : 0.56);
        ctx.fillStyle = pattern;
        ctx.fillRect(
          0,
          (topPx - camera.offsetY) / scale - 2,
          (doc.width * ts + ts) / scale,
          (botPx - topPx) / scale + 4,
        );
        ctx.restore();
      }
    }
    ctx.restore();

    // 2. Soft feathered halo + crisp ONI Element Overlay contour along exposed pocket edges
    if (showRegionBadges || alpha >= 0.42) {
      const drawPerimeterPath = () => {
        ctx.beginPath();
        for (const c of cluster.cells) {
          const px = camera.offsetX + c.x * ts;
          const py = camera.offsetY + c.y * ts;

          if (!cluster.cellSet.has(cellKey(c.x, c.y - 1))) {
            ctx.moveTo(px, py + 0.75);
            ctx.lineTo(px + ts, py + 0.75);
          }
          if (!cluster.cellSet.has(cellKey(c.x + 1, c.y))) {
            ctx.moveTo(px + ts - 0.75, py);
            ctx.lineTo(px + ts - 0.75, py + ts);
          }
          if (!cluster.cellSet.has(cellKey(c.x, c.y + 1))) {
            ctx.moveTo(px, py + ts - 0.75);
            ctx.lineTo(px + ts, py + ts - 0.75);
          }
          if (!cluster.cellSet.has(cellKey(c.x - 1, c.y))) {
            ctx.moveTo(px + 0.75, py);
            ctx.lineTo(px + 0.75, py + ts);
          }
        }
      };

      // Subtle inner mist rim
      ctx.globalAlpha = Math.min(0.45, alpha * (showRegionBadges ? 0.38 : 0.22));
      ctx.strokeStyle = style.mist;
      ctx.lineWidth = showRegionBadges ? 3.2 : 2.2;
      drawPerimeterPath();
      ctx.stroke();

      // Clean outer element edge
      ctx.globalAlpha = Math.min(0.86, alpha * (showRegionBadges ? 0.78 : 0.48));
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = showRegionBadges ? 1.4 : 0.95;
      drawPerimeterPath();
      ctx.stroke();
    }

    // 3. Single clean centered element pill per contiguous gas pocket in Gas/Liquid view
    if (showRegionBadges && ts >= 20) {
      const regionWidthPx = cluster.spanCols * ts;
      const cx = camera.offsetX + (cluster.anchorX + 0.5) * ts;
      const cy = camera.offsetY + (cluster.anchorY + 0.5) * ts;
      const shortText =
        regionWidthPx >= 64
          ? `${style.label} · ${formatFluidMass(cluster.avgMassKg)}`
          : style.label;
      drawFluidRegionBadge(ctx, cx, cy, shortText, style.fill, style.stroke, theme, regionWidthPx);
    }
  }
  ctx.restore();
}

function drawLiquidLayer(
  ctx: CanvasRenderingContext2D,
  doc: BlueprintDocument,
  camera: BlueprintCamera,
  alpha: number,
  showRegionBadges: boolean,
  theme: ResolvedTheme,
) {
  const entries = Object.entries(doc.liquids);
  if (entries.length === 0) return;
  const ts = camera.tileSize;

  // Compute continuous sinusoidal wave offset along world-space X so adjacent top surfaces join seamlessly
  const waveOffsetY = (worldX: number) =>
    Math.sin(worldX * Math.PI * 2 * 0.65) * Math.min(2.2, ts * 0.055) +
    Math.cos(worldX * Math.PI * 2 * 1.35 + 0.8) * Math.min(1.0, ts * 0.024);

  // Precompute vertical depth below exposed surface for each liquid cell (authentic ONI pool depth shading)
  const depthMap = new Map<string, number>();
  for (const [k, liq] of entries) {
    const { x, y } = parseCellKey(k);
    let d = 0;
    let cy = y - 1;
    while (d < 5) {
      const up = doc.liquids[cellKey(x, cy)];
      if (!up || up.materialId !== liq.materialId) break;
      d += 1;
      cy -= 1;
    }
    depthMap.set(k, d);
  }

  ctx.save();
  for (const [k, liq] of entries) {
    const { x, y } = parseCellKey(k);
    const px = camera.offsetX + x * ts;
    const py = camera.offsetY + y * ts;
    const style = getLiquidVisualStyle(liq.materialId);

    const above = doc.liquids[cellKey(x, y - 1)];
    const below = doc.liquids[cellKey(x, y + 1)];
    const left = doc.liquids[cellKey(x - 1, y)];
    const right = doc.liquids[cellKey(x + 1, y)];
    const isSubmerged = Boolean(above);
    const isDropSurface = !isSubmerged && liq.fillLevel === 'drop';
    const depth = depthMap.get(k) || 0;

    // Submerged cells fill 100% seamlessly; single drops ('drop') use 0.36 height with rich droplet silhouette
    const fillRatio = isSubmerged
      ? 1.0
      : liq.fillLevel === 'drop'
        ? 0.36
        : liq.fillLevel === 'half'
          ? 0.58
          : 0.94;
    const fh = ts * fillRatio;
    const fy = py + ts - fh;

    const liqTile = getLiquidBodyTileCanvas(liq.materialId);
    const liqPattern = liqTile ? ctx.createPattern(liqTile, 'repeat') : null;
    const patScale = Math.max(0.42, Math.min(1.5, ts / 36));

    if (isDropSurface) {
      // Vivid plump ONI liquid droplet / shallow water-lock puddle
      const roundL = !left;
      const roundR = !right;
      const insetL = roundL ? Math.max(1.5, ts * 0.07) : 0;
      const insetR = roundR ? Math.max(1.5, ts * 0.07) : 0;
      const leftX = px + insetL;
      const rightX = px + ts - insetR + (roundR ? 0 : 0.35);
      const bw = Math.max(4, rightX - leftX);
      const radL = roundL ? Math.min(fh * 0.72, bw * 0.35) : 0;
      const radR = roundR ? Math.min(fh * 0.72, bw * 0.35) : 0;

      const buildDropPath = () => {
        ctx.beginPath();
        ctx.moveTo(leftX, py + ts);
        ctx.lineTo(leftX, fy + radL);
        if (radL > 0) ctx.quadraticCurveTo(leftX, fy, leftX + radL, fy);
        ctx.lineTo(rightX - radR, fy);
        if (radR > 0) ctx.quadraticCurveTo(rightX, fy, rightX, fy + radR);
        ctx.lineTo(rightX, py + ts);
        ctx.closePath();
      };

      const dropGrad = ctx.createLinearGradient(px, fy, px, py + ts);
      dropGrad.addColorStop(0, style.surface);
      dropGrad.addColorStop(0.32, style.fill);
      dropGrad.addColorStop(1, style.deep);

      ctx.save();
      buildDropPath();
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = dropGrad;
      ctx.fill();

      if (liqPattern && ts >= 16) {
        ctx.clip();
        ctx.translate(camera.offsetX, camera.offsetY);
        ctx.scale(patScale, patScale);
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = liqPattern;
        ctx.fillRect(
          (leftX - camera.offsetX) / patScale - 1,
          (fy - camera.offsetY) / patScale - 1,
          bw / patScale + 2,
          fh / patScale + 2,
        );
      }
      ctx.restore();

      // Glossy top rim contour
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = style.surface;
      ctx.lineWidth = Math.max(1.4, ts * 0.055);
      ctx.beginPath();
      ctx.moveTo(leftX + (roundL ? 0.5 : 0), py + ts - 0.5);
      ctx.lineTo(leftX + (roundL ? 0.5 : 0), fy + radL);
      if (radL > 0) ctx.quadraticCurveTo(leftX + 0.5, fy + 0.5, leftX + radL, fy + 0.5);
      ctx.lineTo(rightX - radR, fy + 0.5);
      if (radR > 0) ctx.quadraticCurveTo(rightX - 0.5, fy + 0.5, rightX - 0.5, fy + radR);
      ctx.lineTo(rightX - (roundR ? 0.5 : 0), py + ts - 0.5);
      ctx.stroke();

      // Curved specular jewel highlight across droplet crest
      const glintPadL = roundL ? Math.max(radL * 0.78, ts * 0.14) : 0;
      const glintPadR = roundR ? Math.max(radR * 0.78, ts * 0.14) : 0;
      const glintW = rightX - glintPadR - (leftX + glintPadL);
      if (glintW >= 3) {
        ctx.globalAlpha = alpha * 0.75;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(
          leftX + glintPadL,
          fy + Math.max(1.2, ts * 0.045),
          glintW,
          Math.max(1.3, ts * 0.05),
          1.5,
        );
        ctx.fill();
      }

      // Crisp immiscible separator if sitting atop a different heavier liquid
      if (below && below.materialId !== liq.materialId) {
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(leftX, py + ts - 1.1, bw, 1.1);
      }
    } else {
      // Full / Half / Submerged liquid cell with wavy exposed top crest & seamless body texture
      const steps = ts >= 20 ? 4 : 2;
      const buildLiquidCellPath = () => {
        ctx.beginPath();
        if (!isSubmerged) {
          for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            const wx = x + frac;
            const sx = px + frac * (ts + 0.35);
            const sy = fy + waveOffsetY(wx);
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
        } else {
          ctx.moveTo(px, fy);
          ctx.lineTo(px + ts + 0.35, fy);
        }
        ctx.lineTo(px + ts + 0.35, py + ts + 0.35);
        ctx.lineTo(px, py + ts + 0.35);
        ctx.closePath();
      };

      // Depth-aware vertical gradient: top row bright -> deeper rows smoothly rich/dark
      const bodyGrad = ctx.createLinearGradient(px, fy, px, py + ts);
      if (depth === 0 && !isSubmerged) {
        bodyGrad.addColorStop(0, style.surface);
        bodyGrad.addColorStop(0.22, style.fill);
        bodyGrad.addColorStop(1, below && below.materialId === liq.materialId ? style.fill : style.deep);
      } else if (depth === 1) {
        bodyGrad.addColorStop(0, style.fill);
        bodyGrad.addColorStop(1, style.deep);
      } else {
        bodyGrad.addColorStop(0, style.deep);
        bodyGrad.addColorStop(1, style.deep);
      }

      ctx.save();
      buildLiquidCellPath();
      const baseOpacity =
        style.texture === 'oily' || style.texture === 'molten' || style.texture === 'creamy'
          ? 0.86
          : isSubmerged
            ? 0.8
            : 0.78;
      ctx.globalAlpha = alpha * baseOpacity;
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Overlay world-aligned seamless caustic / murky / molten liquid texture
      if (liqPattern && ts >= 14) {
        ctx.clip();
        ctx.translate(camera.offsetX, camera.offsetY);
        ctx.scale(patScale, patScale);
        ctx.globalAlpha =
          alpha * (style.texture === 'molten' ? 0.82 : style.texture === 'murky' ? 0.72 : 0.64);
        ctx.fillStyle = liqPattern;
        ctx.fillRect(
          (px - camera.offsetX) / patScale - 1,
          (fy - camera.offsetY - 3) / patScale,
          (ts + 2) / patScale,
          (fh + 6) / patScale,
        );
      }
      ctx.restore();

      // Subtle inner-wall edge shading where liquid touches tank floor/walls
      if (!below || below.materialId !== liq.materialId) {
        ctx.globalAlpha = alpha * 0.28;
        ctx.fillStyle = style.deep;
        ctx.fillRect(px, py + ts - Math.max(1.5, ts * 0.08), ts + 0.35, Math.max(1.5, ts * 0.08));
      }
      if (!left) {
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillStyle = style.deep;
        ctx.fillRect(px, fy, Math.max(1.2, ts * 0.06), fh);
      }
      if (!right) {
        ctx.globalAlpha = alpha * 0.22;
        ctx.fillStyle = style.deep;
        ctx.fillRect(px + ts - Math.max(1.2, ts * 0.06), fy, Math.max(1.2, ts * 0.06), fh);
      }

      // Exposed top-surface sinusoidal ONI meniscus + glossy specular crest
      if (!isSubmerged) {
        const meniscusW = Math.max(2.0, ts * 0.09);
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const frac = i / steps;
          const sx = px + frac * (ts + 0.35);
          const sy = fy + waveOffsetY(x + frac);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.globalAlpha = alpha * 0.94;
        ctx.strokeStyle = style.surface;
        ctx.lineWidth = meniscusW;
        ctx.lineCap = 'butt';
        ctx.stroke();

        // Crisp white specular wave glint right on the wave crest
        ctx.globalAlpha = alpha * 0.58;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(1.0, meniscusW * 0.36);
        ctx.stroke();
        ctx.restore();
      } else if (above && above.materialId !== liq.materialId) {
        // Crisp horizontal interface meniscus between two stacked immiscible liquids
        ctx.globalAlpha = alpha * 0.78;
        ctx.fillStyle = style.surface;
        ctx.fillRect(px, py - 0.5, ts + 0.35, 1.5);
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(px, py - 0.3, ts + 0.35, 0.7);
      }
    }

    // Clean vertical seam sheen where two distinct liquid species touch side-by-side
    if (left && left.materialId !== liq.materialId) {
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = style.surface;
      ctx.fillRect(px - 0.5, fy, 1.4, fh);
    }
  }

  // Single centered element pill per contiguous liquid body in Gas/Liquid view
  if (showRegionBadges && ts >= 20) {
    const clusters = groupContiguousFluidRegions(doc.liquids);
    for (const cluster of clusters) {
      const style = getLiquidVisualStyle(cluster.materialId);
      const regionWidthPx = cluster.spanCols * ts;
      const anchorLiq = doc.liquids[cellKey(cluster.anchorX, cluster.anchorY)];
      const anchorSubmerged = Boolean(doc.liquids[cellKey(cluster.anchorX, cluster.anchorY - 1)]);
      const isAnchorDrop = !anchorSubmerged && anchorLiq?.fillLevel === 'drop';
      const anchorRatio = anchorSubmerged
        ? 1.0
        : anchorLiq?.fillLevel === 'drop'
          ? 0.36
          : anchorLiq?.fillLevel === 'half'
            ? 0.58
            : 0.94;
      const cx = camera.offsetX + (cluster.anchorX + 0.5) * ts;
      // For shallow droplets, float the pill into the clear upper half of the tile so the droplet itself stays 100% visible!
      const cy = isAnchorDrop
        ? camera.offsetY + (cluster.anchorY + 0.3) * ts
        : camera.offsetY + (cluster.anchorY + 1 - anchorRatio * 0.5) * ts;
      const showMass = regionWidthPx >= 64 || (isAnchorDrop && ts >= 28);
      const text = showMass
        ? `${style.label} · ${formatFluidMass(cluster.avgMassKg)}`
        : style.label;
      drawFluidRegionBadge(ctx, cx, cy, text, style.surface, style.deep, theme, regionWidthPx);
    }
  }
  ctx.restore();
}

function drawRoomOverlay(
  ctx: CanvasRenderingContext2D,
  analysis: BlueprintRoomAnalysis,
  camera: BlueprintCamera,
  selectedRoomAnchor: string | null | undefined,
  doc: BlueprintDocument,
  theme: ResolvedTheme,
) {
  const ts = camera.tileSize;
  ctx.save();

  for (const room of analysis.rooms) {
    const style = getRoomVisualStyle(room.roomType);
    const isSelected = selectedRoomAnchor === room.anchorKey;
    const cellSet = new Set(room.cells.map((c) => cellKey(c.x, c.y)));

    // 1. Soft room fill
    ctx.fillStyle = style.fill;
    for (const c of room.cells) {
      ctx.fillRect(camera.offsetX + c.x * ts, camera.offsetY + c.y * ts, ts, ts);
    }

    // 2. Perimeter outline
    ctx.strokeStyle = isSelected ? '#FFFFFF' : style.stroke;
    ctx.lineWidth = isSelected ? 2.5 : 1.6;
    ctx.beginPath();
    for (const c of room.cells) {
      const px = camera.offsetX + c.x * ts;
      const py = camera.offsetY + c.y * ts;
      if (!cellSet.has(cellKey(c.x, c.y - 1))) {
        ctx.moveTo(px, py + 0.5);
        ctx.lineTo(px + ts, py + 0.5);
      }
      if (!cellSet.has(cellKey(c.x + 1, c.y))) {
        ctx.moveTo(px + ts - 0.5, py);
        ctx.lineTo(px + ts - 0.5, py + ts);
      }
      if (!cellSet.has(cellKey(c.x, c.y + 1))) {
        ctx.moveTo(px, py + ts - 0.5);
        ctx.lineTo(px + ts, py + ts - 0.5);
      }
      if (!cellSet.has(cellKey(c.x - 1, c.y))) {
        ctx.moveTo(px + 0.5, py);
        ctx.lineTo(px + 0.5, py + ts);
      }
    }
    ctx.stroke();

    // 3. Centered room label stamp
    const cx = camera.offsetX + (room.centerX + 0.5) * ts;
    const cy = camera.offsetY + (room.centerY + 0.5) * ts;
    const title = `${room.tileCount} 格 · ${room.roomTypeName}`;
    const sub =
      room.maxLiquidPoolTiles > 0
        ? `液池 ${room.maxLiquidPoolTiles} 格 · ${room.width}×${room.height}`
        : `${room.width}×${room.height}`;

    ctx.font = '700 12px "JetBrains Mono", "PingFang SC", sans-serif';
    const w1 = ctx.measureText(title).width;
    ctx.font = '500 10px "JetBrains Mono", "PingFang SC", sans-serif';
    const w2 = ctx.measureText(sub).width;
    const bw = Math.max(w1, w2) + 16;
    const bh = 36;

    ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = isSelected ? '#00D2FF' : style.stroke;
    ctx.lineWidth = isSelected ? 2 : 1.2;
    drawRoundedRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme === 'dark' ? '#F8FAFC' : '#0F172A';
    ctx.font = '700 12px "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, cx, cy - 6);

    ctx.fillStyle = room.isOversized
      ? '#EF4444'
      : theme === 'dark'
        ? '#94A3B8'
        : '#475569';
    ctx.font = '500 10px "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.fillText(sub, cx, cy + 9);
  }

  // Silence unused doc warning if needed
  void doc;
  ctx.restore();
}

/**
 * Buildings whose real kanim sprite overhangs below the floor line (e.g. Steam Turbine's
 * 5 golden intake nozzles pass through the 1-tile insulated floor into the steam chamber below).
 * - floorFrac: vertical fraction (0..1) of the sprite where the floor contact line sits
 * - drawWidthTiles: authentic visual width in tiles (slightly wider than footprint if gauges protrude)
 */
const UNDER_TILE_SPECS: Record<string, { floorFrac: number; drawWidthTiles: number }> = {
  steam_turbine: { floorFrac: 0.705, drawWidthTiles: 5.2 },
};

/**
 * Buildings whose protruding arms/spouts extend outside their collision box or whose
 * visual anchor sits off-center within their tile footprint.
 */
const SPRITE_FIT_OVERRIDES: Record<
  string,
  { drawWidthTiles: number; anchorYFrac: number; cropBottomFrac?: number; bottomAlignTile?: number }
> = {
  auto_sweeper: { drawWidthTiles: 2.86, anchorYFrac: 0.68 },
  ir_industrial_sweeper: { drawWidthTiles: 2.86, anchorYFrac: 0.68 },
  ir_hpa_transfer_arm: { drawWidthTiles: 2.86, anchorYFrac: 0.68 },
  // 1×2 body (top glass tank at dy=0, full-width fish+bottle sign at dy=1) + hanging straw into dy=2
  underwater_milk_feeder: { drawWidthTiles: 0.92, anchorYFrac: 0.39 },
  // 1×3 footprint: blue/red dome at dy=0, solid grey fish+arrow box at dy=1, submerged open capture cell at dy=2
  // Crop out the retracted bottom suction straw (~28%) and flush-align the solid grey box bottom to dy=2 top.
  fish_pick_up: { drawWidthTiles: 0.96, anchorYFrac: 0.62, cropBottomFrac: 0.28, bottomAlignTile: 2 },
  fish_release: { drawWidthTiles: 0.96, anchorYFrac: 0.62, cropBottomFrac: 0.28, bottomAlignTile: 2 },
};

/** Solid-base fish station buildings that render in front of critters in the capture cell below (dy=2). */
const OVER_CRITTER_BUILDING_IDS = new Set<string>(['fish_pick_up', 'fish_release']);

/**
 * Wide/flat buildings whose extracted sprite aspect is slightly narrower than their true
 * ONI grid footprint (e.g. Liquid Tepidizer 4×1 and Launch Pad 7×2 span all tiles edge-to-edge in-game).
 */
const STRETCH_TO_FOOTPRINT_IDS = new Set<string>(['liquid_tepidizer', 'launch_pad']);

/**
 * Stackable rocket modules exported from ONI UI sprites include baked semi-transparent
 * black ground shadow ellipses (r,g,b=0, a~76..129) whose side wings rise above the
 * lowest fuselage outline. Stripping connected shadow pixels via a cached offscreen canvas
 * makes stacked modules sit flush top-to-bottom with crisp outlines and zero halo.
 */
const ROCKET_STACK_MODULE_IDS = new Set<string>([
  'steam_engine_base',
  'kerosene_engine_base',
  'biodiesel_engine_base',
  'solid_booster_base',
  'liquid_fuel_tank_base',
  'oxidizer_tank_base',
  'oxidizer_tank_liquid_base',
  'cargo_bay_base',
  'gas_cargo_bay_base',
  'liquid_cargo_bay_base',
  'command_module_base',
  'robo_pilot_command_module_base',
  'tourist_module_base',
  'research_module_base',
  'special_cargo_bay_base',
  'hydrogen_engine_base',
  'co2_engine',
  'sugar_engine',
  'steam_engine_cluster',
  'kerosene_engine_cluster_small',
  'kerosene_engine_cluster',
  'biodiesel_engine_cluster',
  'hep_engine',
  'hydrogen_engine_cluster',
  'habitat_module_small',
  'habitat_module_medium',
  'robo_pilot_module',
  'nosecone_basic',
  'nosecone_harvest',
  'orbital_cargo_module',
  'scout_module',
  'pioneer_module',
  'liquid_fuel_tank_cluster',
  'small_oxidizer_tank',
  'oxidizer_tank_cluster',
  'oxidizer_tank_liquid_cluster',
  'solid_cargo_bay_small',
  'liquid_cargo_bay_small',
  'gas_cargo_bay_small',
  'cargo_bay_cluster',
  'liquid_cargo_bay_cluster',
  'gas_cargo_bay_cluster',
  'research_cluster_module',
  'special_cargo_bay_cluster',
  'battery_module',
  'solar_panel_module',
  'artifact_cargo_bay',
  'scanner_module',
]);

interface CleanSpriteEntry {
  sourceImg: HTMLImageElement;
  img: HTMLCanvasElement;
  w: number;
  h: number;
}

const cleanRocketSpriteCache = new Map<string, CleanSpriteEntry | null>();

function getCleanRocketSprite(
  defId: string,
  meta: TrimmedSpriteMeta,
): { img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number } {
  const cached = cleanRocketSpriteCache.get(defId);
  if (cached && cached.sourceImg === meta.img) {
    return { img: cached.img, sx: 0, sy: 0, sw: cached.w, sh: cached.h };
  }
  if (cached === null) {
    return meta;
  }
  try {
    const w = Math.max(1, Math.round(meta.sw));
    const h = Math.max(1, Math.round(meta.sh));
    const work = document.createElement('canvas');
    work.width = w;
    work.height = h;
    const wctx = work.getContext('2d');
    if (!wctx) {
      cleanRocketSpriteCache.set(defId, null);
      return meta;
    }
    wctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, 0, 0, w, h);
    const imgData = wctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Flood-fill connected semi-transparent neutral-black shadow pixels in the bottom band
    const startY = Math.floor(h * 0.65);
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const isShadowOrEmpty = (p: number): boolean => {
      const a = data[p + 3];
      if (a <= 5) return true;
      return a <= 165 && data[p] <= 12 && data[p + 1] <= 12 && data[p + 2] <= 12;
    };

    const tryPush = (x: number, y: number) => {
      const idx = y * w + x;
      if (visited[idx]) return;
      if (isShadowOrEmpty(idx * 4)) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) tryPush(x, h - 1);
    for (let y = startY; y < h; y++) {
      tryPush(0, y);
      if (w > 1) tryPush(w - 1, y);
    }

    while (head < tail) {
      const idx = queue[head++];
      const p = idx * 4;
      if (data[p + 3] > 0) {
        data[p] = 0;
        data[p + 1] = 0;
        data[p + 2] = 0;
        data[p + 3] = 0;
      }
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) tryPush(x - 1, y);
      if (x + 1 < w) tryPush(x + 1, y);
      if (y > startY) tryPush(x, y - 1);
      if (y + 1 < h) tryPush(x, y + 1);
    }

    wctx.putImageData(imgData, 0, 0);

    // Compute tight opaque bounding box after shadow removal
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (data[(row + x) * 4 + 3] >= 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      cleanRocketSpriteCache.set(defId, null);
      return meta;
    }
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    const octx = out.getContext('2d');
    if (!octx) {
      cleanRocketSpriteCache.set(defId, null);
      return meta;
    }
    octx.drawImage(work, minX, minY, cw, ch, 0, 0, cw, ch);
    cleanRocketSpriteCache.set(defId, { sourceImg: meta.img, img: out, w: cw, h: ch });
    return { img: out, sx: 0, sy: 0, sw: cw, sh: ch };
  } catch {
    cleanRocketSpriteCache.set(defId, null);
    return meta;
  }
}

/**
 * Backwall-mounted aquatic ranch stations that visually rest flush on the bottom of
 * their 2×3 / 3×3 grid footprint (matching in-game ONI alignment).
 */
const BOTTOM_ALIGNED_BUILDING_IDS = new Set<string>([
  'aquatic_grooming_station',
  'aquatic_milking_station',
  'aquatic_shearing_station',
  'oil_well',
]);

/**
 * Pure automation logic gates belong strictly on the Automation overlay in ONI (hidden in Overview
 * unless selected/hovered), whereas physical wall sensors & switches remain visible in Overview.
 */
const LOGIC_GATE_ONLY_IDS = new Set<string>([
  'not_gate',
  'and_gate',
  'or_gate',
  'buffer_gate',
  'filter_gate',
  'logic_counter',
  'logic_ribbon_reader',
  'logic_ribbon_writer',
  'logic_gate_xor',
  'logic_memory',
  'logic_gate_multiplexer',
  'logic_gate_demultiplexer',
]);

function drawOverhangSlice(
  ctx: CanvasRenderingContext2D,
  inst: BlueprintBuildingInstance,
  def: BlueprintBuildingDef,
  meta: TrimmedSpriteMeta,
  spec: { floorFrac: number; drawWidthTiles: number },
  camera: BlueprintCamera,
  part: 'under' | 'over',
  alpha: number,
) {
  const ts = camera.tileSize;
  const { width, height } = getEffectiveDimensions(def, inst.rotation);
  const px = camera.offsetX + inst.x * ts;
  const py = camera.offsetY + inst.y * ts;
  const pw = width * ts;
  const ph = height * ts;

  const fullW = spec.drawWidthTiles * ts;
  const fullH = fullW * (meta.sh / meta.sw);
  const floorY = py + ph;
  const topY = floorY - fullH * spec.floorFrac;

  const srcCut = meta.sh * spec.floorFrac;
  const dstCut = fullH * spec.floorFrac;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(px + pw / 2, 0);
  if (inst.flippedX) ctx.scale(-1, 1);

  if (part === 'under') {
    ctx.drawImage(
      meta.img,
      meta.sx,
      meta.sy + srcCut,
      meta.sw,
      meta.sh - srcCut,
      -fullW / 2,
      topY + dstCut,
      fullW,
      fullH - dstCut,
    );
  } else {
    ctx.drawImage(
      meta.img,
      meta.sx,
      meta.sy,
      meta.sw,
      srcCut,
      -fullW / 2,
      topY,
      fullW,
      dstCut,
    );
  }
  ctx.restore();
}

const CONE_LIGHT_IDS = new Set(['ceiling_light', 'glass_ceiling_light']);

function isLightOccluded(
  x: number,
  y: number,
  solidTileTypeMap?: Map<string, string>,
): boolean {
  if (!solidTileTypeMap) return false;
  const tileId = solidTileTypeMap.get(cellKey(x, y));
  return Boolean(tileId && tileId !== 'window_tile');
}

/**
 * Compute exact ONI illuminated grid cells for ceiling lights using Klei's
 * DiscreteShadowCaster rules (canvas +y points South/downward):
 * - ceiling_light / glass_ceiling_light: LightShape.Cone (S_SW + S_SE), range 8
 * - mercury_ceiling_light: LightShape.Quad, width 3, range 8 southward
 * Opaque solid tiles occlude light; window_tile, mesh_tile, and airflow_tile let light pass.
 */
export function computeLightCoverageCells(
  defId: string,
  originX: number,
  originY: number,
  solidTileTypeMap?: Map<string, string>,
  boardBounds?: { width: number; height: number },
): Array<{ x: number; y: number }> {
  const inBounds = (x: number, y: number) =>
    !boardBounds || (x >= 0 && y >= 0 && x < boardBounds.width && y < boardBounds.height);

  const visited = new Set<string>();
  const cells: Array<{ x: number; y: number }> = [];
  const addCell = (x: number, y: number) => {
    if (!inBounds(x, y)) return;
    const k = cellKey(x, y);
    if (visited.has(k)) return;
    visited.add(k);
    cells.push({ x, y });
  };

  if (defId === 'mercury_ceiling_light') {
    const range = 8;
    const width = 3;
    for (let dx = 0; dx < width; dx++) {
      const cx = originX + dx;
      for (let dy = 0; dy < range; dy++) {
        const cy = originY + dy;
        if (!inBounds(cx, cy)) break;
        if (isLightOccluded(cx, cy, solidTileTypeMap)) break;
        addCell(cx, cy);
      }
    }
    return cells;
  }

  if (!CONE_LIGHT_IDS.has(defId)) return cells;

  const range = 8;
  const rangeSq = range * range;
  addCell(originX, originY);

  const scanConeHalf = (
    dir: -1 | 1,
    depth: number,
    startSlope: number,
    endSlope: number,
  ) => {
    if (depth > range || startSlope < endSlope) return;
    const cy = originY + depth;
    if (boardBounds && cy >= boardBounds.height) return;

    let k = Math.round(startSlope * depth);
    let curStartSlope = startSlope;
    let lastValidK = k;
    let scannedAny = false;

    while (k >= 0 && k / depth >= endSlope) {
      const cx = originX + dir * k;
      lastValidK = k;
      scannedAny = true;

      if (k * k + depth * depth <= rangeSq && inBounds(cx, cy)) {
        const occluded = isLightOccluded(cx, cy, solidTileTypeMap);
        const prevX = originX + dir * (k + 1);
        const prevOccluded =
          k < Math.round(startSlope * depth) &&
          inBounds(prevX, cy) &&
          isLightOccluded(prevX, cy, solidTileTypeMap);

        if (occluded) {
          const prevOpen =
            k < Math.round(startSlope * depth) &&
            inBounds(prevX, cy) &&
            !isLightOccluded(prevX, cy, solidTileTypeMap) &&
            !isLightOccluded(prevX, cy - 1, solidTileTypeMap);
          if (prevOpen) {
            const nextEndSlope = (k + 0.5) / (depth - 0.5);
            scanConeHalf(dir, depth + 1, curStartSlope, nextEndSlope);
          }
        } else {
          if (prevOccluded) {
            curStartSlope = (k + 0.5) / (depth + 0.5);
          }
          if (!isLightOccluded(cx, cy - 1, solidTileTypeMap)) {
            addCell(cx, cy);
          }
        }
      }
      k--;
    }

    if (scannedAny && depth < range) {
      const tailX = originX + dir * lastValidK;
      if (inBounds(tailX, cy) && !isLightOccluded(tailX, cy, solidTileTypeMap)) {
        scanConeHalf(dir, depth + 1, curStartSlope, endSlope);
      }
    }
  };

  scanConeHalf(-1, 1, 1.0, 0.0);
  scanConeHalf(1, 1, 1.0, 0.0);
  return cells;
}

/**
 * Collect all cells that behave as `Grid.Solid == true` for ONI Auto-Sweeper (`SolidTransferArm`)
 * line-of-sight checks:
 * - All tiles (including `airflow_tile` and `mesh_tile`, which carry `SimCellOccupier` in ONI)
 * - Closed airlocks / pressure doors / bunker doors (excluding `pneumatic_door` and open doors)
 * - Building `solidOffsets` (e.g. Steam Turbine bottom floor)
 */
export function computeSweeperSolidCells(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): Set<string> {
  const solid = new Set<string>();
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    const isTile = def.objectLayer === 'tile';
    const isSolidClosedDoor =
      def.objectLayer === 'door' && def.id !== 'pneumatic_door' && !inst.isOpen;
    if (isTile || isSolidClosedDoor) {
      const dims = getEffectiveDimensions(def, inst.rotation);
      for (let dy = 0; dy < dims.height; dy++) {
        for (let dx = 0; dx < dims.width; dx++) {
          solid.add(cellKey(inst.x + dx, inst.y + dy));
        }
      }
      continue;
    }
    if (def.solidOffsets && def.solidOffsets.length > 0) {
      for (const sc of getSolidCells(def, inst.x, inst.y, inst.rotation, inst.flippedX)) {
        solid.add(cellKey(sc.x, sc.y));
      }
    }
  }
  return solid;
}

/**
 * Exact replica of ONI `Grid.FastTestLineOfSightSolid(x, y, x2, y2)` used by
 * `SolidTransferArm.AsyncUpdate` -> `Grid.IsPhysicallyAccessible(..., blocking_tile_visible: true)`.
 * Checks ONLY strictly intermediate cells (`1 <= i < majorLen`); the target cell itself is NOT blocked.
 */
export function fastTestLineOfSightSolid(
  x: number,
  y: number,
  x2: number,
  y2: number,
  solidCells: Set<string>,
): boolean {
  const dx = x2 - x;
  const dy = y2 - y;
  const diagStepX = Math.sign(dx);
  const diagStepY = Math.sign(dy);
  let straightStepX = diagStepX;
  let straightStepY = 0;
  let major = Math.abs(dx);
  let minor = Math.abs(dy);

  if (major <= minor) {
    major = Math.abs(dy);
    minor = Math.abs(dx);
    straightStepY = dy < 0 ? -1 : dy > 0 ? 1 : 0;
    straightStepX = 0;
  }

  let err = major >> 1;
  let cx = x;
  let cy = y;
  for (let i = 1; i < major; i++) {
    err += minor;
    if (err < major) {
      cx += straightStepX;
      cy += straightStepY;
    } else {
      err -= major;
      cx += diagStepX;
      cy += diagStepY;
    }
    if (solidCells.has(cellKey(cx, cy))) {
      return false;
    }
  }
  return true;
}

/**
 * Compute all grid cells actually reachable by an ONI Auto-Sweeper (`SolidTransferArm`),
 * matching the game's `[-radius..+radius]` box filtered by `FastTestLineOfSightSolid`.
 */
export function computeAutoSweeperReachCells(
  centerX: number,
  centerY: number,
  radius: number,
  solidCells?: Set<string>,
  boardBounds?: { width: number; height: number },
): Array<{ x: number; y: number }> {
  const cells: Array<{ x: number; y: number }> = [];
  const inBounds = (x: number, y: number) =>
    !boardBounds || (x >= 0 && y >= 0 && x < boardBounds.width && y < boardBounds.height);

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const tx = centerX + dx;
      const ty = centerY + dy;
      if (!inBounds(tx, ty)) continue;
      if (!solidCells || fastTestLineOfSightSolid(centerX, centerY, tx, ty, solidCells)) {
        cells.push({ x: tx, y: ty });
      }
    }
  }
  return cells;
}

function drawAutoSweeperReachOverlay(
  ctx: CanvasRenderingContext2D,
  centerCellX: number,
  centerCellY: number,
  radius: number,
  camera: BlueprintCamera,
  sweeperSolidCells: Set<string> | undefined,
  boardBounds: { width: number; height: number } | undefined,
  emphasized: boolean,
) {
  const ts = camera.tileSize;
  const reachCells = computeAutoSweeperReachCells(
    centerCellX,
    centerCellY,
    radius,
    sweeperSolidCells,
    boardBounds,
  );
  if (reachCells.length === 0) return;
  const reachSet = new Set(reachCells.map((c) => cellKey(c.x, c.y)));
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = emphasized ? 'rgba(0, 210, 255, 0.12)' : 'rgba(0, 210, 255, 0.065)';
  for (const c of reachCells) {
    ctx.fillRect(camera.offsetX + c.x * ts, camera.offsetY + c.y * ts, ts, ts);
  }
  ctx.strokeStyle = emphasized ? '#00D2FF' : 'rgba(0, 210, 255, 0.65)';
  ctx.lineWidth = emphasized ? 1.5 : 1.1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  for (const c of reachCells) {
    const cx0 = camera.offsetX + c.x * ts;
    const cy0 = camera.offsetY + c.y * ts;
    if (!reachSet.has(cellKey(c.x, c.y - 1))) {
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0 + ts, cy0);
    }
    if (!reachSet.has(cellKey(c.x, c.y + 1))) {
      ctx.moveTo(cx0, cy0 + ts);
      ctx.lineTo(cx0 + ts, cy0 + ts);
    }
    if (!reachSet.has(cellKey(c.x - 1, c.y))) {
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0, cy0 + ts);
    }
    if (!reachSet.has(cellKey(c.x + 1, c.y))) {
      ctx.moveTo(cx0 + ts, cy0);
      ctx.lineTo(cx0 + ts, cy0 + ts);
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawBuildingInstance(
  ctx: CanvasRenderingContext2D,
  inst: BlueprintBuildingInstance,
  def: BlueprintBuildingDef,
  camera: BlueprintCamera,
  theme: ResolvedTheme,
  alpha: number,
  isSelected: boolean,
  isHovered: boolean,
  onSpriteLoaded?: () => void,
  solidTileTypeMap?: Map<string, string>,
  showReachOverlay = false,
  boardBounds?: { width: number; height: number },
  sweeperSolidCells?: Set<string>,
) {
  const ts = camera.tileSize;
  const { width, height } = getEffectiveDimensions(def, inst.rotation);
  const px = camera.offsetX + inst.x * ts;
  const py = camera.offsetY + inst.y * ts;
  const pw = width * ts;
  const ph = height * ts;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (def.objectLayer === 'tile') {
    const atlas =
      def.width === 1 && def.height === 1 && solidTileTypeMap
        ? getOrLoadBpTileAtlas(def, onSpriteLoaded)
        : null;
    if (atlas && solidTileTypeMap) {
      // Exact Klei 4x4 auto-tile atlas layout:
      // col = (S?1:0) + (E?2:0), row = (W?1:0) + (N?2:0)
      // Bleed = 32px around 144px core inside 208px cell -> draw size = ts * (208/144)
      // Only merge borders between IDENTICAL tile types (matches real ONI — prevents flat grey
      // normal tiles from losing their edges and bleeding over insulated/farm/metal tiles!).
      const nType = solidTileTypeMap.get(cellKey(inst.x, inst.y - 1));
      const eType = solidTileTypeMap.get(cellKey(inst.x + 1, inst.y));
      const sType = solidTileTypeMap.get(cellKey(inst.x, inst.y + 1));
      const wType = solidTileTypeMap.get(cellKey(inst.x - 1, inst.y));
      const hasN = nType === def.id;
      const hasE = eType === def.id;
      const hasS = sType === def.id;
      const hasW = wType === def.id;
      const diffN = nType !== undefined && nType !== def.id;
      const diffE = eType !== undefined && eType !== def.id;
      const diffS = sType !== undefined && sType !== def.id;
      const diffW = wType !== undefined && wType !== def.id;
      const col = (hasS ? 1 : 0) + (hasE ? 2 : 0);
      const row = (hasW ? 1 : 0) + (hasN ? 2 : 0);
      const { cellPx } = atlas;
      const bleedRatio = 32 / 144;
      const drawSize = ts * (1 + bleedRatio * 2);
      const padOff = ts * bleedRatio;
      // Inset 0.75px inside each 64×64 cell to guarantee WebP/bilinear never leaks adjacent row borders
      const srcInset = 0.75;

      // Clip out concave diagonal bleed quadrants (same-type L-corners) AND clamp bleed flush
      // to [px, py, ts, ts] on any side touching a DIFFERENT solid tile type so textures never overlap.
      const clipNW = hasN && hasW && solidTileTypeMap.get(cellKey(inst.x - 1, inst.y - 1)) !== def.id;
      const clipNE = hasN && hasE && solidTileTypeMap.get(cellKey(inst.x + 1, inst.y - 1)) !== def.id;
      const clipSE = hasS && hasE && solidTileTypeMap.get(cellKey(inst.x + 1, inst.y + 1)) !== def.id;
      const clipSW = hasS && hasW && solidTileTypeMap.get(cellKey(inst.x - 1, inst.y + 1)) !== def.id;
      const hasDiffEdge = diffN || diffE || diffS || diffW;
      const hasCornerClip = clipNW || clipNE || clipSE || clipSW;

      if (hasDiffEdge || hasCornerClip) {
        const clipX0 = diffW ? px : px - padOff;
        const clipY0 = diffN ? py : py - padOff;
        const clipX1 = diffE ? px + ts : px + ts + padOff;
        const clipY1 = diffS ? py + ts : py + ts + padOff;
        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX0, clipY0, clipX1 - clipX0, clipY1 - clipY0);
        if (clipNW) ctx.rect(px - padOff - 0.5, py - padOff - 0.5, padOff + 0.5, padOff + 0.5);
        if (clipNE) ctx.rect(px + ts, py - padOff - 0.5, padOff + 0.5, padOff + 0.5);
        if (clipSE) ctx.rect(px + ts, py + ts, padOff + 0.5, padOff + 0.5);
        if (clipSW) ctx.rect(px - padOff - 0.5, py + ts, padOff + 0.5, padOff + 0.5);
        ctx.clip('evenodd');
      }

      ctx.drawImage(
        atlas.img,
        atlas.ox + col * cellPx + srcInset,
        atlas.oy + row * cellPx + srcInset,
        cellPx - srcInset * 2,
        cellPx - srcInset * 2,
        px - padOff,
        py - padOff,
        drawSize,
        drawSize,
      );

      if (hasDiffEdge || hasCornerClip) {
        ctx.restore();
      }
      // Subtle seam stroke on mixed-type boundaries so clipped edges stay crisply defined
      if (hasDiffEdge) {
        ctx.save();
        ctx.strokeStyle = theme === 'dark' ? 'rgba(15, 23, 42, 0.72)' : 'rgba(30, 41, 59, 0.58)';
        ctx.lineWidth = Math.max(1, ts * 0.04);
        ctx.beginPath();
        if (diffN) { ctx.moveTo(px, py + 0.5); ctx.lineTo(px + ts, py + 0.5); }
        if (diffE) { ctx.moveTo(px + ts - 0.5, py); ctx.lineTo(px + ts - 0.5, py + ts); }
        if (diffS) { ctx.moveTo(px, py + ts - 0.5); ctx.lineTo(px + ts, py + ts - 0.5); }
        if (diffW) { ctx.moveTo(px + 0.5, py); ctx.lineTo(px + 0.5, py + ts); }
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);
      if (meta) {
        const isOverhangTile =
          def.id === 'heavi_joint_plate_20kw' ||
          def.id === 'heavi_joint_plate_50kw' ||
          def.id === 'ir_auto_hpa_solid_rail_bridge_tile';
        const isStretch = def.width === 1 && def.height === 1 && !isOverhangTile;
        ctx.save();
        ctx.translate(px + pw / 2, py + ph / 2);
        if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
        if (inst.flippedX) ctx.scale(-1, 1);
        if (isOverhangTile) {
          const bh = ts;
          const bw = bh * (meta.sw / meta.sh);
          ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -bw / 2, -bh / 2, bw, bh);
        } else if (isStretch) {
          const bw = def.width * ts;
          const bh = def.height * ts;
          ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -bw / 2, -bh / 2, bw, bh);
        } else {
          const bw = def.width * ts;
          const bh = def.height * ts;
          const scale = Math.min(bw / meta.sw, bh / meta.sh);
          ctx.drawImage(
            meta.img,
            meta.sx,
            meta.sy,
            meta.sw,
            meta.sh,
            (-meta.sw * scale) / 2,
            (-meta.sh * scale) / 2,
            meta.sw * scale,
            meta.sh * scale,
          );
        }
        ctx.restore();
      } else {
        drawTileVisual(ctx, def, px, py, width, height, ts, theme);
      }
    }
  } else if (def.objectLayer === 'door') {
    const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);
    if (meta) {
      const bw = def.width * ts;
      const bh = def.height * ts;
      ctx.save();
      ctx.translate(px + pw / 2, py + ph / 2);
      if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
      if (inst.flippedX) ctx.scale(-1, 1);

      if (inst.isOpen) {
        // Open door: draw retracted real-sprite frame caps at both ends + hollow open passage
        const isTall = def.height >= def.width;
        const pad = Math.max(1, ts * 0.06);

        // Subtle translucent open-door cavity + dashed vertical/horizontal rails
        ctx.fillStyle =
          theme === 'dark' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.06)';
        ctx.fillRect(-bw / 2 + pad, -bh / 2 + pad, bw - pad * 2, bh - pad * 2);

        // Faint ghosted door leaves inside so user still recognizes door material/type
        ctx.save();
        ctx.globalAlpha = alpha * 0.16;
        ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -bw / 2, -bh / 2, bw, bh);
        ctx.restore();

        ctx.strokeStyle =
          theme === 'dark' ? 'rgba(52, 211, 153, 0.62)' : 'rgba(5, 150, 105, 0.58)';
        ctx.lineWidth = Math.max(1, ts * 0.045);
        ctx.save();
        ctx.setLineDash([Math.max(2, ts * 0.13), Math.max(2, ts * 0.11)]);
        if (isTall) {
          ctx.beginPath();
          ctx.moveTo(-bw / 2 + pad, -bh / 2);
          ctx.lineTo(-bw / 2 + pad, bh / 2);
          ctx.moveTo(bw / 2 - pad, -bh / 2);
          ctx.lineTo(bw / 2 - pad, bh / 2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(-bw / 2, -bh / 2 + pad);
          ctx.lineTo(bw / 2, -bh / 2 + pad);
          ctx.moveTo(-bw / 2, bh / 2 - pad);
          ctx.lineTo(bw / 2, bh / 2 - pad);
          ctx.stroke();
        }
        ctx.restore();

        if (isTall) {
          const capRatio = 0.15;
          const srcCapH = meta.sh * capRatio;
          const dstCapH = bh * capRatio;
          ctx.drawImage(
            meta.img,
            meta.sx,
            meta.sy,
            meta.sw,
            srcCapH,
            -bw / 2,
            -bh / 2,
            bw,
            dstCapH,
          );
          ctx.drawImage(
            meta.img,
            meta.sx,
            meta.sy + meta.sh - srcCapH,
            meta.sw,
            srcCapH,
            -bw / 2,
            bh / 2 - dstCapH,
            bw,
            dstCapH,
          );
        } else {
          const capRatio = 0.15;
          const srcCapW = meta.sw * capRatio;
          const dstCapW = bw * capRatio;
          ctx.drawImage(
            meta.img,
            meta.sx,
            meta.sy,
            srcCapW,
            meta.sh,
            -bw / 2,
            -bh / 2,
            dstCapW,
            bh,
          );
          ctx.drawImage(
            meta.img,
            meta.sx + meta.sw - srcCapW,
            meta.sy,
            srcCapW,
            meta.sh,
            bw / 2 - dstCapW,
            -bh / 2,
            dstCapW,
            bh,
          );
        }

        // Crisp emerald status dot & small upright "开" label when zoomed in enough
        ctx.restore();
        if (ts >= 18) {
          ctx.save();
          const cx = px + pw / 2;
          const cy = py + ph / 2;
          const dotR = Math.max(2.2, Math.min(4.2, ts * 0.09));
          ctx.fillStyle = theme === 'dark' ? 'rgba(6, 78, 59, 0.85)' : 'rgba(236, 253, 245, 0.92)';
          ctx.strokeStyle = theme === 'dark' ? '#34D399' : '#059669';
          ctx.lineWidth = 1.2;
          const boxW = Math.max(15, ts * 0.52);
          const boxH = Math.max(14, ts * 0.44);
          if (ts >= 24) {
            ctx.beginPath();
            ctx.roundRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 3);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = theme === 'dark' ? '#A7F3D0' : '#047857';
            ctx.font = `700 ${Math.max(9, Math.round(ts * 0.28))}px system-ui, -apple-system, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('开', cx, cy + 0.5);
          } else {
            ctx.beginPath();
            ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
            ctx.fillStyle = '#10B981';
            ctx.fill();
          }
          ctx.restore();
        }
      } else {
        ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -bw / 2, -bh / 2, bw, bh);
        ctx.restore();
      }
    } else {
      drawDoorVisual(ctx, def, px, py, width, height, ts, theme, inst.isOpen);
    }
  } else if (def.id === 'ladder' || def.id === 'ladder_fast' || def.id === 'fire_pole') {
    const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);
    if (meta) {
      ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, px, py, pw, ph);
    } else {
      const cx = px + ts * 0.5;
      if (def.id === 'ladder' || def.id === 'ladder_fast') {
        ctx.strokeStyle = def.id === 'ladder_fast' ? '#38BDF8' : '#CA8A04';
        ctx.lineWidth = Math.max(1.5, ts * 0.08);
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.24, py);
        ctx.lineTo(px + ts * 0.24, py + ts);
        ctx.moveTo(px + ts * 0.76, py);
        ctx.lineTo(px + ts * 0.76, py + ts);
        for (const r of [0.22, 0.52, 0.82]) {
          ctx.moveTo(px + ts * 0.24, py + ts * r);
          ctx.lineTo(px + ts * 0.76, py + ts * r);
        }
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#EAB308';
        ctx.lineWidth = Math.max(2.2, ts * 0.12);
        ctx.beginPath();
        ctx.moveTo(cx, py);
        ctx.lineTo(cx, py + ts);
        ctx.stroke();
      }
    }
  } else if (def.isBridge) {
    // Bridge: draw real trimmed sprite cleanly with subtle outline instead of opaque white card
    const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);
    const pad = Math.max(0.5, ts * 0.04);
    if (meta) {
      ctx.strokeStyle = def.schematicColor || '#38BDF8';
      ctx.globalAlpha = alpha * 0.28;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
      ctx.globalAlpha = alpha;
      const baseW = def.width * ts - pad * 2;
      const baseH = def.height * ts - pad * 2;
      const scale = Math.min(baseW / meta.sw, baseH / meta.sh);
      const dw = meta.sw * scale;
      const dh = meta.sh * scale;
      ctx.save();
      ctx.translate(px + pw / 2, py + ph / 2);
      if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
      if (inst.flippedX) ctx.scale(-1, 1);
      ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.strokeStyle = def.schematicColor || '#38BDF8';
      ctx.fillStyle = theme === 'dark' ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.82)';
      ctx.lineWidth = Math.max(1.5, ts * 0.07);
      drawRoundedRect(ctx, px + pad, py + pad, pw - pad * 2, ph - pad * 2, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = def.schematicColor || '#38BDF8';
      ctx.font = `700 ${Math.max(8, Math.floor(ts * 0.32))}px "JetBrains Mono", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.shortLabel || '桥', px + pw / 2, py + ph / 2);
    }
  } else {
    // Standard building or logic/sensor node
    const pad = Math.max(0.5, ts * 0.02);
    const accent = def.schematicColor || '#0284C7';
    const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);

    if (meta) {
      // Subtle translucent footprint hint only (no heavy opaque white sticker box!)
      if (isSelected || isHovered) {
        ctx.fillStyle = theme === 'dark' ? 'rgba(14, 165, 233, 0.12)' : 'rgba(14, 165, 233, 0.08)';
        ctx.fillRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
      }
      ctx.strokeStyle = accent;
      ctx.globalAlpha = alpha * (isSelected || isHovered ? 0.5 : 0.22);
      ctx.lineWidth = 1;
      ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
      ctx.globalAlpha = alpha;
    } else {
      ctx.fillStyle =
        theme === 'dark' ? 'rgba(30, 36, 46, 0.86)' : 'rgba(255, 255, 255, 0.88)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.2, ts * 0.05);
      drawRoundedRect(ctx, px + pad, py + pad, pw - pad * 2, ph - pad * 2, Math.min(6, ts * 0.16));
      ctx.fill();
      ctx.stroke();
    }

    // Solid base highlight (e.g. Solar Panel / Gantry solid floor cells)
    if (def.solidOffsets && def.solidOffsets.length > 0) {
      const solids = getSolidCells(def, inst.x, inst.y, inst.rotation, inst.flippedX);
      ctx.fillStyle = theme === 'dark' ? 'rgba(180, 83, 9, 0.55)' : 'rgba(217, 119, 6, 0.45)';
      for (const sc of solids) {
        ctx.fillRect(
          camera.offsetX + sc.x * ts + 1,
          camera.offsetY + sc.y * ts + 1,
          ts - 2,
          ts - 2,
        );
      }
    }

    if (meta) {
      const overhangSpec = !inst.rotation ? UNDER_TILE_SPECS[def.id] : undefined;
      const fitOverride = SPRITE_FIT_OVERRIDES[def.id];
      const isRocketStack = !inst.rotation && ROCKET_STACK_MODULE_IDS.has(def.id);
      if (overhangSpec) {
        drawOverhangSlice(ctx, inst, def, meta, overhangSpec, camera, 'over', alpha);
      } else if (fitOverride) {
        const srcH = fitOverride.cropBottomFrac
          ? meta.sh * (1 - fitOverride.cropBottomFrac)
          : meta.sh;
        const dw = fitOverride.drawWidthTiles * ts;
        const dh = dw * (srcH / meta.sw);
        ctx.save();
        if (fitOverride.bottomAlignTile !== undefined && !inst.rotation) {
          const anchorX = px + pw / 2;
          const bottomY = py + fitOverride.bottomAlignTile * ts;
          ctx.translate(anchorX, bottomY);
          if (inst.flippedX) ctx.scale(-1, 1);
          ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, srcH, -dw / 2, -dh, dw, dh);
        } else {
          ctx.translate(px + pw / 2, py + ph / 2);
          if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
          if (inst.flippedX) ctx.scale(-1, 1);
          ctx.drawImage(
            meta.img,
            meta.sx,
            meta.sy,
            meta.sw,
            srcH,
            -dw / 2,
            -dh * fitOverride.anchorYFrac,
            dw,
            dh,
          );
        }
        ctx.restore();
      } else if (isRocketStack) {
        const clean = getCleanRocketSprite(def.id, meta);
        const dh = def.height * ts;
        const dw = Math.min(def.width * ts, dh * (clean.sw / clean.sh));
        ctx.save();
        ctx.translate(px + pw / 2, py + ph / 2);
        if (inst.flippedX) ctx.scale(-1, 1);
        ctx.drawImage(clean.img, clean.sx, clean.sy, clean.sw, clean.sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else if (STRETCH_TO_FOOTPRINT_IDS.has(def.id)) {
        const inset = Math.max(0.5, ts * 0.02);
        const dw = Math.max(6, def.width * ts - inset * 2);
        const dh = Math.max(6, def.height * ts - inset * 2);
        ctx.save();
        ctx.translate(px + pw / 2, py + ph / 2);
        if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
        if (inst.flippedX) ctx.scale(-1, 1);
        ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else {
        const inset = Math.max(0.5, ts * 0.02);
        const baseW = Math.max(6, def.width * ts - inset * 2);
        const baseH = Math.max(6, def.height * ts - inset * 2);
        const scale = Math.min(baseW / meta.sw, baseH / meta.sh);
        const dw = meta.sw * scale;
        const dh = meta.sh * scale;

        // Ground buildings & aquatic ranch stations sit on floor; ceiling fixtures hang from ceiling; others center
        const isBottomAligned =
          !inst.rotation &&
          (def.buildRule === 'OnFloor' ||
            def.buildRule === 'OnFloorOrWall' ||
            def.buildRule === 'OnFloorOrBuildingAttachPoint' ||
            def.buildRule === 'WallFloor' ||
            BOTTOM_ALIGNED_BUILDING_IDS.has(def.id));
        const isTopAligned = !inst.rotation && def.buildRule === 'OnCeiling';

        let centerY = py + ph / 2;
        if (isBottomAligned) centerY = py + ph - inset - dh / 2;
        else if (isTopAligned) centerY = py + inset + dh / 2;

        ctx.save();
        ctx.translate(px + pw / 2, centerY);
        if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
        if (inst.flippedX) ctx.scale(-1, 1);
        ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      }
    } else {
      // Crisp CAD schematic emblem fallback until sprite is available
      ctx.fillStyle = accent;
      ctx.globalAlpha = alpha * 0.18;
      ctx.fillRect(px + pad + 2, py + pad + 2, pw - (pad + 2) * 2, Math.min(6, ph * 0.22));
      ctx.globalAlpha = alpha;
    }

    // Show short label when sprite is missing, or compact bottom pill only when focused/hovered at comfortable zoom
    const shouldDrawLabel =
      ts >= 18 && (!meta || (ts >= 30 && height >= 2 && (isSelected || isHovered)));
    if (shouldDrawLabel) {
      const label = def.shortLabel || def.name.slice(0, 4);
      const fontSize = Math.max(8, Math.min(12, Math.floor(ts * (width === 1 ? 0.28 : 0.34))));
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = meta && height >= 2 ? 'bottom' : 'middle';
      const ly = meta && height >= 2 ? py + ph - 2 : py + ph / 2;
      if (meta) {
        const lw = ctx.measureText(label).width + 8;
        ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.78)' : 'rgba(255, 255, 255, 0.86)';
        drawRoundedRect(ctx, px + pw / 2 - lw / 2, ly - fontSize - 1, lw, fontSize + 3, 3);
        ctx.fill();
      }
      ctx.fillStyle = theme === 'dark' ? '#E2E8F0' : '#0F172A';
      ctx.fillText(label, px + pw / 2, ly, pw - 4);
    }
  }

  // Selection or hover highlight
  if (isSelected || isHovered) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = isSelected ? '#00D2FF' : 'rgba(0, 210, 255, 0.72)';
    ctx.lineWidth = isSelected ? 2.4 : 1.6;
    ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  }

  // Auto-Sweeper ONI-accurate reach visualization (9×9 box occluded by solid tiles/closed airlocks via FastTestLineOfSightSolid)
  if (def.sweepRadius && (isSelected || isHovered || showReachOverlay)) {
    drawAutoSweeperReachOverlay(
      ctx,
      inst.x + Math.floor(width / 2),
      inst.y + Math.floor(height / 2),
      def.sweepRadius,
      camera,
      sweeperSolidCells,
      boardBounds,
      Boolean(isSelected || isHovered),
    );
  }

  // Ceiling / Glass / Mercury Light ONI illumination zone visualization when selected, hovered, or reach overlay enabled
  if (
    (def.id === 'ceiling_light' ||
      def.id === 'glass_ceiling_light' ||
      def.id === 'mercury_ceiling_light') &&
    (isSelected || isHovered || showReachOverlay)
  ) {
    const litCells = computeLightCoverageCells(
      def.id,
      inst.x,
      inst.y,
      solidTileTypeMap,
      boardBounds,
    );
    if (litCells.length > 0) {
      const litSet = new Set(litCells.map((c) => cellKey(c.x, c.y)));
      ctx.globalAlpha = 1;
      ctx.fillStyle =
        isSelected || isHovered ? 'rgba(250, 204, 21, 0.15)' : 'rgba(250, 204, 21, 0.08)';
      for (const c of litCells) {
        ctx.fillRect(camera.offsetX + c.x * ts, camera.offsetY + c.y * ts, ts, ts);
      }
      ctx.strokeStyle = isSelected || isHovered ? '#FACC15' : 'rgba(250, 204, 21, 0.65)';
      ctx.lineWidth = isSelected || isHovered ? 1.4 : 1.0;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (const c of litCells) {
        const cx0 = camera.offsetX + c.x * ts;
        const cy0 = camera.offsetY + c.y * ts;
        if (!litSet.has(cellKey(c.x, c.y - 1))) {
          ctx.moveTo(cx0, cy0);
          ctx.lineTo(cx0 + ts, cy0);
        }
        if (!litSet.has(cellKey(c.x, c.y + 1))) {
          ctx.moveTo(cx0, cy0 + ts);
          ctx.lineTo(cx0 + ts, cy0 + ts);
        }
        if (!litSet.has(cellKey(c.x - 1, c.y))) {
          ctx.moveTo(cx0, cy0);
          ctx.lineTo(cx0, cy0 + ts);
        }
        if (!litSet.has(cellKey(c.x + 1, c.y))) {
          ctx.moveTo(cx0 + ts, cy0);
          ctx.lineTo(cx0 + ts, cy0 + ts);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
}

/**
 * Pure 2D Canvas Blueprint Renderer shared by Desktop Editor, Mobile Viewer, and Offscreen PNG Exporter.
 */
export function renderBlueprintCanvas(
  ctx: CanvasRenderingContext2D,
  opts: BlueprintRenderOptions,
): void {
  const {
    doc,
    defMap,
    overlay,
    theme,
    camera,
    viewportWidth,
    viewportHeight,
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
    showPipeFlow = true,
    flowAnimPhase = 0.5,
    ghost,
    showGrid = true,
    showCoordinates = true,
    showOverlayBridgesAndPorts = true,
    showNotes = true,
    noteOpacity = 1,
    showReachOverlay = false,
    showGeyserSpouts = true,
    onSpriteLoaded,
  } = opts;

  const pal = getThemePalette(theme);
  const ts = camera.tileSize;
  const boardW = doc.width * ts;
  const boardH = doc.height * ts;

  // 1. Background fill
  ctx.fillStyle = pal.canvasBg;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  // Blueprint board field
  ctx.fillStyle = pal.boardBg;
  ctx.fillRect(camera.offsetX, camera.offsetY, boardW, boardH);

  // 2. Backwalls (Drywall / Glass Drywall / Tempshift plates)
  const backwallAlpha = overlay === 'all' ? 0.72 : 0.22;
  ctx.save();
  ctx.globalAlpha = backwallAlpha;
  for (const [k, bw] of Object.entries(doc.backwalls)) {
    const { x, y } = parseCellKey(k);
    const px = camera.offsetX + x * ts;
    const py = camera.offsetY + y * ts;
    const bwMeta = getOrLoadTrimmedSprite(defMap[bw.defId], onSpriteLoaded);
    if (bwMeta) {
      ctx.drawImage(bwMeta.img, bwMeta.sx, bwMeta.sy, bwMeta.sw, bwMeta.sh, px, py, ts, ts);
    } else {
      ctx.fillStyle =
        bw.defId === 'tempshift_plate'
          ? theme === 'dark'
            ? '#0E7490'
            : '#67E8F9'
          : bw.defId === 'glass_drywall'
            ? theme === 'dark'
              ? 'rgba(56, 189, 248, 0.28)'
              : 'rgba(125, 211, 252, 0.38)'
            : theme === 'dark'
              ? '#334155'
              : '#CBD5E1';
      ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
      if (bw.defId === 'tempshift_plate' || bw.defId === 'glass_drywall') {
        ctx.strokeStyle = bw.defId === 'glass_drywall' ? '#38BDF8' : '#06B6D4';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
      }
    }
  }
  ctx.restore();

  // 3. Grid lines (4-tile ONI standard room height major guides)
  if (showGrid && ts >= 10) {
    ctx.save();
    for (let x = 0; x <= doc.width; x++) {
      const gx = Math.round(camera.offsetX + x * ts) + 0.5;
      if (gx < -2 || gx > viewportWidth + 2) continue;
      ctx.strokeStyle = x % 4 === 0 ? pal.gridMajor : pal.gridMinor;
      ctx.lineWidth = x % 4 === 0 ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(gx, camera.offsetY);
      ctx.lineTo(gx, camera.offsetY + boardH);
      ctx.stroke();
    }
    for (let y = 0; y <= doc.height; y++) {
      const gy = Math.round(camera.offsetY + y * ts) + 0.5;
      if (gy < -2 || gy > viewportHeight + 2) continue;
      ctx.strokeStyle = y % 4 === 0 ? pal.gridMajor : pal.gridMinor;
      ctx.lineWidth = y % 4 === 0 ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(camera.offsetX, gy);
      ctx.lineTo(camera.offsetX + boardW, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Board outer border
  ctx.strokeStyle = pal.boardBorder;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(camera.offsetX, camera.offsetY, boardW, boardH);

  // Coordinate ruler labels along top & left
  if (showCoordinates && ts >= 16) {
    ctx.save();
    ctx.fillStyle = pal.coordText;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const step = ts >= 26 ? 2 : 4;
    for (let x = 0; x < doc.width; x += step) {
      const cx = camera.offsetX + (x + 0.5) * ts;
      if (cx < 0 || cx > viewportWidth) continue;
      ctx.fillText(String(x), cx, camera.offsetY - 4);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < doc.height; y += step) {
      const cy = camera.offsetY + (y + 0.5) * ts;
      if (cy < 0 || cy > viewportHeight) continue;
      ctx.fillText(String(y), camera.offsetX - 5, cy);
    }
    ctx.restore();
  }

  // 4. Gas & Liquid cells (in non-gas_env modes, fluids sit cleanly behind foreground machines & walls;
  //    in gas_env Element Overlay mode, they render AFTER dimmed machines so pockets & pools read unmistakably)
  if (overlay !== 'gas_env') {
    const gasAlpha = overlay === 'all' ? 0.68 : overlay === 'room' ? 0.42 : 0.22;
    drawGasLayer(ctx, doc, camera, gasAlpha, false, theme);
    const liquidAlpha =
      overlay === 'all' || overlay === 'room' || overlay === 'liquid' ? 0.95 : 0.28;
    drawLiquidLayer(ctx, doc, camera, liquidAlpha, false, theme);
  }

  // 5. Partition buildings by visual stacking layer:
  //    - In default Overview ('all') / Room ('room') / Gas ('gas_env'):
  //      Conduits & Bridges sit UNDER Tiles/Doors/Buildings (subdued), while Surface Sensors/Logic Nodes stay on top!
  //    - In dedicated Conduit Overlays ('liquid' | 'gas' | 'power' | 'automation' | 'conveyor'):
  //      Tiles/Doors/Buildings dim underneath, and the active Conduit layer + its Bridges/Sensors/Ports elevate ON TOP!
  const isConduitOverlay =
    overlay === 'liquid' ||
    overlay === 'gas' ||
    overlay === 'power' ||
    overlay === 'automation' ||
    overlay === 'conveyor';

  const overlayBridgeMap: Partial<Record<BlueprintOverlay, BlueprintBuildingDef['objectLayer'][]>> = {
    liquid: ['bridge_liquid', 'pipe_sensor_liquid'],
    gas: ['bridge_gas', 'pipe_sensor_gas'],
    power: ['bridge_power'],
    automation: ['bridge_automation', 'logic_node', 'pipe_sensor_liquid', 'pipe_sensor_gas', 'pipe_sensor_conveyor'],
    conveyor: ['bridge_conveyor', 'pipe_sensor_conveyor'],
  };
  const activeOverlayLayers = overlayBridgeMap[overlay] || [];

  // Build solid tile type map for 16-state auto-tiling wall atlases (merge only identical def.id)
  const solidTileTypeMap = new Map<string, string>();
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || def.objectLayer !== 'tile' || !def.isSolidTile) continue;
    const cells = getEffectiveDimensions(def, inst.rotation);
    for (let dy = 0; dy < cells.height; dy++) {
      for (let dx = 0; dx < cells.width; dx++) {
        solidTileTypeMap.set(cellKey(inst.x + dx, inst.y + dy), def.id);
      }
    }
  }
  const sweeperSolidCells = computeSweeperSolidCells(doc, defMap);

  const passATiles: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  const passADoors: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  const passABuildings: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  const passBridges: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  const passSurfaceSensors: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId] || resolveModPlaceholderDef(inst);
    if (!def) continue;
    if (isBlueprintBridgeLayer(def.objectLayer)) {
      passBridges.push({ inst, def });
    } else if (isBlueprintSurfaceSensorLayer(def.objectLayer)) {
      passSurfaceSensors.push({ inst, def });
    } else if (def.objectLayer === 'tile') {
      passATiles.push({ inst, def });
    } else if (def.objectLayer === 'door') {
      passADoors.push({ inst, def });
    } else {
      passABuildings.push({ inst, def });
    }
  }

  const drawnSetpointRects: Array<{ x: number; y: number; w: number; h: number }> = [];
  const pendingSetpointPills: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  const hasStorageFilterPill = (inst: BlueprintBuildingInstance, def: BlueprintBuildingDef) =>
    isTreeFilterableBuilding(def.id) &&
    (overlay === 'all' || overlay === 'conveyor' || overlay === 'automation') &&
    Boolean(
      (inst.storageFilterTags && inst.storageFilterTags.length > 0) ||
        inst.automationOnly === false ||
        inst.onlyFetchMarkedItems,
    );
  const drawGeyserSpoutMarker = (
    gx: number,
    gy: number,
    def: BlueprintBuildingDef,
    isFocused: boolean,
  ) => {
    if (!def.eruptionOffset && (!def.secondarySpoutOffsets || def.secondarySpoutOffsets.length === 0)) {
      return;
    }
    const accent = def.schematicColor || '#F59E0B';
    // Main eruption/sample cell + SimDLL emitRange=2 5-cell cross (1:center -> 2:down -> 3:left -> 4:right -> 5:up)
    if (def.eruptionOffset) {
      const mainCellX = gx + def.eruptionOffset.dx;
      const mainCellY = gy + def.eruptionOffset.dy;

      // Draw the 4 orthogonal emitRange=2 overflow/overpressure neighbor cells first
      if (def.emitRange === 2) {
        const crossNeighbors: ReadonlyArray<{ dx: number; dy: number; order: number; dir: string }> = [
          { dx: 0, dy: 1, order: 2, dir: '下' },
          { dx: -1, dy: 0, order: 3, dir: '左' },
          { dx: 1, dy: 0, order: 4, dir: '右' },
          { dx: 0, dy: -1, order: 5, dir: '上' },
        ];
        const nbPad = Math.max(2, ts * 0.08);
        ctx.save();
        for (const nb of crossNeighbors) {
          const nx = camera.offsetX + (mainCellX + nb.dx) * ts;
          const ny = camera.offsetY + (mainCellY + nb.dy) * ts;
          ctx.fillStyle = isFocused ? 'rgba(251, 191, 36, 0.14)' : 'rgba(251, 191, 36, 0.06)';
          ctx.fillRect(nx + nbPad, ny + nbPad, ts - nbPad * 2, ts - nbPad * 2);
          ctx.strokeStyle = isFocused ? 'rgba(253, 224, 71, 0.78)' : 'rgba(245, 158, 11, 0.44)';
          ctx.lineWidth = isFocused ? 1.3 : 1;
          ctx.setLineDash([3, 2.5]);
          ctx.strokeRect(nx + nbPad, ny + nbPad, ts - nbPad * 2, ts - nbPad * 2);
          ctx.setLineDash([]);

          if (ts >= 18) {
            const tag = ts >= 26 ? `${nb.order}${nb.dir}` : `${nb.order}`;
            const fontSize = Math.max(8, Math.min(10, Math.floor(ts * 0.24)));
            ctx.font = `700 ${fontSize}px "JetBrains Mono", "PingFang SC", sans-serif`;
            const ncx = nx + ts * 0.5;
            // Shift #5 (up) slightly upward so it never collides with the main spout pill at the bottom edge of cell #5
            const ncy = nb.order === 5 && ts >= 20 ? ny + ts * 0.34 : ny + ts * 0.5;
            if (isFocused) {
              const tw = ctx.measureText(tag).width + 5;
              const th = fontSize + 3;
              ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
              drawRoundedRect(ctx, ncx - tw / 2, ncy - th / 2, tw, th, 2.5);
              ctx.fill();
              ctx.fillStyle = '#FDE68A';
            } else {
              ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
              ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
              ctx.lineWidth = 2.2;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.strokeText(tag, ncx, ncy + 0.5);
            }
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tag, ncx, ncy + 0.5);
          }
        }
        ctx.restore();
      }

      const sx = camera.offsetX + mainCellX * ts;
      const sy = camera.offsetY + mainCellY * ts;
      const pad = Math.max(1.5, ts * 0.06);
      ctx.save();
      // Subtle translucent highlight inside the exact emission cell (#1)
      ctx.fillStyle = isFocused ? 'rgba(251, 191, 36, 0.3)' : 'rgba(251, 191, 36, 0.18)';
      ctx.fillRect(sx + pad, sy + pad, ts - pad * 2, ts - pad * 2);
      ctx.strokeStyle = isFocused ? '#FEF08A' : '#F59E0B';
      ctx.lineWidth = isFocused ? 2.2 : 1.6;
      ctx.setLineDash([4, 2.5]);
      ctx.strokeRect(sx + pad, sy + pad, ts - pad * 2, ts - pad * 2);
      ctx.setLineDash([]);

      // Upward diamond / spout pulse glyph in cell center
      const cx = sx + ts * 0.5;
      const cy = sy + ts * 0.5;
      const r = Math.max(3, ts * 0.2);
      ctx.fillStyle = accent;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.85, cy + r * 0.5);
      ctx.lineTo(cx - r * 0.85, cy + r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Priority #1 corner badge for standard 5-cell cross geysers
      if (def.emitRange === 2 && ts >= 20) {
        const badgeFont = Math.max(8, Math.min(9.5, Math.floor(ts * 0.22)));
        ctx.font = `700 ${badgeFont}px "JetBrains Mono", sans-serif`;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        drawRoundedRect(ctx, sx + pad + 1, sy + pad + 1, badgeFont + 3, badgeFont + 2, 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('1', sx + pad + 1 + (badgeFont + 3) / 2, sy + pad + 1 + (badgeFont + 2) / 2 + 0.5);
      }

      if (ts >= 20) {
        const label =
          ts >= 30 && def.eruptionMaxPressureKg
            ? `喷口≤${def.eruptionMaxPressureKg}kg`
            : '喷口';
        const fontSize = Math.max(8, Math.min(10, Math.floor(ts * 0.25)));
        ctx.font = `700 ${fontSize}px "JetBrains Mono", "PingFang SC", sans-serif`;
        const lw = ctx.measureText(label).width + 6;
        const lh = fontSize + 4;
        const lx = cx - lw / 2;
        const ly = sy - lh - 1;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1;
        drawRoundedRect(ctx, lx, ly, lw, lh, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, ly + lh / 2 + 0.5);
      }
      ctx.restore();
    }

    // Secondary markers (solid sulfur drop cell / HardPoint attach cells)
    if (def.secondarySpoutOffsets) {
      for (const sec of def.secondarySpoutOffsets) {
        const sx = camera.offsetX + (gx + sec.dx) * ts;
        const sy = camera.offsetY + (gy + sec.dy) * ts;
        const pad = Math.max(2, ts * 0.08);
        const color = sec.kind === 'solid_drop' ? '#EAB308' : '#A78BFA';
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(sx + pad, sy + pad, ts - pad * 2, ts - pad * 2);
        ctx.setLineDash([]);
        ctx.fillStyle = sec.kind === 'solid_drop' ? 'rgba(234, 179, 8, 0.16)' : 'rgba(167, 139, 250, 0.16)';
        ctx.fillRect(sx + pad, sy + pad, ts - pad * 2, ts - pad * 2);
        if (ts >= 24) {
          const cx = sx + ts * 0.5;
          const fontSize = Math.max(8, Math.min(9.5, Math.floor(ts * 0.22)));
          ctx.font = `700 ${fontSize}px "PingFang SC", sans-serif`;
          const lw = ctx.measureText(sec.label).width + 6;
          const lh = fontSize + 3;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          drawRoundedRect(ctx, cx - lw / 2, sy + ts - lh - 1, lw, lh, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = sec.kind === 'solid_drop' ? '#FEF08A' : '#DDD6FE';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sec.label, cx, sy + ts - lh / 2 - 0.5);
        }
        ctx.restore();
      }
    }
  };
  const drawSetpointPill = (inst: BlueprintBuildingInstance, def: BlueprintBuildingDef) => {
    if (ts < 18) return;
    const isFilterBuilding = isTreeFilterableBuilding(def.id);
    const filterTag = isFilterBuilding
      ? formatStorageFilterBadge(
          inst.storageFilterTags,
          inst.automationOnly,
          inst.onlyFetchMarkedItems,
        )
      : null;
    const autoTag = inst.note ? extractAutomationSetpointTag(def, inst.note) : null;
    const tag = filterTag || autoTag;
    if (!tag) return;
    const isFilterPill = Boolean(filterTag);
    const dims = getEffectiveDimensions(def, inst.rotation);
    const cx = camera.offsetX + (inst.x + dims.width * 0.5) * ts;
    const topY = camera.offsetY + inst.y * ts - 2;
    const fontSize = Math.max(9, Math.min(11, Math.floor(ts * 0.26)));
    ctx.save();
    ctx.font = `700 ${fontSize}px "JetBrains Mono", "PingFang SC", sans-serif`;
    const tw = ctx.measureText(tag).width + 8;
    const th = fontSize + 5;
    const bx = cx - tw / 2;
    let by = topY - th;
    for (let attempt = 0; attempt < 5; attempt++) {
      const collides = drawnSetpointRects.some(
        (r) => bx < r.x + r.w + 2 && bx + tw + 2 > r.x && by < r.y + r.h + 2 && by + th + 2 > r.y,
      );
      if (!collides) break;
      by -= th + 2;
    }
    drawnSetpointRects.push({ x: bx, y: by, w: tw, h: th });
    ctx.fillStyle = theme === 'dark' ? 'rgba(15, 23, 42, 0.94)' : 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = isFilterPill
      ? '#10B981'
      : overlay === 'automation' || def.objectLayer === 'logic_node'
        ? '#F59E0B'
        : '#38BDF8';
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, bx, by, tw, th, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFilterPill ? '#A7F3D0' : '#FEF08A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, cx, by + th / 2 + 0.5);
    ctx.restore();
  };

  const drawOverlayBuilding = (
    inst: BlueprintBuildingInstance,
    def: BlueprintBuildingDef,
    alpha: number,
    showSetpointPill: boolean,
  ) => {
    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isHovered = hoveredUid === inst.uid;
    drawBuildingInstance(ctx, inst, def, camera, theme, alpha, isSelected, isHovered, onSpriteLoaded);
    if (showSetpointPill) {
      pendingSetpointPills.push({ inst, def });
    }
  };

  // Pass 5a (Overview/Non-Conduit modes): Draw conduits & bridges UNDERNEATH bricks and buildings
  if (!isConduitOverlay) {
    if (overlay === 'all') {
      drawConduitLayer(ctx, doc, 'liquid', camera, 0.45, undefined, false, onSpriteLoaded);
      drawConduitLayer(ctx, doc, 'gas', camera, 0.45, undefined, false, onSpriteLoaded);
      drawConduitLayer(ctx, doc, 'power', camera, 0.48, undefined, false, onSpriteLoaded);
      drawConduitLayer(ctx, doc, 'automation', camera, 0.44, undefined, false, onSpriteLoaded);
      drawConduitLayer(ctx, doc, 'conveyor', camera, 0.48, undefined, false, onSpriteLoaded);
    }
    const bridgeAlpha = overlay === 'all' ? 0.52 : overlay === 'room' ? 0.22 : 0.26;
    for (const { inst, def } of passBridges) {
      drawOverlayBuilding(inst, def, bridgeAlpha, false);
    }
  }

  // Pass 5b: Under-tile overhang slices (e.g. Steam Turbine's 5 nozzles poking beneath insulated floor)
  for (const { inst, def } of passABuildings) {
    const spec = !inst.rotation ? UNDER_TILE_SPECS[def.id] : undefined;
    if (!spec) continue;
    const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);
    if (!meta) continue;
    const alpha = isConduitOverlay ? pal.dimOverlay : 1.0;
    drawOverhangSlice(ctx, inst, def, meta, spec, camera, 'under', alpha);
  }

  // Pass 5c: Primary Foreground Structures (Tiles -> Doors -> Buildings)
  // Auto-tiled walls carry a 32/144 bleed margin so adjacent bricks meld organically at alpha=1.
  // When tiles are dimmed (conduit/gas overlays), composite all tiles opaquely into an offscreen buffer first
  // and blit once at tileAlpha to completely eliminate double-alpha vertical/horizontal seam stripes!
  const tileAlpha = isConduitOverlay ? 0.48 : overlay === 'gas_env' ? 0.9 : 1.0;
  const doorAlpha = isConduitOverlay ? 0.48 : overlay === 'gas_env' ? 0.85 : 1.0;
  const buildingAlpha = isConduitOverlay ? pal.dimOverlay : overlay === 'gas_env' ? 0.36 : 1.0;

  if (passATiles.length > 1) {
    passATiles.sort((a, b) => {
      const aJp = a.def.id === 'heavi_joint_plate_20kw' || a.def.id === 'heavi_joint_plate_50kw' ? 1 : 0;
      const bJp = b.def.id === 'heavi_joint_plate_20kw' || b.def.id === 'heavi_joint_plate_50kw' ? 1 : 0;
      return aJp - bJp;
    });
  }
  if (passATiles.length > 0) {
    const offCanvas =
      tileAlpha < 0.999 ? getTileLayerCanvas(ctx.canvas.width, ctx.canvas.height) : null;
    const offCtx = offCanvas ? offCanvas.getContext('2d') : null;
    if (offCanvas && offCtx) {
      offCtx.save();
      offCtx.setTransform(1, 0, 0, 1, 0, 0);
      offCtx.clearRect(0, 0, offCanvas.width, offCanvas.height);
      offCtx.setTransform(ctx.getTransform());
      for (const { inst, def } of passATiles) {
        const isSelected = Boolean(selectedUids?.has(inst.uid));
        const isHovered = hoveredUid === inst.uid;
        drawBuildingInstance(
          offCtx,
          inst,
          def,
          camera,
          theme,
          1.0,
          isSelected,
          isHovered,
          onSpriteLoaded,
          solidTileTypeMap,
        );
      }
      offCtx.restore();

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = tileAlpha;
      ctx.drawImage(offCanvas, 0, 0);
      ctx.restore();
    } else {
      for (const { inst, def } of passATiles) {
        const isSelected = Boolean(selectedUids?.has(inst.uid));
        const isHovered = hoveredUid === inst.uid;
        drawBuildingInstance(
          ctx,
          inst,
          def,
          camera,
          theme,
          tileAlpha,
          isSelected,
          isHovered,
          onSpriteLoaded,
          solidTileTypeMap,
        );
      }
    }
  }

  for (const { inst, def } of passADoors) {
    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isHovered = hoveredUid === inst.uid;
    drawBuildingInstance(
      ctx,
      inst,
      def,
      camera,
      theme,
      doorAlpha,
      isSelected,
      isHovered,
      onSpriteLoaded,
      solidTileTypeMap,
    );
  }

  const overCritterBuildings: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  for (const { inst, def } of passABuildings) {
    if (OVER_CRITTER_BUILDING_IDS.has(def.id)) {
      overCritterBuildings.push({ inst, def });
      continue;
    }
    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isHovered = hoveredUid === inst.uid;
    drawBuildingInstance(
      ctx,
      inst,
      def,
      camera,
      theme,
      buildingAlpha,
      isSelected,
      isHovered,
      onSpriteLoaded,
      solidTileTypeMap,
      showReachOverlay,
      { width: doc.width, height: doc.height },
      sweeperSolidCells,
    );
    if (
      (inst.note && getAutomationControlSpec(def.id) && shouldShowSetpointPillInOverlay(def, overlay)) ||
      hasStorageFilterPill(inst, def)
    ) {
      pendingSetpointPills.push({ inst, def });
    }
  }

  // Pass 5c-2 (Gas/Liquid Element Overlay): Draw seamless gases & liquids over dimmed machines with clean per-region labels
  if (overlay === 'gas_env') {
    drawGasLayer(ctx, doc, camera, 1.0, true, theme);
    drawLiquidLayer(ctx, doc, camera, 0.96, true, theme);
  }

  // Pass 5d: Preview Plants & Critters (farm/ranch visual planning)
  const bioAlpha = isConduitOverlay ? 0.32 : overlay === 'gas_env' ? 0.45 : overlay === 'room' ? 0.85 : 1.0;
  const drawnPlantAnchors = new Set<string>();
  if (doc.plants && doc.plants.length > 0) {
    for (const pl of doc.plants) {
      drawnPlantAnchors.add(cellKey(pl.x, pl.y));
      drawPlantPreview(ctx, pl.plantId, pl.x, pl.y, camera, bioAlpha, pl.hanging, pl.wild, onSpriteLoaded);
    }
  }
  // Decor-only / unmapped planter seeds (e.g. CactusPlantSeed, BulbPlantSeed, GardenDecorPlantSeed)
  // render a compact floral badge on their planter anchor so they stay visibly synced with BlueprintsV2.
  for (const inst of doc.buildings) {
    if (!inst.plantedSeedId) continue;
    const pSpec = getPlanterSpec(inst.defId);
    if (!pSpec) continue;
    const seedEntry = getSeedEntryBySeedId(inst.plantedSeedId);
    const anchor = pSpec.getPlantAnchor(inst.x, inst.y, inst.rotation);
    if (seedEntry?.webPlantId && drawnPlantAnchors.has(cellKey(anchor.x, anchor.y))) continue;
    if (seedEntry?.webPlantId) {
      // Fallback: if planter has webPlantId but doc.plants somehow lacks it, draw sprite directly
      drawPlantPreview(
        ctx,
        seedEntry.webPlantId,
        anchor.x,
        anchor.y,
        camera,
        bioAlpha,
        anchor.hanging,
        false,
        onSpriteLoaded,
      );
      continue;
    }
    const ts = camera.tileSize;
    const cx = camera.offsetX + (anchor.x + 0.5) * ts;
    const cy = camera.offsetY + (anchor.y + 0.5) * ts;
    ctx.save();
    ctx.globalAlpha = bioAlpha;
    // Small blossom icon
    const r = Math.max(4, ts * 0.24);
    ctx.fillStyle = '#F472B6';
    ctx.beginPath();
    ctx.arc(cx, cy - ts * 0.08, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(cx, cy - ts * 0.08, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#15803D';
    ctx.lineWidth = Math.max(1.5, ts * 0.08);
    ctx.beginPath();
    ctx.moveTo(cx, cy - ts * 0.08 + r);
    ctx.lineTo(cx, cy + ts * 0.42);
    ctx.stroke();
    // Crisp Chinese name tag when zoomed in
    if (ts >= 20) {
      const label = getSeedDisplayName(inst.plantedSeedId).slice(0, 5);
      const fontSize = Math.max(9, Math.min(11, Math.round(ts * 0.24)));
      ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      const pw = tw + 6;
      const ph = fontSize + 4;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - pw / 2, cy - r - ph - 2, pw, ph, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBCFE8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy - r - ph / 2 - 2);
    }
    ctx.restore();
  }
  if (doc.critters && doc.critters.length > 0) {
    for (const cr of doc.critters) {
      drawCritterPreview(ctx, cr.critterId, cr.x, cr.y, camera, bioAlpha, cr.flippedX, onSpriteLoaded);
    }
  }

  // Pass 5e: Draw solid-base fish stations (fish_pick_up / fish_release) over critters so critters stay inside dy=2 pool
  for (const { inst, def } of overCritterBuildings) {
    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isHovered = hoveredUid === inst.uid;
    drawBuildingInstance(
      ctx,
      inst,
      def,
      camera,
      theme,
      buildingAlpha,
      isSelected,
      isHovered,
      onSpriteLoaded,
      solidTileTypeMap,
      showReachOverlay,
      { width: doc.width, height: doc.height },
      sweeperSolidCells,
    );
    if (inst.note && getAutomationControlSpec(def.id) && shouldShowSetpointPillInOverlay(def, overlay)) {
      pendingSetpointPills.push({ inst, def });
    }
  }

  // Pass 6: Surface Sensors in Overview/Room/Gas modes, OR Elevated Active Conduit + Bridges + Sensors in Conduit Overlays
  if (!isConduitOverlay) {
    const sensorAlpha = overlay === 'all' ? 1.0 : overlay === 'room' ? 0.42 : 0.48;
    for (const { inst, def } of passSurfaceSensors) {
      // Pure logic gates (not/buffer/filter/and/or/xor/etc.) belong on the Automation overlay,
      // while physical wall sensors (critter/timer/thermo/hydro/atmo/switch) remain visible in Overview!
      if (def.objectLayer === 'logic_node' && LOGIC_GATE_ONLY_IDS.has(def.id)) {
        const isFocused = Boolean(selectedUids?.has(inst.uid)) || hoveredUid === inst.uid;
        if (!isFocused) continue;
      }
      drawOverlayBuilding(inst, def, sensorAlpha, overlay === 'all');
    }
  } else {
    drawConduitLayer(
      ctx,
      doc,
      overlay,
      camera,
      1.0,
      powerAnalysis,
      overlay === 'power',
      onSpriteLoaded,
      highlightedCircuitIndex,
    );
    if (showOverlayBridgesAndPorts) {
      for (const { inst, def } of [...passBridges, ...passSurfaceSensors]) {
        if (!activeOverlayLayers.includes(def.objectLayer)) continue;
        drawOverlayBuilding(
          inst,
          def,
          1.0,
          overlay === 'automation' || overlay === 'liquid' || overlay === 'gas' || overlay === 'conveyor',
        );
      }
    }

    // ONI-style animated pipe flow & closed-loop circulation arrows
    if (
      showPipeFlow &&
      pipeFlowAnalysis &&
      (overlay === 'liquid' || overlay === 'gas' || overlay === 'conveyor') &&
      pipeFlowAnalysis.layer === overlay
    ) {
      drawPipeFlowOverlay(ctx, pipeFlowAnalysis, camera, flowAnimPhase, overlay);
    }

    // Highlight connected consumer & generator buildings for the focused power circuit
    if (
      overlay === 'power' &&
      highlightedCircuitIndex !== null &&
      highlightedCircuitIndex !== undefined &&
      powerAnalysis &&
      powerAnalysis.circuits[highlightedCircuitIndex]
    ) {
      const circ = powerAnalysis.circuits[highlightedCircuitIndex];
      const memberSet = new Set([
        ...circ.consumerBuildingUids,
        ...circ.generatorBuildingUids,
      ]);
      ctx.save();
      for (const inst of doc.buildings) {
        if (!memberSet.has(inst.uid)) continue;
        const def = defMap[inst.defId];
        if (!def) continue;
        const { width, height } = getEffectiveDimensions(def, inst.rotation);
        const bx = camera.offsetX + inst.x * ts;
        const by = camera.offsetY + inst.y * ts;
        ctx.strokeStyle = circ.isOverloaded ? '#EF4444' : '#00D2FF';
        ctx.fillStyle = circ.isOverloaded ? 'rgba(239, 68, 68, 0.14)' : 'rgba(0, 210, 255, 0.14)';
        ctx.lineWidth = 2.2;
        ctx.fillRect(bx + 1, by + 1, width * ts - 2, height * ts - 2);
        ctx.strokeRect(bx + 1, by + 1, width * ts - 2, height * ts - 2);
      }
      ctx.restore();
    }
  }

  // 7. Real ONI White/Green/Power/Logic Ports
  const hideOverlayPorts = isConduitOverlay && !showOverlayBridgesAndPorts;
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || def.ports.length === 0) continue;
    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isFocused = !isConduitOverlay && (isSelected || hoveredUid === inst.uid);
    const ports = getTransformedPorts(def, inst.x, inst.y, inst.rotation, inst.flippedX);
    for (const p of ports) {
      const relevant = !hideOverlayPorts && isPortRelevantToOverlay(p.kind, overlay);
      if (isConduitOverlay ? relevant : relevant || isFocused) {
        drawPortBadge(ctx, p.wx, p.wy, p.kind, camera, relevant || isFocused, onSpriteLoaded);
      }
    }
  }

  // 7a. Power overlay peak consumption & generation badges (drawn AFTER port icons so plugs never cover 1×1 ceiling lights)
  if (overlay === 'power' && powerAnalysis) {
    drawPowerOverlayBadges(
      ctx,
      doc,
      defMap,
      powerAnalysis,
      camera,
      theme,
      highlightedCircuitIndex,
    );
  }

  // 7a-2. Automation & sensor setpoint value pills (drawn AFTER port icons so red/green squares never cover values)
  for (const { inst, def } of pendingSetpointPills) {
    drawSetpointPill(inst, def);
  }

  // 7a-3. Geyser eruption spout & HardPoint attach markers (toggleable via showGeyserSpouts)
  if (showGeyserSpouts) {
    for (const inst of doc.buildings) {
      const def = defMap[inst.defId];
      if (!def || (!def.eruptionOffset && !def.secondarySpoutOffsets)) continue;
      const isFocused = Boolean(selectedUids?.has(inst.uid)) || hoveredUid === inst.uid;
      if (!isFocused && isConduitOverlay) continue;
      drawGeyserSpoutMarker(inst.x, inst.y, def, isFocused);
    }
  }

  // 7b. Unconnected Port Advisory Rings on active conduit overlay
  if (isConduitOverlay && showOverlayBridgesAndPorts && connectivityAudit) {
    const keys = connectivityAudit.unconnectedPortKeysByLayer[overlay];
    if (keys && keys.length > 0 && ts >= 14) {
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.max(1.6, ts * 0.065);
      ctx.setLineDash([3, 2]);
      for (const k of keys) {
        const { x, y } = parseCellKey(k);
        const cx = camera.offsetX + (x + 0.5) * ts;
        const cy = camera.offsetY + (y + 0.5) * ts;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(5, ts * 0.36), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // 7c. Selected secondary cell entity highlight (liquid / gas / conduit / plant / critter / note)
  if (selectedCellEntity) {
    let sx = -1;
    let sy = -1;
    let sw = 1;
    let sh = 1;
    let selectedPlant: { plantId: string; x: number; y: number } | null = null;
    if (
      selectedCellEntity.kind === 'liquid' ||
      selectedCellEntity.kind === 'gas' ||
      selectedCellEntity.kind === 'conduit'
    ) {
      const p = parseCellKey(selectedCellEntity.key);
      sx = p.x;
      sy = p.y;
    } else if (selectedCellEntity.kind === 'plant') {
      const pl = doc.plants?.find((item) => item.uid === selectedCellEntity.uid);
      if (pl) {
        const bounds = getPlantBoundsRect(pl.plantId, pl.x, pl.y, pl.hanging);
        sx = bounds.minX;
        sy = bounds.minY;
        sw = bounds.w;
        sh = bounds.h;
        selectedPlant = pl;
      }
    } else if (selectedCellEntity.kind === 'critter') {
      const cr = doc.critters?.find((item) => item.uid === selectedCellEntity.uid);
      if (cr) {
        sx = cr.x;
        sy = cr.y;
      }
    } else if (selectedCellEntity.kind === 'note') {
      const nt = doc.notes?.find((item) => item.uid === selectedCellEntity.uid);
      if (nt) {
        sx = nt.x;
        sy = nt.y;
      }
    }
    if (selectedPlant) {
      drawPlantRadiationPreview(ctx, selectedPlant.plantId, selectedPlant.x, selectedPlant.y, camera, theme);
    }
    if (sx >= 0 && sy >= 0) {
      ctx.save();
      ctx.strokeStyle = '#00D2FF';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(
        camera.offsetX + sx * ts + 1,
        camera.offsetY + sy * ts + 1,
        sw * ts - 2,
        sh * ts - 2,
      );
      ctx.restore();
    }
  }

  // 8. F11 Room Space Overlay
  if (overlay === 'room' && roomAnalysis) {
    drawRoomOverlay(ctx, roomAnalysis, camera, selectedRoomAnchor, doc, theme);
  }

  // 8-rocket. Compact height limit line & missing-module status pill beside each rocket stack
  if (rocketAnalysis && rocketAnalysis.rockets.length > 0 && ts >= 10) {
    for (const r of rocketAnalysis.rockets) {
      const limitY = camera.offsetY + (r.baseY - r.maxHeight) * ts;
      const rx0 = camera.offsetX + r.minX * ts;
      const rx1 = camera.offsetX + r.maxX * ts;
      const topPx = camera.offsetY + r.topY * ts;

      // Draw dashed ceiling guide line when height is exceeded or rocket is missing key parts
      if (r.isHeightExceeded || (r.maxHeight > 0 && r.totalHeight >= r.maxHeight - 3)) {
        ctx.save();
        ctx.strokeStyle = r.isHeightExceeded ? '#EF4444' : 'rgba(245, 158, 11, 0.72)';
        ctx.lineWidth = r.isHeightExceeded ? 2 : 1.3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(rx0 - 4, limitY);
        ctx.lineTo(rx1 + 4, limitY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '700 10px "JetBrains Mono", "PingFang SC", sans-serif';
        ctx.fillStyle = r.isHeightExceeded ? '#EF4444' : '#D97706';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`上限 ${r.maxHeight} 格`, rx1 + 6, limitY + 4);
        ctx.restore();
      }

      // Status pill tucked cleanly to the top-right of the rocket stack
      const statusText = r.isValid
        ? `${r.totalHeight}/${r.maxHeight} 格 · 就绪`
        : `${r.totalHeight}/${r.maxHeight} 格 · ${r.missingLabels.slice(0, 3).join(' · ') || '结构异常'}${r.missingLabels.length > 3 ? ` +${r.missingLabels.length - 3}` : ''}`;
      const hasError = r.issues.some((i) => i.severity === 'error');
      ctx.save();
      ctx.font = '700 11px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      const tw = ctx.measureText(statusText).width + 14;
      const th = 22;
      const pillX = Math.max(8, Math.min(viewportWidth - tw - 8, rx1 + 10));
      const pillY = Math.max(8, Math.min(viewportHeight - th - 8, topPx));
      ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.92)' : 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = r.isValid ? '#10B981' : hasError ? '#EF4444' : '#F59E0B';
      ctx.lineWidth = 1.4;
      drawRoundedRect(ctx, pillX, pillY, tw, th, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = r.isValid ? '#059669' : hasError ? '#DC2626' : '#D97706';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(statusText, pillX + tw / 2, pillY + th / 2 + 0.5);
      ctx.restore();
    }
  }

  // 8a. Custom Canvas Text Remark Tags (pinned above buildings & overlays so annotations stay legible everywhere)
  if (showNotes && doc.notes && doc.notes.length > 0) {
    drawBlueprintNotesLayer(ctx, doc.notes, camera, theme, selectedCellEntity, doc.width, noteOpacity);
  }

  // 8b. Focus Target Reticle (when clicking a diagnostic issue, room, or circuit)
  if (focusMarker) {
    const fx = camera.offsetX + focusMarker.x * ts;
    const fy = camera.offsetY + focusMarker.y * ts;
    const pad = Math.max(3, ts * 0.14);
    const arm = Math.max(6, ts * 0.36);
    ctx.save();
    ctx.strokeStyle = '#00D2FF';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    // 4 crisp corner targeting brackets
    ctx.moveTo(fx - pad, fy - pad + arm);
    ctx.lineTo(fx - pad, fy - pad);
    ctx.lineTo(fx - pad + arm, fy - pad);
    ctx.moveTo(fx + ts + pad - arm, fy - pad);
    ctx.lineTo(fx + ts + pad, fy - pad);
    ctx.lineTo(fx + ts + pad, fy - pad + arm);
    ctx.moveTo(fx + ts + pad, fy + ts + pad - arm);
    ctx.lineTo(fx + ts + pad, fy + ts + pad);
    ctx.lineTo(fx + ts + pad - arm, fy + ts + pad);
    ctx.moveTo(fx - pad + arm, fy + ts + pad);
    ctx.lineTo(fx - pad, fy + ts + pad);
    ctx.lineTo(fx - pad, fy + ts + pad - arm);
    ctx.stroke();

    if (focusMarker.label) {
      ctx.font = '700 11px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      const tw = ctx.measureText(focusMarker.label).width + 14;
      const th = 22;
      const px = Math.max(8, Math.min(viewportWidth - tw - 8, fx + ts / 2 - tw / 2));
      const py = fy - pad - th - 6 >= 8 ? fy - pad - th - 6 : fy + ts + pad + 6;
      ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.94)' : 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = '#00D2FF';
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, px, py, tw, th, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(focusMarker.label, px + tw / 2, py + th / 2 + 0.5);
    }
    ctx.restore();
  }

  // 9. Hover Grid Cursor
  if (
    hoveredCell &&
    hoveredCell.x >= 0 &&
    hoveredCell.y >= 0 &&
    hoveredCell.x < doc.width &&
    hoveredCell.y < doc.height
  ) {
    ctx.save();
    ctx.strokeStyle = theme === 'dark' ? 'rgba(0, 210, 255, 0.55)' : 'rgba(2, 132, 199, 0.55)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(
      camera.offsetX + hoveredCell.x * ts + 0.5,
      camera.offsetY + hoveredCell.y * ts + 0.5,
      ts - 1,
      ts - 1,
    );
    ctx.restore();
  }

  // 10. Interactive Placement / Drag Ghost
  if (ghost) {
    ctx.save();
    if (ghost.expandPreview) {
      const ep = ghost.expandPreview;
      const ex = camera.offsetX + ep.minX * ts;
      const ey = camera.offsetY + ep.minY * ts;
      const ew = (ep.maxX - ep.minX + 1) * ts;
      const eh = (ep.maxY - ep.minY + 1) * ts;
      const strokeCol = ep.isShrink ? '#F59E0B' : '#00D2FF';
      ctx.save();
      // Subtle highlight on the newly added region outside the current board
      ctx.fillStyle = ep.isShrink ? 'rgba(245, 158, 11, 0.08)' : 'rgba(0, 210, 255, 0.07)';
      ctx.beginPath();
      ctx.rect(ex, ey, ew, eh);
      if (!ep.isShrink) {
        ctx.rect(camera.offsetX, camera.offsetY, boardW, boardH);
        ctx.fill('evenodd');
      } else {
        ctx.fill();
      }
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(ex + 0.5, ey + 0.5, ew - 1, eh - 1);
      ctx.setLineDash([]);

      const label = ep.label || `自动扩边 → ${ep.newWidth}×${ep.newHeight}`;
      ctx.font = '700 11px "JetBrains Mono", "PingFang SC", sans-serif';
      const tw = ctx.measureText(label).width + 14;
      const th = 22;
      const bx = Math.max(8, Math.min(viewportWidth - tw - 8, ex + ew / 2 - tw / 2));
      const by = ey - th - 6 >= 8 ? ey - th - 6 : Math.min(viewportHeight - th - 8, ey + 8);
      ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.94)' : 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, bx, by, tw, th, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ep.isShrink ? '#FDE68A' : '#7DD3FC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + tw / 2, by + th / 2 + 0.5);
      ctx.restore();
    }
    if (ghost.kind === 'building' && ghost.def && ghost.x !== undefined && ghost.y !== undefined) {
      const rot = ghost.rotation ?? 0;
      const { width, height } = getEffectiveDimensions(ghost.def, rot);
      const px = camera.offsetX + ghost.x * ts;
      const py = camera.offsetY + ghost.y * ts;
      const pw = width * ts;
      const ph = height * ts;
      const ok = ghost.validation ? ghost.validation.ok : true;
      const hasWarn = Boolean(ghost.validation && ghost.validation.warnings.length > 0);
      const isStrictBlocked = !ok || Boolean(ghost.strictMode && hasWarn);
      const reasonText =
        ghost.validation?.errors[0] ||
        (hasWarn ? ghost.validation?.warnings[0] : undefined) ||
        ghost.invalidReason;

      // Ghost footprint preview
      drawBuildingInstance(
        ctx,
        {
          uid: '__ghost__',
          defId: ghost.def.id,
          x: ghost.x,
          y: ghost.y,
          rotation: rot,
          flippedX: ghost.flippedX,
        },
        ghost.def,
        camera,
        theme,
        isStrictBlocked ? 0.48 : 0.58,
        false,
        false,
        onSpriteLoaded,
      );

      // Border & shading feedback: Green (valid), Amber dashed (free-draft warning), Red (blocked)
      if (isStrictBlocked) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
        ctx.fillRect(px, py, pw, ph);
      }
      ctx.strokeStyle = isStrictBlocked ? '#EF4444' : hasWarn ? '#F59E0B' : '#22C55E';
      ctx.lineWidth = isStrictBlocked ? 2.4 : 2;
      ctx.setLineDash(!isStrictBlocked && hasWarn ? [5, 3] : isStrictBlocked && ok ? [6, 3] : []);
      ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
      ctx.setLineDash([]);

      // Show exact eruption spout & attach point while hovering/placing a geyser
      if (
        showGeyserSpouts &&
        (ghost.def.eruptionOffset || ghost.def.secondarySpoutOffsets)
      ) {
        drawGeyserSpoutMarker(ghost.x, ghost.y, ghost.def, true);
      }

      // Conflict cell red shading
      if (ghost.validation && ghost.validation.conflictCells.length > 0) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
        for (const cc of ghost.validation.conflictCells) {
          ctx.fillRect(camera.offsetX + cc.x * ts, camera.offsetY + cc.y * ts, ts, ts);
        }
      }

      // Preview ports & Auto-Sweeper 9×9 reach
      const ports = getTransformedPorts(ghost.def, ghost.x, ghost.y, rot, ghost.flippedX);
      for (const p of ports) {
        drawPortBadge(ctx, p.wx, p.wy, p.kind, camera, true, onSpriteLoaded);
      }
      if (ghost.def.sweepRadius) {
        drawAutoSweeperReachOverlay(
          ctx,
          ghost.x + Math.floor(width / 2),
          ghost.y + Math.floor(height / 2),
          ghost.def.sweepRadius,
          camera,
          sweeperSolidCells,
          { width: doc.width, height: doc.height },
          true,
        );
      }

      if (reasonText) {
        drawPlacementReasonPill(
          ctx,
          px,
          py,
          pw,
          ph,
          isStrictBlocked ? `不可放置：${reasonText}` : `提示：${reasonText}`,
          isStrictBlocked,
          viewportWidth,
          theme,
        );
      }
    } else if (ghost.kind === 'conduit_path' && ghost.path && ghost.path.length > 0) {
      const spec = ghost.conduitVariant ? CONDUIT_VARIANT_SPECS[ghost.conduitVariant] : null;
      ctx.strokeStyle = spec?.color || '#00D2FF';
      ctx.lineWidth = Math.max(3, ts * 0.16);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ghost.path.forEach((pt, idx) => {
        const cx = camera.offsetX + (pt.x + 0.5) * ts;
        const cy = camera.offsetY + (pt.y + 0.5) * ts;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.stroke();

      if (ghost.path.length >= 2) {
        const end = ghost.path[ghost.path.length - 1];
        const caption = `${ghost.path.length} 格 · Tab 切拐向`;
        ctx.globalAlpha = 1;
        ctx.font = '600 11px "JetBrains Mono", "PingFang SC", sans-serif';
        const tw = ctx.measureText(caption).width + 12;
        const th = 21;
        const px = Math.max(8, Math.min(viewportWidth - tw - 8, camera.offsetX + (end.x + 0.5) * ts - tw / 2));
        const py = Math.max(8, camera.offsetY + end.y * ts - th - 6);
        ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.92)' : 'rgba(15, 23, 42, 0.90)';
        ctx.strokeStyle = spec?.color || '#00D2FF';
        ctx.lineWidth = 1.2;
        drawRoundedRect(ctx, px, py, tw, th, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(caption, px + tw / 2, py + th / 2 + 0.5);
      }
    } else if (ghost.kind === 'tile_rect' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      const hollow = Boolean(ghost.hollow);
      const count = hollow && w > 2 && h > 2 ? w * h - (w - 2) * (h - 2) : w * h;

      ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (hollow && x > minX && x < maxX && y > minY && y < maxY) continue;
          ctx.fillRect(camera.offsetX + x * ts + 0.5, camera.offsetY + y * ts + 0.5, ts - 1, ts - 1);
        }
      }
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(camera.offsetX + minX * ts, camera.offsetY + minY * ts, w * ts, h * ts);
      ctx.setLineDash([]);

      const innerText = hollow && w > 2 && h > 2 ? ` · 内空 ${w - 2}×${h - 2} (${(w - 2) * (h - 2)}格)` : '';
      const caption = `${hollow ? '空心围墙' : '矩形填砖'} ${w}×${h} (${count} 格)${innerText}`;
      ctx.font = '700 11px "JetBrains Mono", "PingFang SC", sans-serif';
      const tw = ctx.measureText(caption).width + 14;
      const th = 22;
      const px = Math.max(8, Math.min(viewportWidth - tw - 8, camera.offsetX + (minX + w / 2) * ts - tw / 2));
      const py = camera.offsetY + minY * ts - th - 6 >= 8 ? camera.offsetY + minY * ts - th - 6 : camera.offsetY + (maxY + 1) * ts + 6;
      ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.92)' : 'rgba(15, 23, 42, 0.90)';
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, px, py, tw, th, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, px + tw / 2, py + th / 2 + 0.5);
    } else if (ghost.kind === 'erase_rect' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.fillRect(camera.offsetX + minX * ts, camera.offsetY + minY * ts, w * ts, h * ts);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(camera.offsetX + minX * ts, camera.offsetY + minY * ts, w * ts, h * ts);
      ctx.setLineDash([]);

      const caption = `框选擦除 ${w}×${h} · ${ghost.eraseCount ?? 0} 项`;
      ctx.font = '700 11px "JetBrains Mono", "PingFang SC", sans-serif';
      const tw = ctx.measureText(caption).width + 14;
      const th = 22;
      const px = Math.max(8, Math.min(viewportWidth - tw - 8, camera.offsetX + (minX + w / 2) * ts - tw / 2));
      const py = camera.offsetY + minY * ts - th - 6 >= 8 ? camera.offsetY + minY * ts - th - 6 : camera.offsetY + (maxY + 1) * ts + 6;
      ctx.fillStyle = 'rgba(185, 28, 28, 0.94)';
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, px, py, tw, th, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, px + tw / 2, py + th / 2 + 0.5);
    } else if (ghost.kind === 'move_group' && ghost.moveItems && ghost.moveItems.length > 0) {
      for (const item of ghost.moveItems) {
        const dims = getEffectiveDimensions(item.def, item.inst.rotation);
        const px = camera.offsetX + item.nx * ts;
        const py = camera.offsetY + item.ny * ts;
        drawBuildingInstance(
          ctx,
          { ...item.inst, uid: `__mv_${item.inst.uid}`, x: item.nx, y: item.ny },
          item.def,
          camera,
          theme,
          0.56,
          false,
          false,
          onSpriteLoaded,
        );
        ctx.strokeStyle = item.ok ? '#22C55E' : '#EF4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, dims.width * ts - 2, dims.height * ts - 2);
        if (item.conflictCells.length > 0) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
          for (const cc of item.conflictCells) {
            ctx.fillRect(camera.offsetX + cc.x * ts, camera.offsetY + cc.y * ts, ts, ts);
          }
        }
      }
    } else if (ghost.kind === 'region_paste' && ghost.region && ghost.x !== undefined && ghost.y !== undefined) {
      const reg = ghost.region;
      const ox = ghost.x;
      const oy = ghost.y;
      const rx = camera.offsetX + ox * ts;
      const ry = camera.offsetY + oy * ts;
      const rw = reg.width * ts;
      const rh = reg.height * ts;

      // Subtle region frame
      ctx.fillStyle = (ghost.pasteConflictCount ?? 0) > 0 ? 'rgba(245, 158, 11, 0.08)' : 'rgba(0, 210, 255, 0.09)';
      ctx.fillRect(rx, ry, rw, rh);

      // Preview liquids & gases inside region
      for (const [k, liq] of Object.entries(reg.liquids)) {
        const p = parseCellKey(k);
        const style = getLiquidVisualStyle(liq.materialId);
        ctx.fillStyle = style.fill;
        ctx.globalAlpha = 0.52;
        ctx.fillRect(camera.offsetX + (ox + p.x) * ts + 1, camera.offsetY + (oy + p.y) * ts + 1, ts - 2, ts - 2);
      }
      for (const [k, gas] of Object.entries(reg.gases)) {
        const p = parseCellKey(k);
        const style = getGasVisualStyle(gas.materialId);
        ctx.fillStyle = style.fill;
        ctx.globalAlpha = 0.36;
        ctx.fillRect(camera.offsetX + (ox + p.x) * ts + 1, camera.offsetY + (oy + p.y) * ts + 1, ts - 2, ts - 2);
      }
      ctx.globalAlpha = 1;

      // Preview buildings
      for (const b of reg.buildings) {
        const d = defMap[b.defId];
        if (!d) continue;
        drawBuildingInstance(
          ctx,
          { ...b, uid: `__paste_${b.uid}`, x: ox + b.x, y: oy + b.y },
          d,
          camera,
          theme,
          0.62,
          false,
          false,
          onSpriteLoaded,
        );
      }

      // Preview conduits across all 5 layers
      const scale = ts / 32;
      for (const layer of ['liquid', 'gas', 'power', 'automation', 'conveyor'] as ConduitLayerType[]) {
        const map = reg.conduits[layer];
        if (!map) continue;
        for (const [k, cell] of Object.entries(map)) {
          const spec = CONDUIT_VARIANT_SPECS[cell.variant];
          if (!spec) continue;
          const p = parseCellKey(k);
          const cx = camera.offsetX + (ox + p.x + 0.5) * ts;
          const cy = camera.offsetY + (oy + p.y + 0.5) * ts;
          const half = ts * 0.5;
          ctx.strokeStyle = spec.color;
          ctx.lineWidth = Math.max(2, spec.lineWidth * scale);
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          if (cell.connections === 0) {
            ctx.arc(cx, cy, Math.max(2, ts * 0.12), 0, Math.PI * 2);
          } else {
            if (cell.connections & DIR_N) {
              ctx.moveTo(cx, cy);
              ctx.lineTo(cx, cy - half);
            }
            if (cell.connections & DIR_E) {
              ctx.moveTo(cx, cy);
              ctx.lineTo(cx + half, cy);
            }
            if (cell.connections & DIR_S) {
              ctx.moveTo(cx, cy);
              ctx.lineTo(cx, cy + half);
            }
            if (cell.connections & DIR_W) {
              ctx.moveTo(cx, cy);
              ctx.lineTo(cx - half, cy);
            }
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // Conflict cell highlights
      if (ghost.pasteConflictCells && ghost.pasteConflictCells.length > 0) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.44)';
        for (const cc of ghost.pasteConflictCells) {
          ctx.fillRect(camera.offsetX + cc.x * ts, camera.offsetY + cc.y * ts, ts, ts);
        }
      }

      // Outer dashed bounding box
      ctx.strokeStyle = (ghost.pasteConflictCount ?? 0) > 0 ? '#F59E0B' : '#00D2FF';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);
      ctx.setLineDash([]);

      const caption = `${reg.label || '区块粘贴'} (${reg.width}×${reg.height}) · F 水平镜像 · 左键落位${
        (ghost.pasteConflictCount ?? 0) > 0 ? ` · ${ghost.pasteConflictCount} 处冲突` : ''
      }`;
      ctx.font = '700 11px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      const tw = ctx.measureText(caption).width + 14;
      const th = 22;
      const px = Math.max(8, Math.min(viewportWidth - tw - 8, rx + rw / 2 - tw / 2));
      const py = ry - th - 6 >= 8 ? ry - th - 6 : ry + rh + 6;
      ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.94)' : 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = (ghost.pasteConflictCount ?? 0) > 0 ? '#F59E0B' : '#00D2FF';
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, px, py, tw, th, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, px + tw / 2, py + th / 2 + 0.5);
    } else if (ghost.kind === 'measure' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      const area = w * h;
      const manhattan = Math.abs(x1 - x0) + Math.abs(y1 - y0) + 1;

      const rx = camera.offsetX + minX * ts;
      const ry = camera.offsetY + minY * ts;
      const rw = w * ts;
      const rh = h * ts;

      ctx.fillStyle = 'rgba(0, 210, 255, 0.12)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#00D2FF';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      ctx.setLineDash([]);

      // Diagonal centerline between start and end cell centers
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(camera.offsetX + (x0 + 0.5) * ts, camera.offsetY + (y0 + 0.5) * ts);
      ctx.lineTo(camera.offsetX + (x1 + 0.5) * ts, camera.offsetY + (y1 + 0.5) * ts);
      ctx.stroke();

      // ONI room size benchmark hint
      const roomRef =
        area <= 64
          ? '≤64 卧室/餐厅线'
          : area <= 96
            ? '≤96 畜舍/温室线'
            : area <= 120
              ? '≤120 高档餐厅线'
              : '>120 超出常规房限';
      const line1 = `${w} × ${h} 格 · 面积 ${area} 格 · 路径 ${manhattan} 格`;
      const line2 = roomRef;
      ctx.font = '700 11px "JetBrains Mono", "PingFang SC", sans-serif';
      const w1 = ctx.measureText(line1).width;
      ctx.font = '600 10px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      const w2 = ctx.measureText(line2).width;
      const bw = Math.max(w1, w2) + 16;
      const bh = 36;
      const bx = Math.max(8, Math.min(viewportWidth - bw - 8, rx + rw / 2 - bw / 2));
      const by = ry - bh - 8 >= 8 ? ry - bh - 8 : ry + rh + 8;

      ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.94)' : 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = area > 96 ? '#F59E0B' : '#00D2FF';
      ctx.lineWidth = 1.3;
      drawRoundedRect(ctx, bx, by, bw, bh, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 11px "JetBrains Mono", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(line1, bx + bw / 2, by + 12);
      ctx.fillStyle = area > 96 ? '#FCD34D' : '#67E8F9';
      ctx.font = '600 10px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      ctx.fillText(line2, bx + bw / 2, by + 26);
    } else if (ghost.kind === 'gas_rect' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      const rx = camera.offsetX + minX * ts;
      const ry = camera.offsetY + minY * ts;
      const rw = (maxX - minX + 1) * ts;
      const rh = (maxY - minY + 1) * ts;
      const style = getGasVisualStyle(ghost.gasMaterialId || 'oxygen');
      const hasBlocked = Boolean(ghost.blockedCells && ghost.blockedCells.length > 0);
      ctx.fillStyle = style.fill;
      ctx.globalAlpha = 0.38;
      ctx.fillRect(rx, ry, rw, rh);
      if (hasBlocked && ghost.blockedCells) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.44)';
        for (const bc of ghost.blockedCells) {
          ctx.fillRect(camera.offsetX + bc.x * ts, camera.offsetY + bc.y * ts, ts, ts);
        }
      }
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = ghost.invalidReason ? '#EF4444' : style.stroke;
      ctx.lineWidth = ghost.invalidReason ? 2.2 : 1.6;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);
      if (ghost.invalidReason) {
        ctx.globalAlpha = 1;
        drawPlacementReasonPill(ctx, rx, ry, rw, rh, ghost.invalidReason, true, viewportWidth, theme);
      }
    } else if (ghost.kind === 'liquid_rect' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      const rx = camera.offsetX + minX * ts;
      const ry = camera.offsetY + minY * ts;
      const rw = (maxX - minX + 1) * ts;
      const rh = (maxY - minY + 1) * ts;
      const style = getLiquidVisualStyle(ghost.liquidMaterialId || 'water');
      const hasBlocked = Boolean(ghost.blockedCells && ghost.blockedCells.length > 0);
      ctx.fillStyle = style.fill;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(rx, ry, rw, rh);
      if (hasBlocked && ghost.blockedCells) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.44)';
        for (const bc of ghost.blockedCells) {
          ctx.fillRect(camera.offsetX + bc.x * ts, camera.offsetY + bc.y * ts, ts, ts);
        }
      }
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = ghost.invalidReason ? '#EF4444' : style.surface;
      ctx.lineWidth = ghost.invalidReason ? 2.2 : 1.8;
      ctx.strokeRect(rx, ry, rw, rh);
      if (ghost.invalidReason) {
        ctx.globalAlpha = 1;
        drawPlacementReasonPill(ctx, rx, ry, rw, rh, ghost.invalidReason, true, viewportWidth, theme);
      }
    } else if (ghost.kind === 'selection_rect' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      ctx.fillStyle = 'rgba(0, 210, 255, 0.14)';
      ctx.fillRect(
        camera.offsetX + minX * ts,
        camera.offsetY + minY * ts,
        (maxX - minX + 1) * ts,
        (maxY - minY + 1) * ts,
      );
      ctx.strokeStyle = '#00D2FF';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(
        camera.offsetX + minX * ts,
        camera.offsetY + minY * ts,
        (maxX - minX + 1) * ts,
        (maxY - minY + 1) * ts,
      );
      ctx.setLineDash([]);
    } else if (ghost.kind === 'plant' && ghost.entityId && ghost.x !== undefined && ghost.y !== undefined) {
      const ok = ghost.validation ? ghost.validation.ok : true;
      const hasWarn = Boolean(ghost.validation && ghost.validation.warnings.length > 0);
      const isBlocked = !ok || Boolean(ghost.strictMode && hasWarn);
      const reasonText =
        ghost.validation?.errors[0] ||
        (hasWarn ? ghost.validation?.warnings[0] : undefined) ||
        ghost.invalidReason;

      const fp = getPlantFootprint(ghost.entityId);
      const occupiedCells =
        ghost.validation?.occupiedCells && ghost.validation.occupiedCells.length > 0
          ? ghost.validation.occupiedCells
          : getPlantOccupiedCells(ghost.entityId, ghost.x, ghost.y, ghost.hanging);
      const bounds = getPlantBoundsRect(
        ghost.entityId,
        ghost.x,
        ghost.y,
        ghost.hanging,
        occupiedCells,
      );
      const bx = camera.offsetX + bounds.minX * ts;
      const by = camera.offsetY + bounds.minY * ts;
      const bw = bounds.w * ts;
      const bh = bounds.h * ts;

      drawPlantRadiationPreview(ctx, ghost.entityId, ghost.x, ghost.y, camera, theme);
      drawPlantPreview(
        ctx,
        ghost.entityId,
        ghost.x,
        ghost.y,
        camera,
        isBlocked ? 0.52 : 0.78,
        ghost.hanging,
        ghost.wild,
        onSpriteLoaded,
      );

      // Subtle tint for the full true footprint (width × height)
      if (!isBlocked) {
        ctx.fillStyle = hasWarn ? 'rgba(245, 158, 11, 0.12)' : 'rgba(34, 197, 94, 0.12)';
        ctx.fillRect(bx, by, bw, bh);
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.fillRect(bx, by, bw, bh);
      }

      // Highlight individual conflict / blocked cells inside or overlapping the footprint
      if (ghost.validation && ghost.validation.conflictCells.length > 0) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
        for (const cc of ghost.validation.conflictCells) {
          ctx.fillRect(camera.offsetX + cc.x * ts, camera.offsetY + cc.y * ts, ts, ts);
        }
      }

      // Crisp outer bounding box matching true footprint (e.g. 1×2 Wheezewort, 3×3 Arbor Tree, 3×4 DewPalm)
      ctx.strokeStyle = isBlocked ? '#EF4444' : hasWarn ? '#F59E0B' : '#22C55E';
      ctx.lineWidth = isBlocked ? 2.2 : 1.8;
      ctx.setLineDash(!isBlocked && hasWarn ? [4, 3] : []);
      ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      ctx.setLineDash([]);

      // Show footprint badge when multi-tile (e.g. 1×2, 3×3) and zoomed in enough
      if ((fp.widthTiles > 1 || fp.heightTiles > 1) && ts >= 18) {
        const sizeLabel = `${bounds.w}×${bounds.h}`;
        ctx.font = '700 9px "JetBrains Mono", monospace';
        const sw2 = ctx.measureText(sizeLabel).width + 6;
        ctx.fillStyle = isBlocked ? 'rgba(127, 29, 29, 0.88)' : 'rgba(15, 23, 42, 0.8)';
        drawRoundedRect(ctx, bx + bw - sw2 - 2, by + 2, sw2, 13, 3);
        ctx.fill();
        ctx.fillStyle = isBlocked ? '#FECACA' : '#E2E8F0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sizeLabel, bx + bw - sw2 / 2 - 2, by + 8.5);
      }

      if (reasonText) {
        drawPlacementReasonPill(
          ctx,
          bx,
          by,
          bw,
          bh,
          isBlocked ? `不可种植：${reasonText}` : `提示：${reasonText}`,
          isBlocked,
          viewportWidth,
          theme,
        );
      }
    } else if (ghost.kind === 'critter' && ghost.entityId && ghost.x !== undefined && ghost.y !== undefined) {
      const px = camera.offsetX + ghost.x * ts;
      const py = camera.offsetY + ghost.y * ts;
      const ok = ghost.validation ? ghost.validation.ok : true;
      const hasWarn = Boolean(ghost.validation && ghost.validation.warnings.length > 0);
      const isBlocked = !ok || Boolean(ghost.strictMode && hasWarn);
      const reasonText =
        ghost.validation?.errors[0] ||
        (hasWarn ? ghost.validation?.warnings[0] : undefined) ||
        ghost.invalidReason;

      drawCritterPreview(
        ctx,
        ghost.entityId,
        ghost.x,
        ghost.y,
        camera,
        isBlocked ? 0.52 : 0.8,
        ghost.flippedX,
        onSpriteLoaded,
      );
      if (isBlocked) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.fillRect(px, py, ts, ts);
      }
      ctx.strokeStyle = isBlocked ? '#EF4444' : hasWarn ? '#F59E0B' : '#F59E0B';
      ctx.lineWidth = isBlocked ? 2.2 : 1.6;
      ctx.setLineDash(!isBlocked && hasWarn ? [4, 3] : []);
      ctx.strokeRect(px + 1, py + 1, ts - 2, ts - 2);
      ctx.setLineDash([]);
      if (reasonText) {
        drawPlacementReasonPill(
          ctx,
          px,
          py,
          ts,
          ts,
          isBlocked ? `不可放置：${reasonText}` : `提示：${reasonText}`,
          isBlocked,
          viewportWidth,
          theme,
        );
      }
    } else if (ghost.kind === 'disconnect_edges') {
      if (ghost.rect) {
        const { x0, y0, x1, y1 } = ghost.rect;
        const minX = Math.min(x0, x1);
        const maxX = Math.max(x0, x1);
        const minY = Math.min(y0, y1);
        const maxY = Math.max(y0, y1);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
        ctx.fillRect(
          camera.offsetX + minX * ts,
          camera.offsetY + minY * ts,
          (maxX - minX + 1) * ts,
          (maxY - minY + 1) * ts,
        );
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(
          camera.offsetX + minX * ts,
          camera.offsetY + minY * ts,
          (maxX - minX + 1) * ts,
          (maxY - minY + 1) * ts,
        );
        ctx.setLineDash([]);
      }
      if (ghost.edges && ghost.edges.length > 0) {
        for (const edge of ghost.edges) {
          const mx = camera.offsetX + ((edge.ax + edge.bx) * 0.5 + 0.5) * ts;
          const my = camera.offsetY + ((edge.ay + edge.by) * 0.5 + 0.5) * ts;
          const isHorizontalEdge = edge.ay === edge.by;
          const halfBar = Math.max(6, ts * 0.34);

          // Red cut bar perpendicular to the pipe seam
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 4.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          if (isHorizontalEdge) {
            ctx.moveTo(mx, my - halfBar);
            ctx.lineTo(mx, my + halfBar);
          } else {
            ctx.moveTo(mx - halfBar, my);
            ctx.lineTo(mx + halfBar, my);
          }
          ctx.stroke();

          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 2.4;
          ctx.stroke();

          // Circular scissor badge centered on seam
          const r = Math.max(6, Math.min(11, ts * 0.24));
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(mx, my, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Crisp crossed scissor/cut mark
          const cr = r * 0.48;
          ctx.strokeStyle = '#DC2626';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(mx - cr, my - cr);
          ctx.lineTo(mx + cr, my + cr);
          ctx.moveTo(mx + cr, my - cr);
          ctx.lineTo(mx - cr, my + cr);
          ctx.stroke();
        }
      }
    } else if (ghost.kind === 'delete_preview' && ghost.deleteTarget) {
      const t = ghost.deleteTarget;
      const px = camera.offsetX + t.x * ts;
      const py = camera.offsetY + t.y * ts;
      const pw = t.width * ts;
      const ph = t.height * ts;

      // High-contrast red shading over every occupied cell of the target
      ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
      for (const c of t.cells) {
        ctx.fillRect(camera.offsetX + c.x * ts, camera.offsetY + c.y * ts, ts, ts);
      }

      // Crisp red bounding border
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

      // Floating confirmation/preview pill above the target
      const caption = `${ghost.deleteHintPrefix || '删除'}：${t.label}`;
      ctx.font = '700 11px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      const tw = ctx.measureText(caption).width + 14;
      const th = 22;
      const pillX = Math.max(8, Math.min(viewportWidth - tw - 8, px + pw / 2 - tw / 2));
      const pillY = py - th - 6 >= 8 ? py - th - 6 : py + ph + 6;

      ctx.fillStyle = theme === 'dark' ? 'rgba(127, 29, 29, 0.94)' : 'rgba(220, 38, 38, 0.94)';
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, pillX, pillY, tw, th, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, pillX + tw / 2, pillY + th / 2 + 0.5);
    } else if (ghost.kind === 'note_place' && ghost.x !== undefined && ghost.y !== undefined) {
      const cx = camera.offsetX + (ghost.x + 0.5) * ts;
      const cy = camera.offsetY + (ghost.y + 0.5) * ts;
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, Math.min(6, ts * 0.16)), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const label = '点击添加文字备注';
      ctx.font = '700 11px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      const tw = ctx.measureText(label).width + 14;
      const th = 22;
      const bx = cx - tw / 2;
      const by = cy - Math.max(10, ts * 0.36) - th;
      ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.92)' : 'rgba(15, 23, 42, 0.90)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.3;
      drawRoundedRect(ctx, bx, by, tw, th, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE68A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + tw / 2, by + th / 2 + 0.5);
    }
    ctx.restore();
  }
}

function drawPlacementReasonPill(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  text: string,
  isError: boolean,
  viewportWidth: number,
  theme: ResolvedTheme,
) {
  ctx.save();
  ctx.font = '700 11px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  const tw = Math.min(viewportWidth - 16, ctx.measureText(text).width + 16);
  const th = 22;
  const bx = Math.max(8, Math.min(viewportWidth - tw - 8, px + pw / 2 - tw / 2));
  const by = py - th - 6 >= 8 ? py - th - 6 : py + ph + 6;
  ctx.fillStyle = isError
    ? theme === 'dark'
      ? 'rgba(127, 29, 29, 0.95)'
      : 'rgba(185, 28, 28, 0.94)'
    : theme === 'dark'
      ? 'rgba(120, 53, 15, 0.95)'
      : 'rgba(180, 83, 9, 0.94)';
  ctx.strokeStyle = isError ? '#FCA5A5' : '#FCD34D';
  ctx.lineWidth = 1.25;
  drawRoundedRect(ctx, bx, by, tw, th, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + tw / 2, by + th / 2 + 0.5, tw - 10);
  ctx.restore();
}

export const BLUEPRINT_NOTE_COLOR_STYLES: Record<
  BlueprintNoteColor,
  { accent: string; label: string; dot: string }
> = {
  amber: { accent: '#F59E0B', dot: '#FBBF24', label: '琥珀黄' },
  cyan: { accent: '#0EA5E9', dot: '#38BDF8', label: '青蓝' },
  emerald: { accent: '#10B981', dot: '#34D399', label: '翠绿' },
  rose: { accent: '#F43F5E', dot: '#FB7185', label: '玫红' },
  violet: { accent: '#8B5CF6', dot: '#A78BFA', label: '紫罗兰' },
  slate: { accent: '#94A3B8', dot: '#CBD5E1', label: '中性灰' },
};

function wrapNoteText(
  text: string,
  maxTextW: number,
  measureWidth: (line: string) => number,
  maxLines = 3,
): string[] {
  const rawLines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (rawLines.length === 0) return ['备注'];
  const out: string[] = [];
  for (const raw of rawLines) {
    if (measureWidth(raw) <= maxTextW) {
      out.push(raw);
      if (out.length >= maxLines) break;
      continue;
    }
    let cur = '';
    for (const ch of raw) {
      const next = cur + ch;
      if (cur.length > 0 && measureWidth(next) > maxTextW) {
        out.push(cur);
        if (out.length >= maxLines) {
          cur = '';
          break;
        }
        cur = ch;
      } else {
        cur = next;
      }
    }
    if (cur && out.length < maxLines) out.push(cur);
    if (out.length >= maxLines) break;
  }
  return out.length > 0 ? out : ['备注'];
}

export const BLUEPRINT_NOTE_SYMBOL_LABELS: Record<string, string> = {
  info: 'ℹ',
  warn: '⚠',
  question: '？',
  arrow_u: '↑',
  arrow_d: '↓',
  arrow_l: '←',
  arrow_r: '→',
  arrow_ul: '↖',
  arrow_ur: '↗',
  arrow_dl: '↙',
  arrow_dr: '↘',
  num_0: '0',
  num_1: '1',
  num_2: '2',
  num_3: '3',
  num_4: '4',
  num_5: '5',
  num_6: '6',
  num_7: '7',
  num_8: '8',
  num_9: '9',
};

function formatNoteDisplayText(note: BlueprintNoteInstance): string {
  const sym = note.symbol ? BLUEPRINT_NOTE_SYMBOL_LABELS[note.symbol] : '';
  const prefix = sym ? `${sym} ` : '';
  if (note.title && note.title.trim() && note.title.trim() !== note.text.trim()) {
    return `${prefix}[${note.title.trim()}] ${note.text}`;
  }
  return `${prefix}${note.text}`;
}

function computeBlueprintNoteRect(
  note: BlueprintNoteInstance,
  camera: BlueprintCamera,
  measureWidth: (line: string) => number,
  gridWidth?: number,
) {
  const ts = camera.tileSize;
  const cx = camera.offsetX + (note.x + 0.5) * ts;
  const cy = camera.offsetY + (note.y + 0.5) * ts;
  const gridLeft = camera.offsetX;
  const gridW = gridWidth ? gridWidth * ts : 0;
  const maxBoxW = gridW > 0 ? Math.max(210, Math.min(320, Math.round(gridW * 0.45))) : 280;
  const padL = 10;
  const padR = 8;
  const padY = 4;
  const maxTextW = Math.max(80, maxBoxW - padL - padR);
  const safeLines = wrapNoteText(formatNoteDisplayText(note), maxTextW, measureWidth, 5);
  const fontSize = Math.max(10, Math.min(12, Math.round(ts * 0.34)));
  const lineH = fontSize + 4;
  let longest = 0;
  for (const line of safeLines) {
    longest = Math.max(longest, measureWidth(line));
  }
  const boxW = Math.ceil(Math.max(40, Math.min(maxBoxW, longest + padL + padR)));
  const boxH = Math.ceil(safeLines.length * lineH + padY * 2);
  const stemH = Math.max(8, Math.min(14, ts * 0.34));
  let boxX = Math.round(cx - boxW / 2);
  if (gridW > 0) {
    const minX = Math.round(gridLeft + 4);
    const maxX = Math.round(gridLeft + gridW - boxW - 4);
    if (maxX >= minX) {
      boxX = Math.max(minX, Math.min(maxX, boxX));
    }
  }
  const boxY = Math.round(cy - stemH - boxH);
  return { cx, cy, boxX, boxY, boxW, boxH, stemH, fontSize, lineH, safeLines, padL, padY };
}

function drawBlueprintNotesLayer(
  ctx: CanvasRenderingContext2D,
  notes: BlueprintNoteInstance[],
  camera: BlueprintCamera,
  theme: ResolvedTheme,
  selectedCellEntity?: BlueprintSelectedCellEntity | null,
  gridWidth?: number,
  noteOpacity = 1,
) {
  const ts = camera.tileSize;
  const fontSize = Math.max(10, Math.min(12, Math.round(ts * 0.34)));
  ctx.save();
  ctx.globalAlpha = Math.max(0.15, Math.min(1, noteOpacity));
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;

  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const note of notes) {
    const palette = BLUEPRINT_NOTE_COLOR_STYLES[note.color || 'amber'] || BLUEPRINT_NOTE_COLOR_STYLES.amber;
    const isSelected = selectedCellEntity?.kind === 'note' && selectedCellEntity.uid === note.uid;
    const m = computeBlueprintNoteRect(note, camera, (line) => ctx.measureText(line).width, gridWidth);

    // Lightweight vertical collision avoidance so neighboring callouts on the same row never overlap
    let boxY = m.boxY;
    for (let attempt = 0; attempt < 6; attempt++) {
      const hit = placed.find(
        (r) =>
          m.boxX < r.x + r.w + 4 &&
          m.boxX + m.boxW + 4 > r.x &&
          boxY < r.y + r.h + 4 &&
          boxY + m.boxH + 4 > r.y,
      );
      if (!hit) break;
      boxY = hit.y - m.boxH - 6;
    }
    placed.push({ x: m.boxX, y: boxY, w: m.boxW, h: m.boxH });

    const stemTargetX = Math.max(m.boxX + 6, Math.min(m.boxX + m.boxW - 6, m.cx));
    const stemTargetY = boxY + m.boxH;

    // Connector stem from anchor cell center to callout bottom
    ctx.strokeStyle = isSelected ? '#00D2FF' : palette.accent;
    ctx.lineWidth = isSelected ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(m.cx, m.cy);
    ctx.lineTo(stemTargetX, stemTargetY);
    ctx.stroke();

    // Anchor pin dot at cell center
    const dotR = Math.max(3.2, Math.min(5, ts * 0.14));
    ctx.fillStyle = palette.dot;
    ctx.strokeStyle = theme === 'dark' ? '#0D1118' : '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(m.cx, m.cy, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Callout card background
    ctx.fillStyle = theme === 'dark' ? 'rgba(13, 17, 24, 0.92)' : 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = isSelected ? '#00D2FF' : palette.accent;
    ctx.lineWidth = isSelected ? 2 : 1.25;
    drawRoundedRect(ctx, m.boxX, boxY, m.boxW, m.boxH, 5);
    ctx.fill();
    ctx.stroke();

    // Left colored accent bar inside pill
    ctx.fillStyle = palette.accent;
    ctx.fillRect(m.boxX + 1.5, boxY + 2, 3, m.boxH - 4);

    // Crisp light note lines
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    m.safeLines.forEach((line, idx) => {
      const ty = boxY + m.padY + idx * m.lineH + m.lineH / 2;
      ctx.fillText(line, m.boxX + m.padL, ty);
    });
  }
  ctx.restore();
}

/**
 * Hit-test canvas pixel coordinates (local to canvas) against rendered text note callout cards & anchor pins.
 */
export function hitTestBlueprintNoteAtPixel(
  notes: BlueprintNoteInstance[] | undefined,
  localX: number,
  localY: number,
  camera: BlueprintCamera,
): BlueprintNoteInstance | null {
  if (!notes || notes.length === 0) return null;
  const ts = camera.tileSize;
  const fontSize = Math.max(10, Math.min(12, Math.round(ts * 0.34)));
  const approxCharWidth = (line: string) => {
    let w = 0;
    for (const ch of line) {
      w += ch.charCodeAt(0) > 255 ? fontSize * 1.02 : fontSize * 0.62;
    }
    return w;
  };
  for (let i = notes.length - 1; i >= 0; i--) {
    const nt = notes[i];
    const m = computeBlueprintNoteRect(nt, camera, approxCharWidth);
    const inBox =
      localX >= m.boxX - 4 &&
      localX <= m.boxX + m.boxW + 4 &&
      localY >= m.boxY - 4 &&
      localY <= m.boxY + m.boxH + 4;
    const nearPin = Math.hypot(localX - m.cx, localY - m.cy) <= Math.max(8, ts * 0.36);
    if (inBox || nearPin) return nt;
  }
  return null;
}
