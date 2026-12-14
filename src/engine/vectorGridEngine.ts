import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { nextId } from './pathEngine';
import { AnchorPoint, PathData, VectorObject } from './types';

export type VectorGridPattern = 'lines' | 'dots' | 'crosshairs' | 'isometric';

export interface VectorGridGeneratorConfig {
  x: number;
  y: number;
  width: number;
  height: number;
  pattern: VectorGridPattern;
  cols: number;
  rows: number;
  strokeColor: string;
  strokeWidth: number;
  dotRadius: number;
  fillColor: string;
  includeBorder: boolean;
  opacity?: number;
  layerId: string;
  name?: string;
}

export interface VectorGridPreviewPrimitives {
  lines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  dots: Array<{ cx: number; cy: number; r: number }>;
  border: boolean;
}

function clampGridCount(val: number, fallback = 6): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(2, Math.min(24, Math.round(val)));
}

/**
 * Liang-Barsky parametric segment clipping against [0, 0, width, height].
 */
function clipLineToBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  height: number
): { x1: number; y1: number; x2: number; y2: number } | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;

  const checks: Array<[number, number]> = [
    [-dx, x1],
    [dx, width - x1],
    [-dy, y1],
    [dy, height - y1],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }

  if (t1 <= t0) return null;
  const cx1 = Number((x1 + t0 * dx).toFixed(2));
  const cy1 = Number((y1 + t0 * dy).toFixed(2));
  const cx2 = Number((x1 + t1 * dx).toFixed(2));
  const cy2 = Number((y1 + t1 * dy).toFixed(2));
  if (Math.hypot(cx2 - cx1, cy2 - cy1) < 0.5) return null;
  return { x1: cx1, y1: cy1, x2: cx2, y2: cy2 };
}

/**
 * Computes normalized local [0..width, 0..height] primitives for live preview and vector object creation.
 */
export function buildVectorGridPreviewPrimitives(
  width: number,
  height: number,
  options: {
    pattern: VectorGridPattern;
    cols: number;
    rows: number;
    dotRadius: number;
    includeBorder: boolean;
  }
): VectorGridPreviewPrimitives {
  const w = Math.max(16, width);
  const h = Math.max(16, height);
  const cols = clampGridCount(options.cols, 6);
  const rows = clampGridCount(options.rows, 6);
  const pattern = options.pattern;
  const includeBorder = options.includeBorder;
  const maxDimStep = Math.min(w / Math.max(1, cols), h / Math.max(1, rows));
  const r = Math.max(1, Math.min(maxDimStep * 0.42, options.dotRadius || 4));

  const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const dots: Array<{ cx: number; cy: number; r: number }> = [];

  if (pattern === 'lines') {
    const startCol = includeBorder ? 1 : 0;
    const endCol = includeBorder ? cols - 1 : cols;
    for (let c = startCol; c <= endCol; c++) {
      const lx = Number(((c / cols) * w).toFixed(2));
      lines.push({ x1: lx, y1: 0, x2: lx, y2: h });
    }
    const startRow = includeBorder ? 1 : 0;
    const endRow = includeBorder ? rows - 1 : rows;
    for (let row = startRow; row <= endRow; row++) {
      const ly = Number(((row / rows) * h).toFixed(2));
      lines.push({ x1: 0, y1: ly, x2: w, y2: ly });
    }
  } else if (pattern === 'dots') {
    const padX = includeBorder ? Math.min(w * 0.12, Math.max(r * 2.2, w / (cols * 2))) : r;
    const padY = includeBorder ? Math.min(h * 0.12, Math.max(r * 2.2, h / (rows * 2))) : r;
    const spanW = Math.max(4, w - padX * 2);
    const spanH = Math.max(4, h - padY * 2);
    for (let row = 0; row < rows; row++) {
      const cy = Number((padY + (rows > 1 ? (row / (rows - 1)) * spanH : spanH / 2)).toFixed(2));
      for (let c = 0; c < cols; c++) {
        const cx = Number((padX + (cols > 1 ? (c / (cols - 1)) * spanW : spanW / 2)).toFixed(2));
        dots.push({ cx, cy, r: Number(r.toFixed(2)) });
      }
    }
  } else if (pattern === 'crosshairs') {
    const arm = Math.max(3, Math.min(maxDimStep * 0.34, Math.max(4, r * 1.8)));
    const padX = includeBorder ? Math.min(w * 0.12, Math.max(arm * 1.5, w / (cols * 2))) : arm;
    const padY = includeBorder ? Math.min(h * 0.12, Math.max(arm * 1.5, h / (rows * 2))) : arm;
    const spanW = Math.max(4, w - padX * 2);
    const spanH = Math.max(4, h - padY * 2);
    for (let row = 0; row < rows; row++) {
      const cy = Number((padY + (rows > 1 ? (row / (rows - 1)) * spanH : spanH / 2)).toFixed(2));
      for (let c = 0; c < cols; c++) {
        const cx = Number((padX + (cols > 1 ? (c / (cols - 1)) * spanW : spanW / 2)).toFixed(2));
        lines.push({ x1: Number((cx - arm).toFixed(2)), y1: cy, x2: Number((cx + arm).toFixed(2)), y2: cy });
        lines.push({ x1: cx, y1: Number((cy - arm).toFixed(2)), x2: cx, y2: Number((cy + arm).toFixed(2)) });
      }
    }
  } else if (pattern === 'isometric') {
    // True 60° / 120° isometric triangle lattice
    const stepX = w / cols;
    const triH = stepX * Math.sin(Math.PI / 3);
    const rowCount = Math.max(2, Math.ceil(h / Math.max(6, triH)));

    // Horizontal iso baselines
    const startR = includeBorder ? 1 : 0;
    for (let rIdx = startR; rIdx <= rowCount; rIdx++) {
      const ly = Number((rIdx * triH).toFixed(2));
      if (ly > 0.5 && ly < h - 0.5) {
        lines.push({ x1: 0, y1: ly, x2: w, y2: ly });
      }
    }

    // 60° & 120° diagonal families clipped to [0..w, 0..h]
    const tan60 = Math.tan(Math.PI / 3);
    const dxAcross = h / tan60;
    const kMin = -Math.ceil(dxAcross / stepX) - 1;
    const kMax = cols + Math.ceil(dxAcross / stepX) + 1;
    for (let k = kMin; k <= kMax; k++) {
      const xStart = k * stepX;
      // +60° family (top-right to bottom-left in screen Y)
      const diagA = clipLineToBox(xStart, 0, xStart - dxAcross, h, w, h);
      if (diagA) lines.push(diagA);
      // -60° family (top-left to bottom-right in screen Y)
      const diagB = clipLineToBox(xStart, 0, xStart + dxAcross, h, w, h);
      if (diagB) lines.push(diagB);
    }
  }

  return { lines, dots, border: includeBorder };
}

