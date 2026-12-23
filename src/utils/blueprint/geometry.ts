import {
  type BlueprintBuildingDef,
  type BlueprintBuildingInstance,
  type BlueprintConduitCell,
  type BlueprintDocument,
  type BlueprintPlacementValidation,
  type BlueprintPortDef,
  type BlueprintRotation,
  type ConduitLayerType,
  type ConduitVariantId,
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
} from '../../types/blueprint';

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function parseCellKey(key: string): { x: number; y: number } {
  const idx = key.indexOf(',');
  return {
    x: Number(key.slice(0, idx)),
    y: Number(key.slice(idx + 1)),
  };
}

export function getEffectiveDimensions(
  def: Pick<BlueprintBuildingDef, 'width' | 'height'>,
  rotation: BlueprintRotation,
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: def.height, height: def.width };
  }
  return { width: def.width, height: def.height };
}

/**
 * Transform a local (dx, dy) offset inside an unrotated W×H building footprint
 * with horizontal flip (applied first) and clockwise rotation (0/90/180/270).
 */
export function transformLocalOffset(
  def: Pick<BlueprintBuildingDef, 'width' | 'height'>,
  dx: number,
  dy: number,
  rotation: BlueprintRotation,
  flippedX?: boolean,
): { dx: number; dy: number } {
  const fx = flippedX ? def.width - 1 - dx : dx;
  const fy = dy;
  switch (rotation) {
    case 90:
      return { dx: def.height - 1 - fy, dy: fx };
    case 180:
      return { dx: def.width - 1 - fx, dy: def.height - 1 - fy };
    case 270:
      return { dx: fy, dy: def.width - 1 - fx };
    case 0:
    default:
      return { dx: fx, dy: fy };
  }
}

export function getOccupiedCells(
  def: Pick<BlueprintBuildingDef, 'width' | 'height'>,
  x: number,
  y: number,
  rotation: BlueprintRotation,
): Array<{ x: number; y: number }> {
  const { width, height } = getEffectiveDimensions(def, rotation);
  const cells: Array<{ x: number; y: number }> = [];
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      cells.push({ x: x + dx, y: y + dy });
    }
  }
  return cells;
}

/**
 * Cells that behave as solid floor/wall tiles (block liquids & provide support).
 */
export function getSolidCells(
  def: BlueprintBuildingDef,
  x: number,
  y: number,
  rotation: BlueprintRotation,
  flippedX?: boolean,
): Array<{ x: number; y: number }> {
  if (def.isSolidTile) {
    return getOccupiedCells(def, x, y, rotation);
  }
  if (def.solidOffsets && def.solidOffsets.length > 0) {
    return def.solidOffsets.map(([ldx, ldy]) => {
      const t = transformLocalOffset(def, ldx, ldy, rotation, flippedX);
      return { x: x + t.dx, y: y + t.dy };
    });
  }
  return [];
}

/**
 * Cells that form ONI room boundaries (solid tiles, airflow/mesh tiles, doors, turbine floor).
 */
export function getRoomBoundaryCells(
  def: BlueprintBuildingDef,
  x: number,
  y: number,
  rotation: BlueprintRotation,
  flippedX?: boolean,
): Array<{ x: number; y: number }> {
  if (def.solidOffsets && def.solidOffsets.length > 0) {
    return getSolidCells(def, x, y, rotation, flippedX);
  }
  if (def.isRoomBoundary || def.isSolidTile) {
    return getOccupiedCells(def, x, y, rotation);
  }
  return [];
}

export interface TransformedPort extends BlueprintPortDef {
  wx: number;
  wy: number;
}

export function getTransformedPorts(
  def: BlueprintBuildingDef,
  x: number,
  y: number,
  rotation: BlueprintRotation,
  flippedX?: boolean,
): TransformedPort[] {
  return def.ports.map((p) => {
    const t = transformLocalOffset(def, p.dx, p.dy, rotation, flippedX);
    return {
      ...p,
      dx: t.dx,
      dy: t.dy,
      wx: x + t.dx,
      wy: y + t.dy,
    };
  });
}

