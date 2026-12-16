import { nextId, shapeToPathData } from './pathEngine';
import { PatternDef, PatternPrimitive, PatternTileMode, VectorObject } from './types';

export const BUILTIN_PATTERNS: Record<string, PatternDef> = {
  pat_polka_sky: {
    id: 'pat_polka_sky',
    name: 'Polka Dots',
    tileMode: 'brick-row',
    width: 28,
    height: 28,
    background: '#E0F2FE',
    primitives: [
      { kind: 'circle', x: 14, y: 14, r: 5, fill: '#0284C7' },
    ],
  },
  pat_diagonal_stripe: {
    id: 'pat_diagonal_stripe',
    name: 'Diagonal Stripes',
    tileMode: 'grid',
    width: 20,
    height: 20,
    background: '#0F172A',
    primitives: [
      { kind: 'line', x: -4, y: 24, x2: 24, y2: -4, stroke: '#38BDF8', strokeWidth: 5 },
      { kind: 'line', x: -14, y: 14, x2: 14, y2: -14, stroke: '#38BDF8', strokeWidth: 5 },
      { kind: 'line', x: 6, y: 34, x2: 34, y2: 6, stroke: '#38BDF8', strokeWidth: 5 },
    ],
  },
  pat_grid_blueprint: {
    id: 'pat_grid_blueprint',
    name: 'Blueprint Grid',
    tileMode: 'grid',
    width: 24,
    height: 24,
    background: '#1E3A8A',
    primitives: [
      { kind: 'line', x: 0, y: 0, x2: 24, y2: 0, stroke: 'rgba(147,197,253,0.45)', strokeWidth: 1 },
      { kind: 'line', x: 0, y: 0, x2: 0, y2: 24, stroke: 'rgba(147,197,253,0.45)', strokeWidth: 1 },
    ],
  },
  pat_memphis_geo: {
    id: 'pat_memphis_geo',
    name: 'Bauhaus Memphis',
    tileMode: 'grid',
    width: 48,
    height: 48,
    background: '#FEF3C7',
    primitives: [
      { kind: 'circle', x: 12, y: 12, r: 6, fill: '#EF4444' },
      { kind: 'rect', x: 28, y: 8, width: 12, height: 12, fill: '#3B82F6' },
      { kind: 'polygon', x: 0, y: 0, points: '12,30 22,44 2,44', fill: '#10B981' },
      { kind: 'line', x: 28, y: 36, x2: 42, y2: 28, stroke: '#0F172A', strokeWidth: 3 },
    ],
  },
  pat_isometric_cube: {
    id: 'pat_isometric_cube',
    name: 'Isometric Blocks',
    tileMode: 'hex',
    width: 36,
    height: 42,
    background: '#1E293B',
    primitives: [
      { kind: 'polygon', x: 0, y: 0, points: '18,2 34,11 18,20 2,11', fill: '#38BDF8' },
      { kind: 'polygon', x: 0, y: 0, points: '2,11 18,20 18,38 2,29', fill: '#0284C7' },
      { kind: 'polygon', x: 0, y: 0, points: '34,11 34,29 18,38 18,20', fill: '#0369A1' },
    ],
  },
  pat_halftone_rose: {
    id: 'pat_halftone_rose',
    name: 'Halftone Pop',
    tileMode: 'brick-col',
    width: 18,
    height: 18,
    background: '#FFF1F2',
    primitives: [
      { kind: 'circle', x: 9, y: 9, r: 4.5, fill: '#E11D48' },
    ],
  },
};

export function resolvePatternTileSize(pat: PatternDef): { width: number; height: number } {
  if (pat.tileMode === 'brick-row') return { width: pat.width * 2, height: pat.height * 2 };
  if (pat.tileMode === 'brick-col') return { width: pat.width * 2, height: pat.height * 2 };
  if (pat.tileMode === 'hex') return { width: pat.width, height: pat.height };
  return { width: pat.width, height: pat.height };
}

export function expandPatternPrimitivesForTileMode(pat: PatternDef): Array<{ offsetX: number; offsetY: number }> {
  if (pat.tileMode === 'brick-row') {
    return [
      { offsetX: 0, offsetY: 0 },
      { offsetX: pat.width, offsetY: 0 },
      { offsetX: pat.width * 0.5, offsetY: pat.height },
      { offsetX: pat.width * 1.5, offsetY: pat.height },
      { offsetX: -pat.width * 0.5, offsetY: pat.height },
    ];
  }
  if (pat.tileMode === 'brick-col') {
    return [
      { offsetX: 0, offsetY: 0 },
      { offsetX: 0, offsetY: pat.height },
      { offsetX: pat.width, offsetY: pat.height * 0.5 },
      { offsetX: pat.width, offsetY: pat.height * 1.5 },
      { offsetX: pat.width, offsetY: -pat.height * 0.5 },
    ];
  }
  return [{ offsetX: 0, offsetY: 0 }];
}

