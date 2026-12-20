import { PathData } from './types';

export interface Vec2 {
  x: number;
  y: number;
}

export interface CubicSegment {
  p0: Vec2;
  p1: Vec2; // outgoing handle of p0
  p2: Vec2; // incoming handle of p3
  p3: Vec2;
}

export interface CubicBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function lerpPt(a: Vec2, b: Vec2, t: number): Vec2 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Evaluate a cubic Bezier segment at parameter t in [0, 1] using De Casteljau's algorithm.
 */
export function evalCubic(seg: CubicSegment, t: number): Vec2 {
  const clamped = Math.max(0, Math.min(1, t));
  const a = lerpPt(seg.p0, seg.p1, clamped);
  const b = lerpPt(seg.p1, seg.p2, clamped);
  const c = lerpPt(seg.p2, seg.p3, clamped);
  const d = lerpPt(a, b, clamped);
  const e = lerpPt(b, c, clamped);
  return lerpPt(d, e, clamped);
}

/**
 * Evaluate the derivative / tangent vector of a cubic Bezier segment at parameter t in [0, 1].
 */
export function evalCubicTangent(seg: CubicSegment, t: number): Vec2 {
  const u = 1 - Math.max(0, Math.min(1, t));
  const tt = Math.max(0, Math.min(1, t));
  const dx =
    3 * u * u * (seg.p1.x - seg.p0.x) +
    6 * u * tt * (seg.p2.x - seg.p1.x) +
    3 * tt * tt * (seg.p3.x - seg.p2.x);
  const dy =
    3 * u * u * (seg.p1.y - seg.p0.y) +
    6 * u * tt * (seg.p2.y - seg.p1.y) +
    3 * tt * tt * (seg.p3.y - seg.p2.y);
  return { x: dx, y: dy };
}

/**
 * Split a cubic Bezier segment at parameter t in [0, 1] into two exact sub-segments
 * using De Casteljau subdivision. Ideal for the Add Anchor Point (+) tool.
 */
export function splitCubic(seg: CubicSegment, t: number): [CubicSegment, CubicSegment] {
  const clamped = Math.max(0, Math.min(1, t));
  const p01 = lerpPt(seg.p0, seg.p1, clamped);
  const p12 = lerpPt(seg.p1, seg.p2, clamped);
  const p23 = lerpPt(seg.p2, seg.p3, clamped);
  const p012 = lerpPt(p01, p12, clamped);
  const p123 = lerpPt(p12, p23, clamped);
  const p0123 = lerpPt(p012, p123, clamped);

  return [
    { p0: { ...seg.p0 }, p1: p01, p2: p012, p3: p0123 },
    { p0: { ...p0123 }, p1: p123, p2: p23, p3: { ...seg.p3 } },
  ];
}

function segmentFlatnessSq(seg: CubicSegment): number {
  const ux = 3 * seg.p1.x - 2 * seg.p0.x - seg.p3.x;
  const uy = 3 * seg.p1.y - 2 * seg.p0.y - seg.p3.y;
  const vx = 3 * seg.p2.x - 2 * seg.p3.x - seg.p0.x;
  const vy = 3 * seg.p2.y - 2 * seg.p3.y - seg.p0.y;
  return Math.max(ux * ux, vx * vx) + Math.max(uy * uy, vy * vy);
}

/**
 * Adaptive curvature-based flattening of a cubic Bezier segment into a polyline.
 * Used for stroke hit-testing, Boolean/Pathfinder preparation, and fallback rendering.
 */
export function flattenCubic(
  seg: CubicSegment,
  flatnessTol = 0.75,
  maxDepth = 10
): Vec2[] {
  const tolSq = 16 * flatnessTol * flatnessTol;
  const out: Vec2[] = [{ x: seg.p0.x, y: seg.p0.y }];

  const subdivide = (s: CubicSegment, depth: number) => {
    if (depth >= maxDepth || segmentFlatnessSq(s) <= tolSq) {
      out.push({ x: s.p3.x, y: s.p3.y });
      return;
    }
    const [left, right] = splitCubic(s, 0.5);
    subdivide(left, depth + 1);
    subdivide(right, depth + 1);
  };

  subdivide(seg, 0);
  return out;
}

function solveQuadraticRoots01(a: number, b: number, c: number): number[] {
  const roots: number[] = [];
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) {
      const t = -c / b;
      if (t > 0 && t < 1) roots.push(t);
    }
    return roots;
  }
  const disc = b * b - 4 * a * c;
  if (disc < 0) return roots;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  if (t1 > 0 && t1 < 1) roots.push(t1);
  if (t2 > 0 && t2 < 1 && Math.abs(t2 - t1) > 1e-7) roots.push(t2);
  return roots;
}