function isPrimaryForegroundLayer(layer: BlueprintBuildingDef['objectLayer']): boolean {
  return layer === 'building' || layer === 'tile' || layer === 'door';
}

function layersCollide(
  a: BlueprintBuildingDef['objectLayer'],
  b: BlueprintBuildingDef['objectLayer'],
): boolean {
  if (a === 'backwall' || b === 'backwall') return a === b;
  if (isPrimaryForegroundLayer(a) && isPrimaryForegroundLayer(b)) return true;
  // Bridges, logic nodes, and pipe sensors only collide within their exact same overlay layer
  return a === b;
}

/**
 * Real ONI occupancy & build-rule validation:
 * - Hard errors: out of bounds, colliding cells on the same layer (foreground buildings/tiles/doors, or duplicate bridges/logic nodes)
 * - Soft advisories: real ONI support constraints (OnFloor needs floor below, OnCeiling needs ceiling above, etc.)
 */
export function validateBuildingPlacement(
  doc: BlueprintDocument,
  def: BlueprintBuildingDef,
  x: number,
  y: number,
  rotation: BlueprintRotation,
  flippedX: boolean | undefined,
  defMap: Record<string, BlueprintBuildingDef>,
  ignoreUid?: string,
): BlueprintPlacementValidation {
  const occupiedCells = getOccupiedCells(def, x, y, rotation);
  const { width, height } = getEffectiveDimensions(def, rotation);
  const errors: string[] = [];
  const warnings: string[] = [];
  const conflictCells: Array<{ x: number; y: number }> = [];
  const conflictKeys = new Set<string>();

  // 1. Canvas bounds
  if (x < 0 || y < 0 || x + width > doc.width || y + height > doc.height) {
    errors.push('超出蓝图画布边界');
    for (const c of occupiedCells) {
      if (c.x < 0 || c.y < 0 || c.x >= doc.width || c.y >= doc.height) {
        const k = cellKey(c.x, c.y);
        if (!conflictKeys.has(k)) {
          conflictKeys.add(k);
          conflictCells.push(c);
        }
      }
    }
  }

  // Build spatial maps for collision & support checks
  const floorSupportSet = new Set<string>();
  const solidSet = new Set<string>();
  const occupiedByLayer = new Map<string, BlueprintBuildingInstance>();

  for (const inst of doc.buildings) {
    if (ignoreUid && inst.uid === ignoreUid) continue;
    const otherDef = defMap[inst.defId];
    if (!otherDef) continue;

    for (const sc of getSolidCells(otherDef, inst.x, inst.y, inst.rotation, inst.flippedX)) {
      solidSet.add(cellKey(sc.x, sc.y));
      floorSupportSet.add(cellKey(sc.x, sc.y));
    }
    if (otherDef.providesFloorSupport) {
      for (const oc of getOccupiedCells(otherDef, inst.x, inst.y, inst.rotation)) {
        floorSupportSet.add(cellKey(oc.x, oc.y));
      }
    }

    if (layersCollide(def.objectLayer, otherDef.objectLayer)) {
      // For bridges, only anchor/endpoint cells collide with same-layer bridges (middle cell can cross perpendicular bridge)
      const otherCells =
        otherDef.isBridge && def.isBridge && otherDef.width === 3 && def.width === 3
          ? [
              ...getTransformedPorts(otherDef, inst.x, inst.y, inst.rotation, inst.flippedX).map(
                (p) => ({ x: p.wx, y: p.wy }),
              ),
            ]
          : getOccupiedCells(otherDef, inst.x, inst.y, inst.rotation);
      for (const oc of otherCells) {
        occupiedByLayer.set(cellKey(oc.x, oc.y), inst);
      }
    }
  }

  // 2. Hard cell collision check
  const checkCells =
    def.isBridge && def.width === 3
      ? occupiedCells
      : occupiedCells;

  let collidedWithName: string | null = null;
  for (const c of checkCells) {
    const k = cellKey(c.x, c.y);
    const hit = occupiedByLayer.get(k);
    if (hit) {
      if (!conflictKeys.has(k)) {
        conflictKeys.add(k);
        conflictCells.push(c);
      }
      if (!collidedWithName) {
        collidedWithName = defMap[hit.defId]?.name || hit.defId;
      }
    }
  }
  if (collidedWithName) {
    errors.push(`与「${collidedWithName}」网格占用重叠`);
  }

  // 3. Real ONI BuildRule checks (advisory warnings so users can still draft freely unless strict mode is toggled)
  if (
    def.buildRule === 'OnFloor' ||
    def.buildRule === 'OnFoundationRotatable' ||
    def.buildRule === 'WallFloor' ||
    def.buildRule === 'OnFloorOrBuildingAttachPoint'
  ) {
    const belowY = y + height;
    let supported = 0;
    for (let dx = 0; dx < width; dx++) {
      if (belowY < doc.height && floorSupportSet.has(cellKey(x + dx, belowY))) {
        supported++;
      }
    }
    if (supported < width) {
      warnings.push(
        supported === 0
          ? `真实建造规则：需放置于实心/网格/透气砖地面上方（底部 ${width} 格悬空）`
          : `底部支撑不完整（仅 ${supported}/${width} 格下方有砖块支撑）`,
      );
    }
  } else if (def.buildRule === 'OnCeiling') {
    const aboveY = y - 1;
    let supported = 0;
    for (let dx = 0; dx < width; dx++) {
      if (aboveY >= 0 && solidSet.has(cellKey(x + dx, aboveY))) {
        supported++;
      }
    }
    if (supported < width) {
      warnings.push('真实建造规则：需悬挂于上方实心砖块天花板下');
    }
  }

  // 4. Liquid overlap notice when placing a solid tile onto existing liquid
  if (def.isSolidTile) {
    const hasLiquid = occupiedCells.some((c) => Boolean(doc.liquids[cellKey(c.x, c.y)]));
    if (hasLiquid) {
      warnings.push('放置实心砖块将自动清除该格原有液体');
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    conflictCells,
    occupiedCells,
  };
}

/**
 * Returns true if a liquid cell can exist at (x, y) — blocked by solid tiles and solid building bases.
 */
export function canPlaceLiquidAt(
  doc: BlueprintDocument,
  x: number,
  y: number,
  defMap: Record<string, BlueprintBuildingDef>,
): boolean {
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return false;
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    // Airflow tiles block liquids in ONI even though they are gas-passable!
    if (def.id === 'airflow_tile' && inst.x === x && inst.y === y) return false;
    if (def.isLiquidPassable === false) {
      const cells = getOccupiedCells(def, inst.x, inst.y, inst.rotation);
      if (cells.some((c) => c.x === x && c.y === y)) return false;
    }
    const solids = getSolidCells(def, inst.x, inst.y, inst.rotation, inst.flippedX);
    if (solids.some((c) => c.x === x && c.y === y)) return false;
  }
  return true;
}

