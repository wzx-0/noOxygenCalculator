import type {
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintDocument,
  BlueprintRoomTag,
  DetectedLiquidPool,
  DetectedRoomInfo,
  OniRoomTypeId,
} from '../../types/blueprint';
import type { CritterSpec } from '../../types/oni';
import { cellKey, getOccupiedCells, getRoomBoundaryCells, getSolidCells, parseCellKey } from './geometry';

export interface BlueprintRoomAnalysis {
  rooms: DetectedRoomInfo[];
  /** Cell key "x,y" -> room index in `rooms` */
  cellToRoomIndex: Record<string, number>;
  /** All contiguous liquid pools (both inside enclosed rooms and open pools) */
  liquidPools: DetectedLiquidPool[];
  /** Total liquid tiles placed across the blueprint */
  totalLiquidTiles: number;
  /** Total liquid mass in kg across the blueprint */
  totalLiquidMassKg: number;
}

const ROOM_TYPE_META: Record<
  OniRoomTypeId,
  { name: string; maxTiles: number | null; fill: string; stroke: string }
> = {
  stable: { name: '畜舍', maxTiles: 96, fill: 'rgba(101, 163, 13, 0.22)', stroke: '#65A30D' },
  greenhouse: { name: '温室', maxTiles: 96, fill: 'rgba(22, 163, 74, 0.22)', stroke: '#16A34A' },
  power_plant: { name: '发电厂', maxTiles: 96, fill: 'rgba(234, 179, 8, 0.20)', stroke: '#EAB308' },
  kitchen: { name: '厨房', maxTiles: 96, fill: 'rgba(236, 72, 153, 0.18)', stroke: '#EC4899' },
  great_hall: { name: '高档餐厅', maxTiles: 120, fill: 'rgba(168, 85, 247, 0.20)', stroke: '#A855F7' },
  mess_hall: { name: '餐厅', maxTiles: 64, fill: 'rgba(192, 132, 252, 0.18)', stroke: '#C084FC' },
  bedroom: { name: '豪华卧室', maxTiles: 64, fill: 'rgba(99, 102, 241, 0.20)', stroke: '#6366F1' },
  barracks: { name: '宿舍', maxTiles: 64, fill: 'rgba(129, 140, 248, 0.18)', stroke: '#818CF8' },
  washroom: { name: '洗手间', maxTiles: 64, fill: 'rgba(14, 165, 233, 0.20)', stroke: '#0EA5E9' },
  latrine: { name: '盥洗室', maxTiles: 64, fill: 'rgba(56, 189, 248, 0.18)', stroke: '#38BDF8' },
  industrial: { name: '工业间', maxTiles: null, fill: 'rgba(234, 88, 12, 0.16)', stroke: '#EA580C' },
  enclosed: { name: '密闭房间', maxTiles: null, fill: 'rgba(100, 116, 139, 0.16)', stroke: '#64748B' },
  oversized: { name: '超限空间', maxTiles: 96, fill: 'rgba(239, 68, 68, 0.18)', stroke: '#EF4444' },
};

export function getRoomVisualStyle(roomType: OniRoomTypeId): {
  name: string;
  fill: string;
  stroke: string;
} {
  const m = ROOM_TYPE_META[roomType] || ROOM_TYPE_META.enclosed;
  return { name: m.name, fill: m.fill, stroke: m.stroke };
}

/**
 * Determine whether a liquid cell acts as a liquid-lock room seal:
 * - In ONI, a liquid tile seals a passage when it touches a solid ceiling/tile above (or forms
 *   a narrow 1-2 tile vertical liquid column between ceiling and floor), whereas a bottom liquid
 *   pool inside a room with open air above is part of the room's interior tiles!
 */