/**
 * Compute exact tight axis-aligned bounding box of a cubic Bezier segment
 * by finding real roots of its first derivative in (0, 1).
 */
export function cubicBounds(seg: CubicSegment): CubicBounds {
  let minX = Math.min(seg.p0.x, seg.p3.x);
  let maxX = Math.max(seg.p0.x, seg.p3.x);
  let minY = Math.min(seg.p0.y, seg.p3.y);
  let maxY = Math.max(seg.p0.y, seg.p3.y);

  const ax = -seg.p0.x + 3 * seg.p1.x - 3 * seg.p2.x + seg.p3.x;
  const bx = 2 * (seg.p0.x - 2 * seg.p1.x + seg.p2.x);
  const cx = seg.p1.x - seg.p0.x;

  const ay = -seg.p0.y + 3 * seg.p1.y - 3 * seg.p2.y + seg.p3.y;
  const by = 2 * (seg.p0.y - 2 * seg.p1.y + seg.p2.y);
  const cy = seg.p1.y - seg.p0.y;

  const tCandidates = [
    ...solveQuadraticRoots01(ax, bx, cx),
    ...solveQuadraticRoots01(ay, by, cy),
  ];

  for (const t of tCandidates) {
    const p = evalCubic(seg, t);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  return { minX, minY, maxX, maxY };
}

/**
 * Find the closest point and parameter t in [0, 1] on a cubic Bezier segment to point `pt`.
 * Uses coarse sampling followed by local golden-section refinement.
 */
export function closestPointOnCubic(
  seg: CubicSegment,
  pt: Vec2,
  samples = 24
): { t: number; point: Vec2; dist: number } {
  let bestT = 0;
  let bestDist = Infinity;
  let bestPt = { ...seg.p0 };

  const step = 1 / Math.max(4, samples);
  for (let i = 0; i <= samples; i += 1) {
    const t = i * step;
    const p = evalCubic(seg, t);
    const d = dist(p, pt);
    if (d < bestDist) {
      bestDist = d;
      bestT = t;
      bestPt = p;
    }
  }

  // Local golden-section refinement
  let lo = Math.max(0, bestT - step);
  let hi = Math.min(1, bestT + step);
  const phi = 0.6180339887498949;
  for (let iter = 0; iter < 14; iter += 1) {
    const m1 = hi - (hi - lo) * phi;
    const m2 = lo + (hi - lo) * phi;
    const p1 = evalCubic(seg, m1);
    const p2 = evalCubic(seg, m2);
    const d1 = dist(p1, pt);
    const d2 = dist(p2, pt);
    if (d1 < d2) {
      hi = m2;
      if (d1 < bestDist) {
        bestDist = d1;
        bestT = m1;
        bestPt = p1;
      }
    } else {
      lo = m1;
      if (d2 < bestDist) {
        bestDist = d2;
        bestT = m2;
        bestPt = p2;
      }
    }
  }

  return { t: bestT, point: bestPt, dist: bestDist };
}

/**
 * Shortest distance from a point to a flattened polyline.
 */
export function distanceToPolyline(pt: Vec2, poly: Vec2[]): number {
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return dist(pt, poly[0]);
  let minD = Infinity;
  for (let i = 0; i < poly.length - 1; i += 1) {
    const a = poly[i];
    const b = poly[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-9) {
      t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    }
    const px = a.x + t * dx;
    const py = a.y + t * dy;
    const d = Math.hypot(pt.x - px, pt.y - py);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Convert Vector Master PathData anchors into world-space CubicSegment[].
 */
export function pathDataToCubicSegments(
  pathData: PathData,
  offset: Vec2 = { x: 0, y: 0 }
): CubicSegment[] {
  const pts = pathData.points;
  if (!pts || pts.length < 2) return [];
  const segCount = pathData.closed ? pts.length : pts.length - 1;
  const segments: CubicSegment[] = [];

  for (let i = 0; i < segCount; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const p0: Vec2 = { x: offset.x + a.x, y: offset.y + a.y };
    const p3: Vec2 = { x: offset.x + b.x, y: offset.y + b.y };
    const p1: Vec2 = a.outHandle
      ? { x: p0.x + a.outHandle.dx, y: p0.y + a.outHandle.dy }
      : { ...p0 };
    const p2: Vec2 = b.inHandle
      ? { x: p3.x + b.inHandle.dx, y: p3.y + b.inHandle.dy }
      : { ...p3 };
    segments.push({ p0, p1, p2, p3 });
  }
  return segments;
}
