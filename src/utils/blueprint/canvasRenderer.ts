import {
  CONDUIT_VARIANT_SPECS,
  WIRE_TIER_SPECS,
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
  kind: 'building' | 'conduit_path' | 'liquid_rect' | 'selection_rect';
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
const SPRITE_CACHE = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const SPRITE_LISTENERS = new Set<() => void>();

export function getOrLoadBuildingSprite(
  def: BlueprintBuildingDef,
  onLoaded?: () => void,
): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const resolved = resolveEntityIcon('building', def.id, def.iconKey);
  if (!resolved.url) return null;
  const cached = SPRITE_CACHE.get(resolved.url);
  if (cached && cached !== 'loading' && cached !== 'error') {
    return cached;
  }
  if (onLoaded) SPRITE_LISTENERS.add(onLoaded);
  if (cached === 'loading' || cached === 'error') return null;

  SPRITE_CACHE.set(resolved.url, 'loading');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    SPRITE_CACHE.set(resolved.url!, img);
    for (const cb of SPRITE_LISTENERS) cb();
    SPRITE_LISTENERS.clear();
  };
  img.onerror = () => {
    SPRITE_CACHE.set(resolved.url!, 'error');
  };
  img.src = resolved.url;
  return null;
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
  ts: number,
  theme: ResolvedTheme,
) {
  const pad = Math.max(0.5, ts * 0.03);
  const x = px + pad;
  const y = py + pad;
  const s = ts - pad * 2;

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

  if (def.id === 'farm_tile' || def.id === 'hydroponic_tile') {
    ctx.fillStyle = def.id === 'hydroponic_tile' ? '#15803D' : '#4D7C0F';
    ctx.fillRect(x, y, s, s * 0.42);
    ctx.fillStyle = theme === 'dark' ? '#334155' : '#64748B';
    ctx.fillRect(x, y + s * 0.42, s, s * 0.58);
    ctx.strokeStyle = theme === 'dark' ? '#94A3B8' : '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, s, s);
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
) {
  const ts = camera.tileSize;
  const cx = camera.offsetX + (wx + 0.5) * ts;
  const cy = camera.offsetY + (wy + 0.5) * ts;
  const size = Math.max(6, ts * (emphasized ? 0.38 : 0.26));

  ctx.save();
  if (kind === 'liquid_in' || kind === 'gas_in' || kind === 'conveyor_in') {
    // ONI White Input Port (hollow white box with dark/colored border)
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle =
      kind === 'liquid_in' ? '#0284C7' : kind === 'gas_in' ? '#059669' : '#475569';
    ctx.lineWidth = Math.max(1.5, size * 0.2);
    drawRoundedRect(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.22);
    ctx.fill();
    ctx.stroke();
    // Inward arrow dot
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'liquid_out' || kind === 'gas_out' || kind === 'conveyor_out') {
    // ONI Green Output Port
    ctx.fillStyle = '#16A34A';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.2, size * 0.16);
    drawRoundedRect(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'power_in' || kind === 'power_out' || kind === 'power_joint') {
    ctx.fillStyle = kind === 'power_out' ? '#22C55E' : '#FACC15';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = Math.max(1, size * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Automation logic diamond
    ctx.fillStyle = kind === 'logic_out' ? '#22C55E' : '#F8FAFC';
    ctx.strokeStyle = kind === 'logic_reset' ? '#EF4444' : '#15803D';
    ctx.lineWidth = Math.max(1.2, size * 0.16);
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.52);
    ctx.lineTo(cx + size * 0.52, cy);
    ctx.lineTo(cx, cy + size * 0.52);
    ctx.lineTo(cx - size * 0.52, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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

    // Outer jacket for 4kW insulated wire, insulated pipes, or heavy wires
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
    drawTileVisual(ctx, def, px, py, ts, theme);
  } else if (def.objectLayer === 'door') {
    drawDoorVisual(ctx, def, px, py, width, height, ts, theme);
  } else if (def.id === 'ladder' || def.id === 'fire_pole') {
    const cx = px + ts * 0.5;
    if (def.id === 'ladder') {
      ctx.strokeStyle = '#CA8A04';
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
  } else if (def.isBridge) {
    // Bridge schematic: arch spanning across endpoints
    const pad = Math.max(2, ts * 0.14);
    ctx.strokeStyle = def.schematicColor || '#38BDF8';
    ctx.fillStyle = theme === 'dark' ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.82)';
    ctx.lineWidth = Math.max(2, ts * 0.09);
    drawRoundedRect(ctx, px + pad, py + pad, pw - pad * 2, ph - pad * 2, 5);
    ctx.fill();
    ctx.stroke();
    // Direction arrow
    ctx.fillStyle = def.schematicColor || '#38BDF8';
    ctx.font = `700 ${Math.max(8, Math.floor(ts * 0.32))}px "JetBrains Mono", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.shortLabel || '桥', px + pw / 2, py + ph / 2);
  } else {
    // Standard building or logic/sensor node
    const pad = Math.max(1.5, ts * 0.06);
    const accent = def.schematicColor || '#0284C7';
    ctx.fillStyle =
      theme === 'dark' ? 'rgba(30, 36, 46, 0.86)' : 'rgba(255, 255, 255, 0.88)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.2, ts * 0.05);
    drawRoundedRect(ctx, px + pad, py + pad, pw - pad * 2, ph - pad * 2, Math.min(6, ts * 0.16));
    ctx.fill();
    ctx.stroke();

    // Solid base highlight (e.g. Steam Turbine bottom insulated floor!)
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

    // Try real building sprite first (seamlessly uses icons from public/icons/buildings/)
    const sprite = getOrLoadBuildingSprite(def, onSpriteLoaded);
    if (sprite) {
      const inset = Math.max(3, ts * 0.12);
      const maxImgW = pw - inset * 2;
      const maxImgH = ph - inset * 2 - (ts >= 26 && height >= 2 ? 12 : 0);
      const scale = Math.min(maxImgW / sprite.width, Math.max(8, maxImgH) / sprite.height);
      const dw = sprite.width * scale;
      const dh = sprite.height * scale;
      ctx.save();
      ctx.translate(px + pw / 2, py + inset + Math.max(8, maxImgH) / 2);
      if (inst.rotation) ctx.rotate((inst.rotation * Math.PI) / 180);
      if (inst.flippedX) ctx.scale(-1, 1);
      ctx.drawImage(sprite, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    } else {
      // Crisp CAD schematic emblem fallback until user drops custom sprite
      ctx.fillStyle = accent;
      ctx.globalAlpha = alpha * 0.18;
      ctx.fillRect(px + pad + 2, py + pad + 2, pw - (pad + 2) * 2, Math.min(6, ph * 0.22));
      ctx.globalAlpha = alpha;
    }

    // Readable short label at comfortable zoom levels
    if (ts >= 18) {
      const label = def.shortLabel || def.name.slice(0, 4);
      const fontSize = Math.max(8, Math.min(12, Math.floor(ts * (width === 1 ? 0.28 : 0.34))));
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = sprite && height >= 2 ? 'bottom' : 'middle';
      const ly = sprite && height >= 2 ? py + ph - 3 : py + ph / 2;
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

  // 2. Backwalls (Drywall / Tempshift plates)
  const backwallAlpha = overlay === 'all' ? 0.55 : 0.16;
  ctx.save();
  ctx.globalAlpha = backwallAlpha;
  for (const [k, bw] of Object.entries(doc.backwalls)) {
    const { x, y } = parseCellKey(k);
    const px = camera.offsetX + x * ts;
    const py = camera.offsetY + y * ts;
    ctx.fillStyle =
      bw.defId === 'tempshift_plate'
        ? theme === 'dark'
          ? '#0E7490'
          : '#67E8F9'
        : theme === 'dark'
          ? '#334155'
          : '#CBD5E1';
    ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
    if (bw.defId === 'tempshift_plate') {
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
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

  // 4. Liquid cells (Water Locks & Liquid Pools)
  const liquidAlpha =
    overlay === 'all' || overlay === 'room' || overlay === 'liquid' ? 1.0 : 0.25;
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

  // Pass A: Tiles & Doors & regular Buildings
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    const isOverlaySpecific =
      def.objectLayer.startsWith('bridge_') ||
      def.objectLayer.startsWith('pipe_sensor_') ||
      def.objectLayer === 'logic_node';
    if (isOverlaySpecific) continue;

    const isSelected = Boolean(selectedUids?.has(inst.uid));
    const isHovered = hoveredUid === inst.uid;
    const alpha = isConduitOverlay
      ? def.objectLayer === 'tile' || def.objectLayer === 'door'
        ? 0.48
        : pal.dimOverlay
      : 1.0;

    drawBuildingInstance(ctx, inst, def, camera, theme, alpha, isSelected, isHovered, onSpriteLoaded);
  }

  // 6. Conduit Layers
  if (overlay === 'all') {
    // Subtle translucent hint of all conduits in overview mode
    drawConduitLayer(ctx, doc, 'liquid', camera, 0.42);
    drawConduitLayer(ctx, doc, 'gas', camera, 0.42);
    drawConduitLayer(ctx, doc, 'power', camera, 0.48);
    drawConduitLayer(ctx, doc, 'automation', camera, 0.42);
    drawConduitLayer(ctx, doc, 'conveyor', camera, 0.45);
  } else if (isConduitOverlay) {
    drawConduitLayer(ctx, doc, overlay, camera, 1.0, powerAnalysis, overlay === 'power');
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
        drawPortBadge(ctx, p.wx, p.wy, p.kind, camera, relevant || isFocused);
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
        drawPortBadge(ctx, p.wx, p.wy, p.kind, camera, true);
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
    }
    ctx.restore();
  }
}