function buildLiquidSealSet(
  doc: BlueprintDocument,
  hardBoundarySet: Set<string>,
  tileBoundarySet: Set<string>,
  exteriorWithoutLiquid: Set<string>,
): Set<string> {
  const seals = new Set<string>();
  if (doc.liquidLockEnclosesRoom === false) return seals;

  const isLiquid = (x: number, y: number) => Boolean(doc.liquids[cellKey(x, y)]);

  for (const k of Object.keys(doc.liquids)) {
    // In ONI, liquids only seal gas — never rooms. When optional liquid-lock room
    // sealing is enabled, ONLY apply it to cells exposed to the outside world (e.g.
    // doorless liquid-lock entrances), never carving out water-lock pits inside a
    // chamber that is already enclosed by real walls and doors!
    if (!exteriorWithoutLiquid.has(k)) continue;

    const { x, y } = parseCellKey(k);
    // Only true wall/tile ceilings (not hanging Fish Feeder / Fish Release fixtures) form liquid-lock pinches
    const upTileHard = y > 0 && tileBoundarySet.has(cellKey(x, y - 1));
    const downHard = y + 1 < doc.height && hardBoundarySet.has(cellKey(x, y + 1));
    const leftOpen = x > 0 && !hardBoundarySet.has(cellKey(x - 1, y));
    const rightOpen = x + 1 < doc.width && !hardBoundarySet.has(cellKey(x + 1, y));

    // Case 1: Single-tile or T-lock ceiling pinch (solid directly above + open space horizontally)
    if (upTileHard && (leftOpen || rightOpen)) {
      seals.add(k);
      // If directly below this ceiling pinch is also liquid resting on a floor, include it as part of a 2-tile vertical water lock!
      if (y + 1 < doc.height && isLiquid(x, y + 1)) {
        const down2Hard = y + 2 < doc.height && hardBoundarySet.has(cellKey(x, y + 2));
        if (down2Hard) {
          seals.add(cellKey(x, y + 1));
        }
      }
      continue;
    }

    // Case 2: Vertical 1-tile step lock (solid directly below AND solid directly above)
    if (upTileHard && downHard) {
      seals.add(k);
    }
  }

  return seals;
}