/**
 * Compute an orthogonal L-shaped grid path between (x0, y0) and (x1, y1).
 */
export function computeOrthogonalPath(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  horizontalFirst = true,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [{ x: x0, y: y0 }];
  let cx = x0;
  let cy = y0;
  const stepX = x1 >= x0 ? 1 : -1;
  const stepY = y1 >= y0 ? 1 : -1;

  if (horizontalFirst) {
    while (cx !== x1) {
      cx += stepX;
      pts.push({ x: cx, y: cy });
    }
    while (cy !== y1) {
      cy += stepY;
      pts.push({ x: cx, y: cy });
    }
  } else {
    while (cy !== y1) {
      cy += stepY;
      pts.push({ x: cx, y: cy });
    }
    while (cx !== x1) {
      cx += stepX;
      pts.push({ x: cx, y: cy });
    }
  }
  return pts;
}

const NEIGHBOR_DIRS: Array<{ dx: number; dy: number; dir: number; opp: number }> = [
  { dx: 0, dy: -1, dir: DIR_N, opp: DIR_S },
  { dx: 1, dy: 0, dir: DIR_E, opp: DIR_W },
  { dx: 0, dy: 1, dir: DIR_S, opp: DIR_N },
  { dx: -1, dy: 0, dir: DIR_W, opp: DIR_E },
];

