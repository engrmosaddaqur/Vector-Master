import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import {
  AnchorPoint,
  ExportSlice,
  GraphChartType,
  LiquifyMode,
  PathData,
  Point2D,
  ToolId,
  VectorDocument,
  VectorObject,
} from './types';
import { samplePathToPolyline, shapeToPathData } from './pathEngine';

export const TOOL_ID_TO_LIQUIFY_MODE: Partial<Record<ToolId, LiquifyMode>> = {
  warp: 'warp',
  twirl: 'twirl',
  pucker: 'pucker',
  bloat: 'bloat',
  scallop: 'scallop',
  crystallize: 'crystallize',
  wrinkle: 'wrinkle',
};

export const TOOL_ID_TO_GRAPH_TYPE: Partial<Record<ToolId, GraphChartType>> = {
  graph: 'column',
  'stacked-column-graph': 'stacked-column',
  'bar-graph': 'h-bar',
  'stacked-bar-graph': 'h-stacked-bar',
  'line-graph': 'line',
  'area-graph': 'area',
  'scatter-graph': 'scatter',
  'pie-graph': 'pie',
  'radar-graph': 'radar',
};

export const SYMBOLISM_TOOL_IDS: ReadonlySet<ToolId> = new Set<ToolId>([
  'symbol-shifter',
  'symbol-scruncher',
  'symbol-sizer',
  'symbol-spinner',
  'symbol-stainer',
  'symbol-screener',
  'symbol-styler',
]);

export function isLiquifyVariantTool(
  tool: ToolId
): tool is 'warp' | 'twirl' | 'pucker' | 'bloat' | 'scallop' | 'crystallize' | 'wrinkle' {
  return tool in TOOL_ID_TO_LIQUIFY_MODE;
}

export function isGraphTool(tool: ToolId): boolean {
  return tool in TOOL_ID_TO_GRAPH_TYPE;
}

export function isSymbolismTool(tool: ToolId): boolean {
  return SYMBOLISM_TOOL_IDS.has(tool);
}

export function snapRotateViewAngle(angleDeg: number, shiftHeld: boolean): number {
  const norm = ((angleDeg % 360) + 360) % 360;
  const signed = norm > 180 ? norm - 360 : norm;
  if (!shiftHeld) return Math.round(signed * 10) / 10;
  return Math.round(signed / 15) * 15;
}

