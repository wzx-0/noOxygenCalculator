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
  type BlueprintDocument,
  type BlueprintOverlay,
  type BlueprintPlacementValidation,
  type BlueprintPortKind,
  type BlueprintRotation,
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
  cellKey,
  getEffectiveDimensions,
  getSolidCells,
  getTransformedPorts,
  parseCellKey,
} from './geometry';
import type { BlueprintPowerAnalysis } from './powerAnalyzer';
import { type BlueprintRoomAnalysis, getRoomVisualStyle } from './roomAnalyzer';

export interface BlueprintCamera {
  offsetX: number;
  offsetY: number;
  tileSize: number;
}

export interface BlueprintRenderGhost {
  kind: 'building' | 'conduit_path' | 'liquid_rect' | 'gas_rect' | 'selection_rect' | 'disconnect_edges' | 'plant' | 'critter';
  def?: BlueprintBuildingDef;
  x?: number;
  y?: number;
  rotation?: BlueprintRotation;
  flippedX?: boolean;
  validation?: BlueprintPlacementValidation;
  path?: Array<{ x: number; y: number }>;
  conduitVariant?: ConduitVariantId;
  rect?: { x0: number; y0: number; x1: number; y1: number };
  liquidMaterialId?: string;
  liquidFillLevel?: LiquidFillLevel;
  gasMaterialId?: string;
  edges?: BlueprintConduitEdge[];
  entityId?: string;
  hanging?: boolean;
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
  hoveredUid?: string | null;
  hoveredCell?: { x: number; y: number } | null;
  selectedRoomAnchor?: string | null;
  roomAnalysis?: BlueprintRoomAnalysis | null;
  powerAnalysis?: BlueprintPowerAnalysis | null;
  ghost?: BlueprintRenderGhost | null;
  showGrid?: boolean;
  showCoordinates?: boolean;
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
  sheets: Array<{ url: string; w: number; h: number }>;
  structSheet: { url: string; w: number; h: number; tilePx: number; cellPx: number };
  sprites: Record<string, [number, number, number, number, number]>;
  tiles: Record<string, [number, number]>;
  conduits: Record<string, [number, number]>;
  ports: Record<string, [number, number, number, number]>;
}

const BP_ATLAS_MAP = rawBpAtlasMap as unknown as BpAtlasMapDoc;
const SPRITE_CACHE = new Map<string, TrimmedSpriteMeta | 'loading' | 'error'>();
const RAW_IMAGE_CACHE = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const SPRITE_LISTENERS = new Set<() => void>();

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
  const img = getOrLoadRawImage(`./${sheet.url.replace(/^\/+/, '')}`, onLoaded);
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
  const img = getOrLoadRawImage(`./${BP_ATLAS_MAP.structSheet.url.replace(/^\/+/, '')}`, onLoaded);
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
  const img = getOrLoadRawImage(`./${BP_ATLAS_MAP.structSheet.url.replace(/^\/+/, '')}`, onLoaded);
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
  const img = getOrLoadRawImage(`./${BP_ATLAS_MAP.structSheet.url.replace(/^\/+/, '')}`, onLoaded);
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
  category: 'building' | 'plant' | 'critter',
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