function directionBetween(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { dir: number; opp: number } | null {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === -1) return { dir: DIR_N, opp: DIR_S };
  if (dx === 1 && dy === 0) return { dir: DIR_E, opp: DIR_W };
  if (dx === 0 && dy === 1) return { dir: DIR_S, opp: DIR_N };
  if (dx === -1 && dy === 0) return { dir: DIR_W, opp: DIR_E };
  return null;
}

/**
 * Paint a conduit path onto a conduit layer map.
 * - Always connects consecutive cells along the dragged path (matches vanilla ONI!).
 * - When `autoConnectNeighbors` is true, also connects endpoints/single clicks to adjacent existing conduits.
 * - Default is `false` so dragging next to parallel pipes never causes unwanted cross-connections.
 */
export function applyConduitPath(
  prevMap: Record<string, BlueprintConduitCell>,
  path: Array<{ x: number; y: number }>,
  variant: ConduitVariantId,
  materialId: string | undefined,
  width: number,
  height: number,
  autoConnectNeighbors = false,
): Record<string, BlueprintConduitCell> {
  if (path.length === 0) return prevMap;
  const next: Record<string, BlueprintConduitCell> = { ...prevMap };

  const validPath = path.filter((p) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height);
  if (validPath.length === 0) return prevMap;

  for (const p of validPath) {
    const k = cellKey(p.x, p.y);
    const existing = next[k];
    next[k] = {
      variant,
      materialId: materialId || existing?.materialId,
      connections: existing ? existing.connections : 0,
    };
  }

  // Connect consecutive path segments
  for (let i = 0; i < validPath.length - 1; i++) {
    const a = validPath[i];
    const b = validPath[i + 1];
    const rel = directionBetween(a.x, a.y, b.x, b.y);
    if (!rel) continue;
    const ka = cellKey(a.x, a.y);
    const kb = cellKey(b.x, b.y);
    next[ka] = { ...next[ka], connections: next[ka].connections | rel.dir };
    next[kb] = { ...next[kb], connections: next[kb].connections | rel.opp };
  }

  // Auto-connect to existing adjacent conduits on single click or path endpoints
  if (autoConnectNeighbors) {
    const connectTargets =
      validPath.length === 1 ? validPath : [validPath[0], validPath[validPath.length - 1]];
    for (const p of connectTargets) {
      const k = cellKey(p.x, p.y);
      for (const n of NEIGHBOR_DIRS) {
        const nk = cellKey(p.x + n.dx, p.y + n.dy);
        if (next[nk]) {
          next[k] = { ...next[k], connections: next[k].connections | n.dir };
          next[nk] = { ...next[nk], connections: next[nk].connections | n.opp };
        }
      }
    }
  }

  return next;
}

/**
 * Erase a single conduit cell and cleanly sever reciprocal masks on its 4 neighbors.
 */
export function eraseConduitCell(
  prevMap: Record<string, BlueprintConduitCell>,
  x: number,
  y: number,
): Record<string, BlueprintConduitCell> {
  const k = cellKey(x, y);
  if (!prevMap[k]) return prevMap;
  const next: Record<string, BlueprintConduitCell> = { ...prevMap };
  delete next[k];
  for (const n of NEIGHBOR_DIRS) {
    const nk = cellKey(x + n.dx, y + n.dy);
    if (next[nk] && (next[nk].connections & n.opp) !== 0) {
      next[nk] = {
        ...next[nk],
        connections: next[nk].connections & ~n.opp,
      };
    }
  }
  return next;
}

/**
 * Disconnect or reconnect an edge between two adjacent conduit cells.
 */
