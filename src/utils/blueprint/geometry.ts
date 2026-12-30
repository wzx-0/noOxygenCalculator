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
import {
  formatSeedTagZh,
  getPlantFootprint,
  getPlantOccupiedCells,
  getPlanterSpec,
  getSeedEntryByWebPlantId,
  HANGING_ONLY_PLANT_IDS,
  isSeedNativelyCompatible,
  PLANT_VERTICAL_TILES,
} from './plantRegistry';
import { isRocketClusterModule, validateRocketModulePlacement } from './rocketAnalyzer';

export { HANGING_ONLY_PLANT_IDS, PLANT_VERTICAL_TILES };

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
  if (def.solidOffsets && def.solidOffsets.length > 0) {
    return def.solidOffsets.map(([ldx, ldy]) => {
      const t = transformLocalOffset(def, ldx, ldy, rotation, flippedX);
      return { x: x + t.dx, y: y + t.dy };
    });
  }
  if (def.isSolidTile) {
    return getOccupiedCells(def, x, y, rotation);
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
/**
 * Doors and Heavi-Watt Joint Plates can be built directly over existing 1×1 structural tiles
 * (auto-replacing those wall cells, matching ONI in-game build ergonomics).
 */
export function canReplaceWallTiles(def: BlueprintBuildingDef): boolean {
  return (
    def.objectLayer === 'door' ||
    def.id === 'heavi_joint_plate_20kw' ||
    def.id === 'heavi_joint_plate_50kw'
  );
}

export function stripReplaceableWallTiles(
  doc: BlueprintDocument,
  def: BlueprintBuildingDef,
  x: number,
  y: number,
  rotation: BlueprintRotation,
  defMap: Record<string, BlueprintBuildingDef>,
): { doc: BlueprintDocument; replacedCount: number } {
  if (!canReplaceWallTiles(def)) return { doc, replacedCount: 0 };
  const targetKeys = new Set(getOccupiedCells(def, x, y, rotation).map((c) => cellKey(c.x, c.y)));
  let replacedCount = 0;
  const remaining = doc.buildings.filter((b) => {
    const other = defMap[b.defId];
    if (
      other &&
      other.objectLayer === 'tile' &&
      other.width === 1 &&
      other.height === 1 &&
      targetKeys.has(cellKey(b.x, b.y))
    ) {
      replacedCount++;
      return false;
    }
    return true;
  });
  if (replacedCount === 0) return { doc, replacedCount: 0 };
  return { doc: { ...doc, buildings: remaining }, replacedCount };
}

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

  // 2. Hard cell collision check (3×1 bridges only collide on their endpoint ports, allowing perpendicular/middle-cell crossings)
  const checkCells =
    def.isBridge && def.width === 3 && def.ports.length > 0
      ? getTransformedPorts(def, x, y, rotation, flippedX).map((p) => ({ x: p.wx, y: p.wy }))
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

  // 3. Real ONI BuildRule checks (blocked in strict mode; advisory warnings in free-draft mode)
  if (
    (def.id === 'farm_tile' || def.id === 'hydroponic_tile') &&
    rotation !== 0 &&
    rotation !== 180
  ) {
    warnings.push('农田砖在缺氧中仅支持正放 (0°) 或倒挂 (180°)');
  }

  if (
    def.buildRule === 'OnFloor' ||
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
  } else if (def.buildRule === 'OnFoundationRotatable') {
    // ONI BuildLocationRule.OnFoundationRotatable attaches to floor, ceiling, left wall, or right wall
    const belowY = y + height;
    const aboveY = y - 1;
    let floorSup = 0;
    let ceilSup = 0;
    for (let dx = 0; dx < width; dx++) {
      if (belowY < doc.height && floorSupportSet.has(cellKey(x + dx, belowY))) floorSup++;
      if (aboveY >= 0 && solidSet.has(cellKey(x + dx, aboveY))) ceilSup++;
    }
    let leftSup = 0;
    let rightSup = 0;
    for (let dy = 0; dy < height; dy++) {
      if (x - 1 >= 0 && solidSet.has(cellKey(x - 1, y + dy))) leftSup++;
      if (x + width < doc.width && solidSet.has(cellKey(x + width, y + dy))) rightSup++;
    }
    if (floorSup < width && ceilSup < width && leftSup < height && rightSup < height) {
      warnings.push('真实建造规则：需紧贴地面、天花板或左右实心墙面放置');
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
  } else if (def.buildRule === 'OnFloorOrWall') {
    const belowY = y + height;
    let floorSup = 0;
    for (let dx = 0; dx < width; dx++) {
      if (belowY < doc.height && floorSupportSet.has(cellKey(x + dx, belowY))) floorSup++;
    }
    let leftSup = 0;
    let rightSup = 0;
    for (let dy = 0; dy < height; dy++) {
      if (x - 1 >= 0 && solidSet.has(cellKey(x - 1, y + dy))) leftSup++;
      if (x + width < doc.width && solidSet.has(cellKey(x + width, y + dy))) rightSup++;
    }
    if (floorSup < width && leftSup < height && rightSup < height) {
      warnings.push('真实建造规则：需紧贴地面或左右实心墙面放置');
    }
  } else if (def.buildRule === 'OnWall') {
    let leftSup = 0;
    let rightSup = 0;
    for (let dy = 0; dy < height; dy++) {
      if (x - 1 >= 0 && solidSet.has(cellKey(x - 1, y + dy))) leftSup++;
      if (x + width < doc.width && solidSet.has(cellKey(x + width, y + dy))) rightSup++;
    }
    if (leftSup < height && rightSup < height) {
      warnings.push('真实建造规则：需紧贴左侧或右侧实心墙面放置');
    }
  } else if (def.buildRule === 'InCorner') {
    const hasTop = y - 1 >= 0 && solidSet.has(cellKey(x, y - 1));
    const hasSide =
      (x - 1 >= 0 && solidSet.has(cellKey(x - 1, y))) ||
      (x + width < doc.width && solidSet.has(cellKey(x + width, y)));
    if (!hasTop || !hasSide) {
      warnings.push('真实建造规则：需安装于天花板与侧墙交汇的角落');
    }
  }

  // 4. Vanilla Spaced Out! rocket stack rules (maxHeight, single engine, no stacking above nosecone or below engine)
  if (isRocketClusterModule(def.id)) {
    warnings.push(...validateRocketModulePlacement(doc, def, x, y, defMap, ignoreUid));
  }

  // 5. Liquid overlap notice when placing a solid tile onto existing liquid (informational only; does NOT block strict build!)
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    conflictCells,
    occupiedCells,
  };
}

/**
 * Returns true if a liquid cell can exist at (x, y) — blocked by solid tiles, airflow tiles, and solid building bases.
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
 * Returns true if a gas cell can exist at (x, y) — blocked by solid tiles & solid building bases,
 * while explicitly ALLOWING airflow_tile and mesh_tile (matches real ONI gas permeability).
 */
export function canPlaceGasAt(
  doc: BlueprintDocument,
  x: number,
  y: number,
  defMap: Record<string, BlueprintBuildingDef>,
): boolean {
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return false;
  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;
    if (def.id === 'airflow_tile' || def.id === 'mesh_tile') continue;
    const solids = getSolidCells(def, inst.x, inst.y, inst.rotation, inst.flippedX);
    if (solids.some((c) => c.x === x && c.y === y)) return false;
  }
  return true;
}

/**
 * Validate real ONI plant placement rules at grid cell (x, y):
 * - Hard errors: out of bounds, inside solid tile, overlapping existing plant, wrong hanging/upright orientation
 * - Rule warnings (blocked when strict mode is ON): missing compatible planter/tile (domestic) or natural_tile / solid tile (wild),
 *   wrong tile rotation (0° upright vs 180° hanging), wrong seed category (e.g. WaterSeed on PlanterBox, LargeSeed outside WideFarmTile),
 *   or blocked vertical clearance.
 */