export function normalizeSliceRect(start: Point2D, end: Point2D, index: number): ExportSlice {
  const x = Math.round(Math.min(start.x, end.x));
  const y = Math.round(Math.min(start.y, end.y));
  const width = Math.max(8, Math.round(Math.abs(end.x - start.x)));
  const height = Math.max(8, Math.round(Math.abs(end.y - start.y)));
  return {
    id: `slice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: `Slice ${String(index).padStart(2, '0')}`,
    x,
    y,
    width,
    height,
  };
}

export interface ShaperRecognition {
  kind: 'line' | 'rect' | 'ellipse' | 'polygon';
  x: number;
  y: number;
  width: number;
  height: number;
  sides?: number;
  p1?: Point2D;
  p2?: Point2D;
}

/**
 * Shaper Tool (Shift+N): Converts a rough freehand gesture into a crisp geometric primitive.
 */
export function recognizeShaperGesture(points: Point2D[]): ShaperRecognition | null {
  if (points.length < 2) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let pathLen = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      pathLen += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    }
  }

  const w = Math.max(4, maxX - minX);
  const h = Math.max(4, maxY - minY);
  const first = points[0];
  const last = points[points.length - 1];
  const chord = Math.hypot(last.x - first.x, last.y - first.y);

  // Straight line check: high chord-to-length ratio
  if (chord > 10 && chord / Math.max(1, pathLen) > 0.86) {
    return {
      kind: 'line',
      x: minX,
      y: minY,
      width: w,
      height: h,
      p1: { ...first },
      p2: { ...last },
    };
  }

  // Compute radial distance variance around bbox center to distinguish ellipse vs rect/polygon
  const cx = minX + w / 2;
  const cy = minY + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const radii = points.map((p) => {
    const nx = (p.x - cx) / Math.max(1, rx);
    const ny = (p.y - cy) / Math.max(1, ry);
    return Math.hypot(nx, ny);
  });
  const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const variance = radii.reduce((acc, r) => acc + (r - meanR) ** 2, 0) / radii.length;
  const stdR = Math.sqrt(variance);

  // Count distinct directional corners (angle turns > 45 deg after downsampling)
  const stride = Math.max(1, Math.floor(points.length / 18));
  const sampled: Point2D[] = [];
  for (let i = 0; i < points.length; i += stride) sampled.push(points[i]);
  let corners = 0;
  for (let i = 1; i < sampled.length - 1; i++) {
    const v1x = sampled[i].x - sampled[i - 1].x;
    const v1y = sampled[i].y - sampled[i - 1].y;
    const v2x = sampled[i + 1].x - sampled[i].x;
    const v2y = sampled[i + 1].y - sampled[i].y;
    const m1 = Math.hypot(v1x, v1y);
    const m2 = Math.hypot(v2x, v2y);
    if (m1 > 2 && m2 > 2) {
      const cosA = (v1x * v2x + v1y * v2y) / (m1 * m2);
      if (cosA < 0.55) corners++;
    }
  }

  if (stdR < 0.14 && corners <= 2) {
    return { kind: 'ellipse', x: minX, y: minY, width: w, height: h };
  }
  if (corners === 2 || corners === 3) {
    return { kind: 'polygon', x: minX, y: minY, width: w, height: h, sides: 3 };
  }
  if (corners >= 5) {
    return { kind: 'polygon', x: minX, y: minY, width: w, height: h, sides: Math.min(8, corners) };
  }
  return { kind: 'rect', x: minX, y: minY, width: w, height: h };
}

/**
 * Flare Tool: Generates an authentic multi-ring vector lens flare group (halo, starburst rays, specular rings).
 */
export function createFlareObjects(
  layerId: string,
  center: Point2D,
  radius: number,
  rayCount = 16,
  ringCount = 4
): VectorObject[] {
  const safeR = Math.max(28, radius);
  const groupId = `grp_flare_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const children: VectorObject[] = [];

  // Outer ambient halo
  const halo = createVectorObject('ellipse', layerId, {
    name: 'Flare Halo',
    x: Math.round(center.x - safeR),
    y: Math.round(center.y - safeR),
    width: Math.round(safeR * 2),
    height: Math.round(safeR * 2),
    opacity: 0.28,
    blendMode: 'screen',
    fill: createDefaultFill({ color: '#FDE047' }),
    stroke: createDefaultStroke({ type: 'none', width: 0 }),
    parentId: groupId,
  });
  children.push(halo);

  // Hot bright core
  const coreR = Math.round(safeR * 0.28);
  const core = createVectorObject('ellipse', layerId, {
    name: 'Flare Core',
    x: Math.round(center.x - coreR),
    y: Math.round(center.y - coreR),
    width: coreR * 2,
    height: coreR * 2,
    opacity: 0.92,
    blendMode: 'screen',
    fill: createDefaultFill({ color: '#FFFFFF' }),
    stroke: createDefaultStroke({ color: '#FEF08A', width: 4 }),
    parentId: groupId,
  });
  children.push(core);

  // Starburst rays
  const count = Math.max(6, Math.min(32, rayCount));
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const rayLen = safeR * (i % 2 === 0 ? 1.35 : 0.85);
    const ex = center.x + Math.cos(angle) * rayLen;
    const ey = center.y + Math.sin(angle) * rayLen;
    const minX = Math.min(center.x, ex);
    const minY = Math.min(center.y, ey);
    const w = Math.max(1, Math.abs(ex - center.x));
    const h = Math.max(1, Math.abs(ey - center.y));
    const ray = createVectorObject('path', layerId, {
      name: `Flare Ray ${i + 1}`,
      x: minX,
      y: minY,
      width: w,
      height: h,
      opacity: i % 2 === 0 ? 0.65 : 0.4,
      blendMode: 'screen',
      fill: createDefaultFill({ type: 'none' }),
      stroke: createDefaultStroke({ color: '#FEF9C3', width: i % 2 === 0 ? 2 : 1 }),
      pathData: {
        closed: false,
        points: [
          { id: `fr_${i}_0`, x: center.x - minX, y: center.y - minY, pointType: 'corner' },
          { id: `fr_${i}_1`, x: ex - minX, y: ey - minY, pointType: 'corner' },
        ],
      },
      parentId: groupId,
    });
    children.push(ray);
  }

  // Secondary lens flare rings projected diagonally
  const ringColors = ['#93C5FD', '#FDE68A', '#F9A8D4', '#A7F3D0'];
  for (let r = 0; r < ringCount; r++) {
    const t = 0.6 + r * 0.48;
    const rr = Math.max(8, Math.round(safeR * (0.28 - r * 0.045)));
    const rx = center.x - safeR * t * 0.55;
    const ry = center.y + safeR * t * 0.35;
    const ring = createVectorObject('ellipse', layerId, {
      name: `Flare Ring ${r + 1}`,
      x: Math.round(rx - rr),
      y: Math.round(ry - rr),
      width: rr * 2,
      height: rr * 2,
      opacity: 0.32 - r * 0.05,
      blendMode: 'screen',
      fill: createDefaultFill({ color: ringColors[r % ringColors.length] }),
      stroke: createDefaultStroke({ color: '#FFFFFF', width: 1 }),
      parentId: groupId,
    });
    children.push(ring);
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of children) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + c.width);
    maxY = Math.max(maxY, c.y + c.height);
  }

  const group: VectorObject = {
    ...createVectorObject('group', layerId, {
      name: 'Lens Flare',
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.max(10, Math.round(maxX - minX)),
      height: Math.max(10, Math.round(maxY - minY)),
      childrenIds: children.map((c) => c.id),
      blendMode: 'screen',
    }),
    id: groupId,
  };

  return [group, ...children];
}

