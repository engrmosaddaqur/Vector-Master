import {
  buildVariableWidthOutlinePathData,
  nextId,
  samplePathToPolyline,
} from './pathEngine';
import { PathData, Point2D, VectorBrushDef } from './types';

export interface BrushPresetItem {
  id: string;
  name: string;
  brush: VectorBrushDef;
}

export const VECTOR_BRUSH_PRESETS: BrushPresetItem[] = [
  {
    id: 'brush_none',
    name: 'Basic Uniform',
    brush: { type: 'none', presetId: 'brush_none' },
  },
  {
    id: 'brush_calli_45',
    name: 'Calligraphic Nib 45°',
    brush: { type: 'calligraphic', presetId: 'brush_calli_45', angle: 45, roundness: 0.35 },
  },
  {
    id: 'brush_calli_flat',
    name: 'Flat Marker Nib 15°',
    brush: { type: 'calligraphic', presetId: 'brush_calli_flat', angle: 15, roundness: 0.22 },
  },
  {
    id: 'brush_art_taper',
    name: 'Tapered Ink Art',
    brush: { type: 'art', presetId: 'brush_art_taper', size: 1.4 },
  },
  {
    id: 'brush_charcoal',
    name: 'Charcoal Grain Art',
    brush: { type: 'art', presetId: 'brush_charcoal', size: 1.2, scatter: 0.28 },
  },
  {
    id: 'brush_pattern_dots',
    name: 'Beaded Pearl Pattern',
    brush: { type: 'pattern', presetId: 'brush_pattern_dots', spacing: 18 },
  },
  {
    id: 'brush_pattern_chevron',
    name: 'Chevron Link Pattern',
    brush: { type: 'pattern', presetId: 'brush_pattern_chevron', spacing: 22 },
  },
  {
    id: 'brush_scatter_stars',
    name: 'Sparkle Scatter',
    brush: { type: 'scatter', presetId: 'brush_scatter_stars', spacing: 24, scatter: 0.65 },
  },
];

export interface BrushRenderShape {
  pathData: PathData;
  filled: boolean;
  opacity?: number;
}

function hashSeed(str: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleEquidistantAlongPolyline(pts: Point2D[], step: number): Array<{ pt: Point2D; tangent: Point2D }> {
  if (pts.length < 2) return [];
  const out: Array<{ pt: Point2D; tangent: Point2D }> = [];
  let accum = 0;
  const firstDx = pts[1].x - pts[0].x;
  const firstDy = pts[1].y - pts[0].y;
  const firstLen = Math.hypot(firstDx, firstDy) || 1;
  out.push({ pt: pts[0], tangent: { x: firstDx / firstLen, y: firstDy / firstLen } });

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-4) continue;
    const tx = (b.x - a.x) / segLen;
    const ty = (b.y - a.y) / segLen;
    let d = step - accum;
    while (d <= segLen) {
      const r = d / segLen;
      out.push({
        pt: { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r },
        tangent: { x: tx, y: ty },
      });
      d += step;
    }
    accum = segLen - (d - step);
  }
  return out;
}

function makeRotatedDiamond(cx: number, cy: number, rx: number, ry: number, angleRad: number): PathData {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const raw: Point2D[] = [
    { x: rx, y: 0 },
    { x: 0, y: ry },
    { x: -rx, y: 0 },
    { x: 0, y: -ry },
  ];
  return {
    closed: true,
    points: raw.map((p) => ({
      id: nextId('bp'),
      x: cx + p.x * cos - p.y * sin,
      y: cy + p.x * sin + p.y * cos,
      pointType: 'corner' as const,
    })),
  };
}

function makeCirclePoly(cx: number, cy: number, r: number, sides = 8): PathData {
  const points = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    points.push({
      id: nextId('bp'),
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      pointType: 'corner' as const,
    });
  }
  return { closed: true, points };
}