export function validatePlantPlacement(
  doc: BlueprintDocument,
  plantId: string,
  x: number,
  y: number,
  hanging: boolean,
  wild: boolean,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintPlacementValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const conflictCells: Array<{ x: number; y: number }> = [];
  const conflictKeys = new Set<string>();
  const seedEntry = getSeedEntryByWebPlantId(plantId);
  const plantFp = getPlantFootprint(plantId);
  const plantH = plantFp.heightTiles;
  const occupiedCells = getPlantOccupiedCells(plantId, x, y, hanging);

  const addConflict = (cx: number, cy: number) => {
    const k = cellKey(cx, cy);
    if (!conflictKeys.has(k)) {
      conflictKeys.add(k);
      conflictCells.push({ x: cx, y: cy });
    }
  };

  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) {
    errors.push('超出蓝图画布边界');
    addConflict(x, y);
    return { ok: false, errors, warnings, conflictCells, occupiedCells };
  }

  const mustHang = HANGING_ONLY_PLANT_IDS.has(plantId);
  if (mustHang && !hanging) {
    errors.push('该作物仅支持倒挂种植（贴于倒置农田砖下方）');
    addConflict(x, y);
  } else if (!mustHang && hanging) {
    errors.push('该作物为直立植物，不可倒挂种植');
    addConflict(x, y);
  }

  // Check duplicate anchor AND full width×height overlap against existing plants
  if (doc.plants && doc.plants.length > 0) {
    const isBranchingTree = (id: string) =>
      id === 'plant_arbor_tree' || id === 'plant_bonbon_tree';
    let anchorDup = false;
    let firstOverlapMsg: string | null = null;
    for (const p of doc.plants) {
      if (p.x === x && p.y === y) {
        anchorDup = true;
        addConflict(x, y);
        continue;
      }
      // Standard ONI Arbor/Bonbon tree farms space trunks 2 tiles apart (e.g. x=9 & x=11)
      // to share one outer branch column; only flag trees placed immediately adjacent (|dx| < 2).
      const bothTrees = isBranchingTree(plantId) && isBranchingTree(p.plantId);
      if (bothTrees && Math.abs(p.x - x) >= 2) continue;
      const existingCells = getPlantOccupiedCells(p.plantId, p.x, p.y, p.hanging);
      const existingKeys = new Set(existingCells.map((c) => cellKey(c.x, c.y)));
      for (const oc of occupiedCells) {
        if (existingKeys.has(cellKey(oc.x, oc.y))) {
          addConflict(oc.x, oc.y);
          if (!firstOverlapMsg) {
            const otherName = getSeedEntryByWebPlantId(p.plantId)?.nameZh ?? p.plantId;
            firstOverlapMsg = bothTrees
              ? `与已有植物「${otherName}」间距过近（树干至少间隔 1 格空位）`
              : `与已有植物「${otherName}」的生长范围重叠`;
          }
        }
      }
    }
    if (anchorDup) {
      errors.push('该格已种植其他植物');
    } else if (firstOverlapMsg) {
      warnings.push(firstOverlapMsg);
    }
  }

  // Build spatial lookup for solid cells, 1×1 tiles, & multi-tile planter anchor cells
  const solidSet = new Set<string>();
  const tileByCell = new Map<string, BlueprintBuildingInstance>();
  let matchedPlanterInst: BlueprintBuildingInstance | null = null;
  for (const inst of doc.buildings) {
    const d = defMap[inst.defId];
    if (!d) continue;
    for (const sc of getSolidCells(d, inst.x, inst.y, inst.rotation, inst.flippedX)) {
      solidSet.add(cellKey(sc.x, sc.y));
    }
    if (d.width === 1 && d.height === 1) {
      tileByCell.set(cellKey(inst.x, inst.y), inst);
    }
    const pSpec = getPlanterSpec(inst.defId);
    if (pSpec && !matchedPlanterInst) {
      const anchor = pSpec.getPlantAnchor(inst.x, inst.y, inst.rotation);
      if (anchor.x === x && anchor.y === y) {
        matchedPlanterInst = inst;
      } else if (inst.defId === 'large_backwall_farm') {
        const occupied = getOccupiedCells(d, inst.x, inst.y, inst.rotation);
        if (occupied.some((oc) => oc.x === x && oc.y === y)) {
          matchedPlanterInst = inst;
        }
      } else if (inst.defId === 'wide_farm_tile' && y === inst.y - 1 && x >= inst.x && x < inst.x + d.width) {
        matchedPlanterInst = inst;
      }
    }
  }

  // Anchor cell cannot be inside solid tile
  if (solidSet.has(cellKey(x, y))) {
    errors.push('不可种植在实心砖块内部');
    addConflict(x, y);
  } else {
    // Check full width × height clearance for multi-tile plants (e.g. Wheezewort 1×2, Arbor Tree 3×3, DewPalm 3×4, Starnacle 2×2)
    let firstBlockedMsg: string | null = null;
    for (const oc of occupiedCells) {
      if (oc.x === x && oc.y === y) continue;
      if (oc.x < 0 || oc.y < 0 || oc.x >= doc.width || oc.y >= doc.height || solidSet.has(cellKey(oc.x, oc.y))) {
        addConflict(oc.x, oc.y);
        if (!firstBlockedMsg) {
          firstBlockedMsg =
            plantFp.widthTiles > 1
              ? `植物生长空间不足（需要 ${plantFp.widthTiles}×${plantH} 格净空）`
              : hanging
                ? `倒挂空间不足（下方需要 ${plantH} 格净空）`
                : `植物生长高度不足（上方需要 ${plantH} 格净空）`;
        }
      }
    }
    if (firstBlockedMsg) {
      warnings.push(firstBlockedMsg);
    }
  }

  // Check support tile (above if hanging, below if upright)
  const supportY = hanging ? y - 1 : y + 1;
  const supportKey = cellKey(x, supportY);
  const supportInst =
    supportY >= 0 && supportY < doc.height ? tileByCell.get(supportKey) : undefined;
  const hasSolidSupport = supportY >= 0 && supportY < doc.height && solidSet.has(supportKey);

  if (wild) {
    if (!hasSolidSupport) {
      warnings.push(
        hanging
          ? '野生倒挂植物不可悬空（上方需有自然土块或实心顶砖）'
          : '野生植物不可悬空（下方需有自然土块）',
      );
      addConflict(x, y);
    } else if (supportInst && supportInst.defId !== 'natural_tile') {
      if (
        supportInst.defId === 'farm_tile' ||
        supportInst.defId === 'hydroponic_tile' ||
        supportInst.defId === 'planter_box'
      ) {
        warnings.push('野生种植应附着在「自然土块」而非人工农田砖上');
      }
    }
  } else {
    // Prefer exact anchor-matched planter (covers all 9 planters including 3×1 wide_farm_tile, 2×2 large_backwall_farm, hanging/wall pots)
    const activePlanter =
      matchedPlanterInst ??
      (supportInst && getPlanterSpec(supportInst.defId) ? supportInst : null);

    if (!activePlanter) {
      const hintTags = seedEntry?.seedTags.map(formatSeedTagZh).join('/') || '作物';
      warnings.push(
        hanging
          ? '倒挂植物需贴在旋转 180° 的土培砖/水培砖下方（或切换野生模式）'
          : `驯化${hintTags}需放置在兼容的种植建筑上（土培砖/水培砖/种植箱/宽幅液培砖/大型背景花箱/花盆，或切换野生模式）`,
      );
      addConflict(x, y);
    } else if (seedEntry) {
      const compat = isSeedNativelyCompatible(activePlanter.defId, activePlanter.rotation, seedEntry);
      if (!compat.ok) {
        warnings.push(compat.reason || '该种植建筑与当前作物不兼容');
        addConflict(x, y);
      } else if (compat.isTrick && compat.reason) {
        // Flower-pot trick is allowed (no conflict highlight) with gentle informational hint
        warnings.push(compat.reason);
      }
    } else {
      const pSpec = getPlanterSpec(activePlanter.defId);
      if (pSpec?.supportsFlipV) {
        const expectedRot = hanging ? 180 : 0;
        if (activePlanter.rotation !== expectedRot) {
          warnings.push(
            hanging
              ? '上方农田砖未倒置（选中农田砖按 R 旋转 180° 后可倒挂种植）'
              : '下方农田砖处于倒置状态（按 R 旋转回 0° 后可直立种植）',
          );
          addConflict(x, y);
        }
      }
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
 * Validate real ONI critter placement rules at grid cell (x, y):
 * - Hard errors: out of bounds, inside solid tile/base
 * - Rule warnings (blocked when strict mode is ON): aquatic critter placed outside liquid
 */
export function validateCritterPlacement(
  doc: BlueprintDocument,
  _critterId: string,
  x: number,
  y: number,
  defMap: Record<string, BlueprintBuildingDef>,
  isAquatic = false,
): BlueprintPlacementValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const conflictCells: Array<{ x: number; y: number }> = [];
  const occupiedCells = [{ x, y }];

  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) {
    errors.push('超出蓝图画布边界');
    conflictCells.push({ x, y });
    return { ok: false, errors, warnings, conflictCells, occupiedCells };
  }

  for (const inst of doc.buildings) {
    const d = defMap[inst.defId];
    if (!d) continue;
    const solids = getSolidCells(d, inst.x, inst.y, inst.rotation, inst.flippedX);
    if (solids.some((c) => c.x === x && c.y === y)) {
      errors.push('小动物不可放置在实心砖块内部');
      conflictCells.push({ x, y });
      break;
    }
  }

  if (errors.length === 0 && isAquatic && !doc.liquids[cellKey(x, y)]) {
    warnings.push('水生小动物需放置在液体池格内');
    conflictCells.push({ x, y });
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

export const BLUEPRINT_MIN_WIDTH = 12;
export const BLUEPRINT_MAX_WIDTH = 240;
export const BLUEPRINT_MIN_HEIGHT = 6;
export const BLUEPRINT_MAX_HEIGHT = 180;

export function isBlueprintBridgeLayer(layer: BlueprintBuildingDef['objectLayer']): boolean {
  return layer.startsWith('bridge_');
}

export function isBlueprintSurfaceSensorLayer(layer: BlueprintBuildingDef['objectLayer']): boolean {
  return layer === 'logic_node' || layer.startsWith('pipe_sensor_');
}

export function isBlueprintOverlaySpecificLayer(layer: BlueprintBuildingDef['objectLayer']): boolean {
  return isBlueprintBridgeLayer(layer) || isBlueprintSurfaceSensorLayer(layer);
}

export const OVERVIEW_HIT_LAYER_ORDER: BlueprintBuildingDef['objectLayer'][] = [
  'logic_node',
  'pipe_sensor_liquid',
  'pipe_sensor_gas',
  'pipe_sensor_conveyor',
  'building',
  'door',
  'tile',
];

export const CONDUIT_OVERLAY_BUILDING_LAYERS: Record<
  ConduitLayerType,
  BlueprintBuildingDef['objectLayer'][]
> = {
  liquid: ['bridge_liquid', 'pipe_sensor_liquid'],
  gas: ['bridge_gas', 'pipe_sensor_gas'],
  power: ['bridge_power'],
  automation: [
    'logic_node',
    'bridge_automation',
    'pipe_sensor_liquid',
    'pipe_sensor_gas',
    'pipe_sensor_conveyor',
  ],
  conveyor: ['bridge_conveyor', 'pipe_sensor_conveyor'],
};

const CONDUIT_LAYER_DISPLAY_NAME: Record<ConduitLayerType, string> = {
  liquid: '液体管道',
  gas: '气体管道',
  power: '电力导线',
  automation: '自动化信号线',
  conveyor: '运输轨道',
};

/**
 * Find the topmost building instance at grid cell (x, y), prioritizing active overlay layers
 * in the exact order listed in `preferLayers`. When `strictLayers` is true, returns null if
 * no building at (x, y) belongs to `preferLayers` (used by dedicated conduit overlays so
 * hidden tiles/machines never intercept clicks on pipes/wires/rails).
 */
export function hitTestBuildingAt(
  doc: BlueprintDocument,
  x: number,
  y: number,
  defMap: Record<string, BlueprintBuildingDef>,
  preferLayers?: BlueprintBuildingDef['objectLayer'][],
  strictLayers = false,
): BlueprintBuildingInstance | null {
  const hits: BlueprintBuildingInstance[] = [];
  for (let i = doc.buildings.length - 1; i >= 0; i--) {
    const inst = doc.buildings[i];
    const def = defMap[inst.defId] || resolveModPlaceholderDef(inst);
    if (!def) continue;
    const { width, height } = getEffectiveDimensions(def, inst.rotation);
    if (x >= inst.x && x < inst.x + width && y >= inst.y && y < inst.y + height) {
      hits.push(inst);
    }
  }
  if (hits.length === 0) return null;
  if (preferLayers && preferLayers.length > 0) {
    let bestHit: BlueprintBuildingInstance | null = null;
    let bestRank = Number.POSITIVE_INFINITY;
    for (const h of hits) {
      const d = defMap[h.defId] || resolveModPlaceholderDef(h);
      if (!d) continue;
      const rank = preferLayers.indexOf(d.objectLayer);
      if (rank !== -1 && rank < bestRank) {
        bestRank = rank;
        bestHit = h;
      }
    }
    if (bestHit) return bestHit;
    if (strictLayers) return null;
  }
  return hits[0];
}

export interface BlueprintResizeMargins {
  addTop?: number;
  addBottom?: number;
  addLeft?: number;
  addRight?: number;
}

export interface BlueprintResizeResult {
  next: BlueprintDocument;
  offsetX: number;
  offsetY: number;
  clippedCount: number;
  changed: boolean;
}

/**
 * Resize a blueprint canvas by directional edge deltas (+top/+bottom/+left/+right),
 * shifting every entity layer cleanly and severing conduit connections along clipped edges.
 */
export function resizeBlueprintByMargins(
  doc: BlueprintDocument,
  margins: BlueprintResizeMargins,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintResizeResult {
  const rawTop = Math.round(margins.addTop ?? 0);
  const rawBottom = Math.round(margins.addBottom ?? 0);
  const rawLeft = Math.round(margins.addLeft ?? 0);
  const rawRight = Math.round(margins.addRight ?? 0);

  const clampedWidth = Math.max(
    BLUEPRINT_MIN_WIDTH,
    Math.min(BLUEPRINT_MAX_WIDTH, doc.width + rawLeft + rawRight),
  );
  const clampedHeight = Math.max(
    BLUEPRINT_MIN_HEIGHT,
    Math.min(BLUEPRINT_MAX_HEIGHT, doc.height + rawTop + rawBottom),
  );

  // If width/height hit clamp limits, adjust right/bottom first so left/top expansion stays predictable
  const effectiveLeft = Math.max(
    -doc.width + BLUEPRINT_MIN_WIDTH,
    Math.min(clampedWidth - BLUEPRINT_MIN_WIDTH, rawLeft),
  );
  const effectiveTop = Math.max(
    -doc.height + BLUEPRINT_MIN_HEIGHT,
    Math.min(clampedHeight - BLUEPRINT_MIN_HEIGHT, rawTop),
  );

  const dx = effectiveLeft;
  const dy = effectiveTop;
  const changed = clampedWidth !== doc.width || clampedHeight !== doc.height || dx !== 0 || dy !== 0;
  if (!changed) {
    return { next: doc, offsetX: 0, offsetY: 0, clippedCount: 0, changed: false };
  }

  let clippedCount = 0;
  const inBounds = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < clampedWidth && y < clampedHeight;

  // 1. Buildings
  const nextBuildings: BlueprintBuildingInstance[] = [];
  for (const b of doc.buildings) {
    const nx = b.x + dx;
    const ny = b.y + dy;
    const def = defMap[b.defId];
    const dims = def ? getEffectiveDimensions(def, b.rotation) : { width: 1, height: 1 };
    if (nx < 0 || ny < 0 || nx + dims.width > clampedWidth || ny + dims.height > clampedHeight) {
      clippedCount++;
      continue;
    }
    nextBuildings.push({ ...b, x: nx, y: ny });
  }

  // 2. Backwalls
  const nextBackwalls: BlueprintDocument['backwalls'] = {};
  for (const [k, v] of Object.entries(doc.backwalls)) {
    const p = parseCellKey(k);
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!inBounds(nx, ny)) {
      clippedCount++;
      continue;
    }
    nextBackwalls[cellKey(nx, ny)] = v;
  }

  // 3. Liquids
  const nextLiquids: BlueprintDocument['liquids'] = {};
  for (const [k, v] of Object.entries(doc.liquids)) {
    const p = parseCellKey(k);
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!inBounds(nx, ny)) {
      clippedCount++;
      continue;
    }
    nextLiquids[cellKey(nx, ny)] = v;
  }

  // 4. Gases
  let nextGases: BlueprintDocument['gases'];
  if (doc.gases) {
    const gasMap: NonNullable<BlueprintDocument['gases']> = {};
    for (const [k, v] of Object.entries(doc.gases)) {
      const p = parseCellKey(k);
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!inBounds(nx, ny)) {
        clippedCount++;
        continue;
      }
      gasMap[cellKey(nx, ny)] = v;
    }
    nextGases = Object.keys(gasMap).length > 0 ? gasMap : undefined;
  }

  // 5. Conduits (shift & cleanly sever any edge pointing outside the resized bounds)
  const nextConduits: BlueprintDocument['conduits'] = {
    liquid: {},
    gas: {},
    power: {},
    automation: {},
    conveyor: {},
  };
  for (const layer of ALL_CONDUIT_LAYERS) {
    const prevLayer = doc.conduits[layer];
    const shifted: Record<string, BlueprintConduitCell> = {};
    for (const [k, cell] of Object.entries(prevLayer)) {
      const p = parseCellKey(k);
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!inBounds(nx, ny)) {
        clippedCount++;
        continue;
      }
      let mask = cell.connections & 15;
      if (ny === 0) mask &= ~DIR_N;
      if (nx === clampedWidth - 1) mask &= ~DIR_E;
      if (ny === clampedHeight - 1) mask &= ~DIR_S;
      if (nx === 0) mask &= ~DIR_W;
      shifted[cellKey(nx, ny)] = { ...cell, connections: mask };
    }
    nextConduits[layer] = shifted;
  }

  // 6. Plants
  let nextPlants: BlueprintDocument['plants'];
  if (doc.plants && doc.plants.length > 0) {
    const kept = [];
    for (const pl of doc.plants) {
      const nx = pl.x + dx;
      const ny = pl.y + dy;
      if (!inBounds(nx, ny)) {
        clippedCount++;
        continue;
      }
      kept.push({ ...pl, x: nx, y: ny });
    }
    nextPlants = kept.length > 0 ? kept : undefined;
  }

  // 7. Critters
  let nextCritters: BlueprintDocument['critters'];
  if (doc.critters && doc.critters.length > 0) {
    const kept = [];
    for (const cr of doc.critters) {
      const nx = cr.x + dx;
      const ny = cr.y + dy;
      if (!inBounds(nx, ny)) {
        clippedCount++;
        continue;
      }
      kept.push({ ...cr, x: nx, y: ny });
    }
    nextCritters = kept.length > 0 ? kept : undefined;
  }

  // 7b. Notes
  let nextNotes: BlueprintDocument['notes'];
  if (doc.notes && doc.notes.length > 0) {
    const kept = [];
    for (const nt of doc.notes) {
      const nx = nt.x + dx;
      const ny = nt.y + dy;
      if (!inBounds(nx, ny)) {
        clippedCount++;
        continue;
      }
      kept.push({ ...nt, x: nx, y: ny });
    }
    nextNotes = kept.length > 0 ? kept : undefined;
  }

  // 8. Room critter preferences (keyed by room anchor "x,y")
  let nextRoomPrefs: Record<string, string> | undefined;
  if (doc.roomCritterPrefs) {
    nextRoomPrefs = {};
    for (const [k, critterId] of Object.entries(doc.roomCritterPrefs)) {
      const p = parseCellKey(k);
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (inBounds(nx, ny)) {
          nextRoomPrefs[cellKey(nx, ny)] = critterId;
        }
      }
    }
  }

  return {
    next: {
      ...doc,
      width: clampedWidth,
      height: clampedHeight,
      buildings: nextBuildings,
      backwalls: nextBackwalls,
      liquids: nextLiquids,
      gases: nextGases,
      conduits: nextConduits,
      plants: nextPlants,
      critters: nextCritters,
      notes: nextNotes,
      roomCritterPrefs: nextRoomPrefs,
    },
    offsetX: dx,
    offsetY: dy,
    clippedCount,
    changed: true,
  };
}

