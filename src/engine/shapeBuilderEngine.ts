import {
  buildCompoundOrSingleResult,
  clipTwoPolygons,
  objectToWorldPolygon,
  pointInPolygon,
  polygonToNormalizedPath,
  PathfinderResult,
} from './booleanOps';
import { pathDataToSvgD } from './pathEngine';
import { Point2D, VectorObject } from './types';

export type ShapeBuilderMode = 'merge' | 'subtract' | 'extract';

export interface ShapeBuilderRegion {
  id: string;
  /** World-space outer polygon */
  poly: Point2D[];
  /** World-space holes inside this region (if any) */
  holes: Point2D[][];
  /** Precomputed world-space SVG path data for fast overlay rendering */
  svgD: string;
  /** Centroid for hit disambiguation and labels */
  centroid: Point2D;
  /** Signed positive area in px^2 */
  area: number;
  /** Source object IDs contributing to this region (front-most last) */
  sourceIds: string[];
  /** Style template taken from top-most contributing object */
  sourceStyleObj: VectorObject;
}

function polygonAreaAbs(poly: Point2D[]): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

function polygonCentroid(poly: Point2D[]): Point2D {
  if (poly.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of poly) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / poly.length, y: sy / poly.length };
}

function bboxOfPoly(poly: Point2D[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function bboxesOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number }
): boolean {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

function polyToWorldSvgD(outer: Point2D[], holes: Point2D[][]): string {
  const toD = (pts: Point2D[]) => {
    if (pts.length < 3) return '';
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} ` + pts.slice(1).map((p) => `L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') + ' Z';
  };
  return [toD(outer), ...holes.map(toD)].filter(Boolean).join(' ');
}

function clipPolyAgainstRegion(
  target: { poly: Point2D[]; holes: Point2D[][]; sourceIds: string[]; sourceStyleObj: VectorObject },
  cutterPoly: Point2D[],
  cutterObj: VectorObject,
  minArea: number
): Array<{ poly: Point2D[]; holes: Point2D[][]; sourceIds: string[]; sourceStyleObj: VectorObject }> {
  const results: Array<{ poly: Point2D[]; holes: Point2D[][]; sourceIds: string[]; sourceStyleObj: VectorObject }> = [];
  const tBox = bboxOfPoly(target.poly);
  const cBox = bboxOfPoly(cutterPoly);
  if (!bboxesOverlap(tBox, cBox)) {
    return [target];
  }

  // Outside portion (target - cutter)
  const diff = clipTwoPolygons(target.poly, cutterPoly, 'diff');
  for (const out of diff.outers) {
    if (polygonAreaAbs(out) < minArea) continue;
    const nestedHoles = [...target.holes, ...diff.holes].filter((h) => {
      if (polygonAreaAbs(h) < minArea) return false;
      const c = polygonCentroid(h);
      return pointInPolygon(c, out);
    });
    results.push({
      poly: out,
      holes: nestedHoles,
      sourceIds: [...target.sourceIds],
      sourceStyleObj: target.sourceStyleObj,
    });
  }

  // Inside portion (target ∩ cutter)
  const inter = clipTwoPolygons(target.poly, cutterPoly, 'intersect');
  for (const out of inter.outers) {
    if (polygonAreaAbs(out) < minArea) continue;
    const nestedHoles = [...target.holes, ...inter.holes].filter((h) => {
      if (polygonAreaAbs(h) < minArea) return false;
      const c = polygonCentroid(h);
      return pointInPolygon(c, out);
    });
    results.push({
      poly: out,
      holes: nestedHoles,
      sourceIds: target.sourceIds.includes(cutterObj.id) ? [...target.sourceIds] : [...target.sourceIds, cutterObj.id],
      sourceStyleObj: cutterObj,
    });
  }

  return results;
}

/**
 * Decomposes overlapping vector objects into non-overlapping planar sub-regions
 * suitable for an interactive Adobe Illustrator-style Shape Builder tool.
 */