/**
 * Rectangular Grid Tool: Builds an editable vector group of horizontal & vertical dividers plus outer frame.
 */
export function createRectangularGridObjects(
  layerId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rows: number,
  cols: number,
  strokeColor = '#0F172A',
  strokeWidth = 1.5
): VectorObject[] {
  const safeR = Math.max(1, Math.min(40, Math.round(rows)));
  const safeC = Math.max(1, Math.min(40, Math.round(cols)));
  const safeW = Math.max(16, Math.round(width));
  const safeH = Math.max(16, Math.round(height));
  const groupId = `grp_rgrid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const children: VectorObject[] = [];

  const frame = createVectorObject('rect', layerId, {
    name: 'Grid Frame',
    x: Math.round(x),
    y: Math.round(y),
    width: safeW,
    height: safeH,
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ color: strokeColor, width: strokeWidth }),
    parentId: groupId,
  });
  children.push(frame);

  for (let i = 1; i < safeR; i++) {
    const ly = Math.round(y + (safeH * i) / safeR);
    children.push(
      createVectorObject('path', layerId, {
        name: `Grid Row ${i}`,
        x: Math.round(x),
        y: ly,
        width: safeW,
        height: 1,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ color: strokeColor, width: strokeWidth }),
        pathData: {
          closed: false,
          points: [
            { id: `gr_h_${i}_0`, x: 0, y: 0, pointType: 'corner' },
            { id: `gr_h_${i}_1`, x: safeW, y: 0, pointType: 'corner' },
          ],
        },
        parentId: groupId,
      })
    );
  }

  for (let j = 1; j < safeC; j++) {
    const lx = Math.round(x + (safeW * j) / safeC);
    children.push(
      createVectorObject('path', layerId, {
        name: `Grid Col ${j}`,
        x: lx,
        y: Math.round(y),
        width: 1,
        height: safeH,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ color: strokeColor, width: strokeWidth }),
        pathData: {
          closed: false,
          points: [
            { id: `gr_v_${j}_0`, x: 0, y: 0, pointType: 'corner' },
            { id: `gr_v_${j}_1`, x: 0, y: safeH, pointType: 'corner' },
          ],
        },
        parentId: groupId,
      })
    );
  }

  const group: VectorObject = {
    ...createVectorObject('group', layerId, {
      name: `Rectangular Grid (${safeR}×${safeC})`,
      x: Math.round(x),
      y: Math.round(y),
      width: safeW,
      height: safeH,
      childrenIds: children.map((c) => c.id),
    }),
    id: groupId,
  };

  return [group, ...children];
}

/**
 * Polar Grid Tool: Builds concentric ellipses + radial spokes inside a clean group.
 */
export function createPolarGridObjects(
  layerId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rings: number,
  radialDividers: number,
  strokeColor = '#0F172A',
  strokeWidth = 1.5
): VectorObject[] {
  const safeRings = Math.max(1, Math.min(24, Math.round(rings)));
  const safeDiv = Math.max(1, Math.min(36, Math.round(radialDividers)));
  const safeW = Math.max(20, Math.round(width));
  const safeH = Math.max(20, Math.round(height));
  const cx = x + safeW / 2;
  const cy = y + safeH / 2;
  const rx = safeW / 2;
  const ry = safeH / 2;
  const groupId = `grp_pgrid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const children: VectorObject[] = [];

  for (let r = 1; r <= safeRings; r++) {
    const f = r / safeRings;
    const rw = Math.max(4, Math.round(safeW * f));
    const rh = Math.max(4, Math.round(safeH * f));
    children.push(
      createVectorObject('ellipse', layerId, {
        name: `Polar Ring ${r}`,
        x: Math.round(cx - rw / 2),
        y: Math.round(cy - rh / 2),
        width: rw,
        height: rh,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ color: strokeColor, width: strokeWidth }),
        parentId: groupId,
      })
    );
  }

  for (let d = 0; d < safeDiv; d++) {
    const ang = (d / safeDiv) * Math.PI * 2;
    const ex = cx + Math.cos(ang) * rx;
    const ey = cy + Math.sin(ang) * ry;
    const minX = Math.min(cx, ex);
    const minY = Math.min(cy, ey);
    const lw = Math.max(1, Math.abs(ex - cx));
    const lh = Math.max(1, Math.abs(ey - cy));
    children.push(
      createVectorObject('path', layerId, {
        name: `Polar Spoke ${d + 1}`,
        x: minX,
        y: minY,
        width: lw,
        height: lh,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ color: strokeColor, width: strokeWidth }),
        pathData: {
          closed: false,
          points: [
            { id: `ps_${d}_0`, x: cx - minX, y: cy - minY, pointType: 'corner' },
            { id: `ps_${d}_1`, x: ex - minX, y: ey - minY, pointType: 'corner' },
          ],
        },
        parentId: groupId,
      })
    );
  }

  const group: VectorObject = {
    ...createVectorObject('group', layerId, {
      name: `Polar Grid (${safeRings} rings, ${safeDiv} spokes)`,
      x: Math.round(x),
      y: Math.round(y),
      width: safeW,
      height: safeH,
      childrenIds: children.map((c) => c.id),
    }),
    id: groupId,
  };

  return [group, ...children];
}