function renderPrimitiveSvgString(p: PatternPrimitive, ox: number, oy: number): string {
  const fill = p.fill ? `fill="${p.fill}"` : 'fill="none"';
  const stroke = p.stroke ? `stroke="${p.stroke}" stroke-width="${p.strokeWidth ?? 1}"` : 'stroke="none"';
  if (p.kind === 'circle') {
    return `<circle cx="${p.x + ox}" cy="${p.y + oy}" r="${p.r ?? 4}" ${fill} ${stroke} />`;
  }
  if (p.kind === 'rect') {
    return `<rect x="${p.x + ox}" y="${p.y + oy}" width="${p.width ?? 10}" height="${p.height ?? 10}" ${fill} ${stroke} />`;
  }
  if (p.kind === 'line') {
    return `<line x1="${p.x + ox}" y1="${p.y + oy}" x2="${(p.x2 ?? p.x) + ox}" y2="${(p.y2 ?? p.y) + oy}" ${stroke} stroke-linecap="round" />`;
  }
  if (p.kind === 'polygon' && p.points) {
    return `<polygon points="${p.points}" transform="translate(${ox}, ${oy})" ${fill} ${stroke} />`;
  }
  return '';
}

export function renderPatternDefToSvg(pat: PatternDef, defId: string, scale = 1, rotation = 0): string {
  const tile = resolvePatternTileSize(pat);
  const offsets = expandPatternPrimitivesForTileMode(pat);
  const bg = pat.background && pat.background !== 'transparent'
    ? `<rect width="${tile.width}" height="${tile.height}" fill="${pat.background}" />`
    : '';
  const body = offsets
    .flatMap((off) => pat.primitives.map((pr) => renderPrimitiveSvgString(pr, off.offsetX, off.offsetY)))
    .join('');
  const transforms: string[] = [];
  if (scale !== 1) transforms.push(`scale(${scale})`);
  if (rotation !== 0) transforms.push(`rotate(${rotation})`);
  const ptAttr = transforms.length ? ` patternTransform="${transforms.join(' ')}"` : '';
  return `<pattern id="${defId}" width="${tile.width}" height="${tile.height}" patternUnits="userSpaceOnUse"${ptAttr}>${bg}${body}</pattern>`;
}

/**
 * Creates a reusable seamless PatternDef from selected canvas objects.
 */
export function createPatternFromObjects(
  objects: VectorObject[],
  name: string,
  tileMode: PatternTileMode = 'grid',
  padding = 12
): PatternDef | null {
  if (objects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const o of objects) {
    minX = Math.min(minX, o.x);
    minY = Math.min(minY, o.y);
    maxX = Math.max(maxX, o.x + Math.max(4, o.width));
    maxY = Math.max(maxY, o.y + Math.max(4, o.height));
  }
  const w = Math.max(16, Math.round(maxX - minX + padding * 2));
  const h = Math.max(16, Math.round(maxY - minY + padding * 2));
  const primitives: PatternPrimitive[] = [];

  for (const o of objects) {
    const ox = o.x - minX + padding;
    const oy = o.y - minY + padding;
    const fill = o.fill.type === 'none' ? undefined : o.fill.color;
    const stroke = o.stroke.type === 'none' || o.stroke.width <= 0 ? undefined : o.stroke.color;
    const strokeWidth = o.stroke.width;
    if (o.type === 'ellipse') {
      primitives.push({
        kind: 'circle',
        x: ox + o.width / 2,
        y: oy + o.height / 2,
        r: Math.max(2, Math.min(o.width, o.height) / 2),
        fill,
        stroke,
        strokeWidth,
      });
    } else if (o.type === 'rect') {
      primitives.push({
        kind: 'rect',
        x: ox,
        y: oy,
        width: o.width,
        height: o.height,
        fill,
        stroke,
        strokeWidth,
      });
    } else {
      const pd = shapeToPathData(o);
      const pts = pd.points.map((p) => `${(ox + p.x).toFixed(1)},${(oy + p.y).toFixed(1)}`).join(' ');
      if (pts) {
        primitives.push({
          kind: 'polygon',
          x: 0,
          y: 0,
          points: pts,
          fill,
          stroke,
          strokeWidth,
        });
      }
    }
  }

  return {
    id: nextId('pat'),
    name: name.trim() || 'Custom Pattern',
    tileMode,
    width: w,
    height: h,
    background: 'transparent',
    primitives,
  };
}
