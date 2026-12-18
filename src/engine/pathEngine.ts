import { AnchorPoint, PathData, Point2D, VectorObject, WidthProfileNode } from './types';

let uidCounter = 1;
export function nextId(prefix = 'pt'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(2)).toString();
}

export function pathDataToSvgD(pathData: PathData): string {
  const { points, closed } = pathData;
  if (!points || points.length === 0) return '';
  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  const len = points.length;
  const segCount = closed ? len : len - 1;

  for (let i = 0; i < segCount; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % len];
    const hasOut = p0.outHandle && (p0.outHandle.dx !== 0 || p0.outHandle.dy !== 0);
    const hasIn = p1.inHandle && (p1.inHandle.dx !== 0 || p1.inHandle.dy !== 0);

    if (hasOut || hasIn) {
      const c1x = p0.x + (p0.outHandle?.dx ?? 0);
      const c1y = p0.y + (p0.outHandle?.dy ?? 0);
      const c2x = p1.x + (p1.inHandle?.dx ?? 0);
      const c2y = p1.y + (p1.inHandle?.dy ?? 0);
      parts.push(`C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(p1.x)} ${fmt(p1.y)}`);
    } else {
      parts.push(`L ${fmt(p1.x)} ${fmt(p1.y)}`);
    }
  }

  if (closed && len > 2) {
    parts.push('Z');
  }
  return parts.join(' ');
}

export function shapeToPathData(obj: VectorObject): PathData {
  if (obj.type === 'path' && obj.pathData) {
    return structuredClone(obj.pathData);
  }
  const w = Math.max(1, obj.width);
  const h = Math.max(1, obj.height);

  if (obj.type === 'line') {
    if (obj.pathData) return structuredClone(obj.pathData);
    return {
      closed: false,
      points: [
        { id: nextId(), x: 0, y: 0, pointType: 'corner' },
        { id: nextId(), x: w, y: h, pointType: 'corner' },
      ],
    };
  }

  if (obj.type === 'ellipse') {
    const rx = w / 2;
    const ry = h / 2;
    const k = 0.5522847498;
    const kx = rx * k;
    const ky = ry * k;
    return {
      closed: true,
      points: [
        { id: nextId(), x: rx, y: 0, inHandle: { dx: -kx, dy: 0 }, outHandle: { dx: kx, dy: 0 }, pointType: 'symmetric' },
        { id: nextId(), x: w, y: ry, inHandle: { dx: 0, dy: -ky }, outHandle: { dx: 0, dy: ky }, pointType: 'symmetric' },
        { id: nextId(), x: rx, y: h, inHandle: { dx: kx, dy: 0 }, outHandle: { dx: -kx, dy: 0 }, pointType: 'symmetric' },
        { id: nextId(), x: 0, y: ry, inHandle: { dx: 0, dy: ky }, outHandle: { dx: 0, dy: -ky }, pointType: 'symmetric' },
      ],
    };
  }

  if (obj.type === 'polygon') {
    const sides = Math.max(3, obj.sides ?? 6);
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts: AnchorPoint[] = [];
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
      pts.push({
        id: nextId(),
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        pointType: 'corner',
      });
    }
    return { closed: true, points: pts };
  }

  if (obj.type === 'star') {
    const spikes = Math.max(3, obj.spikes ?? 5);
    const innerRatio = obj.innerRadiusRatio ?? 0.45;
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts: AnchorPoint[] = [];
    const total = spikes * 2;
    for (let i = 0; i < total; i++) {
      const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
      const mult = i % 2 === 0 ? 1 : innerRatio;
      pts.push({
        id: nextId(),
        x: cx + Math.cos(angle) * rx * mult,
        y: cy + Math.sin(angle) * ry * mult,
        pointType: 'corner',
      });
    }
    return { closed: true, points: pts };
  }

  // Default rect (with optional corner radius)
  const r = Math.min(obj.rx ?? 0, w / 2, h / 2);
  if (r <= 0.5) {
    return {
      closed: true,
      points: [
        { id: nextId(), x: 0, y: 0, pointType: 'corner' },
        { id: nextId(), x: w, y: 0, pointType: 'corner' },
        { id: nextId(), x: w, y: h, pointType: 'corner' },
        { id: nextId(), x: 0, y: h, pointType: 'corner' },
      ],
    };
  }
  const kr = r * 0.5522847498;
  return {
    closed: true,
    points: [
      { id: nextId(), x: r, y: 0, inHandle: { dx: -kr, dy: 0 }, pointType: 'corner' },
      { id: nextId(), x: w - r, y: 0, outHandle: { dx: kr, dy: 0 }, pointType: 'corner' },
      { id: nextId(), x: w, y: r, inHandle: { dx: 0, dy: -kr }, pointType: 'corner' },
      { id: nextId(), x: w, y: h - r, outHandle: { dx: 0, dy: kr }, pointType: 'corner' },
      { id: nextId(), x: w - r, y: h, inHandle: { dx: kr, dy: 0 }, pointType: 'corner' },
      { id: nextId(), x: r, y: h, outHandle: { dx: -kr, dy: 0 }, pointType: 'corner' },
      { id: nextId(), x: 0, y: h - r, inHandle: { dx: 0, dy: kr }, pointType: 'corner' },
      { id: nextId(), x: 0, y: r, outHandle: { dx: 0, dy: -kr }, pointType: 'corner' },
    ],
  };
}

export function getPolygonPointsAttr(obj: VectorObject): string {
  const pathData = shapeToPathData(obj);
  return pathData.points.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(' ');
}