function classifyRoom(
  tileCount: number,
  tags: Set<BlueprintRoomTag>,
  buildingDefs: BlueprintBuildingDef[],
): {
  roomType: OniRoomTypeId;
  roomTypeName: string;
  maxRecommendedTiles: number | null;
  isOversized: boolean;
  notes: string[];
} {
  const notes: string[] = [];
  const hasIndustrial = tags.has('industrial');
  const hasBed = tags.has('bed');
  const hasComfyBed = tags.has('comfy_bed');

  if (tags.has('ranch_station')) {
    const maxTiles = 96;
    const oversized = tileCount > maxTiles;
    if (oversized) notes.push(`畜舍上限 96 格，当前超出 ${tileCount - maxTiles} 格（将失去畜舍加成）`);
    if (hasIndustrial) notes.push('含工业设备，可能与特定生活房间规则冲突');
    if (!tags.has('critter_drop')) notes.push('建议放置小动物放生点或拾取点管理种群');
    return {
      roomType: oversized ? 'oversized' : 'stable',
      roomTypeName: oversized ? '畜舍（超限）' : '畜舍',
      maxRecommendedTiles: maxTiles,
      isOversized: oversized,
      notes,
    };
  }

  if (tags.has('farm_station')) {
    const maxTiles = 96;
    const oversized = tileCount > maxTiles;
    if (oversized) notes.push(`温室上限 96 格，当前超出 ${tileCount - maxTiles} 格`);
    return {
      roomType: oversized ? 'oversized' : 'greenhouse',
      roomTypeName: oversized ? '温室（超限）' : '温室',
      maxRecommendedTiles: maxTiles,
      isOversized: oversized,
      notes,
    };
  }

  if (tags.has('power_station') && tags.has('power_gen')) {
    const maxTiles = 96;
    const oversized = tileCount > maxTiles;
    if (oversized) notes.push(`发电厂上限 96 格，当前超出 ${tileCount - maxTiles} 格`);
    return {
      roomType: oversized ? 'oversized' : 'power_plant',
      roomTypeName: oversized ? '发电厂（超限）' : '发电厂',
      maxRecommendedTiles: maxTiles,
      isOversized: oversized,
      notes,
    };
  }

  if (tags.has('kitchen_station')) {
    const maxTiles = 96;
    const oversized = tileCount > maxTiles;
    if (oversized) notes.push(`厨房上限 96 格，当前超出 ${tileCount - maxTiles} 格`);
    return {
      roomType: oversized ? 'oversized' : 'kitchen',
      roomTypeName: oversized ? '厨房（超限）' : '厨房',
      maxRecommendedTiles: maxTiles,
      isOversized: oversized,
      notes,
    };
  }

  if (tags.has('mess_table') && !hasIndustrial) {
    const isGreat = tags.has('rec_building');
    const maxTiles = isGreat ? 120 : 64;
    const oversized = tileCount > maxTiles;
    if (oversized) notes.push(`${isGreat ? '高档餐厅' : '餐厅'}上限 ${maxTiles} 格`);
    return {
      roomType: oversized ? 'oversized' : isGreat ? 'great_hall' : 'mess_hall',
      roomTypeName: oversized
        ? `${isGreat ? '高档餐厅' : '餐厅'}（超限）`
        : isGreat
          ? '高档餐厅'
          : '餐厅',
      maxRecommendedTiles: maxTiles,
      isOversized: oversized,
      notes,
    };
  }

  if (hasBed && !hasIndustrial) {
    const maxTiles = 64;
    const oversized = tileCount > maxTiles;
    if (oversized) notes.push(`卧室/宿舍上限 64 格，当前超出 ${tileCount - maxTiles} 格`);
    return {
      roomType: oversized ? 'oversized' : hasComfyBed ? 'bedroom' : 'barracks',
      roomTypeName: oversized
        ? '卧室（超限）'
        : hasComfyBed
          ? '豪华卧室'
          : '宿舍',
      maxRecommendedTiles: maxTiles,
      isOversized: oversized,
      notes,
    };
  }

  if (tags.has('toilet') && !hasIndustrial) {
    const hasFlush = buildingDefs.some((d) => d.id === 'lavatory');
    const isWashroom = hasFlush && tags.has('sink');
    const maxTiles = 64;
    const oversized = tileCount > maxTiles;
    if (!tags.has('sink')) notes.push('缺少洗手池/消毒站，无法获得盥洗室士气加成');
    if (oversized) notes.push(`洗手间上限 64 格，当前超出 ${tileCount - maxTiles} 格`);
    return {
      roomType: oversized ? 'oversized' : isWashroom ? 'washroom' : 'latrine',
      roomTypeName: oversized ? '洗手间（超限）' : isWashroom ? '洗手间' : '盥洗室',
      maxRecommendedTiles: maxTiles,
      isOversized: oversized,
      notes,
    };
  }

  if (hasIndustrial || tags.has('power_gen')) {
    return {
      roomType: 'industrial',
      roomTypeName: '工业密闭区',
      maxRecommendedTiles: null,
      isOversized: false,
      notes,
    };
  }

  return {
    roomType: 'enclosed',
    roomTypeName: '密闭房间',
    maxRecommendedTiles: 96,
    isOversized: false,
    notes: tileCount <= 96 ? ['可放置照料站(畜舍)或农业站(温室)，标准上限 96 格'] : ['超过 96 格标准功能房上限'],
  };
}

/**
 * Detect enclosed ONI rooms via 4-neighbor Flood Fill and compute continuous liquid pools.
 */