export function computeShapeBuilderRegions(objects: VectorObject[], minArea = 6): ShapeBuilderRegion[] {
  const eligible = objects.filter(
    (o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && o.type !== 'line'
  );
  if (eligible.length === 0) return [];

  // Limit count so real-time hover stays instant on huge selections
  const pool = eligible.slice(0, 8).map((obj) => ({
    obj,
    poly: objectToWorldPolygon(obj),
  })).filter((entry) => entry.poly.length >= 3 && polygonAreaAbs(entry.poly) >= minArea);

  if (pool.length === 0) return [];

  type WorkingRegion = {
    poly: Point2D[];
    holes: Point2D[][];
    sourceIds: string[];
    sourceStyleObj: VectorObject;
  };

  let regions: WorkingRegion[] = [
    {
      poly: pool[0].poly,
      holes: [],
      sourceIds: [pool[0].obj.id],
      sourceStyleObj: pool[0].obj,
    },
  ];

  for (let i = 1; i < pool.length; i++) {
    const next = pool[i];
    const nextRegions: WorkingRegion[] = [];

    // 1. Split existing regions by the new shape
    let remainingNew: WorkingRegion[] = [
      {
        poly: next.poly,
        holes: [],
        sourceIds: [next.obj.id],
        sourceStyleObj: next.obj,
      },
    ];

    for (const reg of regions) {
      const split = clipPolyAgainstRegion(reg, next.poly, next.obj, minArea);
      nextRegions.push(...split);

      // Subtract existing region from remaining portion of the new shape
      const nextRem: WorkingRegion[] = [];
      for (const rem of remainingNew) {
        if (!bboxesOverlap(bboxOfPoly(rem.poly), bboxOfPoly(reg.poly))) {
          nextRem.push(rem);
          continue;
        }
        const diff = clipTwoPolygons(rem.poly, reg.poly, 'diff');
        for (const out of diff.outers) {
          if (polygonAreaAbs(out) < minArea) continue;
          const holes = [...rem.holes, ...diff.holes].filter((h) => polygonAreaAbs(h) >= minArea && pointInPolygon(polygonCentroid(h), out));
          nextRem.push({
            poly: out,
            holes,
            sourceIds: [next.obj.id],
            sourceStyleObj: next.obj,
          });
        }
      }
      remainingNew = nextRem;
    }

    nextRegions.push(...remainingNew);
    regions = nextRegions;

    // Guard against combinatorial blowup on complex curves
    if (regions.length > 64) {
      regions = regions
        .sort((a, b) => polygonAreaAbs(b.poly) - polygonAreaAbs(a.poly))
        .slice(0, 64);
    }
  }

  return regions
    .filter((r) => polygonAreaAbs(r.poly) >= minArea)
    .map((r, idx) => ({
      id: `sbr_${idx}_${r.sourceIds.join('_')}`,
      poly: r.poly,
      holes: r.holes,
      svgD: polyToWorldSvgD(r.poly, r.holes),
      centroid: polygonCentroid(r.poly),
      area: polygonAreaAbs(r.poly),
      sourceIds: r.sourceIds,
      sourceStyleObj: r.sourceStyleObj,
    }));
}

export function findShapeBuilderRegionAtPoint(
  regions: ShapeBuilderRegion[],
  pt: Point2D
): ShapeBuilderRegion | null {
  // Prefer smallest containing region so nested faces stay selectable
  const hits = regions.filter((r) => {
    if (!pointInPolygon(pt, r.poly)) return false;
    for (const h of r.holes) {
      if (pointInPolygon(pt, h)) return false;
    }
    return true;
  });
  if (hits.length === 0) return null;
  hits.sort((a, b) => a.area - b.area);
  return hits[0];
}

function regionToResult(reg: ShapeBuilderRegion, overrideFill?: string): PathfinderResult {
  const base = reg.sourceStyleObj;
  const styleObj: VectorObject = overrideFill
    ? { ...base, fill: { type: 'solid', color: overrideFill } }
    : base;

  if (reg.holes.length > 0) {
    const built = buildCompoundOrSingleResult([reg.poly], reg.holes, styleObj);
    if (built[0]) return built[0];
  }
  const norm = polygonToNormalizedPath(reg.poly, true);
  return {
    ...norm,
    sourceStyleObj: styleObj,
  };
}

function inflatePolyForWeld(poly: Point2D[], amount = 0.08): Point2D[] {
  if (poly.length < 3) return poly;
  const c = polygonCentroid(poly);
  return poly.map((p) => {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      x: p.x + (dx / len) * amount,
      y: p.y + (dy / len) * amount,
    };
  });
}

function mergePolygonList(polys: Point2D[][]): { outers: Point2D[][]; holes: Point2D[][] } {
  if (polys.length === 0) return { outers: [], holes: [] };
  if (polys.length === 1) return { outers: [polys[0]], holes: [] };
  let acc: Point2D[][] = [polys[0]];
  let accHoles: Point2D[][] = [];
  for (let i = 1; i < polys.length; i++) {
    let current = polys[i];
    const nextAcc: Point2D[][] = [];
    for (const existing of acc) {
      let res = clipTwoPolygons(existing, current, 'union');
      if (res.outers.length > 1) {
        // Retry with tiny outward weld so adjacent regions sharing an exact edge fuse cleanly
        const welded = clipTwoPolygons(inflatePolyForWeld(existing, 0.12), inflatePolyForWeld(current, 0.12), 'union');
        if (welded.outers.length === 1) {
          res = welded;
        }
      }
      if (res.outers.length === 1) {
        current = res.outers[0];
        accHoles.push(...res.holes);
      } else {
        nextAcc.push(existing);
      }
    }
    nextAcc.push(current);
    acc = nextAcc;
  }
  return { outers: acc, holes: accHoles };
}

/**
 * Applies a Shape Builder operation to a set of decomposed planar regions:
 * - 'merge': unites selectedRegionIds into a single merged vector shape, keeping other regions intact.
 * - 'subtract': deletes selectedRegionIds, keeping all remaining regions intact.
 * - 'extract': separates selectedRegionIds into standalone top-level shapes (optionally recolored).
 * - 'divide-all': breaks every overlapping face into its own editable vector shape.
 */
