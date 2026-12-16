import { hexToRgb } from './colorEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { nextId, normalizePathToOrigin, shapeToPathData, svgDToPathData } from './pathEngine';
import {
  AnchorPoint,
  GraphChartType,
  MeshGradientDef,
  MeshGradientNode,
  PathData,
  Point2D,
  SymbolStampPreset,
  VectorDocument,
  VectorObject,
  WarpPresetId,
} from './types';
import { wrapTextLines } from './fontOutlineEngine';

/**
 * Copy-on-write document shallow clone for 60fps drag frames:
 * Only objects actually read/written through `draft.objects[id]` are deep-cloned;
 * untouched objects retain exact reference equality for React.memo skipping.
 */
export function mutateDocCopyOnWrite(
  source: VectorDocument,
  updater: (draft: VectorDocument) => void
): VectorDocument {
  const backingObjects: Record<string, VectorObject> = { ...source.objects };
  const clonedKeys = new Set<string>();

  const objectsProxy = new Proxy(backingObjects, {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && Object.prototype.hasOwnProperty.call(target, prop)) {
        if (!clonedKeys.has(prop)) {
          target[prop] = structuredClone(target[prop]);
          clonedKeys.add(prop);
        }
        return target[prop];
      }
      return Reflect.get(target, prop, receiver);
    },
    set(target, prop, value) {
      if (typeof prop === 'string') {
        clonedKeys.add(prop);
        target[prop] = value;
        return true;
      }
      return Reflect.set(target, prop, value);
    },
    deleteProperty(target, prop) {
      if (typeof prop === 'string') {
        clonedKeys.delete(prop);
        delete target[prop];
        return true;
      }
      return Reflect.deleteProperty(target, prop);
    },
  });

  const draft: VectorDocument = {
    ...source,
    artboards: source.artboards.map((a) => ({ ...a })),
    layers: source.layers.map((l) => ({ ...l, objectIds: [...l.objectIds] })),
    gradients: { ...source.gradients },
    guides: source.guides,
    swatches: source.swatches,
    objects: objectsProxy,
  };

  updater(draft);
  draft.objects = backingObjects;
  return draft;
}

/**
 * Perceptual RGB color tolerance matching for Magic Wand Tool.
 */
export function colorDistanceRgb(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA || '#000000');
  const b = hexToRgb(hexB || '#000000');
  // Redmean-weighted distance normalized roughly to 0..255
  const rMean = (a.r + b.r) / 2;
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db) / 3;
}

export function findMagicWandMatches(
  doc: VectorDocument,
  seed: VectorObject,
  options: { tolerance?: number; matchStroke?: boolean; scopeParentId?: string | null } = {}
): string[] {
  const tolerance = Math.max(0, options.tolerance ?? 22);
  const matchStroke = Boolean(options.matchStroke);
  const matches: string[] = [];

  for (const obj of Object.values(doc.objects)) {
    if (!obj.visible || obj.locked || obj.type === 'group') continue;
    if (options.scopeParentId && obj.parentId !== options.scopeParentId) continue;
    if (!options.scopeParentId && obj.parentId) continue;

    if (obj.fill.type !== seed.fill.type) continue;
    if (seed.fill.type === 'solid') {
      if (colorDistanceRgb(obj.fill.color, seed.fill.color) > tolerance) continue;
    } else if (seed.fill.type === 'gradient') {
      if (obj.fill.gradientId !== seed.fill.gradientId) continue;
    }

    if (matchStroke) {
      if (obj.stroke.type !== seed.stroke.type) continue;
      if (seed.stroke.type === 'solid' && colorDistanceRgb(obj.stroke.color, seed.stroke.color) > tolerance) {
        continue;
      }
    }
    matches.push(obj.id);
  }
  return matches;
}

/**
 * Exact ray-casting point-in-polygon check for freehand Lasso selection.
 */