export function computePathBoundingBox(points: AnchorPoint[]): { x: number; y: number; width: number; height: number } {
  if (points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
    if (p.inHandle) {
      minX = Math.min(minX, p.x + p.inHandle.dx);
      minY = Math.min(minY, p.y + p.inHandle.dy);
      maxX = Math.max(maxX, p.x + p.inHandle.dx);
      maxY = Math.max(maxY, p.y + p.inHandle.dy);
    }
    if (p.outHandle) {
      minX = Math.min(minX, p.x + p.outHandle.dx);
      minY = Math.min(minY, p.y + p.outHandle.dy);
      maxX = Math.max(maxX, p.x + p.outHandle.dx);
      maxY = Math.max(maxY, p.y + p.outHandle.dy);
    }
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function normalizePathToOrigin(pathData: PathData): {
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  normalized: PathData;
} {
  const bbox = computePathBoundingBox(pathData.points);
  const normalized: PathData = {
    closed: pathData.closed,
    points: pathData.points.map((p) => ({
      ...p,
      x: p.x - bbox.x,
      y: p.y - bbox.y,
    })),
  };
  return {
    offsetX: bbox.x,
    offsetY: bbox.y,
    width: bbox.width,
    height: bbox.height,
    normalized,
  };
}

export function samplePathToPolyline(pathData: PathData, stepsPerCurve = 16): Point2D[] {
  const { points, closed } = pathData;
  if (points.length === 0) return [];
  const result: Point2D[] = [{ x: points[0].x, y: points[0].y }];
  const len = points.length;
  const segCount = closed ? len : len - 1;

  for (let i = 0; i < segCount; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % len];
    const hasOut = p0.outHandle && (p0.outHandle.dx !== 0 || p0.outHandle.dy !== 0);
    const hasIn = p1.inHandle && (p1.inHandle.dx !== 0 || p1.inHandle.dy !== 0);

    if (!hasOut && !hasIn) {
      result.push({ x: p1.x, y: p1.y });
    } else {
      const c1x = p0.x + (p0.outHandle?.dx ?? 0);
      const c1y = p0.y + (p0.outHandle?.dy ?? 0);
      const c2x = p1.x + (p1.inHandle?.dx ?? 0);
      const c2y = p1.y + (p1.inHandle?.dy ?? 0);
      for (let s = 1; s <= stepsPerCurve; s++) {
        const t = s / stepsPerCurve;
        const mt = 1 - t;
        const x = mt * mt * mt * p0.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p1.x;
        const y = mt * mt * mt * p0.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p1.y;
        result.push({ x, y });
      }
    }
  }
  return result;
}

export function addAnchorAtSegment(pathData: PathData, segmentIndex: number, t = 0.5): PathData {
  const points = structuredClone(pathData.points);
  const len = points.length;
  if (len < 2 || segmentIndex < 0 || segmentIndex >= (pathData.closed ? len : len - 1)) {
    return pathData;
  }
  const i0 = segmentIndex;
  const i1 = (segmentIndex + 1) % len;
  const p0 = points[i0];
  const p1 = points[i1];

  const c1x = p0.x + (p0.outHandle?.dx ?? 0);
  const c1y = p0.y + (p0.outHandle?.dy ?? 0);
  const c2x = p1.x + (p1.inHandle?.dx ?? 0);
  const c2y = p1.y + (p1.inHandle?.dy ?? 0);

  const lerp = (a: number, b: number) => a + (b - a) * t;
  const ax = lerp(p0.x, c1x);
  const ay = lerp(p0.y, c1y);
  const bx = lerp(c1x, c2x);
  const by = lerp(c1y, c2y);
  const cx = lerp(c2x, p1.x);
  const cy = lerp(c2y, p1.y);

  const dx = lerp(ax, bx);
  const dy = lerp(ay, by);
  const ex = lerp(bx, cx);
  const ey = lerp(by, cy);

  const fx = lerp(dx, ex);
  const fy = lerp(dy, ey);

  const hasCurve = Boolean(p0.outHandle || p1.inHandle);
  if (hasCurve) {
    p0.outHandle = { dx: ax - p0.x, dy: ay - p0.y };
    p1.inHandle = { dx: cx - p1.x, dy: cy - p1.y };
  }

  const newPt: AnchorPoint = {
    id: nextId(),
    x: fx,
    y: fy,
    pointType: hasCurve ? 'smooth' : 'corner',
    inHandle: hasCurve ? { dx: dx - fx, dy: dy - fy } : undefined,
    outHandle: hasCurve ? { dx: ex - fx, dy: ey - fy } : undefined,
  };

  points.splice(i0 + 1, 0, newPt);
  return { ...pathData, points };
}

export function findClosestSegmentOnPath(
  pathData: PathData,
  localPt: Point2D
): { segmentIndex: number; t: number; distance: number } {
  const { points, closed } = pathData;
  const len = points.length;
  if (len < 2) return { segmentIndex: 0, t: 0.5, distance: Infinity };
  const segCount = closed ? len : len - 1;
  let bestSeg = 0;
  let bestT = 0.5;
  let bestDist = Infinity;

  const samples = 24;
  for (let i = 0; i < segCount; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % len];
    const hasOut = p0.outHandle && (p0.outHandle.dx !== 0 || p0.outHandle.dy !== 0);
    const hasIn = p1.inHandle && (p1.inHandle.dx !== 0 || p1.inHandle.dy !== 0);

    if (!hasOut && !hasIn) {
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const lenSq = dx * dx + dy * dy;
      const t = lenSq > 1e-6 ? Math.max(0.05, Math.min(0.95, ((localPt.x - p0.x) * dx + (localPt.y - p0.y) * dy) / lenSq)) : 0.5;
      const px = p0.x + dx * t;
      const py = p0.y + dy * t;
      const d = Math.hypot(localPt.x - px, localPt.y - py);
      if (d < bestDist) {
        bestDist = d;
        bestSeg = i;
        bestT = Number(t.toFixed(3));
      }
    } else {
      const c1x = p0.x + (p0.outHandle?.dx ?? 0);
      const c1y = p0.y + (p0.outHandle?.dy ?? 0);
      const c2x = p1.x + (p1.inHandle?.dx ?? 0);
      const c2y = p1.y + (p1.inHandle?.dy ?? 0);
      for (let s = 1; s < samples; s++) {
        const t = s / samples;
        const mt = 1 - t;
        const px = mt * mt * mt * p0.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p1.x;
        const py = mt * mt * mt * p0.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p1.y;
        const d = Math.hypot(localPt.x - px, localPt.y - py);
        if (d < bestDist) {
          bestDist = d;
          bestSeg = i;
          bestT = Number(t.toFixed(3));
        }
      }
    }
  }
  return { segmentIndex: bestSeg, t: bestT, distance: bestDist };
}

export function deleteAnchorAt(pathData: PathData, index: number): PathData {
  if (pathData.points.length <= 2) return pathData;
  const points = pathData.points.filter((_, i) => i !== index);
  return { ...pathData, points };
}

export function deleteSelectedAnchorsOnPath(pathData: PathData, indices: number[]): PathData {
  if (pathData.points.length <= 2 || indices.length === 0) return pathData;
  const uniqueDesc = Array.from(new Set(indices))
    .filter((i) => i >= 0 && i < pathData.points.length)
    .sort((a, b) => b - a);
  let nextPoints = [...pathData.points];
  for (const idx of uniqueDesc) {
    if (nextPoints.length <= 2) break;
    nextPoints.splice(idx, 1);
  }
  return { ...pathData, points: nextPoints };
}

export function toggleAnchorPointType(point: AnchorPoint): AnchorPoint {
  if (point.pointType === 'corner') {
    const defaultLen = 28;
    return {
      ...point,
      pointType: 'smooth',
      inHandle: point.inHandle ?? { dx: -defaultLen, dy: 0 },
      outHandle: point.outHandle ?? { dx: defaultLen, dy: 0 },
    };
  }
  return {
    ...point,
    pointType: 'corner',
    inHandle: undefined,
    outHandle: undefined,
  };
}

export function setAnchorPointTypeOnPath(
  pathData: PathData,
  pointIndex: number,
  targetType: AnchorPoint['pointType']
): PathData {
  const next = structuredClone(pathData);
  const pt = next.points[pointIndex];
  if (!pt) return next;

  if (targetType === 'corner') {
    pt.pointType = 'corner';
    return next;
  }

  // Smooth or Symmetric: ensure collinear opposite handles exist
  let inH = pt.inHandle;
  let outH = pt.outHandle;
  if ((!inH || (inH.dx === 0 && inH.dy === 0)) && (!outH || (outH.dx === 0 && outH.dy === 0))) {
    const auto = computeSmoothHandlesForAnchor(next, pointIndex, 0.35);
    inH = auto.inHandle ?? { dx: -24, dy: 0 };
    outH = auto.outHandle ?? { dx: 24, dy: 0 };
  } else if (outH && (outH.dx !== 0 || outH.dy !== 0) && (!inH || (inH.dx === 0 && inH.dy === 0))) {
    inH = { dx: -outH.dx, dy: -outH.dy };
  } else if (inH && (inH.dx !== 0 || inH.dy !== 0) && (!outH || (outH.dx === 0 && outH.dy === 0))) {
    outH = { dx: -inH.dx, dy: -inH.dy };
  }

  if (targetType === 'symmetric' && inH && outH) {
    const avgLen = (Math.hypot(inH.dx, inH.dy) + Math.hypot(outH.dx, outH.dy)) / 2 || 24;
    const ux = outH.dx / (Math.hypot(outH.dx, outH.dy) || 1);
    const uy = outH.dy / (Math.hypot(outH.dx, outH.dy) || 1);
    pt.outHandle = { dx: Number((ux * avgLen).toFixed(2)), dy: Number((uy * avgLen).toFixed(2)) };
    pt.inHandle = { dx: Number((-ux * avgLen).toFixed(2)), dy: Number((-uy * avgLen).toFixed(2)) };
  } else if (inH && outH) {
    const outLen = Math.hypot(outH.dx, outH.dy) || 24;
    const inLen = Math.hypot(inH.dx, inH.dy) || 24;
    const ux = outH.dx / outLen;
    const uy = outH.dy / outLen;
    pt.outHandle = { dx: Number((ux * outLen).toFixed(2)), dy: Number((uy * outLen).toFixed(2)) };
    pt.inHandle = { dx: Number((-ux * inLen).toFixed(2)), dy: Number((-uy * inLen).toFixed(2)) };
  }

  pt.pointType = targetType;
  return next;
}

