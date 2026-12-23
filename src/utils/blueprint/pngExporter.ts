import type {
  BlueprintBomRow,
  BlueprintBuildingDef,
  BlueprintDocument,
  BlueprintOverlay,
} from '../../types/blueprint';
import type { ResolvedTheme } from '../../types/oni';
import { renderBlueprintCanvas } from './canvasRenderer';
import { getEffectiveDimensions, parseCellKey } from './geometry';
import type { BlueprintPowerAnalysis } from './powerAnalyzer';
import type { BlueprintRoomAnalysis } from './roomAnalyzer';

export type BlueprintExportMode = 'single' | 'multi_sheet';

export interface BlueprintPngExportOptions {
  doc: BlueprintDocument;
  defMap: Record<string, BlueprintBuildingDef>;
  activeOverlay: BlueprintOverlay;
  mode: BlueprintExportMode;
  theme: ResolvedTheme;
  roomAnalysis: BlueprintRoomAnalysis;
  powerAnalysis: BlueprintPowerAnalysis;
  bomRows: BlueprintBomRow[];
  netPowerW?: number;
  netHeatKdtu?: number;
  onSpriteLoaded?: () => void;
}

const OVERLAY_LABEL: Record<BlueprintOverlay, string> = {
  all: '建筑总览（含气液）',
  room: '房间空间 (F11)',
  gas_env: '气液分布视图',
  liquid: '液体管道层',
  gas: '气体管道层',
  power: '电力线路层 (1/2/4/20/50kW)',
  automation: '自动化信号层',
  conveyor: '运输轨道层',
};

function computeContentBounds(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = doc.width;
  let minY = doc.height;
  let maxX = -1;
  let maxY = -1;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    const dims = def ? getEffectiveDimensions(def, inst.rotation) : { width: 1, height: 1 };
    include(inst.x, inst.y);
    include(inst.x + dims.width - 1, inst.y + dims.height - 1);
  }
  for (const k of Object.keys(doc.backwalls)) {
    const p = parseCellKey(k);
    include(p.x, p.y);
  }
  for (const k of Object.keys(doc.liquids)) {
    const p = parseCellKey(k);
    include(p.x, p.y);
  }
  for (const layer of Object.values(doc.conduits)) {
    for (const k of Object.keys(layer)) {
      const p = parseCellKey(k);
      include(p.x, p.y);
    }
  }

  if (maxX < minX) {
    return { minX: 0, minY: 0, maxX: Math.min(doc.width - 1, 23), maxY: Math.min(doc.height - 1, 15) };
  }

  return {
    minX: Math.max(0, minX - 2),
    minY: Math.max(0, minY - 2),
    maxX: Math.min(doc.width - 1, maxX + 2),
    maxY: Math.min(doc.height - 1, maxY + 2),
  };
}

function renderCroppedPanel(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  overlay: BlueprintOverlay,
  theme: ResolvedTheme,
  tileSize: number,
  roomAnalysis: BlueprintRoomAnalysis,
  powerAnalysis: BlueprintPowerAnalysis,
  onSpriteLoaded?: () => void,
): HTMLCanvasElement {
  const cols = bounds.maxX - bounds.minX + 1;
  const rows = bounds.maxY - bounds.minY + 1;
  const padL = 28;
  const padT = 22;
  const padR = 12;
  const padB = 12;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cols * tileSize + padL + padR);
  canvas.height = Math.round(rows * tileSize + padT + padB);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  renderBlueprintCanvas(ctx, {
    doc,
    defMap,
    overlay,
    theme,
    camera: {
      offsetX: padL - bounds.minX * tileSize,
      offsetY: padT - bounds.minY * tileSize,
      tileSize,
    },
    viewportWidth: canvas.width,
    viewportHeight: canvas.height,
    roomAnalysis,
    powerAnalysis,
    showGrid: true,
    showCoordinates: true,
    onSpriteLoaded,
  });

  return canvas;
}

/**
 * Render an engineering-grade Blueprint PNG data URL using an offscreen Canvas.
 * Supports both single active overlay and multi-view sheet (main + non-empty layers + BOM & metrics).
 */