export function isPointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi === 0 ? 1e-9 : yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findObjectsInsideLasso(
  doc: VectorDocument,
  lassoPoly: Point2D[],
  isolatedGroup: VectorObject | null = null
): string[] {
  if (lassoPoly.length < 3) return [];
  const hits: string[] = [];
  const pool =
    isolatedGroup && isolatedGroup.childrenIds
      ? isolatedGroup.childrenIds.map((id) => doc.objects[id]).filter(Boolean)
      : Object.values(doc.objects).filter((o) => !o.parentId);

  const ox = isolatedGroup ? isolatedGroup.x : 0;
  const oy = isolatedGroup ? isolatedGroup.y : 0;

  for (const obj of pool) {
    if (!obj || !obj.visible || obj.locked) continue;
    const wx = ox + obj.x;
    const wy = oy + obj.y;
    const samplePts: Point2D[] = [
      { x: wx + obj.width / 2, y: wy + obj.height / 2 },
      { x: wx + obj.width * 0.25, y: wy + obj.height * 0.25 },
      { x: wx + obj.width * 0.75, y: wy + obj.height * 0.25 },
      { x: wx + obj.width * 0.75, y: wy + obj.height * 0.75 },
      { x: wx + obj.width * 0.25, y: wy + obj.height * 0.75 },
    ];
    if (samplePts.some((p) => isPointInPolygon(p, lassoPoly))) {
      hits.push(obj.id);
    }
  }
  return hits;
}

/**
 * Computes Catmull-Rom cubic Bezier handles for Curvature Tool points.
 */
export function computeCatmullRomHandles(points: AnchorPoint[], closed: boolean, tension = 0.22): AnchorPoint[] {
  const n = points.length;
  if (n < 2) return points.map((p) => ({ ...p }));

  return points.map((curr, idx) => {
    if (curr.pointType === 'corner' && idx > 0 && idx < n - 1) {
      return { ...curr, inHandle: undefined, outHandle: undefined };
    }
    const prev = idx === 0 ? (closed ? points[n - 1] : null) : points[idx - 1];
    const next = idx === n - 1 ? (closed ? points[0] : null) : points[idx + 1];

    if (prev && next) {
      const tx = (next.x - prev.x) * tension;
      const ty = (next.y - prev.y) * tension;
      return {
        ...curr,
        pointType: 'smooth',
        inHandle: { dx: Number((-tx).toFixed(2)), dy: Number((-ty).toFixed(2)) },
        outHandle: { dx: Number(tx.toFixed(2)), dy: Number(ty.toFixed(2)) },
      };
    }
    if (next && !prev) {
      const tx = (next.x - curr.x) * tension;
      const ty = (next.y - curr.y) * tension;
      return {
        ...curr,
        pointType: 'smooth',
        inHandle: undefined,
        outHandle: { dx: Number(tx.toFixed(2)), dy: Number(ty.toFixed(2)) },
      };
    }
    if (prev && !next) {
      const tx = (curr.x - prev.x) * tension;
      const ty = (curr.y - prev.y) * tension;
      return {
        ...curr,
        pointType: 'smooth',
        inHandle: { dx: Number((-tx).toFixed(2)), dy: Number((-ty).toFixed(2)) },
        outHandle: undefined,
      };
    }
    return { ...curr };
  });
}

/**
 * Geometric Knife Splitter: slices a polygon/shape/closed path by an infinite line
 * passing through `lineStart -> lineEnd` (in object-local space) into 2 separate closed PathData halves.
 */
