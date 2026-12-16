import type { TimeUnit, WikiGraphEdge, WikiNodeType } from '../../types/oni';
import { formatRate } from '../../utils/calculations';
import { GRAPH_BASE_H, type PositionedGraphNode } from '../../utils/mindMapGraph';

export const NODE_STYLE: Record<
  WikiNodeType,
  { label: string; border: string; headerBg: string; accent: string }
> = {
  material: {
    label: '物质/矿石',
    border: 'var(--oni-oxygen)',
    headerBg: 'var(--oni-node-material-bg)',
    accent: 'var(--oni-oxygen)',
  },
  building: {
    label: '机器建筑',
    border: 'var(--oni-power)',
    headerBg: 'var(--oni-node-building-bg)',
    accent: 'var(--oni-power)',
  },
  critter: {
    label: '养殖动物',
    border: 'var(--oni-bio)',
    headerBg: 'var(--oni-node-critter-bg)',
    accent: 'var(--oni-bio)',
  },
  plant: {
    label: '种植植物',
    border: 'var(--oni-teal)',
    headerBg: 'var(--oni-node-plant-bg)',
    accent: 'var(--oni-teal)',
  },
  geyser: {
    label: '间歇泉/火山',
    border: 'var(--oni-mod)',
    headerBg: 'var(--oni-node-geyser-bg)',
    accent: 'var(--oni-mod)',
  },
};

export interface BaseEdgeLabel {
  edge: WikiGraphEdge;
  text: string;
  lines: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export interface PlacedEdgeLabel extends BaseEdgeLabel {
  highlighted: boolean;
}

export interface EdgeGeometryItem {
  edge: WikiGraphEdge;
  d: string;
  strokeColor: string;
  labelCandidate: BaseEdgeLabel;
}

/** Measure generous pixel width for mixed CJK + ASCII monospace text so edge labels NEVER clip or crowd. */
export function measureTextPx(text: string): number {
  let px = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    px += code > 255 ? 11.6 : 7.0;
  }
  return Math.ceil(px);
}

/** Wrap extra-long phase-change/note labels onto 2 clean centered lines so every yield label fits completely between columns. */
export function formatEdgeLabelBox(text: string): { lines: string[]; w: number; h: number } {
  const rawW = measureTextPx(text) + 22;
  if (rawW <= 192 || text.length <= 14) {
    return { lines: [text], w: Math.max(66, rawW), h: 22 };
  }
  const mid = Math.floor(text.length / 2);
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 3; i < text.length - 3; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '+' || ch === '/' || ch === '·' || ch === '(' || ch === '：') {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  const splitAt = bestIdx > 0 && bestDist <= Math.ceil(text.length * 0.35) ? bestIdx : mid;
  const line1 = text.slice(0, splitAt).trim();
  const line2 = text.slice(splitAt).trim();
  if (!line1 || !line2) {
    return { lines: [text], w: Math.max(66, rawW), h: 22 };
  }
  const maxLinePx = Math.max(measureTextPx(line1), measureTextPx(line2)) + 22;
  return {
    lines: [line1, line2],
    w: Math.max(76, maxLinePx),
    h: 35,
  };
}

/** Evaluate cubic Bézier curve at parameter t in [0, 1]. */
export function evalCubicBezier(
  t: number,
  x0: number,
  y0: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x3: number,
  y3: number,
): { x: number; y: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * x0 + 3 * mt2 * t * cx1 + 3 * mt * t2 * cx2 + t2 * t * x3,
    y: mt2 * mt * y0 + 3 * mt2 * t * cy1 + 3 * mt * t2 * cy2 + t2 * t * y3,
  };
}

/** Separate overlapping edge label boxes vertically so zero edge labels collide or cover each other. */
export function resolveLabelCollisions<T extends BaseEdgeLabel>(labels: T[]): T[] {
  const placed = labels.map((l) => ({ ...l }));
  placed.sort((a, b) => a.y - b.y || a.x - b.x);

  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 6;
        const minGapY = (a.h + b.h) / 2 + 4;
        const dy = b.y - a.y;
        if (overlapX && Math.abs(dy) < minGapY) {
          const push = (minGapY - Math.abs(dy)) / 2 + 1;
          if (dy >= 0) {
            a.y -= push;
            b.y += push;
          } else {
            a.y += push;
            b.y -= push;
          }
        }
      }
    }
  }
  return placed;
}