export function retractAnchorHandlesOnPath(pathData: PathData, indices: number[]): PathData {
  const set = new Set(indices);
  return {
    ...pathData,
    points: pathData.points.map((pt, idx) =>
      set.has(idx)
        ? {
            ...pt,
            pointType: 'corner',
            inHandle: undefined,
            outHandle: undefined,
          }
        : pt
    ),
  };
}

export function updateAnchorVertexOnPath(
  pathData: PathData,
  pointIndex: number,
  patch: {
    x?: number;
    y?: number;
    pointType?: AnchorPoint['pointType'];
    inHandle?: { dx: number; dy: number } | null;
    outHandle?: { dx: number; dy: number } | null;
  }
): PathData {
  let next = structuredClone(pathData);
  if (!next.points[pointIndex]) return next;

  if (patch.pointType !== undefined && patch.pointType !== next.points[pointIndex].pointType) {
    next = setAnchorPointTypeOnPath(next, pointIndex, patch.pointType);
  }

  const pt = next.points[pointIndex];
  if (patch.x !== undefined && Number.isFinite(patch.x)) pt.x = Number(patch.x.toFixed(2));
  if (patch.y !== undefined && Number.isFinite(patch.y)) pt.y = Number(patch.y.toFixed(2));

  if (patch.inHandle === null) {
    pt.inHandle = undefined;
  } else if (patch.inHandle !== undefined) {
    pt.inHandle = { dx: Number(patch.inHandle.dx.toFixed(2)), dy: Number(patch.inHandle.dy.toFixed(2)) };
    const len = Math.hypot(pt.inHandle.dx, pt.inHandle.dy);
    if (len > 0.01) {
      if (pt.pointType === 'symmetric') {
        pt.outHandle = { dx: -pt.inHandle.dx, dy: -pt.inHandle.dy };
      } else if (pt.pointType === 'smooth' && pt.outHandle) {
        const outLen = Math.hypot(pt.outHandle.dx, pt.outHandle.dy);
        if (outLen > 0.01) {
          pt.outHandle = {
            dx: Number(((-pt.inHandle.dx / len) * outLen).toFixed(2)),
            dy: Number(((-pt.inHandle.dy / len) * outLen).toFixed(2)),
          };
        }
      }
    }
  }

  if (patch.outHandle === null) {
    pt.outHandle = undefined;
  } else if (patch.outHandle !== undefined) {
    pt.outHandle = { dx: Number(patch.outHandle.dx.toFixed(2)), dy: Number(patch.outHandle.dy.toFixed(2)) };
    const len = Math.hypot(pt.outHandle.dx, pt.outHandle.dy);
    if (len > 0.01) {
      if (pt.pointType === 'symmetric') {
        pt.inHandle = { dx: -pt.outHandle.dx, dy: -pt.outHandle.dy };
      } else if (pt.pointType === 'smooth' && pt.inHandle) {
        const inLen = Math.hypot(pt.inHandle.dx, pt.inHandle.dy);
        if (inLen > 0.01) {
          pt.inHandle = {
            dx: Number(((-pt.outHandle.dx / len) * inLen).toFixed(2)),
            dy: Number(((-pt.outHandle.dy / len) * inLen).toFixed(2)),
          };
        }
      }
    }
  }

  return next;
}

export function smoothPathPoints(points: AnchorPoint[], iterations = 1): AnchorPoint[] {
  if (points.length < 3) return points;
  let current = structuredClone(points);
  for (let iter = 0; iter < iterations; iter++) {
    const next = structuredClone(current);
    for (let i = 1; i < current.length - 1; i++) {
      const prev = current[i - 1];
      const curr = current[i];
      const nxt = current[i + 1];
      next[i] = {
        ...curr,
        x: prev.x * 0.25 + curr.x * 0.5 + nxt.x * 0.25,
        y: prev.y * 0.25 + curr.y * 0.5 + nxt.y * 0.25,
        pointType: 'smooth',
      };
    }
    current = next;
  }
  return current;
}

export function splitPathAtSegment(pathData: PathData, segmentIndex: number): [PathData, PathData] | [PathData] {
  const withSplit = addAnchorAtSegment(pathData, segmentIndex, 0.5);
  const splitIdx = segmentIndex + 1;
  if (!withSplit.closed) {
    const first: PathData = {
      closed: false,
      points: withSplit.points.slice(0, splitIdx + 1),
    };
    const second: PathData = {
      closed: false,
      points: withSplit.points.slice(splitIdx),
    };
    return [first, second];
  }
  // Closed path opened at split point
  const rotated = [...withSplit.points.slice(splitIdx), ...withSplit.points.slice(0, splitIdx + 1)];
  return [{ closed: false, points: rotated }];
}

/**
 * Parse an SVG path `d` string into structured AnchorPoints (supporting M, L, H, V, C, S, Q, T, A, Z).
 */