export function slicePathDataAlongLine(
  pd: PathData,
  lineStart: Point2D,
  lineEnd: Point2D
): [PathData, PathData] | null {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  if (Math.hypot(dx, dy) < 2) return null;

  // Flatten cubic segments smoothly to high-density polygon so curved shapes slice cleanly
  const poly: Point2D[] = [];
  const pts = pd.points;
  const count = pd.closed ? pts.length : pts.length - 1;
  if (count < 2) return null;

  for (let i = 0; i < count; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    const hasCurve =
      (p0.outHandle && (p0.outHandle.dx !== 0 || p0.outHandle.dy !== 0)) ||
      (p1.inHandle && (p1.inHandle.dx !== 0 || p1.inHandle.dy !== 0));
    const steps = hasCurve ? 10 : 1;
    const c1x = p0.x + (p0.outHandle?.dx ?? 0);
    const c1y = p0.y + (p0.outHandle?.dy ?? 0);
    const c2x = p1.x + (p1.inHandle?.dx ?? 0);
    const c2y = p1.y + (p1.inHandle?.dy ?? 0);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      poly.push({
        x: mt * mt * mt * p0.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p1.x,
        y: mt * mt * mt * p0.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p1.y,
      });
    }
  }
  if (!pd.closed) {
    poly.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
  }

  const clipHalfPlane = (vertices: Point2D[], sign: 1 | -1): Point2D[] => {
    const out: Point2D[] = [];
    const evalSide = (p: Point2D) => ((p.x - lineStart.x) * dy - (p.y - lineStart.y) * dx) * sign;
    const intersectEdge = (a: Point2D, b: Point2D): Point2D => {
      const sa = evalSide(a);
      const sb = evalSide(b);
      const denom = sa - sb;
      const t = Math.abs(denom) < 1e-8 ? 0.5 : sa / denom;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      };
    };

    for (let i = 0; i < vertices.length; i++) {
      const curr = vertices[i];
      const prev = vertices[(i + vertices.length - 1) % vertices.length];
      const currIn = evalSide(curr) >= -1e-4;
      const prevIn = evalSide(prev) >= -1e-4;
      if (currIn) {
        if (!prevIn) out.push(intersectEdge(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersectEdge(prev, curr));
      }
    }
    // Dedupe adjacent duplicate points
    const cleaned: Point2D[] = [];
    for (const p of out) {
      const last = cleaned[cleaned.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.25) {
        cleaned.push(p);
      }
    }
    if (
      cleaned.length > 2 &&
      Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].y - cleaned[cleaned.length - 1].y) <= 0.25
    ) {
      cleaned.pop();
    }
    return cleaned;
  };

  const posPoly = clipHalfPlane(poly, 1);
  const negPoly = clipHalfPlane(poly, -1);

  if (posPoly.length < 3 || negPoly.length < 3) return null;

  const toPathData = (verts: Point2D[]): PathData => ({
    closed: true,
    points: verts.map((v) => ({
      id: nextId(),
      x: Number(v.x.toFixed(2)),
      y: Number(v.y.toFixed(2)),
      pointType: 'corner',
    })),
  });

  return [toPathData(posPoly), toPathData(negPoly)];
}

