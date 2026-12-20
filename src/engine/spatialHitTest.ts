import {
  CubicBounds,
  Vec2,
  closestPointOnCubic,
  flattenCubic,
  pathDataToCubicSegments,
} from './bezierMath';
import { VectorDocument, VectorObject } from './types';

export interface HitResult {
  nodeId: string;
  part: 'handle' | 'anchor' | 'stroke' | 'fill';
  segmentIndex?: number;
  anchorIndex?: number;
  t?: number;
  distanceWorld: number;
}

export interface NodeAABB extends CubicBounds {
  nodeId: string;
}

/**
 * Lightweight Grid-Bucket Spatial Index storing world-space AABBs per nodeId.
 * Supports O(1)-amortized incremental updates (upsertNode / removeNode / patchNodes)
 * so pointer-move hit-testing stays responsive at 60fps/120fps across thousands of nodes.
 */
export class SpatialGridBucketIndex {
  private readonly cellSize: number;
  private readonly buckets = new Map<string, Set<string>>();
  private readonly nodeBounds = new Map<string, NodeAABB>();
  private readonly nodeCells = new Map<string, string[]>();

  constructor(cellSize = 256) {
    this.cellSize = Math.max(32, cellSize);
  }

  private getCellKeys(b: CubicBounds): string[] {
    const x0 = Math.floor(b.minX / this.cellSize);
    const y0 = Math.floor(b.minY / this.cellSize);
    const x1 = Math.floor(b.maxX / this.cellSize);
    const y1 = Math.floor(b.maxY / this.cellSize);
    const keys: string[] = [];
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        keys.push(`${cx}:${cy}`);
      }
    }
    return keys;
  }

  upsertNode(nodeId: string, bounds: CubicBounds): void {
    this.removeNode(nodeId);
    const entry: NodeAABB = { nodeId, ...bounds };
    this.nodeBounds.set(nodeId, entry);
    const keys = this.getCellKeys(bounds);
    this.nodeCells.set(nodeId, keys);
    for (const k of keys) {
      let set = this.buckets.get(k);
      if (!set) {
        set = new Set<string>();
        this.buckets.set(k, set);
      }
      set.add(nodeId);
    }
  }

  removeNode(nodeId: string): void {
    const oldKeys = this.nodeCells.get(nodeId);
    if (oldKeys) {
      for (const k of oldKeys) {
        const set = this.buckets.get(k);
        if (set) {
          set.delete(nodeId);
          if (set.size === 0) this.buckets.delete(k);
        }
      }
      this.nodeCells.delete(nodeId);
    }
    this.nodeBounds.delete(nodeId);
  }

  /** Incrementally update only affected nodeIds after a transform or edit command. */
  patchNodes(entries: Array<{ nodeId: string; bounds: CubicBounds | null }>): void {
    for (const item of entries) {
      if (!item.bounds) this.removeNode(item.nodeId);
      else this.upsertNode(item.nodeId, item.bounds);
    }
  }

  clear(): void {
    this.buckets.clear();
    this.nodeBounds.clear();
    this.nodeCells.clear();
  }

  rebuild(entries: Array<{ nodeId: string; bounds: CubicBounds }>): void {
    this.clear();
    for (const e of entries) {
      this.upsertNode(e.nodeId, e.bounds);
    }
  }

  getNodeCount(): number {
    return this.nodeBounds.size;
  }

  getBounds(nodeId: string): NodeAABB | undefined {
    return this.nodeBounds.get(nodeId);
  }

  queryPoint(pt: Vec2, tolWorld = 0): string[] {
    return this.queryRect({
      minX: pt.x - tolWorld,
      minY: pt.y - tolWorld,
      maxX: pt.x + tolWorld,
      maxY: pt.y + tolWorld,
    });
  }

  queryRect(rect: CubicBounds): string[] {
    const keys = this.getCellKeys(rect);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const k of keys) {
      const set = this.buckets.get(k);
      if (!set) continue;
      for (const id of set) {
        if (seen.has(id)) continue;
        seen.add(id);
        const b = this.nodeBounds.get(id);
        if (!b) continue;
        if (
          b.maxX >= rect.minX &&
          b.minX <= rect.maxX &&
          b.maxY >= rect.minY &&
          b.minY <= rect.maxY
        ) {
          out.push(id);
        }
      }
    }
    return out;
  }
}

/**
 * Convert screen-space hit radius (6px Windows desktop, 14px Android touch) to world-space units.
 */
export function getWorldHitTolerance(
  zoom: number,
  options: { isTouch?: boolean; hitRadiusPx?: number } = {}
): number {
  const screenPx = options.hitRadiusPx ?? (options.isTouch ? 14 : 6);
  return screenPx / Math.max(0.05, zoom);
}