export function svgDToPathData(d: string): PathData {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens.length === 0) {
    return { points: [], closed: false };
  }

  const points: AnchorPoint[] = [];
  let closed = false;
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCtrlX = 0;
  let lastCtrlY = 0;
  let lastCmd = '';

  const readNum = (): number => {
    const val = parseFloat(tokens[i] ?? '0');
    i += 1;
    return Number.isFinite(val) ? val : 0;
  };

  const isCmd = (tok: string | undefined) => Boolean(tok && /^[a-zA-Z]$/.test(tok));

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i];
      i += 1;
    }

    if (cmd === 'Z' || cmd === 'z') {
      closed = true;
      cx = sx;
      cy = sy;
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'M' || cmd === 'm') {
      const rel = cmd === 'm';
      const x = readNum() + (rel ? cx : 0);
      const y = readNum() + (rel ? cy : 0);
      cx = x;
      cy = y;
      sx = x;
      sy = y;
      points.push({ id: nextId(), x, y, pointType: 'corner' });
      cmd = rel ? 'l' : 'L';
      lastCmd = 'M';
      continue;
    }

    if (cmd === 'L' || cmd === 'l') {
      const rel = cmd === 'l';
      const x = readNum() + (rel ? cx : 0);
      const y = readNum() + (rel ? cy : 0);
      cx = x;
      cy = y;
      points.push({ id: nextId(), x, y, pointType: 'corner' });
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'H' || cmd === 'h') {
      const rel = cmd === 'h';
      const x = readNum() + (rel ? cx : 0);
      cx = x;
      points.push({ id: nextId(), x, y: cy, pointType: 'corner' });
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'V' || cmd === 'v') {
      const rel = cmd === 'v';
      const y = readNum() + (rel ? cy : 0);
      cy = y;
      points.push({ id: nextId(), x: cx, y, pointType: 'corner' });
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'C' || cmd === 'c') {
      const rel = cmd === 'c';
      const x1 = readNum() + (rel ? cx : 0);
      const y1 = readNum() + (rel ? cy : 0);
      const x2 = readNum() + (rel ? cx : 0);
      const y2 = readNum() + (rel ? cy : 0);
      const x = readNum() + (rel ? cx : 0);
      const y = readNum() + (rel ? cy : 0);
      const prev = points[points.length - 1];
      if (prev) {
        prev.outHandle = { dx: x1 - prev.x, dy: y1 - prev.y };
      }
      points.push({
        id: nextId(),
        x,
        y,
        inHandle: { dx: x2 - x, dy: y2 - y },
        pointType: 'smooth',
      });
      lastCtrlX = x2;
      lastCtrlY = y2;
      cx = x;
      cy = y;
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'S' || cmd === 's') {
      const rel = cmd === 's';
      const x2 = readNum() + (rel ? cx : 0);
      const y2 = readNum() + (rel ? cy : 0);
      const x = readNum() + (rel ? cx : 0);
      const y = readNum() + (rel ? cy : 0);
      const prev = points[points.length - 1];
      const reflectX = /[CcSs]/.test(lastCmd) ? 2 * cx - lastCtrlX : cx;
      const reflectY = /[CcSs]/.test(lastCmd) ? 2 * cy - lastCtrlY : cy;
      if (prev) {
        prev.outHandle = { dx: reflectX - prev.x, dy: reflectY - prev.y };
      }
      points.push({
        id: nextId(),
        x,
        y,
        inHandle: { dx: x2 - x, dy: y2 - y },
        pointType: 'smooth',
      });
      lastCtrlX = x2;
      lastCtrlY = y2;
      cx = x;
      cy = y;
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'Q' || cmd === 'q') {
      const rel = cmd === 'q';
      const qx = readNum() + (rel ? cx : 0);
      const qy = readNum() + (rel ? cy : 0);
      const x = readNum() + (rel ? cx : 0);
      const y = readNum() + (rel ? cy : 0);
      const prev = points[points.length - 1];
      if (prev) {
        prev.outHandle = { dx: (2 / 3) * (qx - prev.x), dy: (2 / 3) * (qy - prev.y) };
      }
      points.push({
        id: nextId(),
        x,
        y,
        inHandle: { dx: (2 / 3) * (qx - x), dy: (2 / 3) * (qy - y) },
        pointType: 'smooth',
      });
      lastCtrlX = qx;
      lastCtrlY = qy;
      cx = x;
      cy = y;
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'T' || cmd === 't') {
      const rel = cmd === 't';
      const x = readNum() + (rel ? cx : 0);
      const y = readNum() + (rel ? cy : 0);
      const qx = /[QqTt]/.test(lastCmd) ? 2 * cx - lastCtrlX : cx;
      const qy = /[QqTt]/.test(lastCmd) ? 2 * cy - lastCtrlY : cy;
      const prev = points[points.length - 1];
      if (prev) {
        prev.outHandle = { dx: (2 / 3) * (qx - prev.x), dy: (2 / 3) * (qy - prev.y) };
      }
      points.push({
        id: nextId(),
        x,
        y,
        inHandle: { dx: (2 / 3) * (qx - x), dy: (2 / 3) * (qy - y) },
        pointType: 'smooth',
      });
      lastCtrlX = qx;
      lastCtrlY = qy;
      cx = x;
      cy = y;
      lastCmd = cmd;
      continue;
    }

    if (cmd === 'A' || cmd === 'a') {
      const rel = cmd === 'a';
      readNum(); // rx
      readNum(); // ry
      readNum(); // rot
      readNum(); // largeArc
      readNum(); // sweep
      const x = readNum() + (rel ? cx : 0);
      const y = readNum() + (rel ? cy : 0);
      cx = x;
      cy = y;
      points.push({ id: nextId(), x, y, pointType: 'corner' });
      lastCmd = cmd;
      continue;
    }

    // Unknown token safety advance
    i += 1;
  }

  return { points, closed };
}

export function createArcPathData(width: number, height: number): PathData {
  const k = 0.5522847498;
  return {
    closed: false,
    points: [
      { id: nextId(), x: 0, y: height, outHandle: { dx: 0, dy: -height * k }, pointType: 'smooth' },
      { id: nextId(), x: width, y: 0, inHandle: { dx: -width * k, dy: 0 }, pointType: 'smooth' },
    ],
  };
}

export function createSpiralPathData(width: number, height: number, turns = 3): PathData {
  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.min(width, height) / 2;
  const steps = turns * 12;
  const pts: AnchorPoint[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const angle = t * turns * Math.PI * 2;
    const r = t * maxR;
    pts.push({
      id: nextId(),
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      pointType: 'smooth',
    });
  }
  return { closed: false, points: pts };
}

export interface AnchorCornerInfo {
  eligible: boolean;
  bisector: Point2D;
  maxRadius: number;
  interiorAngle: number;
}

export function computeAnchorCornerInfo(pathData: PathData, pointIndex: number): AnchorCornerInfo {
  const { points, closed } = pathData;
  const n = points.length;
  if (n < 3 || pointIndex < 0 || pointIndex >= n) {
    return { eligible: false, bisector: { x: 0, y: 0 }, maxRadius: 0, interiorAngle: Math.PI };
  }
  if (!closed && (pointIndex === 0 || pointIndex === n - 1)) {
    return { eligible: false, bisector: { x: 0, y: 0 }, maxRadius: 0, interiorAngle: Math.PI };
  }
  const prev = points[(pointIndex - 1 + n) % n];
  const curr = points[pointIndex];
  const next = points[(pointIndex + 1) % n];

  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const len1 = Math.hypot(v1x, v1y);
  const len2 = Math.hypot(v2x, v2y);
  if (len1 < 2 || len2 < 2) {
    return { eligible: false, bisector: { x: 0, y: 0 }, maxRadius: 0, interiorAngle: Math.PI };
  }

  const u1x = v1x / len1;
  const u1y = v1y / len1;
  const u2x = v2x / len2;
  const u2y = v2y / len2;
  const dot = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y));
  const theta = Math.acos(dot); // interior angle at vertex
  if (theta < 0.08 || theta > Math.PI - 0.05) {
    return { eligible: false, bisector: { x: 0, y: 0 }, maxRadius: 0, interiorAngle: theta };
  }

  let bx = u1x + u2x;
  let by = u1y + u2y;
  const bLen = Math.hypot(bx, by) || 1;
  bx /= bLen;
  by /= bLen;

  // Max fillet radius limited by half of shortest adjacent segment * tan(theta / 2)
  const maxTrim = Math.min(len1, len2) * 0.48;
  const maxRadius = Math.max(0, maxTrim * Math.tan(theta / 2));

  return {
    eligible: true,
    bisector: { x: bx, y: by },
    maxRadius,
    interiorAngle: theta,
  };
}