export function toggleConduitEdge(
  prevMap: Record<string, BlueprintConduitCell>,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): Record<string, BlueprintConduitCell> {
  const rel = directionBetween(ax, ay, bx, by);
  if (!rel) return prevMap;
  const ka = cellKey(ax, ay);
  const kb = cellKey(bx, by);
  if (!prevMap[ka] || !prevMap[kb]) return prevMap;
  const connected = (prevMap[ka].connections & rel.dir) !== 0;
  return {
    ...prevMap,
    [ka]: {
      ...prevMap[ka],
      connections: connected
        ? prevMap[ka].connections & ~rel.dir
        : prevMap[ka].connections | rel.dir,
    },
    [kb]: {
      ...prevMap[kb],
      connections: connected
        ? prevMap[kb].connections & ~rel.opp
        : prevMap[kb].connections | rel.opp,
    },
  };
}

/**
 * Ensure two adjacent existing conduit cells are connected (idempotent).
 */
export function connectConduitEdge(
  prevMap: Record<string, BlueprintConduitCell>,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): Record<string, BlueprintConduitCell> {
  const rel = directionBetween(ax, ay, bx, by);
  if (!rel) return prevMap;
  const ka = cellKey(ax, ay);
  const kb = cellKey(bx, by);
  if (!prevMap[ka] || !prevMap[kb]) return prevMap;
  if ((prevMap[ka].connections & rel.dir) !== 0 && (prevMap[kb].connections & rel.opp) !== 0) {
    return prevMap;
  }
  return {
    ...prevMap,
    [ka]: { ...prevMap[ka], connections: prevMap[ka].connections | rel.dir },
    [kb]: { ...prevMap[kb], connections: prevMap[kb].connections | rel.opp },
  };
}

/**
 * Strictly disconnect an edge between two adjacent conduit cells (idempotent, matches ONI DisconnectTool).
 */
export function disconnectConduitEdge(
  prevMap: Record<string, BlueprintConduitCell>,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): Record<string, BlueprintConduitCell> {
  const rel = directionBetween(ax, ay, bx, by);
  if (!rel) return prevMap;
  const ka = cellKey(ax, ay);
  const kb = cellKey(bx, by);
  const ca = prevMap[ka];
  const cb = prevMap[kb];
  if (!ca && !cb) return prevMap;
  const hasA = Boolean(ca && (ca.connections & rel.dir) !== 0);
  const hasB = Boolean(cb && (cb.connections & rel.opp) !== 0);
  if (!hasA && !hasB) return prevMap;
  const next = { ...prevMap };
  if (ca && hasA) next[ka] = { ...ca, connections: ca.connections & ~rel.dir };
  if (cb && hasB) next[kb] = { ...cb, connections: cb.connections & ~rel.opp };
  return next;
}

/**
 * Disconnect every connected edge whose two endpoint cells both fall inside [x0..x1] × [y0..y1]
 * (mirrors ONI DisconnectTool.RunOnRegion).
 */
export function disconnectConduitEdgesInRect(
  prevMap: Record<string, BlueprintConduitCell>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { next: Record<string, BlueprintConduitCell>; cutCount: number } {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  let next = prevMap;
  let cutCount = 0;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (x + 1 <= maxX) {
        const updated = disconnectConduitEdge(next, x, y, x + 1, y);
        if (updated !== next) {
          next = updated;
          cutCount++;
        }
      }
      if (y + 1 <= maxY) {
        const updated = disconnectConduitEdge(next, x, y, x, y + 1);
        if (updated !== next) {
          next = updated;
          cutCount++;
        }
      }
    }
  }
  return { next, cutCount };
}

export interface BlueprintConduitEdge {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  layers: ConduitLayerType[];
}

export const ALL_CONDUIT_LAYERS: ConduitLayerType[] = [
  'liquid',
  'gas',
  'power',
  'automation',
  'conveyor',
];

/**
 * List conduit layers that currently have an active connection across adjacent cells (ax,ay)↔(bx,by).
 */