/**
 * Path Eraser Tool: Erases vertices of an object's path that fall inside the brush stroke radius.
 */
export function applyPathEraserToPathData(
  pd: PathData,
  objOrigin: Point2D,
  strokeWorld: Point2D[],
  radius: number
): PathData | null {
  if (pd.points.length <= 2) return null;
  const kept: AnchorPoint[] = [];
  let removedAny = false;
  for (const pt of pd.points) {
    const wx = objOrigin.x + pt.x;
    const wy = objOrigin.y + pt.y;
    const hit = strokeWorld.some((s) => Math.hypot(s.x - wx, s.y - wy) <= radius);
    if (hit) {
      removedAny = true;
    } else {
      kept.push(pt);
    }
  }
  if (!removedAny) return pd;
  if (kept.length < 2) return null;
  return {
    closed: false,
    points: kept,
  };
}

/**
 * Join Tool: Joins two open paths into one single continuous path via their closest endpoints.
 */
export function joinTwoOpenPaths(a: VectorObject, b: VectorObject): {
  x: number;
  y: number;
  width: number;
  height: number;
  pathData: PathData;
} | null {
  const pdA = a.pathData ?? shapeToPathData(a);
  const pdB = b.pathData ?? shapeToPathData(b);
  if (pdA.points.length < 1 || pdB.points.length < 1) return null;

  const worldA = pdA.points.map((p) => ({ ...p, x: a.x + p.x, y: a.y + p.y }));
  const worldB = pdB.points.map((p) => ({ ...p, x: b.x + p.x, y: b.y + p.y }));

  const aStart = worldA[0];
  const aEnd = worldA[worldA.length - 1];
  const bStart = worldB[0];
  const bEnd = worldB[worldB.length - 1];

  const combos = [
    { d: Math.hypot(aEnd.x - bStart.x, aEnd.y - bStart.y), revA: false, revB: false },
    { d: Math.hypot(aEnd.x - bEnd.x, aEnd.y - bEnd.y), revA: false, revB: true },
    { d: Math.hypot(aStart.x - bStart.x, aStart.y - bStart.y), revA: true, revB: false },
    { d: Math.hypot(aStart.x - bEnd.x, aStart.y - bEnd.y), revA: true, revB: true },
  ].sort((u, v) => u.d - v.d);

  const best = combos[0];
  const seqA = best.revA ? [...worldA].reverse() : worldA;
  const seqB = best.revB ? [...worldB].reverse() : worldB;
  const merged = [...seqA, ...seqB];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of merged) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const normalizedPts = merged.map((p, i) => ({
    ...p,
    id: `jp_${Date.now()}_${i}`,
    x: p.x - minX,
    y: p.y - minY,
  }));

  return {
    x: minX,
    y: minY,
    width: Math.max(2, maxX - minX),
    height: Math.max(2, maxY - minY),
    pathData: { closed: false, points: normalizedPts },
  };
}