export function applyCornerRadiusToPath(
  pathData: PathData,
  pointIndices: number[],
  radius: number
): PathData {
  if (radius <= 0.4 || pathData.points.length < 3) {
    return structuredClone(pathData);
  }
  const targetSet = new Set(pointIndices);
  const { points, closed } = pathData;
  const n = points.length;
  const outPoints: AnchorPoint[] = [];

  for (let i = 0; i < n; i++) {
    const curr = points[i];
    if (!targetSet.has(i) || (!closed && (i === 0 || i === n - 1))) {
      outPoints.push(structuredClone(curr));
      continue;
    }

    const info = computeAnchorCornerInfo(pathData, i);
    if (!info.eligible || info.maxRadius < 0.5) {
      outPoints.push(structuredClone(curr));
      continue;
    }

    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    const effRadius = Math.min(radius, info.maxRadius);
    const tanHalf = Math.tan(info.interiorAngle / 2);
    const trimDist = tanHalf > 1e-4 ? effRadius / tanHalf : 0;
    const sweepAngle = Math.PI - info.interiorAngle;
    const kappa = (4 / 3) * Math.tan(sweepAngle / 4);
    const handleDist = effRadius * kappa;

    const u1x = v1x / len1;
    const u1y = v1y / len1;
    const u2x = v2x / len2;
    const u2y = v2y / len2;

    const pInX = curr.x + u1x * trimDist;
    const pInY = curr.y + u1y * trimDist;
    const pOutX = curr.x + u2x * trimDist;
    const pOutY = curr.y + u2y * trimDist;

    outPoints.push({
      id: nextId(),
      x: Number(pInX.toFixed(3)),
      y: Number(pInY.toFixed(3)),
      inHandle: curr.inHandle ? { ...curr.inHandle } : undefined,
      outHandle: {
        dx: Number((-u1x * handleDist).toFixed(3)),
        dy: Number((-u1y * handleDist).toFixed(3)),
      },
      pointType: 'corner',
    });
    outPoints.push({
      id: nextId(),
      x: Number(pOutX.toFixed(3)),
      y: Number(pOutY.toFixed(3)),
      inHandle: {
        dx: Number((-u2x * handleDist).toFixed(3)),
        dy: Number((-u2y * handleDist).toFixed(3)),
      },
      outHandle: curr.outHandle ? { ...curr.outHandle } : undefined,
      pointType: 'corner',
    });
  }

  return { closed, points: outPoints };
}

export function computeSmoothHandlesForAnchor(
  pathData: PathData,
  pointIndex: number,
  tension = 0.35
): { inHandle?: { dx: number; dy: number }; outHandle?: { dx: number; dy: number } } {
  const { points, closed } = pathData;
  const n = points.length;
  if (n < 2 || pointIndex < 0 || pointIndex >= n) return {};

  const curr = points[pointIndex];
  const hasPrev = closed || pointIndex > 0;
  const hasNext = closed || pointIndex < n - 1;
  const prev = hasPrev ? points[(pointIndex - 1 + n) % n] : null;
  const next = hasNext ? points[(pointIndex + 1) % n] : null;

  const clampedT = Math.max(0.05, Math.min(0.75, tension));

  if (prev && next) {
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty);
    if (tLen < 1e-4) return {};
    const ux = tx / tLen;
    const uy = ty / tLen;
    const dPrev = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const dNext = Math.hypot(next.x - curr.x, next.y - curr.y);
    return {
      inHandle: {
        dx: Number((-ux * dPrev * clampedT).toFixed(2)),
        dy: Number((-uy * dPrev * clampedT).toFixed(2)),
      },
      outHandle: {
        dx: Number((ux * dNext * clampedT).toFixed(2)),
        dy: Number((uy * dNext * clampedT).toFixed(2)),
      },
    };
  }

  if (next) {
    return {
      outHandle: {
        dx: Number(((next.x - curr.x) * clampedT).toFixed(2)),
        dy: Number(((next.y - curr.y) * clampedT).toFixed(2)),
      },
    };
  }

  if (prev) {
    return {
      inHandle: {
        dx: Number(((prev.x - curr.x) * clampedT).toFixed(2)),
        dy: Number(((prev.y - curr.y) * clampedT).toFixed(2)),
      },
    };
  }

  return {};
}

export function applySmoothToAnchor(pathData: PathData, pointIndex: number, tension = 0.35): PathData {
  const next = structuredClone(pathData);
  const pt = next.points[pointIndex];
  if (!pt) return next;
  const handles = computeSmoothHandlesForAnchor(next, pointIndex, tension);
  pt.inHandle = handles.inHandle;
  pt.outHandle = handles.outHandle;
  pt.pointType = 'smooth';
  return next;
}

export function applyCustomHandleToAnchor(
  pathData: PathData,
  pointIndex: number,
  outDx: number,
  outDy: number,
  symmetric = true
): PathData {
  const next = structuredClone(pathData);
  const pt = next.points[pointIndex];
  if (!pt) return next;
  pt.outHandle = { dx: Number(outDx.toFixed(2)), dy: Number(outDy.toFixed(2)) };
  if (symmetric) {
    pt.inHandle = { dx: Number((-outDx).toFixed(2)), dy: Number((-outDy).toFixed(2)) };
  }
  pt.pointType = symmetric ? 'symmetric' : 'smooth';
  return next;
}

export const WIDTH_PROFILE_PRESETS: Array<{ id: string; name: string; profile: WidthProfileNode[] }> = [
  { id: 'uniform', name: 'Uniform', profile: [] },
  {
    id: 'taper-both',
    name: 'Classic Taper',
    profile: [
      { t: 0, scale: 0.15 },
      { t: 0.5, scale: 1.5 },
      { t: 1, scale: 0.15 },
    ],
  },
  {
    id: 'brush-flare',
    name: 'Brush Flare',
    profile: [
      { t: 0, scale: 1.45 },
      { t: 0.35, scale: 0.9 },
      { t: 1, scale: 0.12 },
    ],
  },
  {
    id: 'double-bulge',
    name: 'Ribbon Wave',
    profile: [
      { t: 0, scale: 0.2 },
      { t: 0.25, scale: 1.55 },
      { t: 0.5, scale: 0.45 },
      { t: 0.75, scale: 1.55 },
      { t: 1, scale: 0.2 },
    ],
  },
];

export function interpolateWidthProfileScale(profile: WidthProfileNode[] | undefined, t: number): number {
  if (!profile || profile.length === 0) return 1;
  const sorted = [...profile].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return sorted[0].scale;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].scale;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = Math.max(1e-5, b.t - a.t);
      const u = (t - a.t) / span;
      // Smoothstep easing for organic calligraphic stroke transitions
      const smooth = u * u * (3 - 2 * u);
      return a.scale + (b.scale - a.scale) * smooth;
    }
  }
  return 1;
}

/**
 * Expands a path + base strokeWidth + WidthProfileNode[] into a closed polygon
 * PathData contour representing the variable-width stroke outline.
 */
export function buildVariableWidthOutlinePathData(
  pathData: PathData,
  baseWidth: number,
  profile: WidthProfileNode[]
): PathData | null {
  const pts = samplePathToPolyline(pathData, 18);
  if (pts.length < 2 || baseWidth <= 0 || !profile || profile.length === 0) return null;

  const cumulative: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cumulative.push(totalLen);
  }
  if (totalLen < 1e-4) return null;

  const leftSide: Point2D[] = [];
  const rightSide: Point2D[] = [];

  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const nx = -ty / tLen;
    const ny = tx / tLen;

    const u = cumulative[i] / totalLen;
    const halfW = Math.max(0.25, (baseWidth * interpolateWidthProfileScale(profile, u)) / 2);

    leftSide.push({ x: pts[i].x + nx * halfW, y: pts[i].y + ny * halfW });
    rightSide.push({ x: pts[i].x - nx * halfW, y: pts[i].y - ny * halfW });
  }

  const ring = [...leftSide, ...rightSide.reverse()];
  return {
    closed: true,
    points: ring.map((p) => ({
      id: nextId(),
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      pointType: 'corner',
    })),
  };
}