export function resizeBlueprintToSize(
  doc: BlueprintDocument,
  targetWidth: number,
  targetHeight: number,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintResizeResult {
  const safeW = Math.max(BLUEPRINT_MIN_WIDTH, Math.min(BLUEPRINT_MAX_WIDTH, Math.round(targetWidth)));
  const safeH = Math.max(BLUEPRINT_MIN_HEIGHT, Math.min(BLUEPRINT_MAX_HEIGHT, Math.round(targetHeight)));
  return resizeBlueprintByMargins(
    doc,
    {
      addRight: safeW - doc.width,
      addBottom: safeH - doc.height,
    },
    defMap,
  );
}

export interface BlueprintAutoExpandResult {
  doc: BlueprintDocument;
  offsetX: number;
  offsetY: number;
  expanded: boolean;
  overflowed: boolean;
  margins: BlueprintResizeMargins;
}

/**
 * Seamlessly expand a blueprint canvas in whichever direction(s) are needed to cover [minX..maxX] × [minY..maxY].
 * When expanding left/top, all existing entities shift cleanly by (offsetX, offsetY) with zero data loss.
 */
export function expandDocToCoverBounds(
  doc: BlueprintDocument,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintAutoExpandResult {
  const addLeft = minX < 0 ? -minX : 0;
  const addTop = minY < 0 ? -minY : 0;
  const addRight = maxX >= doc.width ? maxX - doc.width + 1 : 0;
  const addBottom = maxY >= doc.height ? maxY - doc.height + 1 : 0;
  const margins: BlueprintResizeMargins = { addTop, addBottom, addLeft, addRight };

  if (addLeft === 0 && addTop === 0 && addRight === 0 && addBottom === 0) {
    return { doc, offsetX: 0, offsetY: 0, expanded: false, overflowed: false, margins };
  }

  const nextW = doc.width + addLeft + addRight;
  const nextH = doc.height + addTop + addBottom;
  if (nextW > BLUEPRINT_MAX_WIDTH || nextH > BLUEPRINT_MAX_HEIGHT) {
    return { doc, offsetX: 0, offsetY: 0, expanded: false, overflowed: true, margins };
  }

  const res = resizeBlueprintByMargins(doc, margins, defMap);
  return {
    doc: res.next,
    offsetX: res.offsetX,
    offsetY: res.offsetY,
    expanded: res.changed,
    overflowed: false,
    margins,
  };
}

/** Compute tight occupied cell bounds across all entity layers (returns null if canvas is empty). */
export function getBlueprintContentBounds(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const b of doc.buildings) {
    const def = defMap[b.defId];
    const dims = def ? getEffectiveDimensions(def, b.rotation) : { width: 1, height: 1 };
    include(b.x, b.y);
    include(b.x + dims.width - 1, b.y + dims.height - 1);
  }
  for (const k of Object.keys(doc.backwalls || {})) {
    const p = parseCellKey(k);
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) include(p.x, p.y);
  }
  for (const k of Object.keys(doc.liquids || {})) {
    const p = parseCellKey(k);
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) include(p.x, p.y);
  }
  for (const k of Object.keys(doc.gases || {})) {
    const p = parseCellKey(k);
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) include(p.x, p.y);
  }
  for (const layer of ALL_CONDUIT_LAYERS) {
    for (const k of Object.keys(doc.conduits[layer] || {})) {
      const p = parseCellKey(k);
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) include(p.x, p.y);
    }
  }
  for (const pl of doc.plants || []) include(pl.x, pl.y);
  for (const cr of doc.critters || []) include(cr.x, cr.y);
  for (const nt of doc.notes || []) include(nt.x, nt.y);

  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

