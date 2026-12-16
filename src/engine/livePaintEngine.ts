import { pointInPolygon } from './booleanOps';
import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import {
  nextId,
  normalizePathToOrigin,
  samplePathToPolyline,
  shapeToPathData,
} from './pathEngine';
import { LivePaintGroupData, LivePaintRegion, PathData, Point2D, VectorObject } from './types';

interface RawSeg {
  a: Point2D;
  b: Point2D;
}

function quantKey(p: Point2D, snap = 1.5): string {
  return `${Math.round(p.x / snap) * snap},${Math.round(p.y / snap) * snap}`;
}

function segIntersectParam(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D
): { t: number; u: number; point: Point2D } | null {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-7) return null;
  const qpx = c.x - a.x;
  const qpy = c.y - a.y;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;
  if (t >= -1e-4 && t <= 1 + 1e-4 && u >= -1e-4 && u <= 1 + 1e-4) {
    return {
      t: Math.max(0, Math.min(1, t)),
      u: Math.max(0, Math.min(1, u)),
      point: { x: a.x + t * rX, y: a.y + t * rY },
    };
  }
  return null;
}

function extractWorldSegments(objects: VectorObject[], gapTolerance: number): RawSeg[] {
  const segs: RawSeg[] = [];
  const rawEndpoints: Point2D[] = [];

  for (const obj of objects) {
    if (obj.type === 'group' || obj.type === 'image' || obj.type === 'text') continue;
    const pd = shapeToPathData(obj);
    const localPts = samplePathToPolyline(pd, 10);
    if (localPts.length < 2) continue;
    const cx = obj.width / 2;
    const cy = obj.height / 2;
    const rad = ((obj.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const sx = obj.scaleX ?? 1;
    const sy = obj.scaleY ?? 1;
    const worldPts = localPts.map((pt) => {
      const dx = (pt.x - cx) * sx;
      const dy = (pt.y - cy) * sy;
      return {
        x: obj.x + cx + dx * cos - dy * sin,
        y: obj.y + cy + dx * sin + dy * cos,
      };
    });

    const count = pd.closed ? worldPts.length : worldPts.length - 1;
    for (let i = 0; i < count; i++) {
      const a = worldPts[i];
      const b = worldPts[(i + 1) % worldPts.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 0.5) {
        segs.push({ a, b });
      }
    }
    if (!pd.closed && worldPts.length >= 2) {
      rawEndpoints.push(worldPts[0], worldPts[worldPts.length - 1]);
    }
  }

  // Gap detection: bridge nearly-touching open endpoints within gapTolerance
  if (gapTolerance > 0 && rawEndpoints.length >= 2) {
    for (let i = 0; i < rawEndpoints.length; i++) {
      let bestDist = gapTolerance;
      let bestTarget: Point2D | null = null;
      for (let j = i + 1; j < rawEndpoints.length; j++) {
        const d = Math.hypot(rawEndpoints[j].x - rawEndpoints[i].x, rawEndpoints[j].y - rawEndpoints[i].y);
        if (d > 0.5 && d <= bestDist) {
          bestDist = d;
          bestTarget = rawEndpoints[j];
        }
      }
      if (bestTarget) {
        segs.push({ a: rawEndpoints[i], b: bestTarget });
      }
    }
  }

  return segs;
}

function signedArea(poly: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function polygonCentroid(poly: Point2D[]): Point2D {
  let sx = 0;
  let sy = 0;
  for (const p of poly) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / Math.max(1, poly.length), y: sy / Math.max(1, poly.length) };
}

/**
 * Planar arrangement face extraction for Live Paint Bucket:
 * Subdivides intersecting segments into planar regions & extracts bounded faces.
 */
export function buildLivePaintRegionsFromObjects(
  objects: VectorObject[],
  gapSize: 'small' | 'medium' | 'large' = 'medium'
): LivePaintGroupData {
  const gapTol = gapSize === 'large' ? 24 : gapSize === 'medium' ? 12 : 4;
  const rawSegs = extractWorldSegments(objects, gapTol);
  if (rawSegs.length < 3) {
    return { gapSize, regions: [] };
  }

  // Compute all pairwise intersections to split segments cleanly at crossings
  const splitParams: number[][] = rawSegs.map(() => [0, 1]);
  for (let i = 0; i < rawSegs.length; i++) {
    for (let j = i + 1; j < rawSegs.length; j++) {
      const hit = segIntersectParam(rawSegs[i].a, rawSegs[i].b, rawSegs[j].a, rawSegs[j].b);
      if (hit) {
        splitParams[i].push(hit.t);
        splitParams[j].push(hit.u);
      }
    }
  }

  // Build vertex map and directed half-edges
  const vertices = new Map<string, Point2D>();
  const adj = new Map<string, Array<{ to: string; angle: number; used: boolean }>>();
  const edgePairSet = new Set<string>();

  const registerVertex = (p: Point2D): string => {
    const k = quantKey(p, 1.5);
    if (!vertices.has(k)) vertices.set(k, p);
    return k;
  };

  for (let i = 0; i < rawSegs.length; i++) {
    const seg = rawSegs[i];
    const ts = Array.from(new Set(splitParams[i].map((t) => Math.round(t * 10000) / 10000))).sort((a, b) => a - b);
    for (let k = 0; k < ts.length - 1; k++) {
      const t0 = ts[k];
      const t1 = ts[k + 1];
      if (t1 - t0 < 1e-4) continue;
      const p0 = { x: seg.a.x + (seg.b.x - seg.a.x) * t0, y: seg.a.y + (seg.b.y - seg.a.y) * t0 };
      const p1 = { x: seg.a.x + (seg.b.x - seg.a.x) * t1, y: seg.a.y + (seg.b.y - seg.a.y) * t1 };
      const u = registerVertex(p0);
      const v = registerVertex(p1);
      if (u === v) continue;
      const pairKey = u < v ? `${u}|${v}` : `${v}|${u}`;
      if (edgePairSet.has(pairKey)) continue;
      edgePairSet.add(pairKey);

      const pu = vertices.get(u)!;
      const pv = vertices.get(v)!;
      const angUV = Math.atan2(pv.y - pu.y, pv.x - pu.x);
      const angVU = Math.atan2(pu.y - pv.y, pu.x - pv.x);
      if (!adj.has(u)) adj.set(u, []);
      if (!adj.has(v)) adj.set(v, []);
      adj.get(u)!.push({ to: v, angle: angUV, used: false });
      adj.get(v)!.push({ to: u, angle: angVU, used: false });
    }
  }

  for (const list of adj.values()) {
    list.sort((a, b) => a.angle - b.angle);
  }

  const regions: LivePaintRegion[] = [];
  const faceSignatures = new Set<string>();

  for (const [startU, edges] of adj.entries()) {
    for (const startEdge of edges) {
      if (startEdge.used) continue;
      const cycleKeys: string[] = [startU];
      let prev = startU;
      let curr = startEdge.to;
      startEdge.used = true;
      let guard = 0;
      let valid = false;

      while (guard < 400) {
        guard++;
        if (curr === startU) {
          valid = true;
          break;
        }
        cycleKeys.push(curr);
        const list = adj.get(curr);
        if (!list || list.length === 0) break;
        const backIdx = list.findIndex((e) => e.to === prev);
        if (backIdx === -1) break;
        // Turn sharpest left (next edge counter-clockwise in screen space)
        const nextIdx = (backIdx - 1 + list.length) % list.length;
        const chosen = list[nextIdx];
        if (chosen.used) break;
        chosen.used = true;
        prev = curr;
        curr = chosen.to;
      }

      if (!valid || cycleKeys.length < 3) continue;
      const poly = cycleKeys.map((k) => vertices.get(k)!);
      const area = signedArea(poly);
      // Keep bounded interior faces (negative or positive orientation with non-huge area; discard outer unbounded face)
      if (Math.abs(area) < 16) continue;
      if (area < 0) continue; // Only clockwise/CCW interior orientation depending on Y-down SVG winding

      const sig = [...cycleKeys].sort().join('|');
      if (faceSignatures.has(sig)) continue;
      faceSignatures.add(sig);

      const pd: PathData = {
        closed: true,
        points: poly.map((p) => ({
          id: nextId('lpp'),
          x: Math.round(p.x * 100) / 100,
          y: Math.round(p.y * 100) / 100,
          pointType: 'corner' as const,
        })),
      };
      regions.push({
        id: nextId('lpr'),
        pathData: pd,
        fillColor: 'none',
        seedPoint: polygonCentroid(poly),
      });
    }
  }

  return { gapSize, regions };
}

/**
 * Flood-fills whichever planar Live Paint face contains `worldPt`.
 */
export function paintLivePaintRegionAtPoint(
  livePaint: LivePaintGroupData,
  worldPt: Point2D,
  fillColor: string
): { updated: LivePaintGroupData; hitRegionId: string | null } {
  let hitRegionId: string | null = null;
  const nextRegions = livePaint.regions.map((r) => {
    const poly = r.pathData.points.map((p) => ({ x: p.x, y: p.y }));
    if (!hitRegionId && pointInPolygon(worldPt, poly)) {
      hitRegionId = r.id;
      return { ...r, fillColor };
    }
    return r;
  });
  return {
    updated: { ...livePaint, regions: nextRegions },
    hitRegionId,
  };
}

/**
 * Expands a Live Paint Group's painted regions + source strokes into standard editable VectorObjects.
 */
export function expandLivePaintGroupToObjects(
  groupObj: VectorObject,
  children: VectorObject[]
): VectorObject[] {
  const out: VectorObject[] = [];
  if (groupObj.livePaint) {
    for (let i = 0; i < groupObj.livePaint.regions.length; i++) {
      const reg = groupObj.livePaint.regions[i];
      if (!reg.fillColor || reg.fillColor === 'none') continue;
      const norm = normalizePathToOrigin(reg.pathData);
      out.push(
        createVectorObject('path', groupObj.layerId, {
          name: `Painted Face ${i + 1}`,
          x: groupObj.x + norm.offsetX,
          y: groupObj.y + norm.offsetY,
          width: norm.width,
          height: norm.height,
          fill: createDefaultFill({ color: reg.fillColor }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
          pathData: norm.normalized,
        })
      );
    }
  }
  for (const ch of children) {
    const copy = structuredClone(ch);
    copy.id = nextId('obj');
    copy.parentId = null;
    copy.x += groupObj.x;
    copy.y += groupObj.y;
    out.push(copy);
  }
  return out;
}