/**
 * Pure layout-dependent edge geometry computation (Bezier paths, multi-column obstacle-bypass rails,
 * and base label placement). Decoupled from hover/selection highlight state so hovering a node
 * triggers ZERO path or obstacle-bypass recalculation.
 */
export function computeEdgeGeometries(
  edges: WikiGraphEdge[],
  positions: Map<string, PositionedGraphNode>,
  timeUnit: TimeUnit,
): { items: EdgeGeometryItem[]; allResolvedLabels: BaseEdgeLabel[] } {
  const pairCount = new Map<string, number>();
  const pairSeen = new Map<string, number>();

  for (const edge of edges) {
    const key =
      edge.source < edge.target
        ? `${edge.source}|${edge.target}`
        : `${edge.target}|${edge.source}`;
    pairCount.set(key, (pairCount.get(key) || 0) + 1);
  }

  const items: EdgeGeometryItem[] = [];
  const allPositioned = Array.from(positions.values());
  const usedBypassLanes: Array<{ colStart: number; colEnd: number; y: number }> = [];

  for (const edge of edges) {
    const sPos = positions.get(edge.source);
    const tPos = positions.get(edge.target);
    if (!sPos || !tPos) continue;

    const pairKey =
      edge.source < edge.target
        ? `${edge.source}|${edge.target}`
        : `${edge.target}|${edge.source}`;
    const totalPair = pairCount.get(pairKey) || 1;
    const idxInPair = pairSeen.get(pairKey) || 0;
    pairSeen.set(pairKey, idxInPair + 1);
    const curveOffset = totalPair > 1 ? (idxInPair - (totalPair - 1) / 2) * 34 : 0;

    const isBackward = sPos.col >= tPos.col;
    let d = '';
    let labelPt = { x: 0, y: 0 };

    const fullText = edge.note
      ? edge.note
      : formatRate(edge.ratePerCycle, edge.materialId, timeUnit);
    const labelBox = formatEdgeLabelBox(fullText);

    if (isBackward) {
      const x1 = sPos.x + sPos.w / 2;
      const y1 = sPos.y + sPos.h;
      const x2 = tPos.x + tPos.w / 2;
      const y2 = tPos.y + tPos.h;
      const arcDrop = Math.max(y1, y2) + 58 + Math.abs(curveOffset);
      d = `M ${x1} ${y1} C ${x1} ${arcDrop}, ${x2} ${arcDrop}, ${x2} ${y2}`;
      labelPt = evalCubicBezier(0.5, x1, y1, x1, arcDrop, x2, arcDrop, x2, y2);
    } else {
      const x1 = sPos.x + sPos.w;
      const y1 = sPos.y + Math.min(sPos.h - 14, Math.round(GRAPH_BASE_H * 0.62));
      const x2 = tPos.x;
      const y2 = tPos.y + Math.min(tPos.h - 14, Math.round(GRAPH_BASE_H * 0.62));
      const colSpan = tPos.col - sPos.col;

      let routedViaBypass = false;
      if (colSpan >= 2) {
        const midObstacles = allPositioned.filter((p) => p.col > sPos.col && p.col < tPos.col);
        const isBlocked = midObstacles.some((obs) => {
          const obsCenterX = obs.x + obs.w / 2;
          const frac = Math.max(0, Math.min(1, (obsCenterX - x1) / Math.max(1, x2 - x1)));
          const directY = y1 + (y2 - y1) * frac;
          return directY >= obs.y - 24 && directY <= obs.y + obs.h + 24;
        });

        if (isBlocked && midObstacles.length > 0) {
          const intervals = midObstacles
            .map((obs) => ({ start: obs.y - 26, end: obs.y + obs.h + 26 }))
            .sort((a, b) => a.start - b.start);
          const merged: Array<{ start: number; end: number }> = [];
          for (const iv of intervals) {
            const last = merged[merged.length - 1];
            if (!last || iv.start > last.end + 10) {
              merged.push({ ...iv });
            } else {
              last.end = Math.max(last.end, iv.end);
            }
          }

          const candidateLanes: number[] = [];
          const topLane = merged[0].start - 14;
          if (topLane >= 22) candidateLanes.push(topLane);
          for (let i = 0; i < merged.length - 1; i++) {
            const gapTop = merged[i].end;
            const gapBottom = merged[i + 1].start;
            if (gapBottom - gapTop >= 12) {
              candidateLanes.push((gapTop + gapBottom) / 2);
            }
          }
          candidateLanes.push(merged[merged.length - 1].end + 14);

          const idealY = (y1 + y2) / 2 + curveOffset;
          let bestLane = candidateLanes[0];
          let bestDist = Infinity;
          for (const cand of candidateLanes) {
            const crowding = usedBypassLanes.filter(
              (u) =>
                u.colStart < tPos.col &&
                u.colEnd > sPos.col &&
                Math.abs(u.y - cand) < 22,
            ).length;
            const dist = Math.abs(cand - idealY) + crowding * 45;
            if (dist < bestDist) {
              bestDist = dist;
              bestLane = cand;
            }
          }

          const sameRailCount = usedBypassLanes.filter(
            (u) =>
              u.colStart < tPos.col &&
              u.colEnd > sPos.col &&
              Math.abs(u.y - bestLane) < 18,
          ).length;
          const goingUp = bestLane < (y1 + y2) / 2;
          let laneY = bestLane + (goingUp ? -sameRailCount * 22 : sameRailCount * 22);
          if (laneY < 20) {
            laneY = merged[merged.length - 1].end + 14 + sameRailCount * 22;
          }
          usedBypassLanes.push({ colStart: sPos.col, colEnd: tPos.col, y: laneY });

          const portShift = laneY < (y1 + y2) / 2 ? -9 : 9;
          const sy = Math.max(sPos.y + 24, Math.min(sPos.y + sPos.h - 10, y1 + portShift));
          const ty = Math.max(tPos.y + 24, Math.min(tPos.y + tPos.h - 10, y2 + portShift));
          const railStart = x1 + 108;
          const railEnd = x2 - 108;

          d = `M ${x1} ${sy} C ${x1 + 58} ${sy}, ${x1 + 48} ${laneY}, ${railStart} ${laneY} L ${railEnd} ${laneY} C ${x2 - 48} ${laneY}, ${x2 - 58} ${ty}, ${x2} ${ty}`;
          labelPt = { x: (railStart + railEnd) / 2, y: laneY };
          routedViaBypass = true;
        }
      }

      if (!routedViaBypass) {
        const dx = Math.max(64, (x2 - x1) * 0.42);
        const cx1 = x1 + dx;
        const cy1 = y1 + curveOffset;
        const cx2 = x2 - dx;
        const cy2 = y2 + curveOffset;
        d = `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
        const tVal =
          totalPair > 1 ? 0.42 + (idxInPair / Math.max(1, totalPair - 1)) * 0.16 : 0.5;
        labelPt = evalCubicBezier(tVal, x1, y1, cx1, cy1, cx2, cy2, x2, y2);

        const minX = x1 + labelBox.w / 2 + 4;
        const maxX = x2 - labelBox.w / 2 - 4;
        if (minX <= maxX) {
          labelPt.x = Math.max(minX, Math.min(maxX, labelPt.x));
        } else {
          labelPt.x = (x1 + x2) / 2;
        }
      }
    }

    const strokeColor =
      edge.relation === 'produces'
        ? '#00E676'
        : edge.relation === 'grazes'
          ? '#2DD4BF'
          : edge.relation === 'phase_change'
            ? '#A78BFA'
            : edge.relation === 'mutates'
              ? '#F472B6'
              : '#00D2FF';

    items.push({
      edge,
      d,
      strokeColor,
      labelCandidate: {
        edge,
        text: fullText,
        lines: labelBox.lines,
        x: labelPt.x,
        y: labelPt.y,
        w: labelBox.w,
        h: labelBox.h,
        color: strokeColor,
      },
    });
  }

  const allResolvedLabels = resolveLabelCollisions(items.map((it) => it.labelCandidate));
  return { items, allResolvedLabels };
}