export function findConnectedLayersAcrossEdge(
  doc: BlueprintDocument,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  restrictLayer?: ConduitLayerType,
): ConduitLayerType[] {
  const rel = directionBetween(ax, ay, bx, by);
  if (!rel) return [];
  const layers = restrictLayer ? [restrictLayer] : ALL_CONDUIT_LAYERS;
  const ka = cellKey(ax, ay);
  const kb = cellKey(bx, by);
  const hit: ConduitLayerType[] = [];
  for (const layer of layers) {
    const map = doc.conduits[layer];
    if (!map) continue;
    const ca = map[ka];
    const cb = map[kb];
    if ((ca && (ca.connections & rel.dir) !== 0) || (cb && (cb.connections & rel.opp) !== 0)) {
      hit.push(layer);
    }
  }
  return hit;
}

/**
 * Collect every connected edge strictly inside [x0..x1] × [y0..y1] for scissor preview and cutting.
 */
export function collectConnectedEdgesInRect(
  doc: BlueprintDocument,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  restrictLayer?: ConduitLayerType,
): BlueprintConduitEdge[] {
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(doc.width - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(doc.height - 1, Math.max(y0, y1));
  const edges: BlueprintConduitEdge[] = [];

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (x + 1 <= maxX) {
        const layers = findConnectedLayersAcrossEdge(doc, x, y, x + 1, y, restrictLayer);
        if (layers.length > 0) {
          edges.push({ ax: x, ay: y, bx: x + 1, by: y, layers });
        }
      }
      if (y + 1 <= maxY) {
        const layers = findConnectedLayersAcrossEdge(doc, x, y, x, y + 1, restrictLayer);
        if (layers.length > 0) {
          edges.push({ ax: x, ay: y, bx: x, by: y + 1, layers });
        }
      }
    }
  }
  return edges;
}

/**
 * Determine which adjacent cell border (N/E/S/W) is nearest to a pointer inside grid cell (gx, gy).
 * Returns null if the cursor is too close to the cell center (inside the deadzone).
 */
export function nearestEdgeInCell(
  fracX: number,
  fracY: number,
  gx: number,
  gy: number,
  maxDistFromBorder = 0.42,
): { ax: number; ay: number; bx: number; by: number } | null {
  const dN = fracY;
  const dS = 1 - fracY;
  const dW = fracX;
  const dE = 1 - fracX;
  const minD = Math.min(dN, dS, dW, dE);
  if (minD > maxDistFromBorder) return null;
  if (minD === dN) return { ax: gx, ay: gy - 1, bx: gx, by: gy };
  if (minD === dS) return { ax: gx, ay: gy, bx: gx, by: gy + 1 };
  if (minD === dW) return { ax: gx - 1, ay: gy, bx: gx, by: gy };
  return { ax: gx, ay: gy, bx: gx + 1, by: gy };
}

/**
 * Find the topmost building instance at grid cell (x, y), prioritizing active overlay layers.
 */
export function hitTestBuildingAt(
  doc: BlueprintDocument,
  x: number,
  y: number,
  defMap: Record<string, BlueprintBuildingDef>,
  preferLayers?: BlueprintBuildingDef['objectLayer'][],
): BlueprintBuildingInstance | null {
  const hits: BlueprintBuildingInstance[] = [];
  for (let i = doc.buildings.length - 1; i >= 0; i--) {
    const inst = doc.buildings[i];
    const def = defMap[inst.defId];
    if (!def) continue;
    const { width, height } = getEffectiveDimensions(def, inst.rotation);
    if (x >= inst.x && x < inst.x + width && y >= inst.y && y < inst.y + height) {
      hits.push(inst);
    }
  }
  if (hits.length === 0) return null;
  if (preferLayers && preferLayers.length > 0) {
    const preferred = hits.find((h) => {
      const d = defMap[h.defId];
      return d && preferLayers.includes(d.objectLayer);
    });
    if (preferred) return preferred;
  }
  return hits[0];
}