function makeLineObject(
  layerId: string,
  parentId: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeColor: string,
  strokeWidth: number,
  opacity: number,
  name: string
): VectorObject {
  const minX = Math.min(x1, x2);
  const minY = Math.min(y1, y2);
  const bw = Math.max(0, Number(Math.abs(x2 - x1).toFixed(2)));
  const bh = Math.max(0, Number(Math.abs(y2 - y1).toFixed(2)));
  const pts: AnchorPoint[] = [
    { id: nextId('pt'), x: Number((x1 - minX).toFixed(2)), y: Number((y1 - minY).toFixed(2)), pointType: 'corner' },
    { id: nextId('pt'), x: Number((x2 - minX).toFixed(2)), y: Number((y2 - minY).toFixed(2)), pointType: 'corner' },
  ];
  const pd: PathData = { closed: false, points: pts };
  return createVectorObject('path', layerId, {
    name,
    parentId,
    x: Number(minX.toFixed(2)),
    y: Number(minY.toFixed(2)),
    width: Math.max(1, bw),
    height: Math.max(1, bh),
    pathData: pd,
    opacity,
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({
      color: strokeColor,
      width: Math.max(0.5, strokeWidth),
      lineCap: 'round',
    }),
  });
}

/**
 * Generates an editable vector group containing geometric line, dot, crosshair, or isometric grid primitives.
 */
export function generateVectorGridObjects(config: VectorGridGeneratorConfig): {
  objects: VectorObject[];
  rootGroup: VectorObject;
  elementCount: number;
} {
  const x = Math.round(config.x);
  const y = Math.round(config.y);
  const width = Math.max(24, Math.round(config.width));
  const height = Math.max(24, Math.round(config.height));
  const cols = clampGridCount(config.cols, 6);
  const rows = clampGridCount(config.rows, 6);
  const opacity = config.opacity ?? 1;
  const strokeColor = config.strokeColor || '#0F172A';
  const fillColor = config.fillColor || strokeColor;
  const strokeWidth = Math.max(0.5, config.strokeWidth || 1.5);

  const primitives = buildVectorGridPreviewPrimitives(width, height, {
    pattern: config.pattern,
    cols,
    rows,
    dotRadius: config.dotRadius,
    includeBorder: config.includeBorder,
  });

  const grpId = nextId('grp');
  const children: VectorObject[] = [];

  if (primitives.border) {
    children.push(
      createVectorObject('rect', config.layerId, {
        name: 'Grid Frame Border',
        parentId: grpId,
        x: 0,
        y: 0,
        width,
        height,
        rx: 0,
        ry: 0,
        opacity,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({
          color: strokeColor,
          width: strokeWidth,
          lineJoin: 'miter',
        }),
      })
    );
  }

  primitives.lines.forEach((seg, idx) => {
    children.push(
      makeLineObject(
        config.layerId,
        grpId,
        seg.x1,
        seg.y1,
        seg.x2,
        seg.y2,
        strokeColor,
        strokeWidth,
        opacity,
        `Grid Line ${idx + 1}`
      )
    );
  });

  primitives.dots.forEach((dot, idx) => {
    const d = Number((dot.r * 2).toFixed(2));
    children.push(
      createVectorObject('ellipse', config.layerId, {
        name: `Grid Dot ${idx + 1}`,
        parentId: grpId,
        x: Number((dot.cx - dot.r).toFixed(2)),
        y: Number((dot.cy - dot.r).toFixed(2)),
        width: d,
        height: d,
        opacity,
        fill: createDefaultFill({ color: fillColor }),
        stroke: createDefaultStroke({ type: 'none', width: 0 }),
      })
    );
  });

  const patternNames: Record<VectorGridPattern, string> = {
    lines: 'Line Grid',
    dots: 'Dot Grid',
    crosshairs: 'Crosshair Grid',
    isometric: 'Isometric Grid',
  };

  const rootGroup = createVectorObject('group', config.layerId, {
    id: grpId,
    name: config.name ?? `Vector ${patternNames[config.pattern]} (${cols}×${rows})`,
    x,
    y,
    width,
    height,
    opacity: 1,
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ type: 'none', width: 0 }),
    childrenIds: children.map((c) => c.id),
  });

  return {
    objects: [rootGroup, ...children],
    rootGroup,
    elementCount: children.length,
  };
}