function perpendicularDistance(pt: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const cross = Math.abs(dy * pt.x - dx * pt.y + b.x * a.y - b.y * a.x);
  return cross / Math.sqrt(lenSq);
}

function rdpFilter(points: AnchorPoint[], tolerance: number): AnchorPoint[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > tolerance) {
    const left = rdpFilter(points.slice(0, index + 1), tolerance);
    const right = rdpFilter(points.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

export function simplifyPathData(pathData: PathData, tolerance = 2.5): PathData {
  const tol = Math.max(0.25, tolerance);
  if (pathData.points.length <= 3) return structuredClone(pathData);

  const sampled = samplePathToPolyline(pathData, 6);
  if (sampled.length <= 3) return structuredClone(pathData);
  const asAnchors: AnchorPoint[] = sampled.map((p) => ({
    id: nextId(),
    x: p.x,
    y: p.y,
    pointType: 'smooth',
  }));

  let simplified = rdpFilter(asAnchors, tol);
  if (pathData.closed && simplified.length >= 3) {
    // Drop duplicated closing point if very close to start
    const first = simplified[0];
    const last = simplified[simplified.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < tol * 1.2 && simplified.length > 3) {
      simplified = simplified.slice(0, -1);
    }
  }
  if (simplified.length < 2) {
    simplified = asAnchors.slice(0, Math.min(2, asAnchors.length));
  }

  const out: PathData = { closed: pathData.closed, points: simplified };
  const smoothedPoints = out.points.map((pt, idx) => {
    const handles = computeSmoothHandlesForAnchor(out, idx, 0.25);
    return {
      ...pt,
      x: Number(pt.x.toFixed(2)),
      y: Number(pt.y.toFixed(2)),
      inHandle: handles.inHandle,
      outHandle: handles.outHandle,
      pointType: 'smooth' as const,
    };
  });
  return { closed: pathData.closed, points: smoothedPoints };
}

function dedupePolyline(pts: Point2D[], eps = 0.05): Point2D[] {
  const out: Point2D[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > eps) {
      out.push(p);
    }
  }
  if (out.length > 2 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= eps) {
    out.pop();
  }
  return out;
}

function computeSignedPolygonArea(pts: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

export function offsetPathData(pathData: PathData, offsetPx: number): PathData {
  if (Math.abs(offsetPx) < 0.05 || pathData.points.length < 2) {
    return structuredClone(pathData);
  }
  const rawPoly = dedupePolyline(samplePathToPolyline(pathData, 10));
  if (rawPoly.length < 2) return structuredClone(pathData);

  const isClosed = pathData.closed && rawPoly.length >= 3;
  // In SVG Y-down, positive signed area = clockwise outer loop -> outward edge normal is (dy, -dx).
  const area = isClosed ? computeSignedPolygonArea(rawPoly) : 1;
  const sign = area >= 0 ? 1 : -1;

  const edgeNormals: Point2D[] = [];
  const segCount = isClosed ? rawPoly.length : rawPoly.length - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = rawPoly[i];
    const p1 = rawPoly[(i + 1) % rawPoly.length];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    edgeNormals.push({ x: (sign * dy) / len, y: (-sign * dx) / len });
  }

  const miterLimit = Math.max(4, Math.abs(offsetPx) * 2.5);
  const resultPts: Point2D[] = [];

  for (let i = 0; i < rawPoly.length; i++) {
    const curr = rawPoly[i];
    if (!isClosed && (i === 0 || i === rawPoly.length - 1)) {
      const n = i === 0 ? edgeNormals[0] : edgeNormals[edgeNormals.length - 1];
      resultPts.push({ x: curr.x + n.x * offsetPx, y: curr.y + n.y * offsetPx });
      continue;
    }

    const nPrev = edgeNormals[(i - 1 + segCount) % segCount];
    const nCurr = edgeNormals[i % segCount];
    let bx = nPrev.x + nCurr.x;
    let by = nPrev.y + nCurr.y;
    const bLen = Math.hypot(bx, by);
    if (bLen < 1e-4) {
      resultPts.push({ x: curr.x + nCurr.x * offsetPx, y: curr.y + nCurr.y * offsetPx });
      continue;
    }
    bx /= bLen;
    by /= bLen;
    const cosHalf = Math.max(0.25, bx * nCurr.x + by * nCurr.y);
    const miterDist = Math.max(-miterLimit, Math.min(miterLimit, offsetPx / cosHalf));
    resultPts.push({ x: curr.x + bx * miterDist, y: curr.y + by * miterDist });
  }

  return {
    closed: pathData.closed,
    points: resultPts.map((p) => ({
      id: nextId(),
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      pointType: 'corner',
    })),
  };
}

function buildDashedSegments(pts: Point2D[], closed: boolean, dashArray: number[]): Point2D[][] {
  const pattern = dashArray.filter((d) => d > 0);
  if (pattern.length === 0 || pts.length < 2) return [pts];
  const fullPts = closed ? [...pts, pts[0]] : pts;
  const segments: Point2D[][] = [];

  let patIdx = 0;
  let patRemaining = pattern[0];
  let drawing = true;
  let activeSeg: Point2D[] = [fullPts[0]];

  for (let i = 0; i < fullPts.length - 1; i++) {
    let ax = fullPts[i].x;
    let ay = fullPts[i].y;
    const bx = fullPts[i + 1].x;
    const by = fullPts[i + 1].y;
    let segLen = Math.hypot(bx - ax, by - ay);
    if (segLen < 1e-5) continue;
    const ux = (bx - ax) / segLen;
    const uy = (by - ay) / segLen;

    while (segLen > 1e-5) {
      const step = Math.min(segLen, patRemaining);
      ax += ux * step;
      ay += uy * step;
      segLen -= step;
      patRemaining -= step;
      if (drawing) {
        activeSeg.push({ x: ax, y: ay });
      }
      if (patRemaining <= 1e-5) {
        if (drawing && activeSeg.length >= 2) {
          segments.push(activeSeg);
        }
        patIdx = (patIdx + 1) % pattern.length;
        patRemaining = pattern[patIdx];
        drawing = patIdx % 2 === 0;
        activeSeg = drawing ? [{ x: ax, y: ay }] : [];
      }
    }
  }
  if (drawing && activeSeg.length >= 2) {
    segments.push(activeSeg);
  }
  return segments;
}

export function outlineObjectStroke(obj: VectorObject): PathData[] {
  const strokeWidth = Math.max(0.5, obj.stroke.width || 1);
  const pd = shapeToPathData(obj);

  if (obj.stroke.widthProfile && obj.stroke.widthProfile.length >= 2) {
    const varOut = buildVariableWidthOutlinePathData(pd, strokeWidth, obj.stroke.widthProfile);
    return varOut ? [varOut] : [];
  }

  if (obj.stroke.dashArray && obj.stroke.dashArray.length > 0) {
    const poly = samplePathToPolyline(pd, 10);
    const segs = buildDashedSegments(poly, pd.closed, obj.stroke.dashArray);
    const outlines: PathData[] = [];
    const profile = [
      { t: 0, scale: 1 },
      { t: 1, scale: 1 },
    ];
    for (const seg of segs) {
      const segPd: PathData = {
        closed: false,
        points: seg.map((p) => ({ id: nextId(), x: p.x, y: p.y, pointType: 'corner' })),
      };
      const ribbon = buildVariableWidthOutlinePathData(segPd, strokeWidth, profile);
      if (ribbon) outlines.push(ribbon);
    }
    return outlines;
  }

  if (pd.closed) {
    const outer = offsetPathData(pd, strokeWidth / 2);
    const inner = offsetPathData(pd, -strokeWidth / 2);
    return [outer, { closed: true, points: [...inner.points].reverse() }];
  }

  const ribbon = buildVariableWidthOutlinePathData(pd, strokeWidth, [
    { t: 0, scale: 1 },
    { t: 1, scale: 1 },
  ]);
  return ribbon ? [ribbon] : [];
}

function parseHexColorRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const norm =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(norm, 16);
  if (!Number.isFinite(num)) return [56, 189, 248];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpHexColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHexColorRgb(a);
  const [r2, g2, b2] = parseHexColorRgb(b);
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r1 + (r2 - r1) * t)}${toHex(g1 + (g2 - g1) * t)}${toHex(b1 + (b2 - b1) * t)}`.toUpperCase();
}

function resamplePolylineUniform(pts: Point2D[], count: number): Point2D[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: count }, () => ({ ...pts[0] }));
  const dists: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    dists.push(total);
  }
  if (total < 1e-4) return Array.from({ length: count }, () => ({ ...pts[0] }));
  const out: Point2D[] = [];
  for (let k = 0; k < count; k++) {
    const target = (k / Math.max(1, count - 1)) * total;
    let segIdx = 0;
    while (segIdx < dists.length - 2 && dists[segIdx + 1] < target) {
      segIdx += 1;
    }
    const segStart = dists[segIdx];
    const segEnd = dists[segIdx + 1];
    const span = Math.max(1e-5, segEnd - segStart);
    const u = Math.max(0, Math.min(1, (target - segStart) / span));
    out.push({
      x: pts[segIdx].x + (pts[segIdx + 1].x - pts[segIdx].x) * u,
      y: pts[segIdx].y + (pts[segIdx + 1].y - pts[segIdx].y) * u,
    });
  }
  return out;
}

export function generateBlendObjects(
  objA: VectorObject,
  objB: VectorObject,
  steps: number,
  layerId: string
): VectorObject[] {
  const clampedSteps = Math.max(1, Math.min(48, Math.round(steps)));
  const pdA = shapeToPathData(objA);
  const pdB = shapeToPathData(objB);
  const polyA = samplePathToPolyline(pdA, 8).map((p) => ({ x: objA.x + p.x, y: objA.y + p.y }));
  const polyB = samplePathToPolyline(pdB, 8).map((p) => ({ x: objB.x + p.x, y: objB.y + p.y }));
  const sampleCount = Math.max(16, polyA.length, polyB.length);
  const resampledA = resamplePolylineUniform(polyA, sampleCount);
  const resampledB = resamplePolylineUniform(polyB, sampleCount);
  const closed = pdA.closed && pdB.closed;

  const results: VectorObject[] = [];
  for (let s = 1; s <= clampedSteps; s++) {
    const t = s / (clampedSteps + 1);
    const morphedPts: AnchorPoint[] = resampledA.map((pa, idx) => {
      const pb = resampledB[idx] ?? pa;
      return {
        id: nextId(),
        x: pa.x + (pb.x - pa.x) * t,
        y: pa.y + (pb.y - pa.y) * t,
        pointType: 'corner',
      };
    });
    const norm = normalizePathToOrigin({ closed, points: morphedPts });
    const fillCol = lerpHexColor(objA.fill.color || '#38BDF8', objB.fill.color || '#A855F7', t);
    const strokeCol = lerpHexColor(objA.stroke.color || '#0F172A', objB.stroke.color || '#0F172A', t);
    const fillNone = objA.fill.type === 'none' && objB.fill.type === 'none';
    const strokeNone = objA.stroke.type === 'none' && objB.stroke.type === 'none';

    results.push({
      id: nextId('blend'),
      name: `Blend Step ${s}/${clampedSteps}`,
      type: 'path',
      layerId,
      parentId: null,
      x: Number(norm.offsetX.toFixed(2)),
      y: Number(norm.offsetY.toFixed(2)),
      width: Number(norm.width.toFixed(2)),
      height: Number(norm.height.toFixed(2)),
      rotation: Number(((objA.rotation || 0) + ((objB.rotation || 0) - (objA.rotation || 0)) * t).toFixed(1)),
      scaleX: 1,
      scaleY: 1,
      skewX: 0,
      skewY: 0,
      fill: { type: fillNone ? 'none' : 'solid', color: fillCol },
      stroke: {
        ...structuredClone(objA.stroke),
        type: strokeNone ? 'none' : 'solid',
        color: strokeCol,
        width: Number(((objA.stroke.width || 0) + ((objB.stroke.width || 0) - (objA.stroke.width || 0)) * t).toFixed(2)),
      },
      opacity: Number((objA.opacity + (objB.opacity - objA.opacity) * t).toFixed(2)),
      blendMode: objA.blendMode,
      effects: {},
      visible: true,
      locked: false,
      pathData: norm.normalized,
      blendGroup: {
        steps: clampedSteps,
        sourceAId: objA.id,
        sourceBId: objB.id,
      },
    });
  }
  return results;
}

/**
 * Joins two open VectorObjects at their closest endpoints (or closes a single open path).
 */
export function joinOpenObjects(objs: VectorObject[]): {
  joinedPath: PathData;
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  if (objs.length === 0) return null;
  if (objs.length === 1) {
    const o = objs[0];
    const pd = shapeToPathData(o);
    const norm = normalizePathToOrigin({ ...pd, closed: true });
    return { joinedPath: norm.normalized, x: o.x + norm.offsetX, y: o.y + norm.offsetY, width: norm.width, height: norm.height };
  }

  const worldPaths = objs.map((o) => {
    const pd = shapeToPathData(o);
    return pd.points.map((p) => ({
      ...p,
      x: o.x + p.x,
      y: o.y + p.y,
    }));
  });

  let acc = worldPaths[0];
  for (let i = 1; i < worldPaths.length; i++) {
    const nextPts = worldPaths[i];
    if (acc.length === 0 || nextPts.length === 0) continue;
    const dEndStart = Math.hypot(acc[acc.length - 1].x - nextPts[0].x, acc[acc.length - 1].y - nextPts[0].y);
    const dEndEnd = Math.hypot(acc[acc.length - 1].x - nextPts[nextPts.length - 1].x, acc[acc.length - 1].y - nextPts[nextPts.length - 1].y);
    const dStartStart = Math.hypot(acc[0].x - nextPts[0].x, acc[0].y - nextPts[0].y);
    const dStartEnd = Math.hypot(acc[0].x - nextPts[nextPts.length - 1].x, acc[0].y - nextPts[nextPts.length - 1].y);

    const minD = Math.min(dEndStart, dEndEnd, dStartStart, dStartEnd);
    let orderedAcc = acc;
    let orderedNext = nextPts;
    if (minD === dEndEnd) {
      orderedNext = [...nextPts].reverse().map((p) => ({ ...p, inHandle: p.outHandle, outHandle: p.inHandle }));
    } else if (minD === dStartStart) {
      orderedAcc = [...acc].reverse().map((p) => ({ ...p, inHandle: p.outHandle, outHandle: p.inHandle }));
    } else if (minD === dStartEnd) {
      orderedAcc = [...acc].reverse().map((p) => ({ ...p, inHandle: p.outHandle, outHandle: p.inHandle }));
      orderedNext = [...nextPts].reverse().map((p) => ({ ...p, inHandle: p.outHandle, outHandle: p.inHandle }));
    }
    acc = [...orderedAcc, ...orderedNext];
  }

  const norm = normalizePathToOrigin({ closed: false, points: acc });
  return {
    joinedPath: norm.normalized,
    x: norm.offsetX,
    y: norm.offsetY,
    width: norm.width,
    height: norm.height,
  };
}

/**
 * Averages selected anchor point coordinates horizontally, vertically, or both (Ctrl+Alt+J).
 */
export function averageAnchorPointsOnPath(
  pd: PathData,
  indices: number[],
  axis: 'both' | 'horizontal' | 'vertical' = 'both'
): PathData {
  const valid = indices.filter((i) => i >= 0 && i < pd.points.length);
  if (valid.length < 2) return pd;
  let sx = 0;
  let sy = 0;
  for (const idx of valid) {
    sx += pd.points[idx].x;
    sy += pd.points[idx].y;
  }
  const avgX = sx / valid.length;
  const avgY = sy / valid.length;
  const set = new Set(valid);
  return {
    ...pd,
    points: pd.points.map((p, idx) =>
      set.has(idx)
        ? {
            ...p,
            x: axis === 'vertical' ? p.x : avgX,
            y: axis === 'horizontal' ? p.y : avgY,
          }
        : p
    ),
  };
}

/**
 * Inserts an anchor point at the midpoint (t = 0.5) of every segment of a PathData.
 */
export function addMidpointAnchorsToPath(pd: PathData): PathData {
  if (pd.points.length < 2) return pd;
  const out: AnchorPoint[] = [];
  const segs = pd.closed ? pd.points.length : pd.points.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = pd.points[i];
    const b = pd.points[(i + 1) % pd.points.length];
    const split = addAnchorAtSegment({ closed: false, points: [a, b] }, 0, 0.5);
    out.push(split.points[0], split.points[1]);
  }
  if (!pd.closed) {
    out.push(pd.points[pd.points.length - 1]);
  }
  return { closed: pd.closed, points: out };
}

/**
 * Splits a rectangular bounding box into a grid of rows × cols VectorObjects (Object -> Path -> Split Into Grid).
 */
export function splitObjectBoundsIntoGrid(
  obj: VectorObject,
  rows: number,
  cols: number,
  gutter = 8
): VectorObject[] {
  const rCount = Math.max(1, Math.min(12, Math.round(rows)));
  const cCount = Math.max(1, Math.min(12, Math.round(cols)));
  const g = Math.max(0, gutter);
  const cellW = Math.max(4, (obj.width - g * (cCount - 1)) / cCount);
  const cellH = Math.max(4, (obj.height - g * (rCount - 1)) / rCount);
  const out: VectorObject[] = [];
  for (let r = 0; r < rCount; r++) {
    for (let c = 0; c < cCount; c++) {
      out.push({
        ...structuredClone(obj),
        id: nextId('grid'),
        name: `${obj.name} (${r + 1},${c + 1})`,
        type: 'rect',
        pathData: undefined,
        x: Math.round((obj.x + c * (cellW + g)) * 100) / 100,
        y: Math.round((obj.y + r * (cellH + g)) * 100) / 100,
        width: Math.round(cellW * 100) / 100,
        height: Math.round(cellH * 100) / 100,
      });
    }
  }
  return out;
}

export function nudgeAnchorPointsOnPath(
  pd: PathData,
  indices: number[],
  dx: number,
  dy: number
): PathData {
  const set = new Set(indices);
  return {
    ...pd,
    points: pd.points.map((p, idx) =>
      set.has(idx)
        ? {
            ...p,
            x: Number((p.x + dx).toFixed(2)),
            y: Number((p.y + dy).toFixed(2)),
          }
        : p
    ),
  };
}

export function alignAnchorPointsOnPath(
  pd: PathData,
  indices: number[],
  mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
): PathData {
  const valid = Array.from(new Set(indices)).filter((i) => i >= 0 && i < pd.points.length);
  if (valid.length < 2) return pd;
  const xs = valid.map((i) => pd.points[i].x);
  const ys = valid.map((i) => pd.points[i].y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const targetX = mode === 'left' ? minX : mode === 'right' ? maxX : (minX + maxX) / 2;
  const targetY = mode === 'top' ? minY : mode === 'bottom' ? maxY : (minY + maxY) / 2;
  const isHorizontalAlign = mode === 'left' || mode === 'center' || mode === 'right';
  const set = new Set(valid);
  return {
    ...pd,
    points: pd.points.map((p, idx) =>
      set.has(idx)
        ? {
            ...p,
            x: isHorizontalAlign ? Number(targetX.toFixed(2)) : p.x,
            y: !isHorizontalAlign ? Number(targetY.toFixed(2)) : p.y,
          }
        : p
    ),
  };
}

export function distributeAnchorPointsOnPath(
  pd: PathData,
  indices: number[],
  axis: 'horizontal' | 'vertical'
): PathData {
  const valid = Array.from(new Set(indices)).filter((i) => i >= 0 && i < pd.points.length);
  if (valid.length < 3) return pd;
  const sorted = [...valid].sort((a, b) =>
    axis === 'horizontal' ? pd.points[a].x - pd.points[b].x : pd.points[a].y - pd.points[b].y
  );
  const firstVal = axis === 'horizontal' ? pd.points[sorted[0]].x : pd.points[sorted[0]].y;
  const lastVal =
    axis === 'horizontal'
      ? pd.points[sorted[sorted.length - 1]].x
      : pd.points[sorted[sorted.length - 1]].y;
  const next = structuredClone(pd);
  sorted.forEach((ptIdx, orderIdx) => {
    const t = orderIdx / (sorted.length - 1);
    const val = Number((firstVal + (lastVal - firstVal) * t).toFixed(2));
    if (axis === 'horizontal') next.points[ptIdx].x = val;
    else next.points[ptIdx].y = val;
  });
  return next;
}

export function reversePathDirection(pd: PathData): PathData {
  return {
    ...pd,
    points: [...pd.points]
      .reverse()
      .map((pt) => ({
        ...pt,
        inHandle: pt.outHandle ? { ...pt.outHandle } : undefined,
        outHandle: pt.inHandle ? { ...pt.inHandle } : undefined,
      })),
  };
}

export function setFirstVertexOnPath(pd: PathData, index: number): PathData {
  if (index <= 0 || index >= pd.points.length) return pd;
  if (!pd.closed) {
    return index === pd.points.length - 1 ? reversePathDirection(pd) : pd;
  }
  return {
    ...pd,
    points: [...pd.points.slice(index), ...pd.points.slice(0, index)],
  };
}

export function togglePathClosed(pd: PathData): PathData {
  return { ...pd, closed: !pd.closed };
}

export function splitPathAtVertex(pd: PathData, vertexIndex: number): [PathData, PathData] | [PathData] {
  if (vertexIndex < 0 || vertexIndex >= pd.points.length || pd.points.length < 3) return [pd];
  if (pd.closed) {
    const rotated = [...pd.points.slice(vertexIndex), ...pd.points.slice(0, vertexIndex)];
    const tailCopy: AnchorPoint = {
      ...structuredClone(rotated[0]),
      id: nextId(),
    };
    return [{ closed: false, points: [...rotated, tailCopy] }];
  }
  if (vertexIndex === 0 || vertexIndex === pd.points.length - 1) return [pd];
  const first: PathData = {
    closed: false,
    points: structuredClone(pd.points.slice(0, vertexIndex + 1)),
  };
  const second: PathData = {
    closed: false,
    points: structuredClone(pd.points.slice(vertexIndex)),
  };
  second.points[0].id = nextId();
  return [first, second];
}