/**
 * Trim excess empty margin around existing blueprint content, keeping `padding` empty tiles
 * on each side while never shrinking below minimum dimensions or clipping any entity.
 */
export function trimBlueprintToContent(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  padding = 1,
): BlueprintResizeResult {
  const bounds = getBlueprintContentBounds(doc, defMap);
  if (!bounds) {
    return { next: doc, offsetX: 0, offsetY: 0, clippedCount: 0, changed: false };
  }

  const safePad = Math.max(0, Math.round(padding));
  let trimLeft = Math.max(0, bounds.minX - safePad);
  let trimRight = Math.max(0, doc.width - 1 - bounds.maxX - safePad);
  let trimTop = Math.max(0, bounds.minY - safePad);
  let trimBottom = Math.max(0, doc.height - 1 - bounds.maxY - safePad);

  // Respect BLUEPRINT_MIN_WIDTH / BLUEPRINT_MIN_HEIGHT without clipping content
  const excessW = doc.width - trimLeft - trimRight - BLUEPRINT_MIN_WIDTH;
  if (excessW < 0) {
    const giveBack = -excessW;
    const backRight = Math.min(trimRight, Math.ceil(giveBack / 2));
    trimRight -= backRight;
    trimLeft = Math.max(0, trimLeft - (giveBack - backRight));
  }
  const excessH = doc.height - trimTop - trimBottom - BLUEPRINT_MIN_HEIGHT;
  if (excessH < 0) {
    const giveBack = -excessH;
    const backBottom = Math.min(trimBottom, Math.ceil(giveBack / 2));
    trimBottom -= backBottom;
    trimTop = Math.max(0, trimTop - (giveBack - backBottom));
  }

  return resizeBlueprintByMargins(
    doc,
    {
      addLeft: -trimLeft,
      addRight: -trimRight,
      addTop: -trimTop,
      addBottom: -trimBottom,
    },
    defMap,
  );
}

export interface BlueprintDeleteTarget {
  kind: 'building' | 'conduit' | 'liquid' | 'gas' | 'backwall' | 'plant' | 'critter' | 'note';
  label: string;
  cells: Array<{ x: number; y: number }>;
  x: number;
  y: number;
  width: number;
  height: number;
  uid?: string;
  layer?: ConduitLayerType;
  key?: string;
}

function isConduitOverlayMode(overlay: string): overlay is ConduitLayerType {
  return (
    overlay === 'liquid' ||
    overlay === 'gas' ||
    overlay === 'power' ||
    overlay === 'automation' ||
    overlay === 'conveyor'
  );
}

/**
 * Collect all conduit cell keys connected to `startKey` via 4-bit NESW connection masks.
 */
export function collectConnectedConduitKeys(
  layerMap: Record<string, BlueprintConduitCell> | undefined,
  startKey: string,
): string[] {
  if (!layerMap || !layerMap[startKey]) return [];
  const visited = new Set<string>([startKey]);
  const queue: string[] = [startKey];
  const dirs: Array<{ bit: number; dx: number; dy: number; opp: number }> = [
    { bit: DIR_N, dx: 0, dy: -1, opp: DIR_S },
    { bit: DIR_E, dx: 1, dy: 0, opp: DIR_W },
    { bit: DIR_S, dx: 0, dy: 1, opp: DIR_N },
    { bit: DIR_W, dx: -1, dy: 0, opp: DIR_E },
  ];
  while (queue.length > 0) {
    const curKey = queue.shift()!;
    const cur = layerMap[curKey];
    if (!cur) continue;
    const { x, y } = parseCellKey(curKey);
    for (const d of dirs) {
      if ((cur.connections & d.bit) === 0) continue;
      const nk = cellKey(x + d.dx, y + d.dy);
      if (visited.has(nk)) continue;
      const nb = layerMap[nk];
      if (!nb || (nb.connections & d.opp) === 0) continue;
      visited.add(nk);
      queue.push(nk);
    }
  }
  return Array.from(visited);
}

/**
 * Resolve the exact single entity that should be highlighted & deleted at (gx, gy)
 * in the active overlay, strictly matching the visual layer stacking order.
 */
