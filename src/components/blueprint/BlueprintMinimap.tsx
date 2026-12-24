import React, { useEffect, useRef } from 'react';
import type { BlueprintBuildingDef, BlueprintDocument } from '../../types/blueprint';
import type { ResolvedTheme } from '../../types/oni';
import type { BlueprintCamera } from '../../utils/blueprint/canvasRenderer';
import { getEffectiveDimensions, parseCellKey } from '../../utils/blueprint/geometry';

interface BlueprintMinimapProps {
  doc: BlueprintDocument;
  defMap: Record<string, BlueprintBuildingDef>;
  camera: BlueprintCamera;
  viewportWidth: number;
  viewportHeight: number;
  theme: ResolvedTheme;
  onCenterAtGrid: (gx: number, gy: number) => void;
}

export const BlueprintMinimap: React.FC<BlueprintMinimapProps> = ({
  doc,
  defMap,
  camera,
  viewportWidth,
  viewportHeight,
  theme,
  onCenterAtGrid,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  const maxW = 168;
  const maxH = 112;
  const scale = Math.min(maxW / Math.max(1, doc.width), maxH / Math.max(1, doc.height));
  const mapW = Math.max(64, Math.round(doc.width * scale));
  const mapH = Math.max(44, Math.round(doc.height * scale));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(mapW * dpr);
    canvas.height = Math.floor(mapH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = theme === 'dark' ? '#0f172a' : '#f1f5f9';
    ctx.fillRect(0, 0, mapW, mapH);

    // Liquids
    ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
    for (const k of Object.keys(doc.liquids)) {
      const p = parseCellKey(k);
      ctx.fillRect(p.x * scale, p.y * scale, Math.max(1.5, scale), Math.max(1.5, scale));
    }

    // Conduits (subtle)
    ctx.fillStyle = theme === 'dark' ? 'rgba(250, 204, 21, 0.35)' : 'rgba(217, 119, 6, 0.35)';
    for (const k of Object.keys(doc.conduits.power)) {
      const p = parseCellKey(k);
      ctx.fillRect(p.x * scale, p.y * scale, Math.max(1, scale), Math.max(1, scale));
    }

    // Buildings & Tiles
    for (const b of doc.buildings) {
      const def = defMap[b.defId];
      if (!def) continue;
      const dims = getEffectiveDimensions(def, b.rotation);
      if (def.objectLayer === 'tile') {
        ctx.fillStyle = theme === 'dark' ? '#64748b' : '#475569';
      } else if (def.objectLayer === 'door') {
        ctx.fillStyle = '#f59e0b';
      } else {
        ctx.fillStyle = def.schematicColor || '#0ea5e9';
      }
      ctx.fillRect(
        b.x * scale,
        b.y * scale,
        Math.max(1.5, dims.width * scale),
        Math.max(1.5, dims.height * scale),
      );
    }

    // Viewport rectangle
    const viewX0 = -camera.offsetX / camera.tileSize;
    const viewY0 = -camera.offsetY / camera.tileSize;
    const viewW = viewportWidth / camera.tileSize;
    const viewH = viewportHeight / camera.tileSize;

    const rx = viewX0 * scale;
    const ry = viewY0 * scale;
    const rw = viewW * scale;
    const rh = viewH * scale;

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);

    ctx.restore();
  }, [doc, defMap, camera, viewportWidth, viewportHeight, theme, mapW, mapH, scale]);

  const jumpFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const gx = Math.max(0, Math.min(doc.width, (clientX - rect.left) / scale));
    const gy = Math.max(0, Math.min(doc.height, (clientY - rect.top) / scale));
    onCenterAtGrid(gx, gy);
  };

  return (
    <div className="rounded-lg border border-oni-border bg-oni-surface/95 shadow-lg p-1.5 backdrop-blur-sm">
      <canvas
        ref={canvasRef}
        style={{ width: `${mapW}px`, height: `${mapH}px` }}
        onPointerDown={(e) => {
          e.stopPropagation();
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          jumpFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          e.stopPropagation();
          jumpFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          e.stopPropagation();
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="block rounded cursor-crosshair"
        title="点击或拖拽小地图快速定位画布"
      />
    </div>
  );
};