/**
 * Reshape Tool: Pulls nearby path anchor points smoothly toward cursor delta (Gaussian falloff).
 */
export function reshapePathWithDrag(
  pd: PathData,
  anchorLocal: Point2D,
  dx: number,
  dy: number,
  radius = 80
): PathData {
  const safeR = Math.max(12, radius);
  return {
    ...pd,
    points: pd.points.map((pt) => {
      const dist = Math.hypot(pt.x - anchorLocal.x, pt.y - anchorLocal.y);
      if (dist > safeR) return pt;
      const weight = Math.exp(-((dist * dist) / (2 * (safeR * 0.55) ** 2)));
      return {
        ...pt,
        x: pt.x + dx * weight,
        y: pt.y + dy * weight,
      };
    }),
  };
}

function blendHex(hexA: string, hexB: string, t: number): string {
  const cleanA = hexA.replace('#', '');
  const cleanB = hexB.replace('#', '');
  if (cleanA.length !== 6 || cleanB.length !== 6) return hexB;
  const rA = parseInt(cleanA.slice(0, 2), 16);
  const gA = parseInt(cleanA.slice(2, 4), 16);
  const bA = parseInt(cleanA.slice(4, 6), 16);
  const rB = parseInt(cleanB.slice(0, 2), 16);
  const gB = parseInt(cleanB.slice(2, 4), 16);
  const bB = parseInt(cleanB.slice(4, 6), 16);
  const mix = (a: number, b: number) => Math.max(0, Math.min(255, Math.round(a + (b - a) * t)));
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(mix(rA, rB))}${toHex(mix(gA, gB))}${toHex(mix(bA, bB))}`;
}

/**
 * Symbolism Suite Engine (all 7 Illustrator Symbolism modifier tools).
 */
export function applySymbolismBrushToDoc(
  doc: VectorDocument,
  tool: ToolId,
  cursor: Point2D,
  prevCursor: Point2D,
  radius: number,
  opts: {
    altKey?: boolean;
    activeFill?: string;
    activeStroke?: string;
    strokeWidth?: number;
  } = {}
): number {
  const safeR = Math.max(24, radius);
  const dx = cursor.x - prevCursor.x;
  const dy = cursor.y - prevCursor.y;
  let affected = 0;

  for (const obj of Object.values(doc.objects)) {
    if (obj.locked || obj.visible === false || obj.type === 'group') continue;
    const cx = obj.x + obj.width / 2;
    const cy = obj.y + obj.height / 2;
    const dist = Math.hypot(cx - cursor.x, cy - cursor.y);
    if (dist > safeR) continue;
    const strength = Math.max(0.12, 1 - dist / safeR);
    affected++;

    switch (tool) {
      case 'symbol-shifter':
        obj.x += dx * strength;
        obj.y += dy * strength;
        break;
      case 'symbol-scruncher': {
        const dir = opts.altKey ? -1 : 1;
        const pull = 0.16 * strength * dir;
        obj.x += (cursor.x - cx) * pull;
        obj.y += (cursor.y - cy) * pull;
        break;
      }
      case 'symbol-sizer': {
        const factor = opts.altKey ? 1 - 0.12 * strength : 1 + 0.12 * strength;
        const nextW = Math.max(6, Math.min(2000, obj.width * factor));
        const nextH = Math.max(6, Math.min(2000, obj.height * factor));
        obj.x = cx - nextW / 2;
        obj.y = cy - nextH / 2;
        obj.width = nextW;
        obj.height = nextH;
        break;
      }
      case 'symbol-spinner': {
        const deltaDeg = Math.abs(dx) + Math.abs(dy) > 0.5 ? (dx - dy) * 0.8 * strength : 12 * strength;
        obj.rotation = (((obj.rotation || 0) + deltaDeg) % 360 + 360) % 360;
        break;
      }
      case 'symbol-stainer': {
        if (opts.activeFill && obj.fill.type === 'solid') {
          obj.fill = { ...obj.fill, color: blendHex(obj.fill.color, opts.activeFill, 0.25 * strength) };
        }
        break;
      }
      case 'symbol-screener': {
        const dir = opts.altKey ? 1 : -1;
        obj.opacity = Math.max(0.08, Math.min(1, Number((obj.opacity + dir * 0.14 * strength).toFixed(2))));
        break;
      }
      case 'symbol-styler': {
        if (opts.activeStroke) {
          obj.stroke = createDefaultStroke({
            color: opts.activeStroke,
            width: Math.max(1, opts.strokeWidth ?? 2),
          });
        }
        if (opts.activeFill) {
          obj.fill = createDefaultFill({ color: opts.activeFill });
        }
        break;
      }
      default:
        break;
    }
  }

  return affected;
}

export interface FreeDistortQuad {
  tl: Point2D;
  tr: Point2D;
  br: Point2D;
  bl: Point2D;
}

/**
 * Maps normalized coordinates (u, v) in [0..1] onto a 4-corner quad [tl, tr, br, bl].
 */
export function bilinearMapPoint(u: number, v: number, quad: FreeDistortQuad): Point2D {
  const topX = quad.tl.x + (quad.tr.x - quad.tl.x) * u;
  const topY = quad.tl.y + (quad.tr.y - quad.tl.y) * u;
  const botX = quad.bl.x + (quad.br.x - quad.bl.x) * u;
  const botY = quad.bl.y + (quad.br.y - quad.bl.y) * u;
  return {
    x: topX + (botX - topX) * v,
    y: topY + (botY - topY) * v,
  };
}

/**
 * Warps a path's anchors and Bezier control handles from an original world bounding box
 * onto a free-distort 4-corner quad (returns world-space PathData points).
 */
export function freeDistortQuadToPath(
  origWorldPath: PathData,
  origBounds: { x: number; y: number; width: number; height: number },
  quad: FreeDistortQuad
): PathData {
  const w = Math.max(1, origBounds.width);
  const h = Math.max(1, origBounds.height);
  const mapWorld = (wx: number, wy: number): Point2D => {
    const u = (wx - origBounds.x) / w;
    const v = (wy - origBounds.y) / h;
    return bilinearMapPoint(u, v, quad);
  };
  return {
    closed: origWorldPath.closed,
    points: origWorldPath.points.map((p) => {
      const np = mapWorld(p.x, p.y);
      const inAbs = p.inHandle ? mapWorld(p.x + p.inHandle.dx, p.y + p.inHandle.dy) : null;
      const outAbs = p.outHandle ? mapWorld(p.x + p.outHandle.dx, p.y + p.outHandle.dy) : null;
      return {
        ...p,
        x: Number(np.x.toFixed(2)),
        y: Number(np.y.toFixed(2)),
        inHandle: inAbs
          ? { dx: Number((inAbs.x - np.x).toFixed(2)), dy: Number((inAbs.y - np.y).toFixed(2)) }
          : undefined,
        outHandle: outAbs
          ? { dx: Number((outAbs.x - np.x).toFixed(2)), dy: Number((outAbs.y - np.y).toFixed(2)) }
          : undefined,
      };
    }),
  };
}

/**
 * Objects on Path (Adobe Illustrator CC universal tool):
 * Arranges and optionally rotates `sourceIds` evenly along `targetPathId`'s world polyline.
 */
export function arrangeObjectsAlongPath(
  draft: VectorDocument,
  targetPathId: string,
  sourceIds: string[],
  alignToTangent = true
): number {
  const target = draft.objects[targetPathId];
  if (!target || target.type === 'group' || target.type === 'text' || target.type === 'image') return 0;
  const candidates = sourceIds
    .filter((id) => id !== targetPathId)
    .map((id) => draft.objects[id])
    .filter((o): o is VectorObject => Boolean(o && !o.locked));
  if (candidates.length === 0) return 0;

  const pd = target.pathData ?? shapeToPathData(target);
  const localPoly = samplePathToPolyline(pd, 10);
  if (localPoly.length < 2) return 0;

  const rad = ((target.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const tcx = target.x + target.width / 2;
  const tcy = target.y + target.height / 2;
  const worldPoly: Point2D[] = localPoly.map((p) => {
    const rx = target.x + p.x - tcx;
    const ry = target.y + p.y - tcy;
    return {
      x: tcx + rx * cos - ry * sin,
      y: tcy + rx * sin + ry * cos,
    };
  });
  if (pd.closed && worldPoly.length >= 2) {
    worldPoly.push({ ...worldPoly[0] });
  }

  const cumLens: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < worldPoly.length; i++) {
    totalLen += Math.hypot(worldPoly[i].x - worldPoly[i - 1].x, worldPoly[i].y - worldPoly[i - 1].y);
    cumLens.push(totalLen);
  }
  if (totalLen < 1e-3) return 0;

  const sampleAt = (dist: number): { pt: Point2D; angleDeg: number } => {
    const clamped = Math.max(0, Math.min(totalLen, dist));
    let seg = 1;
    while (seg < cumLens.length - 1 && cumLens[seg] < clamped) seg++;
    const p0 = worldPoly[seg - 1];
    const p1 = worldPoly[seg];
    const segLen = Math.max(1e-4, cumLens[seg] - cumLens[seg - 1]);
    const t = (clamped - cumLens[seg - 1]) / segLen;
    return {
      pt: { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t },
      angleDeg: (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI,
    };
  };

  const count = candidates.length;
  candidates.forEach((obj, idx) => {
    const frac =
      count === 1
        ? 0.5
        : pd.closed
          ? idx / count
          : idx / (count - 1);
    const { pt, angleDeg } = sampleAt(frac * totalLen);
    obj.x = Math.round(pt.x - obj.width / 2);
    obj.y = Math.round(pt.y - obj.height / 2);
    if (alignToTangent) {
      obj.rotation = Number((((angleDeg % 360) + 360) % 360).toFixed(1));
    }
  });

  return candidates.length;
}