export function resolveDeleteTargetAtCell(
  doc: BlueprintDocument,
  gx: number,
  gy: number,
  overlay: string,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintDeleteTarget | null {
  if (gx < 0 || gy < 0 || gx >= doc.width || gy >= doc.height) return null;
  const k = cellKey(gx, gy);

  // 1. Dedicated conduit overlays: strictly restrict to active conduit layer + its bridges/sensors (+ liquids on liquid overlay)
  if (isConduitOverlayMode(overlay)) {
    if (doc.conduits[overlay][k]) {
      return {
        kind: 'conduit',
        layer: overlay,
        key: k,
        label: CONDUIT_LAYER_DISPLAY_NAME[overlay],
        cells: [{ x: gx, y: gy }],
        x: gx,
        y: gy,
        width: 1,
        height: 1,
      };
    }
    const allowedLayers = CONDUIT_OVERLAY_BUILDING_LAYERS[overlay];
    const hit = hitTestBuildingAt(doc, gx, gy, defMap, allowedLayers);
    if (hit) {
      const def = defMap[hit.defId];
      if (def && allowedLayers.includes(def.objectLayer)) {
        const dims = getEffectiveDimensions(def, hit.rotation);
        return {
          kind: 'building',
          uid: hit.uid,
          label: def.name,
          cells: getOccupiedCells(def, hit.x, hit.y, hit.rotation),
          x: hit.x,
          y: hit.y,
          width: dims.width,
          height: dims.height,
        };
      }
    }
    if (overlay === 'liquid' && doc.liquids[k]) {
      return {
        kind: 'liquid',
        key: k,
        label: '液体格',
        cells: [{ x: gx, y: gy }],
        x: gx,
        y: gy,
        width: 1,
        height: 1,
      };
    }
    return null;
  }

  // 2. Gas/Liquid distribution overlay: strictly erase liquid/gas without touching buildings
  if (overlay === 'gas_env') {
    if (doc.liquids[k]) {
      return {
        kind: 'liquid',
        key: k,
        label: '液体格',
        cells: [{ x: gx, y: gy }],
        x: gx,
        y: gy,
        width: 1,
        height: 1,
      };
    }
    if (doc.gases?.[k]) {
      return {
        kind: 'gas',
        key: k,
        label: '气体格',
        cells: [{ x: gx, y: gy }],
        x: gx,
        y: gy,
        width: 1,
        height: 1,
      };
    }
    return null;
  }

  // 3. Overview ('all') & Room ('room') overlays:
  //    Match exact visual order: Notes -> Surface Sensors -> Critters -> Plants -> Buildings/Doors/Tiles -> Liquid -> Gas -> Backwall -> Lower-layer Bridges -> Lower-layer Conduits
  if (doc.notes && doc.notes.length > 0) {
    for (let i = doc.notes.length - 1; i >= 0; i--) {
      const nt = doc.notes[i];
      if (nt.x === gx && nt.y === gy) {
        return {
          kind: 'note',
          uid: nt.uid,
          label: `备注：${nt.text.slice(0, 14)}`,
          cells: [{ x: gx, y: gy }],
          x: gx,
          y: gy,
          width: 1,
          height: 1,
        };
      }
    }
  }

  const sensorHit = hitTestBuildingAt(doc, gx, gy, defMap, [
    'logic_node',
    'pipe_sensor_liquid',
    'pipe_sensor_gas',
    'pipe_sensor_conveyor',
  ]);
  if (sensorHit) {
    const def = defMap[sensorHit.defId];
    if (def && isBlueprintSurfaceSensorLayer(def.objectLayer)) {
      const dims = getEffectiveDimensions(def, sensorHit.rotation);
      return {
        kind: 'building',
        uid: sensorHit.uid,
        label: def.name,
        cells: getOccupiedCells(def, sensorHit.x, sensorHit.y, sensorHit.rotation),
        x: sensorHit.x,
        y: sensorHit.y,
        width: dims.width,
        height: dims.height,
      };
    }
  }

  if (doc.critters && doc.critters.length > 0) {
    for (let i = doc.critters.length - 1; i >= 0; i--) {
      const cr = doc.critters[i];
      if (cr.x === gx && cr.y === gy) {
        return {
          kind: 'critter',
          uid: cr.uid,
          label: '小动物',
          cells: [{ x: gx, y: gy }],
          x: gx,
          y: gy,
          width: 1,
          height: 1,
        };
      }
    }
  }

  if (doc.plants && doc.plants.length > 0) {
    for (let i = doc.plants.length - 1; i >= 0; i--) {
      const pl = doc.plants[i];
      if (pl.x === gx && pl.y === gy) {
        return {
          kind: 'plant',
          uid: pl.uid,
          label: '植物',
          cells: [{ x: gx, y: gy }],
          x: gx,
          y: gy,
          width: 1,
          height: 1,
        };
      }
    }
  }

  const fgHit = hitTestBuildingAt(doc, gx, gy, defMap, ['building', 'door', 'tile']);
  if (fgHit) {
    const def = defMap[fgHit.defId];
    if (def && (def.objectLayer === 'building' || def.objectLayer === 'door' || def.objectLayer === 'tile')) {
      const dims = getEffectiveDimensions(def, fgHit.rotation);
      return {
        kind: 'building',
        uid: fgHit.uid,
        label: def.name,
        cells: getOccupiedCells(def, fgHit.x, fgHit.y, fgHit.rotation),
        x: fgHit.x,
        y: fgHit.y,
        width: dims.width,
        height: dims.height,
      };
    }
  }

  if (doc.liquids[k]) {
    return {
      kind: 'liquid',
      key: k,
      label: '液体格',
      cells: [{ x: gx, y: gy }],
      x: gx,
      y: gy,
      width: 1,
      height: 1,
    };
  }

  if (doc.gases?.[k]) {
    return {
      kind: 'gas',
      key: k,
      label: '气体格',
      cells: [{ x: gx, y: gy }],
      x: gx,
      y: gy,
      width: 1,
      height: 1,
    };
  }

  if (doc.backwalls[k]) {
    const bw = doc.backwalls[k];
    return {
      kind: 'backwall',
      key: k,
      label: defMap[bw.defId]?.name || '背景墙',
      cells: [{ x: gx, y: gy }],
      x: gx,
      y: gy,
      width: 1,
      height: 1,
    };
  }

  const bridgeHit = hitTestBuildingAt(doc, gx, gy, defMap, [
    'bridge_liquid',
    'bridge_gas',
    'bridge_power',
    'bridge_automation',
    'bridge_conveyor',
  ]);
  if (bridgeHit) {
    const def = defMap[bridgeHit.defId];
    if (def && isBlueprintBridgeLayer(def.objectLayer)) {
      const dims = getEffectiveDimensions(def, bridgeHit.rotation);
      return {
        kind: 'building',
        uid: bridgeHit.uid,
        label: def.name,
        cells: getOccupiedCells(def, bridgeHit.x, bridgeHit.y, bridgeHit.rotation),
        x: bridgeHit.x,
        y: bridgeHit.y,
        width: dims.width,
        height: dims.height,
      };
    }
  }

  for (const layer of ['power', 'liquid', 'gas', 'automation', 'conveyor'] as ConduitLayerType[]) {
    if (doc.conduits[layer][k]) {
      return {
        kind: 'conduit',
        layer,
        key: k,
        label: CONDUIT_LAYER_DISPLAY_NAME[layer],
        cells: [{ x: gx, y: gy }],
        x: gx,
        y: gy,
        width: 1,
        height: 1,
      };
    }
  }

  return null;
}

/**
 * Apply a previously resolved BlueprintDeleteTarget cleanly to a document.
 */
export function applyDeleteTarget(
  doc: BlueprintDocument,
  target: BlueprintDeleteTarget,
): { next: BlueprintDocument; changed: boolean } {
  if (target.kind === 'building' && target.uid) {
    const nextBuildings = doc.buildings.filter((b) => b.uid !== target.uid);
    if (nextBuildings.length === doc.buildings.length) return { next: doc, changed: false };
    return { next: { ...doc, buildings: nextBuildings }, changed: true };
  }
  if (target.kind === 'conduit' && target.layer && target.key) {
    if (!doc.conduits[target.layer][target.key]) return { next: doc, changed: false };
    const { x, y } = parseCellKey(target.key);
    return {
      next: {
        ...doc,
        conduits: {
          ...doc.conduits,
          [target.layer]: eraseConduitCell(doc.conduits[target.layer], x, y),
        },
      },
      changed: true,
    };
  }
  if (target.kind === 'liquid' && target.key) {
    if (!doc.liquids[target.key]) return { next: doc, changed: false };
    const nextLiq = { ...doc.liquids };
    delete nextLiq[target.key];
    return { next: { ...doc, liquids: nextLiq }, changed: true };
  }
  if (target.kind === 'gas' && target.key) {
    if (!doc.gases?.[target.key]) return { next: doc, changed: false };
    const nextGas = { ...doc.gases };
    delete nextGas[target.key];
    return { next: { ...doc, gases: nextGas }, changed: true };
  }
  if (target.kind === 'backwall' && target.key) {
    if (!doc.backwalls[target.key]) return { next: doc, changed: false };
    const nextBw = { ...doc.backwalls };
    delete nextBw[target.key];
    return { next: { ...doc, backwalls: nextBw }, changed: true };
  }
  if (target.kind === 'critter' && target.uid && doc.critters) {
    const nextCritters = doc.critters.filter((c) => c.uid !== target.uid);
    if (nextCritters.length === doc.critters.length) return { next: doc, changed: false };
    return { next: { ...doc, critters: nextCritters }, changed: true };
  }
  if (target.kind === 'plant' && target.uid && doc.plants) {
    const nextPlants = doc.plants.filter((p) => p.uid !== target.uid);
    if (nextPlants.length === doc.plants.length) return { next: doc, changed: false };
    return { next: { ...doc, plants: nextPlants }, changed: true };
  }
  if (target.kind === 'note' && target.uid && doc.notes) {
    const nextNotes = doc.notes.filter((n) => n.uid !== target.uid);
    if (nextNotes.length === doc.notes.length) return { next: doc, changed: false };
    return {
      next: { ...doc, notes: nextNotes.length > 0 ? nextNotes : undefined },
      changed: true,
    };
  }
  return { next: doc, changed: false };
}

/**
 * Bresenham grid-line rasterization so rapid pointer drags never skip cells
 * while painting tiles, backwalls, or dragging the eraser.
 */
export function rasterizeGridLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    pts.push({ x: cx, y: cy });
    if (cx === x1 && cy === y1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
  return pts;
}

/**
 * Compute all grid cells inside [x0..x1] × [y0..y1], optionally hollow (perimeter walls only).
 */
export function computeRectCells(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  hollow = false,
): Array<{ x: number; y: number }> {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const cells: Array<{ x: number; y: number }> = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (hollow && x > minX && x < maxX && y > minY && y < maxY) continue;
      cells.push({ x, y });
    }
  }
  return cells;
}

function emptyConduitLayers(): Record<ConduitLayerType, Record<string, BlueprintConduitCell>> {
  return {
    liquid: {},
    gas: {},
    power: {},
    automation: {},
    conveyor: {},
  };
}

/**
 * Extract a self-contained region payload from selected buildings (and optionally all conduits,
 * backwalls, liquids, gases, plants, and critters inside their bounding box).
 */
export function extractBlueprintRegion(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  options: {
    selectedUids: Set<string>;
    includeMediaAndConduits?: boolean;
    explicitRect?: { x0: number; y0: number; x1: number; y1: number } | null;
    label?: string;
  },
): import('../../types/blueprint').BlueprintRegionPayload | null {
  const { selectedUids, includeMediaAndConduits = true, explicitRect, label } = options;
  const pickedBuildings = doc.buildings.filter((b) => selectedUids.has(b.uid));

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  if (explicitRect) {
    minX = Math.max(0, Math.min(explicitRect.x0, explicitRect.x1));
    maxX = Math.min(doc.width - 1, Math.max(explicitRect.x0, explicitRect.x1));
    minY = Math.max(0, Math.min(explicitRect.y0, explicitRect.y1));
    maxY = Math.min(doc.height - 1, Math.max(explicitRect.y0, explicitRect.y1));
  }

  for (const b of pickedBuildings) {
    const d = defMap[b.defId];
    const dims = d ? getEffectiveDimensions(d, b.rotation) : { width: 1, height: 1 };
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + dims.width - 1 > maxX) maxX = b.x + dims.width - 1;
    if (b.y + dims.height - 1 > maxY) maxY = b.y + dims.height - 1;
  }

  if (!Number.isFinite(minX) || maxX < minX || maxY < minY) return null;

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;

  const buildings = pickedBuildings.map((b) => ({
    ...b,
    x: b.x - minX,
    y: b.y - minY,
  }));

  const backwalls: BlueprintDocument['backwalls'] = {};
  const liquids: BlueprintDocument['liquids'] = {};
  const gases: NonNullable<BlueprintDocument['gases']> = {};
  const conduits = emptyConduitLayers();
  const plants: NonNullable<BlueprintDocument['plants']> = [];
  const critters: NonNullable<BlueprintDocument['critters']> = [];
  const notes: NonNullable<BlueprintDocument['notes']> = [];

  if (includeMediaAndConduits) {
    const inRegion = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;

    for (const [k, v] of Object.entries(doc.backwalls)) {
      const p = parseCellKey(k);
      if (inRegion(p.x, p.y)) {
        backwalls[cellKey(p.x - minX, p.y - minY)] = { ...v };
      }
    }
    for (const [k, v] of Object.entries(doc.liquids)) {
      const p = parseCellKey(k);
      if (inRegion(p.x, p.y)) {
        liquids[cellKey(p.x - minX, p.y - minY)] = { ...v };
      }
    }
    if (doc.gases) {
      for (const [k, v] of Object.entries(doc.gases)) {
        const p = parseCellKey(k);
        if (inRegion(p.x, p.y)) {
          gases[cellKey(p.x - minX, p.y - minY)] = { ...v };
        }
      }
    }
    for (const layer of ALL_CONDUIT_LAYERS) {
      const src = doc.conduits[layer];
      if (!src) continue;
      for (const [k, cell] of Object.entries(src)) {
        const p = parseCellKey(k);
        if (!inRegion(p.x, p.y)) continue;
        const lx = p.x - minX;
        const ly = p.y - minY;
        let mask = cell.connections & 15;
        if (ly === 0 || !src[cellKey(p.x, p.y - 1)]) mask &= ~DIR_N;
        if (lx === width - 1 || !src[cellKey(p.x + 1, p.y)]) mask &= ~DIR_E;
        if (ly === height - 1 || !src[cellKey(p.x, p.y + 1)]) mask &= ~DIR_S;
        if (lx === 0 || !src[cellKey(p.x - 1, p.y)]) mask &= ~DIR_W;
        conduits[layer][cellKey(lx, ly)] = { ...cell, connections: mask };
      }
    }
    if (doc.plants) {
      for (const pl of doc.plants) {
        if (inRegion(pl.x, pl.y)) {
          plants.push({ ...pl, x: pl.x - minX, y: pl.y - minY });
        }
      }
    }
    if (doc.critters) {
      for (const cr of doc.critters) {
        if (inRegion(cr.x, cr.y)) {
          critters.push({ ...cr, x: cr.x - minX, y: cr.y - minY });
        }
      }
    }
    if (doc.notes) {
      for (const nt of doc.notes) {
        if (inRegion(nt.x, nt.y)) {
          notes.push({ ...nt, x: nt.x - minX, y: nt.y - minY });
        }
      }
    }
  }

  const hasAny =
    buildings.length > 0 ||
    Object.keys(backwalls).length > 0 ||
    Object.keys(liquids).length > 0 ||
    Object.keys(gases).length > 0 ||
    plants.length > 0 ||
    critters.length > 0 ||
    notes.length > 0 ||
    ALL_CONDUIT_LAYERS.some((l) => Object.keys(conduits[l]).length > 0);
  if (!hasAny) return null;

  return {
    label,
    width,
    height,
    buildings,
    backwalls,
    liquids,
    gases,
    conduits,
    plants,
    critters,
    notes: notes.length > 0 ? notes : undefined,
  };
}