export function analyzeBlueprintRooms(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintRoomAnalysis {
  const hardBoundarySet = new Set<string>();
  const tileBoundarySet = new Set<string>();
  const cellBuildings = new Map<string, BlueprintBuildingInstance[]>();

  for (const inst of doc.buildings) {
    const def = defMap[inst.defId];
    if (!def) continue;

    for (const bc of getRoomBoundaryCells(def, inst.x, inst.y, inst.rotation, inst.flippedX)) {
      const bk = cellKey(bc.x, bc.y);
      hardBoundarySet.add(bk);
      if (def.objectLayer === 'tile' || def.objectLayer === 'door' || def.isSolidTile) {
        tileBoundarySet.add(bk);
      }
    }

    // Track non-boundary foreground buildings inside rooms for room classification
    if (def.objectLayer === 'building') {
      const solids = new Set(
        getSolidCells(def, inst.x, inst.y, inst.rotation, inst.flippedX).map((c) => cellKey(c.x, c.y)),
      );
      for (const oc of getOccupiedCells(def, inst.x, inst.y, inst.rotation)) {
        const k = cellKey(oc.x, oc.y);
        if (solids.has(k)) continue;
        const arr = cellBuildings.get(k);
        if (arr) arr.push(inst);
        else cellBuildings.set(k, [inst]);
      }
    }
  }

  // First flood-fill from board edges using ONLY hard boundaries (tiles/doors/solids)
  // to find cells truly exposed to the outside world.
  const exteriorWithoutLiquid = new Set<string>();
  const extVisited = new Uint8Array(doc.width * doc.height);
  const extQueue: Array<{ x: number; y: number }> = [];
  const tryEnqueueExt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return;
    const idx = y * doc.width + x;
    if (extVisited[idx]) return;
    const k = cellKey(x, y);
    if (hardBoundarySet.has(k)) return;
    extVisited[idx] = 1;
    exteriorWithoutLiquid.add(k);
    extQueue.push({ x, y });
  };
  for (let x = 0; x < doc.width; x++) {
    tryEnqueueExt(x, 0);
    tryEnqueueExt(x, doc.height - 1);
  }
  for (let y = 0; y < doc.height; y++) {
    tryEnqueueExt(0, y);
    tryEnqueueExt(doc.width - 1, y);
  }
  const EXT_DIRS = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  let extHead = 0;
  while (extHead < extQueue.length) {
    const cur = extQueue[extHead++];
    for (const [dx, dy] of EXT_DIRS) {
      tryEnqueueExt(cur.x + dx, cur.y + dy);
    }
  }

  const liquidSealSet = buildLiquidSealSet(
    doc,
    hardBoundarySet,
    tileBoundarySet,
    exteriorWithoutLiquid,
  );
  const isBlocked = (x: number, y: number): boolean => {
    const k = cellKey(x, y);
    return hardBoundarySet.has(k) || liquidSealSet.has(k);
  };

  const visited = new Uint8Array(doc.width * doc.height);
  const rooms: DetectedRoomInfo[] = [];
  const cellToRoomIndex: Record<string, number> = {};

  const DIRS = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  for (let sy = 0; sy < doc.height; sy++) {
    for (let sx = 0; sx < doc.width; sx++) {
      const idx0 = sy * doc.width + sx;
      if (visited[idx0]) continue;
      if (isBlocked(sx, sy)) {
        visited[idx0] = 1;
        continue;
      }

      // BFS flood fill
      const queue: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
      visited[idx0] = 1;
      const cells: Array<{ x: number; y: number }> = [];
      let touchesEdge = false;

      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        cells.push(cur);
        if (
          cur.x === 0 ||
          cur.y === 0 ||
          cur.x === doc.width - 1 ||
          cur.y === doc.height - 1
        ) {
          touchesEdge = true;
        }
        for (const [dx, dy] of DIRS) {
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (nx < 0 || ny < 0 || nx >= doc.width || ny >= doc.height) continue;
          const nIdx = ny * doc.width + nx;
          if (visited[nIdx] || isBlocked(nx, ny)) continue;
          visited[nIdx] = 1;
          queue.push({ x: nx, y: ny });
        }
      }

      // Only enclosed regions (not touching outer canvas boundary) count as ONI rooms
      if (touchesEdge || cells.length === 0) continue;

      let minX = doc.width;
      let maxX = 0;
      let minY = doc.height;
      let maxY = 0;
      let sumX = 0;
      let sumY = 0;
      let anchor = cells[0];

      const buildingUidSet = new Set<string>();
      const roomTags = new Set<BlueprintRoomTag>();
      const roomBuildingDefs: BlueprintBuildingDef[] = [];
      const roomLiquidCells = new Set<string>();
      const liquidMatCounts: Record<string, number> = {};

      for (const c of cells) {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.y > maxY) maxY = c.y;
        sumX += c.x;
        sumY += c.y;
        if (c.y < anchor.y || (c.y === anchor.y && c.x < anchor.x)) {
          anchor = c;
        }

        const k = cellKey(c.x, c.y);
        const liq = doc.liquids[k];
        if (liq) {
          roomLiquidCells.add(k);
          liquidMatCounts[liq.materialId] = (liquidMatCounts[liq.materialId] || 0) + 1;
        }

        const bList = cellBuildings.get(k);
        if (bList) {
          for (const b of bList) {
            if (!buildingUidSet.has(b.uid)) {
              buildingUidSet.add(b.uid);
              const d = defMap[b.defId];
              if (d) {
                roomBuildingDefs.push(d);
                if (d.roomTags) {
                  for (const t of d.roomTags) roomTags.add(t);
                }
              }
            }
          }
        }
      }

      // Compute largest contiguous liquid pool inside this room
      let maxLiquidPoolTiles = 0;
      const seenLiq = new Set<string>();
      for (const lk of roomLiquidCells) {
        if (seenLiq.has(lk)) continue;
        const p0 = parseCellKey(lk);
        const lq: Array<{ x: number; y: number }> = [p0];
        seenLiq.add(lk);
        let lHead = 0;
        while (lHead < lq.length) {
          const cur = lq[lHead++];
          for (const [dx, dy] of DIRS) {
            const nk = cellKey(cur.x + dx, cur.y + dy);
            if (roomLiquidCells.has(nk) && !seenLiq.has(nk)) {
              seenLiq.add(nk);
              lq.push({ x: cur.x + dx, y: cur.y + dy });
            }
          }
        }
        if (lq.length > maxLiquidPoolTiles) maxLiquidPoolTiles = lq.length;
      }

      let dominantLiquidId: string | undefined;
      let bestLiqCount = 0;
      for (const [mid, cnt] of Object.entries(liquidMatCounts)) {
        if (cnt > bestLiqCount) {
          bestLiqCount = cnt;
          dominantLiquidId = mid;
        }
      }

      const cls = classifyRoom(cells.length, roomTags, roomBuildingDefs);
      const roomIndex = rooms.length;
      const anchorKey = cellKey(anchor.x, anchor.y);

      for (const c of cells) {
        cellToRoomIndex[cellKey(c.x, c.y)] = roomIndex;
      }

      rooms.push({
        id: `room-${roomIndex + 1}`,
        anchorKey,
        cells,
        tileCount: cells.length,
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        centerX: sumX / cells.length,
        centerY: sumY / cells.length,
        roomType: cls.roomType,
        roomTypeName: cls.roomTypeName,
        maxRecommendedTiles: cls.maxRecommendedTiles,
        isOversized: cls.isOversized,
        liquidTileCount: roomLiquidCells.size,
        maxLiquidPoolTiles,
        dominantLiquidId,
        buildingUids: Array.from(buildingUidSet),
        notes: cls.notes,
      });
    }
  }

  // Detect all contiguous liquid pools across the entire blueprint (including open pools)
  const liquidPools: DetectedLiquidPool[] = [];
  const allLiquidKeys = Object.keys(doc.liquids);
  const visitedPool = new Set<string>();
  let totalLiquidMassKg = 0;

  for (const lk of allLiquidKeys) {
    totalLiquidMassKg += doc.liquids[lk].massKg || 0;
    if (visitedPool.has(lk)) continue;
    const p0 = parseCellKey(lk);
    const q: Array<{ x: number; y: number }> = [p0];
    visitedPool.add(lk);
    let head = 0;
    let massSum = 0;
    let sx = 0;
    let sy = 0;
    const matCount: Record<string, number> = {};
    let anyEnclosed = false;

    while (head < q.length) {
      const cur = q[head++];
      const ck = cellKey(cur.x, cur.y);
      const cell = doc.liquids[ck];
      if (cell) {
        massSum += cell.massKg || 0;
        matCount[cell.materialId] = (matCount[cell.materialId] || 0) + 1;
      }
      if (cellToRoomIndex[ck] !== undefined) anyEnclosed = true;
      sx += cur.x;
      sy += cur.y;
      for (const [dx, dy] of DIRS) {
        const nk = cellKey(cur.x + dx, cur.y + dy);
        if (doc.liquids[nk] && !visitedPool.has(nk)) {
          visitedPool.add(nk);
          q.push({ x: cur.x + dx, y: cur.y + dy });
        }
      }
    }

    let domMat = 'water';
    let bestCnt = -1;
    for (const [mid, cnt] of Object.entries(matCount)) {
      if (cnt > bestCnt) {
        bestCnt = cnt;
        domMat = mid;
      }
    }

    liquidPools.push({
      id: `pool-${liquidPools.length + 1}`,
      cells: q,
      tileCount: q.length,
      totalMassKg: massSum,
      dominantMaterialId: domMat,
      centerX: sx / q.length,
      centerY: sy / q.length,
      isEnclosed: anyEnclosed,
    });
  }

  return {
    rooms,
    cellToRoomIndex,
    liquidPools,
    totalLiquidTiles: allLiquidKeys.length,
    totalLiquidMassKg,
  };
}