function makeStarPoly(cx: number, cy: number, outerR: number, innerR: number, rotRad: number): PathData {
  const points = [];
  for (let i = 0; i < 8; i++) {
    const a = rotRad + (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    points.push({
      id: nextId('bp'),
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      pointType: 'corner' as const,
    });
  }
  return { closed: true, points };
}

/**
 * Generates Illustrator-style Calligraphic, Art, Pattern, or Scatter brush vector geometry along any PathData.
 */
export function buildBrushRenderPaths(
  pd: PathData,
  brush: VectorBrushDef | undefined,
  strokeWidth: number,
  seedKey = 'brush'
): BrushRenderShape[] {
  if (!brush || brush.type === 'none' || strokeWidth <= 0 || pd.points.length < 2) {
    return [];
  }

  const pts = samplePathToPolyline(pd, 12);
  if (pd.closed && pts.length > 2) pts.push(pts[0]);
  if (pts.length < 2) return [];

  if (brush.type === 'calligraphic') {
    const nibAngle = ((brush.angle ?? 45) * Math.PI) / 180;
    const roundness = Math.max(0.15, Math.min(1, brush.roundness ?? 0.35));
    const profile = pts.map((_, idx) => {
      const i0 = Math.max(0, idx - 1);
      const i1 = Math.min(pts.length - 1, idx + 1);
      const tx = pts[i1].x - pts[i0].x;
      const ty = pts[i1].y - pts[i0].y;
      const segAngle = Math.atan2(ty, tx);
      // Width depends on alignment between path tangent and nib angle
      const factor = roundness + (1 - roundness) * Math.abs(Math.sin(segAngle - nibAngle));
      return { t: idx / Math.max(1, pts.length - 1), scale: factor * 1.35 };
    });
    const ribbon = buildVariableWidthOutlinePathData(pd, strokeWidth, profile);
    return ribbon ? [{ pathData: ribbon, filled: true }] : [];
  }

  if (brush.type === 'art') {
    const isCharcoal = brush.presetId === 'brush_charcoal';
    const scaleBoost = brush.size ?? 1.25;
    const profile = isCharcoal
      ? [
          { t: 0, scale: 0.35 },
          { t: 0.15, scale: 1.25 * scaleBoost },
          { t: 0.35, scale: 0.85 * scaleBoost },
          { t: 0.55, scale: 1.3 * scaleBoost },
          { t: 0.78, scale: 0.9 * scaleBoost },
          { t: 1, scale: 0.3 },
        ]
      : [
          { t: 0, scale: 0.15 },
          { t: 0.2, scale: 1.1 * scaleBoost },
          { t: 0.5, scale: 1.35 * scaleBoost },
          { t: 0.8, scale: 1.1 * scaleBoost },
          { t: 1, scale: 0.15 },
        ];
    const ribbon = buildVariableWidthOutlinePathData(pd, strokeWidth, profile);
    const out: BrushRenderShape[] = ribbon ? [{ pathData: ribbon, filled: true }] : [];
    if (isCharcoal) {
      const rand = hashSeed(seedKey);
      const samples = sampleEquidistantAlongPolyline(pts, Math.max(10, strokeWidth * 1.4));
      for (const s of samples) {
        if (rand() > 0.45) continue;
        const nx = -s.tangent.y;
        const ny = s.tangent.x;
        const jitter = (rand() - 0.5) * strokeWidth * 1.1;
        out.push({
          pathData: makeCirclePoly(s.pt.x + nx * jitter, s.pt.y + ny * jitter, Math.max(1, strokeWidth * (0.14 + rand() * 0.18)), 6),
          filled: true,
          opacity: 0.65,
        });
      }
    }
    return out;
  }

  if (brush.type === 'pattern') {
    const step = Math.max(8, brush.spacing ?? Math.max(14, strokeWidth * 2.2));
    const samples = sampleEquidistantAlongPolyline(pts, step);
    const r = Math.max(2.5, strokeWidth * 0.75);
    if (brush.presetId === 'brush_pattern_chevron') {
      return samples.map((s) => {
        const ang = Math.atan2(s.tangent.y, s.tangent.x);
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const rot = (lx: number, ly: number) => ({
          x: s.pt.x + lx * cos - ly * sin,
          y: s.pt.y + lx * sin + ly * cos,
        });
        const p1 = rot(-r * 0.8, -r);
        const p2 = rot(r * 0.6, 0);
        const p3 = rot(-r * 0.8, r);
        const p4 = rot(-r * 0.15, 0);
        return {
          filled: true,
          pathData: {
            closed: true,
            points: [p1, p2, p3, p4].map((p) => ({ id: nextId('bp'), ...p, pointType: 'corner' as const })),
          },
        };
      });
    }
    return samples.map((s) => ({
      pathData: makeCirclePoly(s.pt.x, s.pt.y, r, 10),
      filled: true,
    }));
  }

  if (brush.type === 'scatter') {
    const step = Math.max(10, brush.spacing ?? Math.max(18, strokeWidth * 2.6));
    const samples = sampleEquidistantAlongPolyline(pts, step);
    const rand = hashSeed(seedKey);
    const spread = (brush.scatter ?? 0.6) * strokeWidth * 2.2;
    return samples.map((s) => {
      const nx = -s.tangent.y;
      const ny = s.tangent.x;
      const offset = (rand() - 0.5) * 2 * spread;
      const scale = 0.65 + rand() * 0.85;
      const cx = s.pt.x + nx * offset;
      const cy = s.pt.y + ny * offset;
      const outerR = Math.max(3, strokeWidth * 0.9 * scale);
      return {
        pathData: brush.presetId === 'brush_scatter_stars'
          ? makeStarPoly(cx, cy, outerR, outerR * 0.42, rand() * Math.PI)
          : makeRotatedDiamond(cx, cy, outerR, outerR * 0.7, rand() * Math.PI),
        filled: true,
        opacity: 0.75 + rand() * 0.25,
      };
    });
  }

  return [];
}