/**
 * Swap East and West bits of a 4-bit NESW conduit connection bitmask.
 */
function mirrorConduitMaskX(mask: number): number {
  const n = mask & DIR_N;
  const s = mask & DIR_S;
  const eToW = (mask & DIR_E) !== 0 ? DIR_W : 0;
  const wToE = (mask & DIR_W) !== 0 ? DIR_E : 0;
  return n | s | eToW | wToE;
}

function mirrorConduitMaskY(mask: number): number {
  const e = mask & DIR_E;
  const w = mask & DIR_W;
  const nToS = (mask & DIR_N) !== 0 ? DIR_S : 0;
  const sToN = (mask & DIR_S) !== 0 ? DIR_N : 0;
  return e | w | nToS | sToN;
}

function rotateConduitMask90(mask: number, clockwise: boolean): number {
  let out = 0;
  if (clockwise) {
    if (mask & DIR_N) out |= DIR_E;
    if (mask & DIR_E) out |= DIR_S;
    if (mask & DIR_S) out |= DIR_W;
    if (mask & DIR_W) out |= DIR_N;
  } else {
    if (mask & DIR_N) out |= DIR_W;
    if (mask & DIR_W) out |= DIR_S;
    if (mask & DIR_S) out |= DIR_E;
    if (mask & DIR_E) out |= DIR_N;
  }
  return out;
}

/** Synthesize a placeholder BlueprintBuildingDef for preserved 3rd-party Mod buildings */
export function resolveModPlaceholderDef(inst: BlueprintBuildingInstance): BlueprintBuildingDef | null {
  if (!inst.modPrefabId) return null;
  const short = inst.modPrefabId.length > 6 ? inst.modPrefabId.slice(0, 6) : inst.modPrefabId;
  return {
    id: inst.defId,
    name: `[Mod] ${inst.modPrefabId}`,
    enName: inst.modPrefabId,
    category: 'structure',
    dlc: 'base',
    width: inst.modOriginal?.width ?? 1,
    height: inst.modOriginal?.height ?? 1,
    buildRule: 'Anywhere',
    objectLayer: 'building',
    ports: [],
    buildCostKg: 0,
    materialCategory: 'none',
    schematicColor: '#8B5CF6',
    shortLabel: short,
    note: `第三方 Mod 建筑占位 (${inst.modPrefabId})`,
  };
}

/**
 * Mirror an entire BlueprintRegionPayload horizontally (buildings, ports/rotations,
 * all 5 conduit layers with E↔W connection swap, backwalls, liquids, gases, plants, critters).
 */
function mirrorBuildingOrientationHorizontal(
  def: BlueprintBuildingDef | undefined,
  rotation: BlueprintRotation,
  flippedX?: boolean,
): { rotation: BlueprintRotation; flippedX?: boolean } {
  if (!def) return { rotation, flippedX };
  if (def.flippable && (rotation === 0 || rotation === 180)) {
    return { rotation, flippedX: !flippedX || undefined };
  }
  if (def.rotatable) {
    const dims = getEffectiveDimensions(def, rotation);
    // Vertical 1×H rotatable buildings (vertical doors, conveyor loaders, bridges, gates)
    // lie along a single column; rotating 0↔180 or 90↔270 would invert them vertically instead of mirroring X.
    if (dims.width === 1 && dims.height > 1) {
      return { rotation, flippedX };
    }
    let nextRot: BlueprintRotation = rotation;
    if (rotation === 0) nextRot = 180;
    else if (rotation === 180) nextRot = 0;
    else if (rotation === 90) nextRot = 270;
    else if (rotation === 270) nextRot = 90;
    return { rotation: nextRot, flippedX };
  }
  if (def.flippable) {
    return { rotation, flippedX: !flippedX || undefined };
  }
  return { rotation, flippedX };
}

export function mirrorBlueprintRegionHorizontal(
  region: import('../../types/blueprint').BlueprintRegionPayload,
  defMap: Record<string, BlueprintBuildingDef>,
): import('../../types/blueprint').BlueprintRegionPayload {
  const W = region.width;

  const buildings = region.buildings.map((b) => {
    const def = defMap[b.defId];
    const dims = def ? getEffectiveDimensions(def, b.rotation) : { width: 1, height: 1 };
    const nx = W - dims.width - b.x;
    const oriented = mirrorBuildingOrientationHorizontal(def, b.rotation, b.flippedX);
    return {
      ...b,
      x: nx,
      rotation: oriented.rotation,
      flippedX: oriented.flippedX,
    };
  });

  const mirrorCellRecord = <T,>(rec: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(rec)) {
      const p = parseCellKey(k);
      out[cellKey(W - 1 - p.x, p.y)] = v;
    }
    return out;
  };

  const conduits = emptyConduitLayers();
  for (const layer of ALL_CONDUIT_LAYERS) {
    const out: Record<string, BlueprintConduitCell> = {};
    for (const [k, cell] of Object.entries(region.conduits[layer])) {
      const p = parseCellKey(k);
      out[cellKey(W - 1 - p.x, p.y)] = {
        ...cell,
        connections: mirrorConduitMaskX(cell.connections),
      };
    }
    conduits[layer] = out;
  }

  return {
    ...region,
    buildings,
    backwalls: mirrorCellRecord(region.backwalls),
    liquids: mirrorCellRecord(region.liquids),
    gases: mirrorCellRecord(region.gases),
    conduits,
    plants: region.plants.map((pl) => ({ ...pl, x: W - 1 - pl.x })),
    critters: region.critters.map((cr) => ({
      ...cr,
      x: W - 1 - cr.x,
      flippedX: !cr.flippedX || undefined,
    })),
    notes: region.notes?.map((nt) => ({ ...nt, x: W - 1 - nt.x })),
  };
}

/**
 * Mirror an entire BlueprintRegionPayload vertically (Y-flip) including conduit N↔S masks.
 */
export function mirrorBlueprintRegionVertical(
  region: import('../../types/blueprint').BlueprintRegionPayload,
  defMap: Record<string, BlueprintBuildingDef>,
  options?: { forceTransform?: boolean },
): {
  region: import('../../types/blueprint').BlueprintRegionPayload;
  removedCount: number;
} {
  const H = region.height;
  const force = Boolean(options?.forceTransform);
  let removedCount = 0;

  const buildings: BlueprintBuildingInstance[] = [];
  for (const b of region.buildings) {
    const def = defMap[b.defId] || resolveModPlaceholderDef(b);
    const dims = def ? getEffectiveDimensions(def, b.rotation) : { width: 1, height: 1 };
    const ny = H - dims.height - b.y;
    if (!force && def && !def.rotatable && dims.height > 1 && def.objectLayer === 'building') {
      // Allow keeping upright buildings in place by default (flipped only when rotatable)
      buildings.push({ ...b, y: ny });
      continue;
    }
    if (force && def && !def.rotatable && dims.height > 1) {
      removedCount++;
      continue;
    }
    let nextRot: BlueprintRotation = b.rotation;
    let nextFlip = b.flippedX;
    if (def?.rotatable) {
      if (b.rotation === 0) nextRot = 180;
      else if (b.rotation === 180) nextRot = 0;
      else if (b.rotation === 90) nextRot = 270;
      else if (b.rotation === 270) nextRot = 90;
      nextFlip = b.flippedX;
    }
    buildings.push({ ...b, y: ny, rotation: nextRot, flippedX: nextFlip });
  }

  const flipCellRecord = <T,>(rec: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(rec)) {
      const p = parseCellKey(k);
      out[cellKey(p.x, H - 1 - p.y)] = v;
    }
    return out;
  };

  const conduits = emptyConduitLayers();
  for (const layer of ALL_CONDUIT_LAYERS) {
    const out: Record<string, BlueprintConduitCell> = {};
    for (const [k, cell] of Object.entries(region.conduits[layer])) {
      const p = parseCellKey(k);
      out[cellKey(p.x, H - 1 - p.y)] = {
        ...cell,
        connections: mirrorConduitMaskY(cell.connections),
      };
    }
    conduits[layer] = out;
  }

  return {
    region: {
      ...region,
      buildings,
      backwalls: flipCellRecord(region.backwalls),
      liquids: flipCellRecord(region.liquids),
      gases: flipCellRecord(region.gases),
      conduits,
      plants: region.plants.map((pl) => ({ ...pl, y: H - 1 - pl.y, hanging: !pl.hanging || undefined })),
      critters: region.critters.map((cr) => ({ ...cr, y: H - 1 - cr.y })),
      notes: region.notes?.map((nt) => ({ ...nt, y: H - 1 - nt.y })),
    },
    removedCount,
  };
}