/**
 * Point-in-polygon check supporting both non-zero winding and even-odd fill rules.
 */
export function isPointInPolygonWinding(
  pt: Vec2,
  poly: Vec2[],
  rule: 'nonzero' | 'evenodd' = 'nonzero'
): boolean {
  if (poly.length < 3) return false;
  if (rule === 'evenodd') {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;
      const intersect =
        yi > pt.y !== yj > pt.y &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  let winding = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const cross = (b.x - a.x) * (pt.y - a.y) - (pt.x - a.x) * (b.y - a.y);
    if (a.y <= pt.y) {
      if (b.y > pt.y && cross > 0) winding += 1;
    } else if (b.y <= pt.y && cross < 0) {
      winding -= 1;
    }
  }
  return winding !== 0;
}

export function computeObjectWorldAABB(obj: VectorObject, parentOffset: Vec2 = { x: 0, y: 0 }): CubicBounds {
  const pad = obj.stroke.type !== 'none' ? obj.stroke.width / 2 : 0;
  const x = parentOffset.x + obj.x;
  const y = parentOffset.y + obj.y;
  return {
    minX: x - pad,
    minY: y - pad,
    maxX: x + obj.width + pad,
    maxY: y + obj.height + pad,
  };
}

export function buildSpatialGridFromDocument(
  doc: VectorDocument,
  cellSize = 256
): SpatialGridBucketIndex {
  const index = new SpatialGridBucketIndex(cellSize);
  const entries: Array<{ nodeId: string; bounds: CubicBounds }> = [];
  for (const obj of Object.values(doc.objects)) {
    if (!obj.visible) continue;
    entries.push({ nodeId: obj.id, bounds: computeObjectWorldAABB(obj) });
  }
  index.rebuild(entries);
  return index;
}

export interface HitTestOptions {
  zoom: number;
  isTouch?: boolean;
  hitRadiusPx?: number;
  directSelect?: boolean;
  selectedIds?: string[];
  fillRule?: 'nonzero' | 'evenodd';
}

/**
 * Illustrator-style 4-Tier Hit-Testing Priority Engine:
 *   Tier 1: Control Handles & Anchor Points (selected paths in Direct Selection mode)
 *   Tier 2: Stroke / Edge (strokeWidth / 2 + tolWorld using exact closestPointOnCubic)
 *   Tier 3: Fill / Interior (nonzero winding or even-odd rule)
 *   Tier 4: Marquee queries via `queryMarqueeCandidates`
 */