export function sliceObjectAlongWorldLine(
  obj: VectorObject,
  worldStart: Point2D,
  worldEnd: Point2D
): [VectorObject, VectorObject] | null {
  if (obj.type === 'group' || obj.type === 'image' || obj.type === 'text') return null;
  const pd = obj.pathData ?? shapeToPathData(obj);

  // Convert world cut line into object local coordinates (unrotating around object center)
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  const toLocal = (wpt: Point2D): Point2D => {
    let lx = wpt.x - cx;
    let ly = wpt.y - cy;
    if (obj.rotation) {
      const rad = (-obj.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = lx * cos - ly * sin;
      const ry = lx * sin + ly * cos;
      lx = rx;
      ly = ry;
    }
    lx /= Math.abs(obj.scaleX || 1) < 0.01 ? 1 : obj.scaleX;
    ly /= Math.abs(obj.scaleY || 1) < 0.01 ? 1 : obj.scaleY;
    return { x: lx + obj.width / 2, y: ly + obj.height / 2 };
  };

  const sliced = slicePathDataAlongLine(pd, toLocal(worldStart), toLocal(worldEnd));
  if (!sliced) return null;

  const makePiece = (piecePd: PathData, suffix: string): VectorObject => {
    const norm = normalizePathToOrigin(piecePd);
    return {
      ...structuredClone(obj),
      id: nextId('obj'),
      name: `${obj.name} (${suffix})`,
      type: 'path',
      x: Math.round((obj.x + norm.offsetX) * 100) / 100,
      y: Math.round((obj.y + norm.offsetY) * 100) / 100,
      width: Math.max(2, Math.round(norm.width * 100) / 100),
      height: Math.max(2, Math.round(norm.height * 100) / 100),
      pathData: norm.normalized,
      isCompoundPath: false,
      compoundPaths: undefined,
    };
  };

  return [makePiece(sliced[0], 'Part A'), makePiece(sliced[1], 'Part B')];
}

/**
 * Arbitrary-axis reflection math for Reflect Tool (O) interactive axis drag.
 */
export function reflectPointAcrossAxis(pt: Point2D, axisStart: Point2D, axisEnd: Point2D): Point2D {
  const dx = axisEnd.x - axisStart.x;
  const dy = axisEnd.y - axisStart.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return { ...pt };
  const ux = dx / Math.sqrt(lenSq);
  const uy = dy / Math.sqrt(lenSq);
  const px = pt.x - axisStart.x;
  const py = pt.y - axisStart.y;
  const dot = px * ux + py * uy;
  const projX = axisStart.x + ux * dot;
  const projY = axisStart.y + uy * dot;
  return {
    x: 2 * projX - pt.x,
    y: 2 * projY - pt.y,
  };
}

export function computeReflectedTransform(
  orig: VectorObject,
  axisStart: Point2D,
  axisEnd: Point2D
): { x: number; y: number; rotation: number; scaleX: number } {
  const origCenter = { x: orig.x + orig.width / 2, y: orig.y + orig.height / 2 };
  const newCenter = reflectPointAcrossAxis(origCenter, axisStart, axisEnd);
  const axisDeg = (Math.atan2(axisEnd.y - axisStart.y, axisEnd.x - axisStart.x) * 180) / Math.PI;
  const reflectedRot = 2 * axisDeg - (orig.rotation || 0);
  return {
    x: Math.round((newCenter.x - orig.width / 2) * 100) / 100,
    y: Math.round((newCenter.y - orig.height / 2) * 100) / 100,
    rotation: Number(((((reflectedRot + 180) % 360) + 360) % 360 - 180).toFixed(1)),
    scaleX: -(orig.scaleX || 1),
  };
}

/**
 * Multi-grid Mesh Gradient creator & subdivider (supports 2x2, 3x3, 4x4 grids).
 */
export function createMeshGridNodes(
  rows: number,
  cols: number,
  baseColors: string[] = ['#38BDF8', '#6366F1', '#06B6D4', '#EC4899']
): MeshGradientDef {
  const rCount = Math.max(2, Math.min(5, Math.round(rows)));
  const cCount = Math.max(2, Math.min(5, Math.round(cols)));
  const nodes: MeshGradientNode[] = [];
  for (let r = 0; r < rCount; r++) {
    const yr = r / (rCount - 1);
    for (let c = 0; c < cCount; c++) {
      const xr = c / (cCount - 1);
      const colorIdx = (r + c) % baseColors.length;
      nodes.push({
        id: `mn_${r}_${c}`,
        row: r,
        col: c,
        xRatio: Number(xr.toFixed(3)),
        yRatio: Number(yr.toFixed(3)),
        color: baseColors[colorIdx],
      });
    }
  }
  return { rows: rCount, cols: cCount, nodes };
}

export function subdivideMeshGrid(existing: MeshGradientDef, nextRows: number, nextCols: number): MeshGradientDef {
  const palette = existing.nodes.map((n) => n.color);
  return createMeshGridNodes(nextRows, nextCols, palette.length >= 2 ? palette : ['#38BDF8', '#6366F1', '#06B6D4', '#EC4899']);
}

/**
 * Live Path Warp Envelopes (Arc, Arch, Bulge, Flag, Wave, Fisheye).
 */
export function applyWarpEnvelopeToPath(pd: PathData, preset: WarpPresetId, bend = 0.35): PathData {
  const pts = pd.points;
  if (pts.length === 0) return pd;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const warpPoint = (px: number, py: number): Point2D => {
    const nx = ((px - cx) / (w / 2)); // -1..1
    const ny = ((py - cy) / (h / 2)); // -1..1
    if (preset === 'arc') {
      const dy = -bend * h * 0.45 * (1 - nx * nx);
      return { x: px, y: py + dy };
    }
    if (preset === 'arch') {
      const archLift = -bend * h * 0.55 * (1 - nx * nx) * ((1 - ny) / 2);
      return { x: px, y: py + archLift };
    }
    if (preset === 'bulge') {
      const factor = 1 + bend * 0.45 * (1 - nx * nx) * (1 - ny * ny);
      return { x: cx + (px - cx) * factor, y: cy + (py - cy) * factor };
    }
    if (preset === 'flag') {
      const dy = bend * h * 0.28 * Math.sin(nx * Math.PI);
      return { x: px, y: py + dy };
    }
    if (preset === 'wave') {
      const dy = bend * h * 0.24 * Math.sin(nx * Math.PI * 2);
      return { x: px, y: py + dy };
    }
    // fisheye
    const r = Math.min(1.4, Math.hypot(nx, ny));
    const scale = 1 + bend * 0.55 * (1 - Math.min(1, r));
    return { x: cx + (px - cx) * scale, y: cy + (py - cy) * scale };
  };

  return {
    closed: pd.closed,
    points: pts.map((p) => {
      const wp = warpPoint(p.x, p.y);
      const outAbs = p.outHandle ? warpPoint(p.x + p.outHandle.dx, p.y + p.outHandle.dy) : null;
      const inAbs = p.inHandle ? warpPoint(p.x + p.inHandle.dx, p.y + p.inHandle.dy) : null;
      return {
        ...p,
        x: Number(wp.x.toFixed(2)),
        y: Number(wp.y.toFixed(2)),
        inHandle: inAbs ? { dx: Number((inAbs.x - wp.x).toFixed(2)), dy: Number((inAbs.y - wp.y).toFixed(2)) } : undefined,
        outHandle: outAbs ? { dx: Number((outAbs.x - wp.x).toFixed(2)), dy: Number((outAbs.y - wp.y).toFixed(2)) } : undefined,
      };
    }),
  };
}

/**
 * Multi-Column Area Text line slicer.
 */
export function layoutMultiColumnAreaText(
  text: string,
  width: number,
  fontSize: number,
  letterSpacing = 0,
  columns = 1,
  columnGap = 18
): Array<{ colIndex: number; xOffset: number; colWidth: number; lines: string[] }> {
  const safeCols = Math.max(1, Math.min(4, Math.round(columns || 1)));
  if (safeCols === 1) {
    return [
      {
        colIndex: 0,
        xOffset: 0,
        colWidth: width,
        lines: wrapTextLines(text, width, fontSize, letterSpacing),
      },
    ];
  }
  const gap = Math.max(6, columnGap || 18);
  const colWidth = Math.max(24, (width - gap * (safeCols - 1)) / safeCols);
  const allLines = wrapTextLines(text, colWidth, fontSize, letterSpacing);
  const perCol = Math.max(1, Math.ceil(allLines.length / safeCols));
  const result: Array<{ colIndex: number; xOffset: number; colWidth: number; lines: string[] }> = [];
  for (let c = 0; c < safeCols; c++) {
    result.push({
      colIndex: c,
      xOffset: c * (colWidth + gap),
      colWidth,
      lines: allLines.slice(c * perCol, (c + 1) * perCol),
    });
  }
  return result;
}

const SYMBOL_PRESET_PATHS: Record<Exclude<SymbolStampPreset, 'star'>, string> = {
  sparkle: 'M 50 4 L 62 38 L 96 50 L 62 62 L 50 96 L 38 62 L 4 50 L 38 38 Z',
  heart: 'M 50 88 C 20 68 6 48 6 30 C 6 16 17 6 30 6 C 39 6 46 11 50 18 C 54 11 61 6 70 6 C 83 6 94 16 94 30 C 94 48 80 68 50 88 Z',
  badge: 'M 50 6 L 63 14 L 78 12 L 84 26 L 94 38 L 90 52 L 94 66 L 82 76 L 76 90 L 60 90 L 50 96 L 40 90 L 24 90 L 18 76 L 6 66 L 10 52 L 6 38 L 16 26 L 22 12 L 37 14 Z',
  hexagon: 'M 50 4 L 90 27 L 90 73 L 50 96 L 10 73 L 10 27 Z',
  bolt: 'M 58 4 L 16 56 L 46 56 L 36 96 L 84 42 L 52 42 Z',
};

export function createSymbolStampObject(
  preset: SymbolStampPreset,
  layerId: string,
  center: Point2D,
  size: number,
  fillColor: string,
  strokeColor: string
): VectorObject {
  const s = Math.max(16, Math.round(size));
  const x = Math.round(center.x - s / 2);
  const y = Math.round(center.y - s / 2);
  if (preset === 'star') {
    return createVectorObject('star', layerId, {
      name: 'Symbol Star',
      x,
      y,
      width: s,
      height: s,
      spikes: 5,
      innerRadiusRatio: 0.45,
      fill: createDefaultFill({ color: fillColor }),
      stroke: createDefaultStroke({ color: strokeColor, width: 1.5 }),
    });
  }
  const parsed = svgDToPathData(SYMBOL_PRESET_PATHS[preset]);
  const scale = s / 100;
  const scaled: PathData = {
    closed: parsed.closed,
    points: parsed.points.map((pt) => ({
      ...pt,
      x: Number((pt.x * scale).toFixed(2)),
      y: Number((pt.y * scale).toFixed(2)),
      inHandle: pt.inHandle
        ? { dx: Number((pt.inHandle.dx * scale).toFixed(2)), dy: Number((pt.inHandle.dy * scale).toFixed(2)) }
        : undefined,
      outHandle: pt.outHandle
        ? { dx: Number((pt.outHandle.dx * scale).toFixed(2)), dy: Number((pt.outHandle.dy * scale).toFixed(2)) }
        : undefined,
    })),
  };
  const norm = normalizePathToOrigin(scaled);
  return createVectorObject('path', layerId, {
    name: `Symbol ${preset[0].toUpperCase()}${preset.slice(1)}`,
    x: Math.round(x + norm.offsetX),
    y: Math.round(y + norm.offsetY),
    width: Math.max(8, Math.round(norm.width)),
    height: Math.max(8, Math.round(norm.height)),
    pathData: norm.normalized,
    fill: createDefaultFill({ color: fillColor }),
    stroke: createDefaultStroke({ color: strokeColor, width: 1.5 }),
  });
}

export function createGraphChartObjects(
  chartType: GraphChartType,
  values: number[],
  layerId: string,
  bounds: { x: number; y: number; width: number; height: number },
  opacity = 1
): VectorObject[] {
  const safeVals = (values.length >= 2 ? values : [42, 72, 56, 94]).map((v) => Math.max(0.5, Number(v) || 0.5));
  const grpId = nextId('grp');
  const labels = safeVals.map((_, idx) => `Q${idx + 1}`);
  // Reuse core rich data graph builder while preserving exact group+children structure
  const multiSeries =
    chartType === 'stacked-bar'
      ? [safeVals, safeVals.map((v) => Math.round(v * 0.65))]
      : [safeVals];
  return createRichDataGraphObjectsFallback(
    {
      chartType,
      labels,
      values: safeVals,
      seriesNames: chartType === 'stacked-bar' ? ['Series A', 'Series B'] : ['Series A'],
      multiSeries,
    },
    layerId,
    bounds,
    opacity,
    grpId
  );
}

function createRichDataGraphObjectsFallback(
  data: {
    chartType: GraphChartType;
    labels: string[];
    values: number[];
    seriesNames: string[];
    multiSeries: number[][];
  },
  layerId: string,
  bounds: { x: number; y: number; width: number; height: number },
  opacity: number,
  grpId: string
): VectorObject[] {
  const gx = Math.round(bounds.x);
  const gy = Math.round(bounds.y);
  const gw = Math.max(80, Math.round(bounds.width));
  const gh = Math.max(60, Math.round(bounds.height));
  const chartType = data.chartType;
  const safeVals = data.values;
  const maxVal = Math.max(...safeVals);
  const palette = ['#94A3B8', '#38BDF8', '#2563EB', '#4F46E5', '#EC4899', '#10B981', '#F59E0B'];
  const children: VectorObject[] = [];

  if (chartType === 'bar') {
    safeVals.forEach((v, idx) => {
      const ratio = v / maxVal;
      const slotW = gw / safeVals.length;
      children.push(
        createVectorObject('rect', layerId, {
          name: `Bar ${idx + 1} (${v})`,
          parentId: grpId,
          x: Math.round(idx * slotW + slotW * 0.14),
          y: Math.round(gh * (1 - ratio)),
          width: Math.max(8, Math.round(slotW * 0.72)),
          height: Math.max(8, Math.round(gh * ratio)),
          rx: 4,
          ry: 4,
          opacity,
          fill: createDefaultFill({ color: palette[idx % palette.length] }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        })
      );
    });
  } else if (chartType === 'stacked-bar') {
    const totals = safeVals.map((_, idx) =>
      Math.max(1, data.multiSeries.reduce((s, ser) => s + (ser[idx] ?? 0), 0))
    );
    const maxTot = Math.max(...totals);
    const slotW = gw / safeVals.length;
    safeVals.forEach((_, idx) => {
      let cy = gh;
      data.multiSeries.forEach((ser, sIdx) => {
        const val = ser[idx] ?? 0;
        const h = Math.max(4, Math.round((val / maxTot) * gh));
        cy -= h;
        children.push(
          createVectorObject('rect', layerId, {
            name: `${data.labels[idx]} · S${sIdx + 1} (${val})`,
            parentId: grpId,
            x: Math.round(idx * slotW + slotW * 0.14),
            y: Math.max(0, cy),
            width: Math.max(8, Math.round(slotW * 0.72)),
            height: h,
            opacity,
            fill: createDefaultFill({ color: palette[(sIdx + 1) % palette.length] }),
            stroke: createDefaultStroke({ color: '#0F172A', width: 1 }),
          })
        );
      });
    });
  } else if (chartType === 'line' || chartType === 'area') {
    const pts: AnchorPoint[] = safeVals.map((v, idx) => ({
      id: nextId(),
      x: Number(((idx / Math.max(1, safeVals.length - 1)) * gw).toFixed(1)),
      y: Number((gh - (v / maxVal) * (gh * 0.85) - gh * 0.05).toFixed(1)),
      pointType: 'smooth',
    }));
    const smoothLine = computeCatmullRomHandles(pts, false, 0.2);
    if (chartType === 'area') {
      children.push(
        createVectorObject('path', layerId, {
          name: 'Area Fill',
          parentId: grpId,
          x: 0,
          y: 0,
          width: gw,
          height: gh,
          pathData: {
            closed: true,
            points: [...smoothLine.map((p) => ({ ...p })), { id: nextId(), x: gw, y: gh, pointType: 'corner' }, { id: nextId(), x: 0, y: gh, pointType: 'corner' }],
          },
          opacity: opacity * 0.28,
          fill: createDefaultFill({ color: '#38BDF8' }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        })
      );
    }
    children.push(
      createVectorObject('path', layerId, {
        name: 'Trend Line',
        parentId: grpId,
        x: 0,
        y: 0,
        width: gw,
        height: gh,
        pathData: { closed: false, points: smoothLine },
        opacity,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ color: '#38BDF8', width: 3.5, lineCap: 'round', lineJoin: 'round' }),
      })
    );
    pts.forEach((pt, idx) => {
      children.push(
        createVectorObject('ellipse', layerId, {
          name: `Point ${idx + 1} (${safeVals[idx]})`,
          parentId: grpId,
          x: Math.round(pt.x - 5),
          y: Math.round(pt.y - 5),
          width: 10,
          height: 10,
          opacity,
          fill: createDefaultFill({ color: '#FFFFFF' }),
          stroke: createDefaultStroke({ color: '#2563EB', width: 2.5 }),
        })
      );
    });
  } else if (chartType === 'scatter') {
    safeVals.forEach((v, idx) => {
      const px = ((idx + 0.5) / safeVals.length) * gw;
      const py = gh - (v / maxVal) * (gh * 0.84) - gh * 0.08;
      const r = 8 + (v / maxVal) * 14;
      children.push(
        createVectorObject('ellipse', layerId, {
          name: `${data.labels[idx]} (${v})`,
          parentId: grpId,
          x: Math.round(px - r / 2),
          y: Math.round(py - r / 2),
          width: Math.round(r),
          height: Math.round(r),
          opacity: opacity * 0.88,
          fill: createDefaultFill({ color: palette[(idx + 1) % palette.length] }),
          stroke: createDefaultStroke({ color: '#FFFFFF', width: 1.5 }),
        })
      );
    });
  } else {
    const total = safeVals.reduce((s, n) => s + n, 0);
    const side = Math.min(gw, gh);
    const rOuter = side / 2;
    const rInner = chartType === 'pie' ? 0 : rOuter * 0.54;
    const cx = gw / 2;
    const cy = gh / 2;
    let angle = -Math.PI / 2;
    safeVals.forEach((v, idx) => {
      const span = (v / total) * Math.PI * 2;
      const a0 = angle;
      const a1 = angle + span;
      angle = a1;
      const steps = Math.max(4, Math.ceil((span / (Math.PI * 2)) * 24));
      const wedgePts: Point2D[] = [];
      for (let s = 0; s <= steps; s++) {
        const a = a0 + (span * s) / steps;
        wedgePts.push({ x: cx + Math.cos(a) * rOuter, y: cy + Math.sin(a) * rOuter });
      }
      if (rInner > 0) {
        for (let s = steps; s >= 0; s--) {
          const a = a0 + (span * s) / steps;
          wedgePts.push({ x: cx + Math.cos(a) * rInner, y: cy + Math.sin(a) * rInner });
        }
      } else {
        wedgePts.push({ x: cx, y: cy });
      }
      const norm = normalizePathToOrigin({
        closed: true,
        points: wedgePts.map((wp) => ({ id: nextId(), x: wp.x, y: wp.y, pointType: 'corner' })),
      });
      children.push(
        createVectorObject('path', layerId, {
          name: `Slice ${idx + 1} (${Math.round((v / total) * 100)}%)`,
          parentId: grpId,
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          opacity,
          fill: createDefaultFill({ color: palette[idx % palette.length] }),
          stroke: createDefaultStroke({ color: '#FFFFFF', width: 1.5 }),
        })
      );
    });
  }

  const group = createVectorObject('group', layerId, {
    id: grpId,
    name: `${chartType.toUpperCase()} Chart`,
    x: gx,
    y: gy,
    width: gw,
    height: gh,
    opacity,
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ type: 'none', width: 0 }),
    childrenIds: children.map((c) => c.id),
    graphData: data,
  });

  return [group, ...children];
}