export interface CritterRoomCapacityResult {
  critter: CritterSpec;
  tilesPerCritter: number;
  effectiveTiles: number;
  maxCritters: number;
  basisLabel: string;
  advisories: string[];
}

/**
 * Calculate maximum uncrowded critter ranching capacity for a detected room:
 * - Aquatic critters (e.g. Pacu, Jawbo, Seaquine, Merpip): uses contiguous liquid pool tiles!
 * - Terrestrial critters (e.g. Hatch, Drecko, Slickster, Pip, Puft): uses enclosed room tiles!
 */
export function computeCritterRoomCapacity(
  room: DetectedRoomInfo,
  critter: CritterSpec,
): CritterRoomCapacityResult {
  const tpc = Math.max(1, critter.tilesPerCritter || 12);
  const advisories: string[] = [];

  if (critter.isAquatic) {
    const poolTiles = room.maxLiquidPoolTiles;
    const maxCritters = Math.floor(poolTiles / tpc);
    if (poolTiles === 0) {
      advisories.push('房间内尚未铺设液池：请用「液体放置」工具绘制水池后估算水生养殖容量。');
    } else if (maxCritters === 0) {
      advisories.push(`连续液池仅 ${poolTiles} 格，低于单只水生动物所需的 ${tpc} 格。`);
    }
    return {
      critter,
      tilesPerCritter: tpc,
      effectiveTiles: poolTiles,
      maxCritters,
      basisLabel: `连续液池 ${poolTiles} 格 ÷ ${tpc} 格/只`,
      advisories,
    };
  }

  const maxCritters = Math.floor(room.tileCount / tpc);
  if (room.tileCount > 96) {
    advisories.push(`房间 ${room.tileCount} 格超过 96 格畜舍上限，无法获得照料站「温顺+愉快」加成。`);
  }
  if (room.roomType !== 'stable') {
    advisories.push('房间内未检测到照料站/修剪站，放置后即成立标准畜舍。');
  }

  return {
    critter,
    tilesPerCritter: tpc,
    effectiveTiles: room.tileCount,
    maxCritters,
    basisLabel: `房间净空 ${room.tileCount} 格 ÷ ${tpc} 格/只`,
    advisories,
  };
}