export function applyShapeBuilderAction(
  regions: ShapeBuilderRegion[],
  selectedRegionIds: string[],
  mode: ShapeBuilderMode | 'divide-all',
  overrideFill?: string
): PathfinderResult[] {
  if (regions.length === 0) return [];

  if (mode === 'divide-all') {
    return regions.map((r) => regionToResult(r));
  }

  const selSet = new Set(selectedRegionIds);
  const selected = regions.filter((r) => selSet.has(r.id));
  const unselected = regions.filter((r) => !selSet.has(r.id));

  if (selected.length === 0) {
    return regions.map((r) => regionToResult(r));
  }

  if (mode === 'subtract') {
    return unselected.map((r) => regionToResult(r));
  }

  if (mode === 'extract') {
    const merged = mergePolygonList(selected.map((s) => s.poly));
    const holes = [...merged.holes, ...selected.flatMap((s) => s.holes)];
    const base = selected[selected.length - 1].sourceStyleObj;
    const styleObj: VectorObject = overrideFill
      ? { ...base, fill: { type: 'solid', color: overrideFill } }
      : base;
    const extracted = buildCompoundOrSingleResult(merged.outers, holes, styleObj);
    return [...unselected.map((r) => regionToResult(r)), ...extracted];
  }

  // mode === 'merge'
  if (selected.length === 1) {
    const single = regionToResult(selected[0], overrideFill);
    return [...unselected.map((r) => regionToResult(r)), single];
  }

  const merged = mergePolygonList(selected.map((s) => s.poly));
  const allHoles = [...merged.holes, ...selected.flatMap((s) => s.holes)].filter((h) => {
    const c = polygonCentroid(h);
    return !selected.some((s) => pointInPolygon(c, s.poly) && s.holes.every((sh) => !pointInPolygon(c, sh))) ||
      merged.outers.some((o) => pointInPolygon(c, o));
  });
  // Filter holes strictly inside a merged outer and not covered by another selected polygon
  const cleanHoles = allHoles.filter((h) => {
    if (polygonAreaAbs(h) < 6) return false;
    const c = polygonCentroid(h);
    const inOuter = merged.outers.some((o) => pointInPolygon(c, o));
    return inOuter;
  });

  const base = selected[selected.length - 1].sourceStyleObj;
  const styleObj: VectorObject = overrideFill
    ? { ...base, fill: { type: 'solid', color: overrideFill } }
    : base;
  const mergedResults = buildCompoundOrSingleResult(merged.outers, cleanHoles, styleObj);
  return [...unselected.map((r) => regionToResult(r)), ...mergedResults];
}

/**
 * Helper: convert a single PathfinderResult back into a preview SVG path string.
 */
export function pathfinderResultToWorldD(res: PathfinderResult): string {
  return pathDataToSvgD({
    ...res.pathData,
    points: res.pathData.points.map((p) => ({
      ...p,
      x: p.x + res.x,
      y: p.y + res.y,
    })),
  });
}

/**
 * Helper: Line geometry math for precise component editing controls.
 */
export interface LineMetrics {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  angleDeg: number;
}

export function getLineMetrics(obj: VectorObject): LineMetrics {
  const pts = obj.pathData?.points;
  const p0 = pts?.[0] ?? { x: 0, y: 0 };
  const p1 = pts?.[pts.length - 1] ?? { x: obj.width, y: obj.height };
  const x1 = obj.x + p0.x;
  const y1 = obj.y + p0.y;
  const x2 = obj.x + p1.x;
  const y2 = obj.y + p1.y;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return {
    x1: Number(x1.toFixed(1)),
    y1: Number(y1.toFixed(1)),
    x2: Number(x2.toFixed(1)),
    y2: Number(y2.toFixed(1)),
    length: Number(length.toFixed(1)),
    angleDeg: Number(angleDeg.toFixed(1)),
  };
}

export function lineEndpointsToObjectPatch(
  obj: VectorObject,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): Partial<VectorObject> {
  const minX = Math.min(x1, x2);
  const minY = Math.min(y1, y2);
  const width = Math.max(1, Math.abs(x2 - x1));
  const height = Math.max(1, Math.abs(y2 - y1));
  return {
    x: minX,
    y: minY,
    width,
    height,
    rotation: 0,
    pathData: {
      closed: false,
      points: [
        {
          id: obj.pathData?.points?.[0]?.id ?? 'ln_0',
          x: x1 - minX,
          y: y1 - minY,
          pointType: 'corner',
        },
        {
          id: obj.pathData?.points?.[1]?.id ?? 'ln_1',
          x: x2 - minX,
          y: y2 - minY,
          pointType: 'corner',
        },
      ],
    },
  };
}

export function lineLengthAngleToObjectPatch(
  obj: VectorObject,
  length: number,
  angleDeg: number
): Partial<VectorObject> {
  const m = getLineMetrics(obj);
  const safeLen = Math.max(1, length);
  const rad = (angleDeg * Math.PI) / 180;
  const x2 = m.x1 + Math.cos(rad) * safeLen;
  const y2 = m.y1 + Math.sin(rad) * safeLen;
  return lineEndpointsToObjectPatch(obj, m.x1, m.y1, x2, y2);
}