/**
 * Rotate an entire BlueprintRegionPayload by 90° clockwise or counter-clockwise.
 * Conduit bitmasks rotate cleanly (N->E->S->W or reverse).
 */
export function rotateBlueprintRegion90(
  region: import('../../types/blueprint').BlueprintRegionPayload,
  defMap: Record<string, BlueprintBuildingDef>,
  clockwise = true,
  options?: { forceTransform?: boolean },
): {
  region: import('../../types/blueprint').BlueprintRegionPayload;
  removedCount: number;
} {
  const W = region.width;
  const H = region.height;
  const nextW = H;
  const nextH = W;
  const force = Boolean(options?.forceTransform);
  let removedCount = 0;

  const rotatePoint = (x: number, y: number) =>
    clockwise ? { x: H - 1 - y, y: x } : { x: y, y: W - 1 - x };

  const buildings: BlueprintBuildingInstance[] = [];
  for (const b of region.buildings) {
    const def = defMap[b.defId] || resolveModPlaceholderDef(b);
    const dims = def ? getEffectiveDimensions(def, b.rotation) : { width: 1, height: 1 };
    const isSquare1x1 = dims.width === 1 && dims.height === 1;
    if (force && def && !def.rotatable && !isSquare1x1) {
      removedCount++;
      continue;
    }
    const nx = clockwise ? H - dims.height - b.y : b.y;
    const ny = clockwise ? b.x : W - dims.width - b.x;
    let nextRot: BlueprintRotation = b.rotation;
    if (def?.rotatable) {
      nextRot = (((clockwise ? b.rotation + 90 : b.rotation + 270) % 360) as BlueprintRotation);
    }
    buildings.push({
      ...b,
      x: nx,
      y: ny,
      rotation: nextRot,
    });
  }

  const rotateCellRecord = <T,>(rec: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(rec)) {
      const p = parseCellKey(k);
      const r = rotatePoint(p.x, p.y);
      out[cellKey(r.x, r.y)] = v;
    }
    return out;
  };

  const conduits = emptyConduitLayers();
  for (const layer of ALL_CONDUIT_LAYERS) {
    const out: Record<string, BlueprintConduitCell> = {};
    for (const [k, cell] of Object.entries(region.conduits[layer])) {
      const p = parseCellKey(k);
      const r = rotatePoint(p.x, p.y);
      out[cellKey(r.x, r.y)] = {
        ...cell,
        connections: rotateConduitMask90(cell.connections, clockwise),
      };
    }
    conduits[layer] = out;
  }

  return {
    region: {
      ...region,
      width: nextW,
      height: nextH,
      buildings,
      backwalls: rotateCellRecord(region.backwalls),
      liquids: rotateCellRecord(region.liquids),
      gases: rotateCellRecord(region.gases),
      conduits,
      plants: region.plants.map((pl) => {
        const r = rotatePoint(pl.x, pl.y);
        return { ...pl, x: r.x, y: r.y };
      }),
      critters: region.critters.map((cr) => {
        const r = rotatePoint(cr.x, cr.y);
        return { ...cr, x: r.x, y: r.y };
      }),
      notes: region.notes?.map((nt) => {
        const r = rotatePoint(nt.x, nt.y);
        return { ...nt, x: r.x, y: r.y };
      }),
    },
    removedCount,
  };
}

/**
 * Construct a cursor-placeable T-shape or deep step liquid lock region stamp.
 */
export function buildLiquidLockRegion(
  kind: 't_lock' | 'step_lock',
  materialId = 'water',
): import('../../types/blueprint').BlueprintRegionPayload {
  const matId = materialId || 'water';
  const buildings: BlueprintBuildingInstance[] = [];
  const liquids: BlueprintDocument['liquids'] = {};
  let idx = 0;
  const pushTile = (x: number, y: number) => {
    buildings.push({
      uid: `stamp-tile-${++idx}`,
      defId: 'insulated_tile',
      x,
      y,
      rotation: 0,
      materialId: 'igneous_rock',
    });
  };

  if (kind === 't_lock') {
    for (let dx = 0; dx < 5; dx++) pushTile(dx, 3);
    pushTile(2, 0);
    liquids[cellKey(2, 1)] = { materialId: matId, massKg: 35, fillLevel: 'drop' };
    liquids[cellKey(1, 2)] = { materialId: matId, massKg: 300, fillLevel: 'half' };
    liquids[cellKey(2, 2)] = { materialId: matId, massKg: 1000, fillLevel: 'full' };
    liquids[cellKey(3, 2)] = { materialId: matId, massKg: 300, fillLevel: 'half' };
    return {
      label: 'T 型水门模板',
      width: 5,
      height: 4,
      buildings,
      backwalls: {},
      liquids,
      gases: {},
      conduits: emptyConduitLayers(),
      plants: [],
      critters: [],
    };
  }

  pushTile(0, 2);
  pushTile(1, 3);
  pushTile(2, 3);
  pushTile(3, 3);
  pushTile(4, 3);
  pushTile(5, 2);
  pushTile(2, 0);
  pushTile(3, 0);
  liquids[cellKey(2, 1)] = { materialId: matId, massKg: 300, fillLevel: 'half' };
  liquids[cellKey(3, 1)] = { materialId: matId, massKg: 300, fillLevel: 'half' };
  for (let dx = 1; dx <= 4; dx++) {
    liquids[cellKey(dx, 2)] = { materialId: matId, massKg: 1000, fillLevel: 'full' };
  }
  return {
    label: '阶梯双格深水门模板',
    width: 6,
    height: 4,
    buildings,
    backwalls: {},
    liquids,
    gases: {},
    conduits: emptyConduitLayers(),
    plants: [],
    critters: [],
  };
}

export interface RegionPastePreview {
  allBuildingsOk: boolean;
  conflictCount: number;
  conflictCells: Array<{ x: number; y: number }>;
}

/**
 * Preview placement conflicts for a BlueprintRegionPayload anchored at (originX, originY).
 */
export function validateRegionPaste(
  doc: BlueprintDocument,
  region: import('../../types/blueprint').BlueprintRegionPayload,
  originX: number,
  originY: number,
  defMap: Record<string, BlueprintBuildingDef>,
): RegionPastePreview {
  const conflictCells: Array<{ x: number; y: number }> = [];
  const conflictKeys = new Set<string>();
  let conflictCount = 0;

  for (const b of region.buildings) {
    const def = defMap[b.defId];
    if (!def) continue;
    const check = validateBuildingPlacement(
      doc,
      def,
      originX + b.x,
      originY + b.y,
      b.rotation,
      b.flippedX,
      defMap,
    );
    if (!check.ok) {
      conflictCount++;
      for (const cc of check.conflictCells) {
        const ck = cellKey(cc.x, cc.y);
        if (!conflictKeys.has(ck)) {
          conflictKeys.add(ck);
          conflictCells.push(cc);
        }
      }
    }
  }

  return {
    allBuildingsOk: conflictCount === 0,
    conflictCount,
    conflictCells,
  };
}

/**
 * Atomically paste a BlueprintRegionPayload into doc at (originX, originY).
 * Non-conflicting buildings, conduits (mask-merged cleanly), backwalls, liquids, gases,
 * plants, and critters are applied in one commit.
 */