export function renderBlueprintToPngDataUrl(opts: BlueprintPngExportOptions): string {
  const {
    doc,
    defMap,
    activeOverlay,
    mode,
    theme,
    roomAnalysis,
    powerAnalysis,
    bomRows,
    netPowerW = 0,
    netHeatKdtu = 0,
    onSpriteLoaded,
  } = opts;

  const bounds = computeContentBounds(doc, defMap);
  const cols = bounds.maxX - bounds.minX + 1;
  const rows = bounds.maxY - bounds.minY + 1;
  const isDark = theme === 'dark';
  const bg = isDark ? '#0D1118' : '#F4F6F9';
  const cardBg = isDark ? '#181D26' : '#FFFFFF';
  const border = isDark ? '#2C3545' : '#CBD5E1';
  const textStrong = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#475569';

  if (mode === 'single') {
    const tileSize = Math.max(24, Math.min(44, Math.floor(1280 / Math.max(cols, 12))));
    const mainPanel = renderCroppedPanel(
      doc,
      defMap,
      bounds,
      activeOverlay,
      theme,
      tileSize,
      roomAnalysis,
      powerAnalysis,
      onSpriteLoaded,
    );
    const headerH = 56;
    const footerH = 44;
    const out = document.createElement('canvas');
    out.width = Math.max(680, mainPanel.width + 32);
    out.height = headerH + mainPanel.height + footerH + 24;
    const ctx = out.getContext('2d')!;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);

    // Header
    ctx.fillStyle = textStrong;
    ctx.font = '700 18px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText(doc.name, 20, 30);
    ctx.fillStyle = textMuted;
    ctx.font = '500 12px "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.fillText(
      `视图: ${OVERLAY_LABEL[activeOverlay]} · 范围: ${cols}×${rows} 格 · 建筑: ${doc.buildings.length} · 房间: ${roomAnalysis.rooms.length}`,
      20,
      48,
    );

    // Main panel
    const mx = Math.floor((out.width - mainPanel.width) / 2);
    ctx.drawImage(mainPanel, mx, headerH + 8);

    // Footer summary
    const fy = headerH + mainPanel.height + 24;
    ctx.fillStyle = textMuted;
    ctx.font = '500 11px "JetBrains Mono", "PingFang SC", sans-serif';
    const bomPreview = bomRows
      .slice(0, 5)
      .map((r) => `${r.name} ${r.massKg >= 1000 ? `${(r.massKg / 1000).toFixed(1)}t` : `${Math.round(r.massKg)}kg`}`)
      .join(' · ');
    ctx.fillText(
      `净电力 ${netPowerW >= 0 ? '+' : ''}${Math.round(netPowerW)}W · 净热量 ${netHeatKdtu >= 0 ? '+' : ''}${netHeatKdtu.toFixed(1)} kDTU/s${bomPreview ? ` · 主要材料: ${bomPreview}` : ''}`,
      20,
      fy + 16,
    );

    return out.toDataURL('image/png');
  }

  // Multi-view Engineering Blueprint Sheet
  const mainTileSize = Math.max(22, Math.min(36, Math.floor(1080 / Math.max(cols, 14))));
  const mainPanel = renderCroppedPanel(
    doc,
    defMap,
    bounds,
    'all',
    theme,
    mainTileSize,
    roomAnalysis,
    powerAnalysis,
    onSpriteLoaded,
  );

  // Pick non-empty secondary overlays (plus Room if rooms detected)
  const subOverlays: BlueprintOverlay[] = [];
  if (roomAnalysis.rooms.length > 0) subOverlays.push('room');
  if (Object.keys(doc.conduits.liquid).length > 0 || Object.keys(doc.liquids).length > 0)
    subOverlays.push('liquid');
  if (Object.keys(doc.conduits.gas).length > 0) subOverlays.push('gas');
  if (Object.keys(doc.conduits.power).length > 0) subOverlays.push('power');
  if (Object.keys(doc.conduits.automation).length > 0) subOverlays.push('automation');
  if (Object.keys(doc.conduits.conveyor).length > 0) subOverlays.push('conveyor');
  if (subOverlays.length === 0) subOverlays.push('room', 'power');

  const sheetW = Math.max(1080, mainPanel.width + 48);
  const subCols = 2;
  const subCellW = Math.floor((sheetW - 48 - 16) / subCols);
  const subTileSize = Math.max(12, Math.min(24, Math.floor((subCellW - 44) / Math.max(cols, 10))));
  const subPanels = subOverlays.map((ov) => ({
    overlay: ov,
    canvas: renderCroppedPanel(
      doc,
      defMap,
      bounds,
      ov,
      theme,
      subTileSize,
      roomAnalysis,
      powerAnalysis,
      onSpriteLoaded,
    ),
  }));

  const subRowH = (subPanels[0]?.canvas.height || 200) + 34;
  const subGridRows = Math.ceil(subPanels.length / subCols);
  const headerH = 68;
  const footerH = 110;
  const totalH = headerH + mainPanel.height + 36 + subGridRows * (subRowH + 14) + footerH + 24;

  const out = document.createElement('canvas');
  out.width = sheetW;
  out.height = totalH;
  const ctx = out.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, sheetW, totalH);

  // Header
  ctx.fillStyle = textStrong;
  ctx.font = '700 22px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText(`${doc.name} — 工程蓝图总图`, 24, 34);
  ctx.fillStyle = textMuted;
  ctx.font = '500 12px "JetBrains Mono", "PingFang SC", sans-serif';
  ctx.fillText(
    `尺寸 ${cols}×${rows} 格 · 建筑 ${doc.buildings.length} · 密闭房间 ${roomAnalysis.rooms.length} · 液体 ${roomAnalysis.totalLiquidTiles} 格 · 独立电路 ${powerAnalysis.circuits.length}`,
    24,
    56,
  );

  // Main Panel Card
  const mainX = Math.floor((sheetW - mainPanel.width) / 2);
  ctx.fillStyle = cardBg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.fillRect(24, headerH, sheetW - 48, mainPanel.height + 28);
  ctx.strokeRect(24, headerH, sheetW - 48, mainPanel.height + 28);
  ctx.fillStyle = textMuted;
  ctx.font = '600 12px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText('01. 主建筑与液体总览', 36, headerH + 18);
  ctx.drawImage(mainPanel, mainX, headerH + 24);

  // Sub-overlay 2-column grid
  let curY = headerH + mainPanel.height + 42;
  subPanels.forEach((sp, idx) => {
    const col = idx % subCols;
    const row = Math.floor(idx / subCols);
    const sx = 24 + col * (subCellW + 16);
    const sy = curY + row * (subRowH + 14);
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = border;
    ctx.fillRect(sx, sy, subCellW, subRowH);
    ctx.strokeRect(sx, sy, subCellW, subRowH);

    ctx.fillStyle = textStrong;
    ctx.font = '600 12px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText(`0${idx + 2}. ${OVERLAY_LABEL[sp.overlay]}`, sx + 12, sy + 20);

    const drawX = sx + Math.floor((subCellW - sp.canvas.width) / 2);
    ctx.drawImage(sp.canvas, drawX, sy + 28);
  });

  // Footer BOM & Metrics Plate
  const footerY = curY + subGridRows * (subRowH + 14) + 6;
  ctx.fillStyle = cardBg;
  ctx.strokeStyle = border;
  ctx.fillRect(24, footerY, sheetW - 48, footerH);
  ctx.strokeRect(24, footerY, sheetW - 48, footerH);

  ctx.fillStyle = textStrong;
  ctx.font = '700 13px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText('工程汇总与材料清单 (BOM)', 38, footerY + 24);

  ctx.fillStyle = textMuted;
  ctx.font = '500 12px "JetBrains Mono", "PingFang SC", sans-serif';
  const roomSummary =
    roomAnalysis.rooms.length > 0
      ? roomAnalysis.rooms
          .slice(0, 4)
          .map((r) => `${r.roomTypeName} ${r.tileCount}格`)
          .join(' / ')
      : '无密闭房间';
  ctx.fillText(
    `工作台联动: 净电力 ${netPowerW >= 0 ? '+' : ''}${Math.round(netPowerW)} W · 净热量 ${netHeatKdtu >= 0 ? '+' : ''}${netHeatKdtu.toFixed(1)} kDTU/s · 房间: ${roomSummary}`,
    38,
    footerY + 48,
  );

  const bomLine1 = bomRows
    .slice(0, 6)
    .map((r) => `${r.name} ${r.massKg >= 1000 ? `${(r.massKg / 1000).toFixed(2)}t` : `${Math.round(r.massKg)}kg`}`)
    .join(' · ');
  const bomLine2 = bomRows
    .slice(6, 12)
    .map((r) => `${r.name} ${r.massKg >= 1000 ? `${(r.massKg / 1000).toFixed(2)}t` : `${Math.round(r.massKg)}kg`}`)
    .join(' · ');
  ctx.fillText(`核心材料: ${bomLine1 || '暂无材料'}`, 38, footerY + 72);
  if (bomLine2) {
    ctx.fillText(`补充材料: ${bomLine2}`, 38, footerY + 92);
  }

  return out.toDataURL('image/png');
}
