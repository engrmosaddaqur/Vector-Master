import { nextId, shapeToPathData } from './pathEngine';
import { AnchorPoint, PathData, Point2D, VectorObject } from './types';

export type PathDistortEffectType = 'zigzag' | 'roughen' | 'pucker' | 'bloat' | 'twist';

export interface PathDistortOptions {
  /** Amplitude in px (Zig-Zag / Roughen), strength ratio (Pucker/Bloat), or angle degrees (Twist). */
  amount?: number;
  /** Subdivisions per original segment (Zig-Zag ridges, Roughen detail, Twist density). */
  detail?: number;
  /** Smooth Bezier ridges for Zig-Zag / Roughen. */
  smooth?: boolean;
  /** Deterministic PRNG seed for Roughen. */
  seed?: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function evalSegmentPoint(p0: AnchorPoint, p1: AnchorPoint, t: number): Point2D {
  const hasOut = p0.outHandle && (p0.outHandle.dx !== 0 || p0.outHandle.dy !== 0);
  const hasIn = p1.inHandle && (p1.inHandle.dx !== 0 || p1.inHandle.dy !== 0);
  if (!hasOut && !hasIn) {
    return {
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
    };
  }
  const c1x = p0.x + (p0.outHandle?.dx ?? 0);
  const c1y = p0.y + (p0.outHandle?.dy ?? 0);
  const c2x = p1.x + (p1.inHandle?.dx ?? 0);
  const c2y = p1.y + (p1.inHandle?.dy ?? 0);
  const mt = 1 - t;
  return {
    x: mt * mt * mt * p0.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p1.x,
    y: mt * mt * mt * p0.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p1.y,
  };
}

function evalSegmentTangent(p0: AnchorPoint, p1: AnchorPoint, t: number): Point2D {
  const dt = 1e-3;
  const t0 = Math.max(0, t - dt);
  const t1 = Math.min(1, t + dt);
  const a = evalSegmentPoint(p0, p1, t0);
  const b = evalSegmentPoint(p0, p1, t1);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function computeCentroid(points: Point2D[]): Point2D {
  if (points.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

/**
 * Zig-Zag / Wave Effect: subdivides each segment into alternating normal peaks.
 */
export function applyZigZagToPath(
  pd: PathData,
  size = 10,
  ridgesPerSegment = 4,
  smooth = false
): PathData {
  const src = pd.points;
  if (src.length < 2) return structuredClone(pd);

  const ridges = Math.max(2, Math.min(24, Math.round(ridgesPerSegment)));
  const amp = Math.max(-200, Math.min(200, size));
  const segCount = pd.closed ? src.length : src.length - 1;
  const outPoints: AnchorPoint[] = [];

  for (let i = 0; i < segCount; i++) {
    const p0 = src[i];
    const p1 = src[(i + 1) % src.length];
    const subSteps = ridges * 2;

    for (let s = 0; s < subSteps; s++) {
      const t = s / subSteps;
      const base = evalSegmentPoint(p0, p1, t);
      const tan = evalSegmentTangent(p0, p1, t);
      const nx = -tan.y;
      const ny = tan.x;
      // Alternating crests and troughs on odd steps; vertices on t=0 remain anchored
      const waveSign = s === 0 ? 0 : s % 2 === 1 ? 1 : -1;
      const x = round2(base.x + nx * amp * waveSign);
      const y = round2(base.y + ny * amp * waveSign);

      if (smooth && waveSign !== 0) {
        const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y) / subSteps;
        const handleLen = segLen * 0.42;
        outPoints.push({
          id: nextId(),
          x,
          y,
          pointType: 'smooth',
          inHandle: { dx: round2(-tan.x * handleLen), dy: round2(-tan.y * handleLen) },
          outHandle: { dx: round2(tan.x * handleLen), dy: round2(tan.y * handleLen) },
        });
      } else {
        outPoints.push({
          id: nextId(),
          x,
          y,
          pointType: 'corner',
        });
      }
    }
  }

  if (!pd.closed) {
    const last = src[src.length - 1];
    outPoints.push({ id: nextId(), x: round2(last.x), y: round2(last.y), pointType: 'corner' });
  }

  return { closed: pd.closed, points: outPoints };
}

/**
 * Roughen Effect: deterministic organic displacement along segment normals & tangents.
 */
export function applyRoughenToPath(
  pd: PathData,
  amount = 8,
  detailPerSegment = 4,
  seed = 1337,
  smooth = false
): PathData {
  const src = pd.points;
  if (src.length < 2) return structuredClone(pd);

  const rng = mulberry32(seed);
  const subs = Math.max(2, Math.min(20, Math.round(detailPerSegment)));
  const amp = Math.max(0.5, Math.min(200, Math.abs(amount)));
  const segCount = pd.closed ? src.length : src.length - 1;
  const outPoints: AnchorPoint[] = [];

  for (let i = 0; i < segCount; i++) {
    const p0 = src[i];
    const p1 = src[(i + 1) % src.length];
    for (let s = 0; s < subs; s++) {
      const t = s / subs;
      const base = evalSegmentPoint(p0, p1, t);
      const tan = evalSegmentTangent(p0, p1, t);
      const nx = -tan.y;
      const ny = tan.x;
      const nOffset = (rng() * 2 - 1) * amp;
      const tOffset = (rng() * 2 - 1) * amp * 0.25;
      const x = round2(base.x + nx * nOffset + tan.x * tOffset);
      const y = round2(base.y + ny * nOffset + tan.y * tOffset);

      if (smooth) {
        const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y) / subs;
        const hLen = segLen * (0.25 + rng() * 0.2);
        outPoints.push({
          id: nextId(),
          x,
          y,
          pointType: 'smooth',
          inHandle: { dx: round2(-tan.x * hLen), dy: round2(-tan.y * hLen) },
          outHandle: { dx: round2(tan.x * hLen), dy: round2(tan.y * hLen) },
        });
      } else {
        outPoints.push({
          id: nextId(),
          x,
          y,
          pointType: 'corner',
        });
      }
    }
  }

  if (!pd.closed) {
    const last = src[src.length - 1];
    const nOffset = (rng() * 2 - 1) * amp;
    outPoints.push({
      id: nextId(),
      x: round2(last.x + nOffset),
      y: round2(last.y + (rng() * 2 - 1) * amp),
      pointType: 'corner',
    });
  }

  return { closed: pd.closed, points: outPoints };
}

/**
 * Pucker & Bloat Effect:
 * - Positive `strength` (> 0): Bloats segments outward into scalloped petals while gently contracting corners.
 * - Negative `strength` (< 0): Puckers segments inward toward the centroid for sharp concave star spikes.
 */
export function applyPuckerBloatToPath(pd: PathData, strength = 0.35): PathData {
  const src = pd.points;
  if (src.length < 2) return structuredClone(pd);

  const s = Math.max(-1.2, Math.min(1.2, strength));
  const centroid = computeCentroid(src);
  const segCount = pd.closed ? src.length : src.length - 1;

  // Move anchors slightly opposite to control handles for classic Illustrator-style Pucker/Bloat balance
  const newAnchors: AnchorPoint[] = src.map((p) => {
    const vx = p.x - centroid.x;
    const vy = p.y - centroid.y;
    const anchorScale = 1 - s * 0.18;
    return {
      ...p,
      id: p.id || nextId(),
      x: round2(centroid.x + vx * anchorScale),
      y: round2(centroid.y + vy * anchorScale),
      pointType: 'corner',
      inHandle: undefined,
      outHandle: undefined,
    };
  });

  for (let i = 0; i < segCount; i++) {
    const a = newAnchors[i];
    const b = newAnchors[(i + 1) % newAnchors.length];
    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5;
    const dirX = midX - centroid.x;
    const dirY = midY - centroid.y;

    // Positive bloats outward (+dir), negative puckers inward toward centroid (-dir)
    const cPush = s * 0.85;
    const ctrlX = midX + dirX * cPush;
    const ctrlY = midY + dirY * cPush;

    const c1x = a.x + (ctrlX - a.x) * 0.72;
    const c1y = a.y + (ctrlY - a.y) * 0.72;
    const c2x = b.x + (ctrlX - b.x) * 0.72;
    const c2y = b.y + (ctrlY - b.y) * 0.72;

    a.outHandle = { dx: round2(c1x - a.x), dy: round2(c1y - a.y) };
    b.inHandle = { dx: round2(c2x - b.x), dy: round2(c2y - b.y) };
  }

  return { closed: pd.closed, points: newAnchors };
}

function rotatePointAround(px: number, py: number, cx: number, cy: number, rad: number): Point2D {
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

/**
 * Twist / Swirl Effect: subdivides segments gently so straight edges curve smoothly,
 * then rotates vertices and Bezier handles proportionally to radial distance from centroid.
 */
export function applyTwistToPath(pd: PathData, angleDeg = 60, subdivisions = 4): PathData {
  const src = pd.points;
  if (src.length < 2) return structuredClone(pd);

  const subs = Math.max(1, Math.min(12, Math.round(subdivisions)));
  const sampled: AnchorPoint[] = [];
  const segCount = pd.closed ? src.length : src.length - 1;

  for (let i = 0; i < segCount; i++) {
    const p0 = src[i];
    const p1 = src[(i + 1) % src.length];
    for (let s = 0; s < subs; s++) {
      const t = s / subs;
      if (s === 0 && subs === 1) {
        sampled.push({ ...p0, id: nextId() });
      } else {
        const pt = evalSegmentPoint(p0, p1, t);
        sampled.push({
          id: nextId(),
          x: pt.x,
          y: pt.y,
          pointType: s === 0 ? p0.pointType : 'smooth',
        });
      }
    }
  }
  if (!pd.closed) {
    const last = src[src.length - 1];
    sampled.push({ ...last, id: nextId() });
  }

  const centroid = computeCentroid(sampled);
  let maxR = 1;
  for (const p of sampled) {
    maxR = Math.max(maxR, Math.hypot(p.x - centroid.x, p.y - centroid.y));
  }
  const totalRad = (angleDeg * Math.PI) / 180;

  const twisted = sampled.map((p) => {
    const r = Math.hypot(p.x - centroid.x, p.y - centroid.y);
    const localRad = totalRad * (r / maxR);
    const pos = rotatePointAround(p.x, p.y, centroid.x, centroid.y, localRad);

    let inHandle = p.inHandle;
    if (inHandle) {
      const hp = rotatePointAround(p.x + inHandle.dx, p.y + inHandle.dy, centroid.x, centroid.y, localRad);
      inHandle = { dx: round2(hp.x - pos.x), dy: round2(hp.y - pos.y) };
    }
    let outHandle = p.outHandle;
    if (outHandle) {
      const hp = rotatePointAround(p.x + outHandle.dx, p.y + outHandle.dy, centroid.x, centroid.y, localRad);
      outHandle = { dx: round2(hp.x - pos.x), dy: round2(hp.y - pos.y) };
    }

    return {
      ...p,
      x: round2(pos.x),
      y: round2(pos.y),
      inHandle,
      outHandle,
    };
  });

  return { closed: pd.closed, points: twisted };
}

export function applyPathDistortEffectToObject(
  obj: VectorObject,
  effect: PathDistortEffectType,
  options: PathDistortOptions = {}
): PathData {
  const base = obj.pathData ? structuredClone(obj.pathData) : shapeToPathData(obj);
  switch (effect) {
    case 'zigzag':
      return applyZigZagToPath(
        base,
        options.amount ?? 10,
        options.detail ?? 4,
        Boolean(options.smooth)
      );
    case 'roughen':
      return applyRoughenToPath(
        base,
        options.amount ?? 8,
        options.detail ?? 4,
        options.seed ?? 1337,
        Boolean(options.smooth)
      );
    case 'pucker':
      return applyPuckerBloatToPath(base, -(Math.abs(options.amount ?? 0.38)));
    case 'bloat':
      return applyPuckerBloatToPath(base, Math.abs(options.amount ?? 0.38));
    case 'twist':
      return applyTwistToPath(base, options.amount ?? 65, options.detail ?? 4);
  }
}