function getOrLoadTrimmedSprite(
  def: BlueprintBuildingDef | undefined,
  onLoaded?: () => void,
): TrimmedSpriteMeta | null {
  if (!def || typeof Image === 'undefined') return null;
  // Prefer authentic in-world kanim animation frame when extracted
  const bpMeta = getOrLoadBpSprite(def, onLoaded);
  if (bpMeta) return bpMeta;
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
  plant_lura: 1.75,
  plant_pincha_pepper: 1.85,
  plant_saltvine: 1.55,
  plant_sleet_wheat: 1.45,
  plant_bristle_blossom: 1.25,
  plant_mealwood: 1.25,
  plant_dusk_cap: 1.15,
  plant_bog_bucket: 1.2,
  plant_nosh_bean: 1.5,
  plant_mimika_bud: 1.05,
};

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
    const heightTiles = TALL_PLANT_HEIGHT_TILES[plantId] ?? 1.2;
    const maxH = heightTiles * ts;
    const maxW = 1.15 * ts;
    const scale = Math.min(maxW / meta.sw, maxH / meta.sh);
    const dw = meta.sw * scale;
    const dh = meta.sh * scale;
    const dx = px + (ts - dw) / 2;
    const dy = hanging ? py : py + ts - dh;
    ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, dx, dy, dw, dh);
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
    const sizeScale = critterId === 'pacu' || critterId === 'tropical_pacu' ? 0.96 : 0.88;
    const maxBox = sizeScale * ts;
    const scale = Math.min(maxBox / meta.sw, maxBox / meta.sh);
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
) {
  const pw = w * ts;
  const ph = h * ts;
  const pad = Math.max(1.5, ts * 0.08);
  const color = def.schematicColor || '#0EA5E9';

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
) {
  const cells = doc.conduits[layer];
  if (!cells) return;
  const entries = Object.entries(cells);
  if (entries.length === 0) return;

  const ts = camera.tileSize;
  const scale = ts / 32;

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
      cell.variant === 'radiant_gas_pipe'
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

function drawGasLayer(
  ctx: CanvasRenderingContext2D,
  doc: BlueprintDocument,
  camera: BlueprintCamera,
  alpha: number,
  showLabels: boolean,
) {
  if (!doc.gases) return;
  const entries = Object.entries(doc.gases);
  if (entries.length === 0) return;
  const ts = camera.tileSize;

  ctx.save();
  for (const [k, gas] of entries) {
    const { x, y } = parseCellKey(k);
    const px = camera.offsetX + x * ts;
    const py = camera.offsetY + y * ts;
    const style = getGasVisualStyle(gas.materialId);

    ctx.globalAlpha = alpha * 0.56;
    ctx.fillStyle = style.fill;
    ctx.fillRect(px + 0.5, py + 0.5, ts - 1, ts - 1);

    if (showLabels && ts >= 26) {
      ctx.globalAlpha = Math.min(1, alpha * 0.92);
      ctx.fillStyle = '#0F172A';
      const label =
        gas.massKg >= 1000
          ? `${(gas.massKg / 1000).toFixed(1)}t`
          : gas.massKg >= 1
            ? `${Number(gas.massKg.toFixed(1))}k`
            : `${Math.round(gas.massKg * 1000)}g`;
      ctx.font = `700 ${Math.max(8, Math.floor(ts * 0.22))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + ts * 0.5, py + ts * 0.5);
    }
  }
  ctx.restore();
}

function drawLiquidLayer(
  ctx: CanvasRenderingContext2D,
  doc: BlueprintDocument,
  camera: BlueprintCamera,
  alpha: number,
) {
  const entries = Object.entries(doc.liquids);
  if (entries.length === 0) return;
  const ts = camera.tileSize;

  ctx.save();
  for (const [k, liq] of entries) {
    const { x, y } = parseCellKey(k);
    const px = camera.offsetX + x * ts;
    const py = camera.offsetY + y * ts;
    const style = getLiquidVisualStyle(liq.materialId);

    const fillRatio =
      liq.fillLevel === 'drop' ? 0.28 : liq.fillLevel === 'half' ? 0.58 : 0.96;
    const fh = ts * fillRatio;
    const fy = py + ts - fh;

    ctx.globalAlpha = alpha * (liq.fillLevel === 'full' ? 0.58 : 0.66);
    ctx.fillStyle = style.fill;
    ctx.fillRect(px + 0.5, fy, ts - 1, fh - 0.5);

    // Bright fluid meniscus top highlight
    ctx.globalAlpha = alpha * 0.92;
    ctx.fillStyle = style.surface;
    ctx.fillRect(px + 0.5, fy, ts - 1, Math.max(1.5, ts * 0.08));

    // Tiny mass indicator when zoomed in
    if (ts >= 34 && alpha >= 0.6) {
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 ${Math.max(8, Math.floor(ts * 0.21))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const label =
        liq.massKg < 1
          ? `${Math.round(liq.massKg * 1000)}g`
          : liq.massKg >= 1000
            ? `${(liq.massKg / 1000).toFixed(1)}t`
            : `${Math.round(liq.massKg)}k`;
      ctx.fillText(label, px + ts * 0.5, py + ts - 2);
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
 * Buildings whose protruding arms extend outside their collision box (e.g. Auto-Sweeper's
 * 3×1 rail spans 3 tiles while its crane arm rises upward in the sprite).
 */
const SPRITE_FIT_OVERRIDES: Record<string, { drawWidthTiles: number; anchorYFrac: number }> = {
  auto_sweeper: { drawWidthTiles: 2.86, anchorYFrac: 0.68 },
};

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
  solidTileSet?: Set<string>,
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
      def.width === 1 && def.height === 1 && solidTileSet
        ? getOrLoadBpTileAtlas(def, onSpriteLoaded)
        : null;
    if (atlas && solidTileSet) {
      // Exact Klei 4x4 auto-tile atlas layout:
      // col = (S?1:0) + (E?2:0), row = (W?1:0) + (N?2:0)
      // Bleed = 32px around 144px core inside 208px cell -> draw size = ts * (208/144)
      const hasN = solidTileSet.has(cellKey(inst.x, inst.y - 1));
      const hasE = solidTileSet.has(cellKey(inst.x + 1, inst.y));
      const hasS = solidTileSet.has(cellKey(inst.x, inst.y + 1));
      const hasW = solidTileSet.has(cellKey(inst.x - 1, inst.y));
      const col = (hasS ? 1 : 0) + (hasE ? 2 : 0);
      const row = (hasW ? 1 : 0) + (hasN ? 2 : 0);
      const { cellPx } = atlas;
      const bleedRatio = 32 / 144;
      const drawSize = ts * (1 + bleedRatio * 2);
      const padOff = ts * bleedRatio;
      // Inset 0.75px inside each 64×64 cell to guarantee WebP/bilinear never leaks adjacent row borders
      const srcInset = 0.75;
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
    } else {
      const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);
      if (meta) {
        const isStretch = def.width === 1 && def.height === 1;
        ctx.save();
        ctx.translate(px + pw / 2, py + ph / 2);
        if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
        if (inst.flippedX) ctx.scale(-1, 1);
        if (isStretch) {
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
      ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -bw / 2, -bh / 2, bw, bh);
      ctx.restore();
    } else {
      drawDoorVisual(ctx, def, px, py, width, height, ts, theme);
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
      if (overhangSpec) {
        drawOverhangSlice(ctx, inst, def, meta, overhangSpec, camera, 'over', alpha);
      } else if (fitOverride) {
        const dw = fitOverride.drawWidthTiles * ts;
        const dh = dw * (meta.sh / meta.sw);
        ctx.save();
        ctx.translate(px + pw / 2, py + ph / 2);
        if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
        if (inst.flippedX) ctx.scale(-1, 1);
        ctx.drawImage(meta.img, meta.sx, meta.sy, meta.sw, meta.sh, -dw / 2, -dh * fitOverride.anchorYFrac, dw, dh);
        ctx.restore();
      } else {
        const inset = Math.max(0.5, ts * 0.02);
        const baseW = Math.max(6, def.width * ts - inset * 2);
        const baseH = Math.max(6, def.height * ts - inset * 2);
        const scale = Math.min(baseW / meta.sw, baseH / meta.sh);
        const dw = meta.sw * scale;
        const dh = meta.sh * scale;

        // Ground buildings sit on floor; ceiling fixtures hang from ceiling; others center
        const isBottomAligned =
          !inst.rotation &&
          (def.buildRule === 'OnFloor' ||
            def.buildRule === 'OnFloorOrWall' ||
            def.buildRule === 'OnFloorOrBuildingAttachPoint' ||
            def.buildRule === 'WallFloor');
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

  // Auto-Sweeper 9×9 Chebyshev reach visualization when selected or hovered!
  if (def.sweepRadius && (isSelected || isHovered)) {
    const r = def.sweepRadius;
    const centerCellX = inst.x + Math.floor(width / 2);
    const centerCellY = inst.y + Math.floor(height / 2);
    const rx = camera.offsetX + (centerCellX - r) * ts;
    const ry = camera.offsetY + (centerCellY - r) * ts;
    const rs = (r * 2 + 1) * ts;
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0, 210, 255, 0.08)';
    ctx.fillRect(rx, ry, rs, rs);
    ctx.strokeStyle = '#00D2FF';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(rx, ry, rs, rs);
    ctx.setLineDash([]);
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
    hoveredUid,
    hoveredCell,
    selectedRoomAnchor,
    roomAnalysis,
    powerAnalysis,
    ghost,
    showGrid = true,
    showCoordinates = true,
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

  // 4. Gas & Liquid cells (Element overlay / Water Locks / Hydra dual-liquid & gas preview)
  const gasAlpha = overlay === 'gas_env' ? 0.96 : overlay === 'all' ? 0.34 : overlay === 'room' ? 0.22 : 0.14;
  drawGasLayer(ctx, doc, camera, gasAlpha, overlay === 'gas_env');
  const liquidAlpha =
    overlay === 'all' || overlay === 'room' || overlay === 'liquid' || overlay === 'gas_env' ? 1.0 : 0.25;
  drawLiquidLayer(ctx, doc, camera, liquidAlpha);

  // 5. Buildings, Tiles, Doors (dimmed in conduit overlays for game-accurate readability!)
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

  // Build solid tile connection set for 16-state auto-tiling wall atlases
  const solidTileSet = new Set<string>();
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || def.objectLayer !== 'tile' || !def.isSolidTile) continue;
    const cells = getEffectiveDimensions(def, inst.rotation);
    for (let dy = 0; dy < cells.height; dy++) {
      for (let dx = 0; dx < cells.width; dx++) {
        solidTileSet.add(cellKey(inst.x + dx, inst.y + dy));
      }
    }
  }

  // Pass A: Draw Tiles first (so border bleeds fuse cleanly), then Doors, then Buildings
  const passATiles: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  const passADoors: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  const passABuildings: Array<{ inst: BlueprintBuildingInstance; def: BlueprintBuildingDef }> = [];
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    const isOverlaySpecific =
      def.objectLayer.startsWith('bridge_') ||
      def.objectLayer.startsWith('pipe_sensor_') ||
      def.objectLayer === 'logic_node';
    if (isOverlaySpecific) continue;
    if (def.objectLayer === 'tile') passATiles.push({ inst, def });
    else if (def.objectLayer === 'door') passADoors.push({ inst, def });
    else passABuildings.push({ inst, def });
  }
  // Pass A0: Under-tile overhang slices (e.g. Steam Turbine's 5 nozzles poking beneath insulated floor)
  for (const { inst, def } of passABuildings) {
    const spec = !inst.rotation ? UNDER_TILE_SPECS[def.id] : undefined;
    if (!spec) continue;
    const meta = getOrLoadTrimmedSprite(def, onSpriteLoaded);
    if (!meta) continue;
    const alpha = isConduitOverlay ? pal.dimOverlay : 1.0;
    drawOverhangSlice(ctx, inst, def, meta, spec, camera, 'under', alpha);
  }

  for (const { inst, def } of [...passATiles, ...passADoors, ...passABuildings]) {
    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isHovered = hoveredUid === inst.uid;
    const alpha = isConduitOverlay
      ? def.objectLayer === 'tile' || def.objectLayer === 'door'
        ? 0.48
        : pal.dimOverlay
      : overlay === 'gas_env'
        ? def.objectLayer === 'tile' || def.objectLayer === 'door'
          ? 0.85
          : 0.42
        : 1.0;

    drawBuildingInstance(
      ctx,
      inst,
      def,
      camera,
      theme,
      alpha,
      isSelected,
      isHovered,
      onSpriteLoaded,
      solidTileSet,
    );
  }

  // 5b. Preview Plants & Critters (farm/ranch visual planning!)
  const bioAlpha = isConduitOverlay ? 0.32 : overlay === 'room' ? 0.85 : 1.0;
  if (doc.plants && doc.plants.length > 0) {
    for (const pl of doc.plants) {
      drawPlantPreview(ctx, pl.plantId, pl.x, pl.y, camera, bioAlpha, pl.hanging, pl.wild, onSpriteLoaded);
    }
  }
  if (doc.critters && doc.critters.length > 0) {
    for (const cr of doc.critters) {
      drawCritterPreview(ctx, cr.critterId, cr.x, cr.y, camera, bioAlpha, cr.flippedX, onSpriteLoaded);
    }
  }

  // 6. Conduit Layers
  if (overlay === 'all') {
    // Authentic pipes/wires/rails subtly visible in overview mode
    drawConduitLayer(ctx, doc, 'liquid', camera, 0.65, undefined, false, onSpriteLoaded);
    drawConduitLayer(ctx, doc, 'gas', camera, 0.65, undefined, false, onSpriteLoaded);
    drawConduitLayer(ctx, doc, 'power', camera, 0.68, undefined, false, onSpriteLoaded);
    drawConduitLayer(ctx, doc, 'automation', camera, 0.62, undefined, false, onSpriteLoaded);
    drawConduitLayer(ctx, doc, 'conveyor', camera, 0.72, undefined, false, onSpriteLoaded);
  } else if (isConduitOverlay) {
    drawConduitLayer(ctx, doc, overlay, camera, 1.0, powerAnalysis, overlay === 'power', onSpriteLoaded);
  }

  // Pass B: Overlay-specific Bridges, Pipe Sensors, and Logic Nodes
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    const isOverlaySpecific =
      def.objectLayer.startsWith('bridge_') ||
      def.objectLayer.startsWith('pipe_sensor_') ||
      def.objectLayer === 'logic_node';
    if (!isOverlaySpecific) continue;

    const belongsToActive = activeOverlayLayers.includes(def.objectLayer);
    if (isConduitOverlay && !belongsToActive) continue;
    const alpha = overlay === 'all' ? 0.65 : overlay === 'room' ? 0.25 : 1.0;
    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isHovered = hoveredUid === inst.uid;
    drawBuildingInstance(ctx, inst, def, camera, theme, alpha, isSelected, isHovered, onSpriteLoaded);

    // Compact setpoint pill above sensors (e.g. "> 18°C" from inst.note) in relevant overlays
    if (
      inst.note &&
      (overlay === 'automation' || overlay === 'liquid' || overlay === 'gas' || overlay === 'conveyor') &&
      ts >= 20
    ) {
      const m = inst.note.match(/^([<>]=?\s*-?\d+(?:\.\d+)?\s*(?:°C|℃|K|kg|g|W|%))/i);
      if (m) {
        const tag = m[1].replace(/\s+/g, '');
        const cx = camera.offsetX + (inst.x + 0.5) * ts;
        const topY = camera.offsetY + inst.y * ts - 4;
        const fontSize = Math.max(9, Math.min(12, Math.floor(ts * 0.28)));
        ctx.save();
        ctx.font = `700 ${fontSize}px "JetBrains Mono", "PingFang SC", sans-serif`;
        const tw = ctx.measureText(tag).width + 8;
        const th = fontSize + 4;
        ctx.fillStyle = theme === 'dark' ? 'rgba(15, 23, 42, 0.90)' : 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = overlay === 'automation' ? '#EF4444' : '#0284C7';
        ctx.lineWidth = 1.2;
        drawRoundedRect(ctx, cx - tw / 2, topY - th, tw, th, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = theme === 'dark' ? '#FDE047' : '#0F172A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, cx, topY - th / 2 + 0.5);
        ctx.restore();
      }
    }
  }

  // 7. Real ONI White/Green/Power/Logic Ports
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def || def.ports.length === 0) continue;
    const isFocused = Boolean(selectedUids?.has(inst.uid)) || hoveredUid === inst.uid;
    const ports = getTransformedPorts(def, inst.x, inst.y, inst.rotation, inst.flippedX);
    for (const p of ports) {
      const relevant = isPortRelevantToOverlay(p.kind, overlay);
      if (relevant || isFocused) {
        drawPortBadge(ctx, p.wx, p.wy, p.kind, camera, relevant || isFocused, onSpriteLoaded);
      }
    }
  }

  // 8. F11 Room Space Overlay
  if (overlay === 'room' && roomAnalysis) {
    drawRoomOverlay(ctx, roomAnalysis, camera, selectedRoomAnchor, doc, theme);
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
    if (ghost.kind === 'building' && ghost.def && ghost.x !== undefined && ghost.y !== undefined) {
      const rot = ghost.rotation ?? 0;
      const { width, height } = getEffectiveDimensions(ghost.def, rot);
      const px = camera.offsetX + ghost.x * ts;
      const py = camera.offsetY + ghost.y * ts;
      const pw = width * ts;
      const ph = height * ts;
      const ok = ghost.validation ? ghost.validation.ok : true;
      const hasWarn = Boolean(ghost.validation && ghost.validation.warnings.length > 0);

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
        0.58,
        false,
        false,
        onSpriteLoaded,
      );

      // Border feedback: Green (valid), Amber (build-rule advisory), Red (collision blocked)
      ctx.strokeStyle = !ok ? '#EF4444' : hasWarn ? '#F59E0B' : '#22C55E';
      ctx.lineWidth = 2;
      ctx.setLineDash(hasWarn && ok ? [5, 3] : []);
      ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
      ctx.setLineDash([]);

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
        const r = ghost.def.sweepRadius;
        const cx = ghost.x + Math.floor(width / 2);
        const cy = ghost.y + Math.floor(height / 2);
        ctx.strokeStyle = 'rgba(0, 210, 255, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(
          camera.offsetX + (cx - r) * ts,
          camera.offsetY + (cy - r) * ts,
          (r * 2 + 1) * ts,
          (r * 2 + 1) * ts,
        );
        ctx.setLineDash([]);
      }
    } else if (ghost.kind === 'conduit_path' && ghost.path && ghost.path.length > 0) {
      const spec = ghost.conduitVariant ? CONDUIT_VARIANT_SPECS[ghost.conduitVariant] : null;
      ctx.strokeStyle = spec?.color || '#00D2FF';
      ctx.lineWidth = Math.max(3, ts * 0.16);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ghost.path.forEach((pt, idx) => {
        const cx = camera.offsetX + (pt.x + 0.5) * ts;
        const cy = camera.offsetY + (pt.y + 0.5) * ts;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    } else if (ghost.kind === 'gas_rect' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      const style = getGasVisualStyle(ghost.gasMaterialId || 'oxygen');
      ctx.fillStyle = style.fill;
      ctx.globalAlpha = 0.38;
      ctx.fillRect(
        camera.offsetX + minX * ts,
        camera.offsetY + minY * ts,
        (maxX - minX + 1) * ts,
        (maxY - minY + 1) * ts,
      );
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(
        camera.offsetX + minX * ts,
        camera.offsetY + minY * ts,
        (maxX - minX + 1) * ts,
        (maxY - minY + 1) * ts,
      );
      ctx.setLineDash([]);
    } else if (ghost.kind === 'liquid_rect' && ghost.rect) {
      const { x0, y0, x1, y1 } = ghost.rect;
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1);
      const maxY = Math.max(y0, y1);
      const style = getLiquidVisualStyle(ghost.liquidMaterialId || 'water');
      ctx.fillStyle = style.fill;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(
        camera.offsetX + minX * ts,
        camera.offsetY + minY * ts,
        (maxX - minX + 1) * ts,
        (maxY - minY + 1) * ts,
      );
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = style.surface;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(
        camera.offsetX + minX * ts,
        camera.offsetY + minY * ts,
        (maxX - minX + 1) * ts,
        (maxY - minY + 1) * ts,
      );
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
      drawPlantPreview(ctx, ghost.entityId, ghost.x, ghost.y, camera, 0.72, ghost.hanging, false, onSpriteLoaded);
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(camera.offsetX + ghost.x * ts + 1, camera.offsetY + ghost.y * ts + 1, ts - 2, ts - 2);
    } else if (ghost.kind === 'critter' && ghost.entityId && ghost.x !== undefined && ghost.y !== undefined) {
      drawCritterPreview(ctx, ghost.entityId, ghost.x, ghost.y, camera, 0.76, ghost.flippedX, onSpriteLoaded);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(camera.offsetX + ghost.x * ts + 1, camera.offsetY + ghost.y * ts + 1, ts - 2, ts - 2);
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
    }
    ctx.restore();
  }
}