export function applyRegionPaste(
  doc: BlueprintDocument,
  region: import('../../types/blueprint').BlueprintRegionPayload,
  originX: number,
  originY: number,
  defMap: Record<string, BlueprintBuildingDef>,
  makeUid: (prefix: string) => string,
  options?: { forceReplace?: boolean },
): {
  next: BlueprintDocument;
  pastedBuildingUids: Set<string>;
  skippedBuildings: number;
  changed: boolean;
} {
  let draft = doc;
  const forceReplace = Boolean(options?.forceReplace);
  const pastedBuildingUids = new Set<string>();
  let skippedBuildings = 0;
  let changed = false;

  const inBounds = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < doc.width && y < doc.height;

  // 1. Buildings
  const addedBuildings: BlueprintBuildingInstance[] = [];
  const nextLiquids = { ...doc.liquids };
  let liquidsTouched = false;

  for (const item of region.buildings) {
    const def = defMap[item.defId] || resolveModPlaceholderDef(item);
    if (!def) continue;
    const tx = originX + item.x;
    const ty = originY + item.y;
    let check = validateBuildingPlacement(
      draft,
      def,
      tx,
      ty,
      item.rotation,
      item.flippedX,
      defMap,
    );
    if (!check.ok && forceReplace && tx >= 0 && ty >= 0) {
      const dims = getEffectiveDimensions(def, item.rotation);
      if (tx + dims.width <= draft.width && ty + dims.height <= draft.height) {
        const occSet = new Set(getOccupiedCells(def, tx, ty, item.rotation).map((c) => cellKey(c.x, c.y)));
        const kept = draft.buildings.filter((existing) => {
          if (pastedBuildingUids.has(existing.uid)) return true;
          const ed = defMap[existing.defId] || resolveModPlaceholderDef(existing);
          if (!ed || !layersCollide(def.objectLayer, ed.objectLayer)) return true;
          const eOcc = getOccupiedCells(ed, existing.x, existing.y, existing.rotation);
          return !eOcc.some((c) => occSet.has(cellKey(c.x, c.y)));
        });
        if (kept.length !== draft.buildings.length) {
          draft = { ...draft, buildings: kept };
          changed = true;
          check = validateBuildingPlacement(
            draft,
            def,
            tx,
            ty,
            item.rotation,
            item.flippedX,
            defMap,
          );
        }
      }
    }
    if (!check.ok) {
      skippedBuildings++;
      continue;
    }
    const copy: BlueprintBuildingInstance = {
      ...item,
      uid: makeUid('p'),
      x: tx,
      y: ty,
    };
    addedBuildings.push(copy);
    pastedBuildingUids.add(copy.uid);
    draft = { ...draft, buildings: [...draft.buildings, copy] };
    changed = true;

    if (def.isSolidTile || def.id === 'airflow_tile') {
      for (const c of getOccupiedCells(def, tx, ty, item.rotation)) {
        const ck = cellKey(c.x, c.y);
        if (nextLiquids[ck]) {
          delete nextLiquids[ck];
          liquidsTouched = true;
        }
      }
    }
  }

  // 2. Backwalls
  const nextBackwalls = { ...draft.backwalls };
  let bwTouched = false;
  for (const [k, v] of Object.entries(region.backwalls)) {
    const p = parseCellKey(k);
    const tx = originX + p.x;
    const ty = originY + p.y;
    if (!inBounds(tx, ty)) continue;
    nextBackwalls[cellKey(tx, ty)] = { ...v };
    bwTouched = true;
    changed = true;
  }

  // 3. Liquids (respecting solid tiles after pasted buildings; replaces any gas at same cell)
  const nextGases = { ...(draft.gases || {}) };
  let gasesTouched = false;
  for (const item of addedBuildings) {
    const def = defMap[item.defId];
    if (def?.isSolidTile) {
      for (const c of getOccupiedCells(def, item.x, item.y, item.rotation)) {
        const ck = cellKey(c.x, c.y);
        if (nextGases[ck]) {
          delete nextGases[ck];
          gasesTouched = true;
        }
      }
    }
  }
  for (const [k, v] of Object.entries(region.liquids)) {
    const p = parseCellKey(k);
    const tx = originX + p.x;
    const ty = originY + p.y;
    if (!inBounds(tx, ty)) continue;
    if (canPlaceLiquidAt(draft, tx, ty, defMap)) {
      const tk = cellKey(tx, ty);
      nextLiquids[tk] = { ...v };
      liquidsTouched = true;
      if (nextGases[tk]) {
        delete nextGases[tk];
        gasesTouched = true;
      }
      changed = true;
    }
  }

  // 4. Gases (cannot coexist with liquid in the same cell; overwrites pre-existing liquid unless pasted above)
  for (const [k, v] of Object.entries(region.gases)) {
    const p = parseCellKey(k);
    const tx = originX + p.x;
    const ty = originY + p.y;
    if (!inBounds(tx, ty)) continue;
    if (canPlaceLiquidAt(draft, tx, ty, defMap)) {
      const tk = cellKey(tx, ty);
      if (region.liquids[k]) continue;
      if (nextLiquids[tk]) {
        delete nextLiquids[tk];
        liquidsTouched = true;
      }
      nextGases[tk] = { ...v };
      gasesTouched = true;
      changed = true;
    }
  }

  // 5. Conduits (merge bitmasks safely & trim out-of-bounds edges)
  const nextConduits = { ...draft.conduits };
  let conduitsTouched = false;
  for (const layer of ALL_CONDUIT_LAYERS) {
    const src = region.conduits[layer];
    const entries = Object.entries(src);
    if (entries.length === 0) continue;
    const mergedLayer = { ...nextConduits[layer] };
    for (const [k, cell] of entries) {
      const p = parseCellKey(k);
      const tx = originX + p.x;
      const ty = originY + p.y;
      if (!inBounds(tx, ty)) continue;
      let mask = cell.connections & 15;
      if (ty === 0) mask &= ~DIR_N;
      if (tx === doc.width - 1) mask &= ~DIR_E;
      if (ty === doc.height - 1) mask &= ~DIR_S;
      if (tx === 0) mask &= ~DIR_W;
      const tk = cellKey(tx, ty);
      const existing = mergedLayer[tk];
      mergedLayer[tk] = {
        variant: cell.variant,
        materialId: cell.materialId || existing?.materialId,
        connections: (existing ? existing.connections : 0) | mask,
      };
      conduitsTouched = true;
      changed = true;
    }
    nextConduits[layer] = mergedLayer;
  }

  // 6. Plants & Critters
  let nextPlants = draft.plants;
  if (region.plants.length > 0) {
    const list = [...(draft.plants || [])];
    for (const pl of region.plants) {
      const tx = originX + pl.x;
      const ty = originY + pl.y;
      if (!inBounds(tx, ty)) continue;
      list.push({ ...pl, uid: makeUid('pl'), x: tx, y: ty });
      changed = true;
    }
    nextPlants = list;
  }

  let nextCritters = draft.critters;
  if (region.critters.length > 0) {
    const list = [...(draft.critters || [])];
    for (const cr of region.critters) {
      const tx = originX + cr.x;
      const ty = originY + cr.y;
      if (!inBounds(tx, ty)) continue;
      list.push({ ...cr, uid: makeUid('cr'), x: tx, y: ty });
      changed = true;
    }
    nextCritters = list;
  }

  let nextNotes = draft.notes;
  if (region.notes && region.notes.length > 0) {
    const list = [...(draft.notes || [])];
    for (const nt of region.notes) {
      const tx = originX + nt.x;
      const ty = originY + nt.y;
      if (!inBounds(tx, ty)) continue;
      list.push({ ...nt, uid: makeUid('nt'), x: tx, y: ty });
      changed = true;
    }
    nextNotes = list;
  }

  if (!changed) {
    return { next: doc, pastedBuildingUids, skippedBuildings, changed: false };
  }

  return {
    next: {
      ...draft,
      buildings: addedBuildings.length > 0 ? draft.buildings : doc.buildings,
      backwalls: bwTouched ? nextBackwalls : draft.backwalls,
      liquids: liquidsTouched ? nextLiquids : draft.liquids,
      gases: gasesTouched ? nextGases : draft.gases,
      conduits: conduitsTouched ? nextConduits : draft.conduits,
      plants: nextPlants,
      critters: nextCritters,
      notes: nextNotes,
    },
    pastedBuildingUids,
    skippedBuildings,
    changed: true,
  };
}

/**
 * Nudge a set of selected buildings by (dx, dy) grid cells with atomic collision validation.
 */
export function nudgeSelectedBuildings(
  doc: BlueprintDocument,
  selectedUids: Set<string>,
  dx: number,
  dy: number,
  defMap: Record<string, BlueprintBuildingDef>,
): { next: BlueprintDocument; ok: boolean; error?: string } {
  if (selectedUids.size === 0 || (dx === 0 && dy === 0)) {
    return { next: doc, ok: false };
  }
  const staticBuildings = doc.buildings.filter((b) => !selectedUids.has(b.uid));
  const staticDoc: BlueprintDocument = { ...doc, buildings: staticBuildings };
  const moved: BlueprintBuildingInstance[] = [];

  for (const b of doc.buildings) {
    if (!selectedUids.has(b.uid)) continue;
    const def = defMap[b.defId];
    if (!def) continue;
    const nx = b.x + dx;
    const ny = b.y + dy;
    const check = validateBuildingPlacement(
      { ...staticDoc, buildings: [...staticBuildings, ...moved] },
      def,
      nx,
      ny,
      b.rotation,
      b.flippedX,
      defMap,
    );
    if (!check.ok) {
      return { next: doc, ok: false, error: check.errors[0] || '目标位置存在网格冲突' };
    }
    moved.push({ ...b, x: nx, y: ny });
  }

  return {
    next: { ...doc, buildings: [...staticBuildings, ...moved] },
    ok: true,
  };
}

/**
 * Horizontally mirror a group of selected buildings in place around their shared bounding box.
 */
export function mirrorSelectedBuildingsInPlace(
  doc: BlueprintDocument,
  selectedUids: Set<string>,
  defMap: Record<string, BlueprintBuildingDef>,
): { next: BlueprintDocument; ok: boolean; error?: string } {
  if (selectedUids.size === 0) return { next: doc, ok: false };
  const selected = doc.buildings.filter((b) => selectedUids.has(b.uid));
  if (selected.length === 0) return { next: doc, ok: false };

  let minX = Infinity;
  let maxX = -Infinity;
  for (const b of selected) {
    const def = defMap[b.defId];
    const dims = def ? getEffectiveDimensions(def, b.rotation) : { width: 1, height: 1 };
    if (b.x < minX) minX = b.x;
    if (b.x + dims.width - 1 > maxX) maxX = b.x + dims.width - 1;
  }
  const spanW = maxX - minX + 1;

  const staticBuildings = doc.buildings.filter((b) => !selectedUids.has(b.uid));
  const staticDoc: BlueprintDocument = { ...doc, buildings: staticBuildings };
  const mirrored: BlueprintBuildingInstance[] = [];

  for (const b of selected) {
    const def = defMap[b.defId];
    if (!def) continue;
    const dims = getEffectiveDimensions(def, b.rotation);
    const nx = minX + (spanW - dims.width - (b.x - minX));
    const oriented = mirrorBuildingOrientationHorizontal(def, b.rotation, b.flippedX);
    const nextRot = oriented.rotation;
    const nextFlip = oriented.flippedX;

    const check = validateBuildingPlacement(
      { ...staticDoc, buildings: [...staticBuildings, ...mirrored] },
      def,
      nx,
      nySafe(b.y),
      nextRot,
      nextFlip,
      defMap,
    );
    if (!check.ok) {
      return { next: doc, ok: false, error: check.errors[0] || '整组镜像后存在网格冲突' };
    }
    mirrored.push({ ...b, x: nx, rotation: nextRot, flippedX: nextFlip });
  }

  return {
    next: { ...doc, buildings: [...staticBuildings, ...mirrored] },
    ok: true,
  };
}

function nySafe(y: number): number {
  return y;
}

/**
 * Erase all entities inside [x0..x1] × [y0..y1] strictly obeying active overlay isolation rules.
 * Runs iteratively per cell (topmost visual layer per pass) for single-layer clean clearing.
 */
export function batchEraseInRect(
  doc: BlueprintDocument,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  overlay: string,
  defMap: Record<string, BlueprintBuildingDef>,
): { next: BlueprintDocument; erasedCount: number } {
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(doc.width - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(doc.height - 1, Math.max(y0, y1));

  let cur = doc;
  let erasedCount = 0;
  const seenBuildingUids = new Set<string>();

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      // In dedicated conduit/gas overlays, erase matching items at this cell;
      // in overview/room overlays, erase the topmost visible item at each cell (just like sweeping eraser across the box)
      const target = resolveDeleteTargetAtCell(cur, x, y, overlay, defMap);
      if (!target) continue;
      if (target.kind === 'building' && target.uid) {
        if (seenBuildingUids.has(target.uid)) continue;
        seenBuildingUids.add(target.uid);
      }
      const res = applyDeleteTarget(cur, target);
      if (res.changed) {
        cur = res.next;
        erasedCount++;
      }
    }
  }

  return { next: cur, erasedCount };
}