export function hitTestDocument(
  doc: VectorDocument,
  index: SpatialGridBucketIndex,
  pt: Vec2,
  opts: HitTestOptions
): HitResult | null {
  const tolWorld = getWorldHitTolerance(opts.zoom, {
    isTouch: opts.isTouch,
    hitRadiusPx: opts.hitRadiusPx,
  });

  // Tier 1: Handles & Anchors on selected paths in Direct Selection mode
  if (opts.directSelect && opts.selectedIds && opts.selectedIds.length > 0) {
    let bestHandle: HitResult | null = null;
    let bestAnchor: HitResult | null = null;

    for (const id of opts.selectedIds) {
      const obj = doc.objects[id];
      if (!obj || !obj.visible || !obj.pathData) continue;
      for (let i = 0; i < obj.pathData.points.length; i += 1) {
        const a = obj.pathData.points[i];
        const ax = obj.x + a.x;
        const ay = obj.y + a.y;

        if (a.inHandle) {
          const d = Math.hypot(pt.x - (ax + a.inHandle.dx), pt.y - (ay + a.inHandle.dy));
          if (d <= tolWorld && (!bestHandle || d < bestHandle.distanceWorld)) {
            bestHandle = { nodeId: obj.id, part: 'handle', anchorIndex: i, distanceWorld: d };
          }
        }
        if (a.outHandle) {
          const d = Math.hypot(pt.x - (ax + a.outHandle.dx), pt.y - (ay + a.outHandle.dy));
          if (d <= tolWorld && (!bestHandle || d < bestHandle.distanceWorld)) {
            bestHandle = { nodeId: obj.id, part: 'handle', anchorIndex: i, distanceWorld: d };
          }
        }

        const ad = Math.hypot(pt.x - ax, pt.y - ay);
        if (ad <= tolWorld && (!bestAnchor || ad < bestAnchor.distanceWorld)) {
          bestAnchor = { nodeId: obj.id, part: 'anchor', anchorIndex: i, distanceWorld: ad };
        }
      }
    }
    if (bestHandle) return bestHandle;
    if (bestAnchor) return bestAnchor;
  }

  // Broad-phase candidate query
  const candidates = index.queryPoint(pt, tolWorld);
  if (candidates.length === 0) return null;

  // Build paint-order lookup (topmost drawn wins ties)
  const zOrder = new Map<string, number>();
  let z = 0;
  for (const layer of doc.layers) {
    if (!layer.visible || layer.locked) continue;
    for (const oid of layer.objectIds) {
      zOrder.set(oid, z);
      z += 1;
    }
  }
  candidates.sort((a, b) => (zOrder.get(b) ?? -1) - (zOrder.get(a) ?? -1));

  // Tier 2: Stroke / Edge
  let bestStroke: HitResult | null = null;
  for (const id of candidates) {
    const obj = doc.objects[id];
    if (!obj || !obj.visible || obj.locked) continue;
    const strokeHalf = obj.stroke.type !== 'none' ? obj.stroke.width / 2 : 0;
    const edgeTol = strokeHalf + tolWorld;

    if (obj.pathData && obj.pathData.points.length >= 2) {
      const segs = pathDataToCubicSegments(obj.pathData, { x: obj.x, y: obj.y });
      for (let sIdx = 0; sIdx < segs.length; sIdx += 1) {
        const closest = closestPointOnCubic(segs[sIdx], pt, 16);
        if (closest.dist <= edgeTol && (!bestStroke || closest.dist < bestStroke.distanceWorld)) {
          bestStroke = {
            nodeId: obj.id,
            part: 'stroke',
            segmentIndex: sIdx,
            t: closest.t,
            distanceWorld: closest.dist,
          };
        }
      }
    } else if (strokeHalf > 0) {
      const dLeft = Math.abs(pt.x - obj.x);
      const dRight = Math.abs(pt.x - (obj.x + obj.width));
      const dTop = Math.abs(pt.y - obj.y);
      const dBot = Math.abs(pt.y - (obj.y + obj.height));
      const withinX = pt.x >= obj.x - edgeTol && pt.x <= obj.x + obj.width + edgeTol;
      const withinY = pt.y >= obj.y - edgeTol && pt.y <= obj.y + obj.height + edgeTol;
      if (withinX && withinY) {
        const d = Math.min(dLeft, dRight, dTop, dBot);
        if (d <= edgeTol && (!bestStroke || d < bestStroke.distanceWorld)) {
          bestStroke = { nodeId: obj.id, part: 'stroke', distanceWorld: d };
        }
      }
    }
  }
  if (bestStroke) return bestStroke;

  // Tier 3: Fill / Interior
  for (const id of candidates) {
    const obj = doc.objects[id];
    if (!obj || !obj.visible || obj.locked) continue;
    if (obj.fill.type === 'none' && obj.type !== 'image' && obj.type !== 'text') continue;

    if (obj.pathData && obj.pathData.closed && obj.pathData.points.length >= 3) {
      const segs = pathDataToCubicSegments(obj.pathData, { x: obj.x, y: obj.y });
      const poly: Vec2[] = [];
      for (const s of segs) {
        const pts = flattenCubic(s, Math.max(0.75, tolWorld * 0.5), 6);
        for (let k = 0; k < pts.length - 1; k += 1) poly.push(pts[k]);
      }
      if (isPointInPolygonWinding(pt, poly, opts.fillRule ?? 'nonzero')) {
        return { nodeId: obj.id, part: 'fill', distanceWorld: 0 };
      }
    } else if (
      pt.x >= obj.x &&
      pt.x <= obj.x + obj.width &&
      pt.y >= obj.y &&
      pt.y <= obj.y + obj.height
    ) {
      return { nodeId: obj.id, part: 'fill', distanceWorld: 0 };
    }
  }

  return null;
}

/**
 * Tier 4: Marquee query using the spatial grid index with exact contain/intersect check.
 */
export function queryMarqueeCandidates(
  index: SpatialGridBucketIndex,
  doc: VectorDocument,
  marquee: CubicBounds,
  mode: 'intersect' | 'contain' = 'intersect'
): string[] {
  const candidates = index.queryRect(marquee);
  return candidates.filter((id) => {
    const obj = doc.objects[id];
    if (!obj || !obj.visible || obj.locked) return false;
    if (mode === 'contain') {
      return (
        obj.x >= marquee.minX &&
        obj.y >= marquee.minY &&
        obj.x + obj.width <= marquee.maxX &&
        obj.y + obj.height <= marquee.maxY
      );
    }
    return (
      obj.x + obj.width >= marquee.minX &&
      obj.x <= marquee.maxX &&
      obj.y + obj.height >= marquee.minY &&
      obj.y <= marquee.maxY
    );
  });
}
