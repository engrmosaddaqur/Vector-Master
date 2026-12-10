import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { computePathBoundingBox, nextId, normalizePathToOrigin, smoothPathPoints } from './pathEngine';
import { AnchorPoint, PathData, Point2D, VectorObject } from './types';

export type ImageTraceMode = 'bw-logo' | 'color-6' | 'line-art';

export interface ImageTraceOptions {
  mode: ImageTraceMode;
  threshold?: number; // 0..255 for bw-logo / line-art
  colorCount?: number; // 2..8 for color-6
  simplifyEpsilon?: number; // px tolerance
  smoothCurves?: boolean;
}

export interface RawBitmapRgba {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

function distSq(a: Point2D, b: Point2D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function perpDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.sqrt(distSq(p, a));
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

export function douglasPeucker(pts: Point2D[], epsilon = 1.4): Point2D[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let index = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];

  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDistance(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = douglasPeucker(pts.slice(0, index + 1), epsilon);
    const right = douglasPeucker(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Extracts closed boundary loops around `mask[y * w + x] === 1` cells using
 * deterministic marching-squares / edge chaining.
 */
export function extractBinaryMaskContours(mask: Uint8Array, w: number, h: number): Point2D[][] {
  // Collect directed grid boundary edges around every foreground pixel
  const edgeMap = new Map<string, Point2D[]>();
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const key = `${x0},${y0}`;
    const list = edgeMap.get(key);
    const pt = { x: x1, y: y1 };
    if (list) list.push(pt);
    else edgeMap.set(key, [pt]);
  };

  const isFg = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return mask[y * w + x] === 1;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isFg(x, y)) continue;
      // Clockwise cell edges around foreground pixel
      if (!isFg(x, y - 1)) addEdge(x, y, x + 1, y); // Top edge -> right
      if (!isFg(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1); // Right edge -> down
      if (!isFg(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1); // Bottom edge -> left
      if (!isFg(x - 1, y)) addEdge(x, y + 1, x, y); // Left edge -> up
    }
  }

  const loops: Point2D[][] = [];
  while (edgeMap.size > 0) {
    const firstKey = edgeMap.keys().next().value as string | undefined;
    if (!firstKey) break;
    const targets = edgeMap.get(firstKey);
    if (!targets || targets.length === 0) {
      edgeMap.delete(firstKey);
      continue;
    }

    const [sx, sy] = firstKey.split(',').map(Number);
    const nextPt = targets.pop()!;
    if (targets.length === 0) edgeMap.delete(firstKey);

    const loop: Point2D[] = [{ x: sx, y: sy }];
    let curr = nextPt;
    let guard = 0;
    const maxSteps = w * h * 4 + 16;

    while ((curr.x !== sx || curr.y !== sy) && guard < maxSteps) {
      guard++;
      loop.push(curr);
      const k = `${curr.x},${curr.y}`;
      const nextList = edgeMap.get(k);
      if (!nextList || nextList.length === 0) break;
      const chosen = nextList.pop()!;
      if (nextList.length === 0) edgeMap.delete(k);
      curr = chosen;
    }

    if (loop.length >= 4) {
      // Remove collinear mid-points cleanly before DP simplification
      const cleaned: Point2D[] = [];
      for (let i = 0; i < loop.length; i++) {
        const prev = loop[(i - 1 + loop.length) % loop.length];
        const pt = loop[i];
        const next = loop[(i + 1) % loop.length];
        const dx1 = pt.x - prev.x;
        const dy1 = pt.y - prev.y;
        const dx2 = next.x - pt.x;
        const dy2 = next.y - pt.y;
        if (dx1 * dy2 - dy1 * dx2 !== 0) {
          cleaned.push(pt);
        }
      }
      if (cleaned.length >= 3) loops.push(cleaned);
    }
  }

  return loops;
}

function rgbToHexStr(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

function contourToPathData(
  contour: Point2D[],
  scaleX: number,
  scaleY: number,
  epsilon: number,
  smoothCurves: boolean
): PathData {
  const scaled = contour.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }));
  const simplified = douglasPeucker([...scaled, scaled[0]], epsilon).slice(0, -1);
  const rawPts = (simplified.length >= 3 ? simplified : scaled).map((p) => ({
    id: nextId(),
    x: p.x,
    y: p.y,
    pointType: (smoothCurves ? 'smooth' : 'corner') as AnchorPoint['pointType'],
  }));
  const pts = smoothCurves && rawPts.length >= 4 ? smoothPathPoints(rawPts, 1) : rawPts;
  return { closed: true, points: pts };
}

/**
 * Pure TypeScript raster-to-vector tracer supporting BW Logo, Multi-Color Poster, and Line Art.
 * Works on any RawBitmapRgba (from HTML Canvas or Node unit tests).
 */
export function traceBitmapToVectorPaths(
  bitmap: RawBitmapRgba,
  targetX: number,
  targetY: number,
  targetW: number,
  targetH: number,
  layerId: string,
  options: ImageTraceOptions
): VectorObject[] {
  const { width, height, data } = bitmap;
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return [];

  const scaleX = targetW / width;
  const scaleY = targetH / height;
  const epsilon = Math.max(0.4, options.simplifyEpsilon ?? 1.5);
  const smoothCurves = options.smoothCurves ?? true;

  if (options.mode === 'bw-logo' || options.mode === 'line-art') {
    const threshold = options.threshold ?? (options.mode === 'line-art' ? 170 : 140);
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const a = data[i * 4 + 3];
      if (a < 40) continue;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      mask[i] = lum < threshold ? 1 : 0;
    }

    const contours = extractBinaryMaskContours(mask, width, height);
    if (contours.length === 0) return [];

    const paths = contours
      .map((c) => contourToPathData(c, scaleX, scaleY, epsilon, smoothCurves))
      .filter((pd) => {
        const bb = computePathBoundingBox(pd.points);
        return bb.width >= 2 && bb.height >= 2;
      });

    if (paths.length === 0) return [];

    // Combine outer/hole contours into compound path when multiple loops exist
    const allPts = paths.flatMap((p) => p.points);
    const box = computePathBoundingBox(allPts);
    const shifted = paths.map((p) => ({
      closed: p.closed,
      points: p.points.map((pt) => ({ ...pt, x: pt.x - box.x, y: pt.y - box.y })),
    }));

    const isLine = options.mode === 'line-art';
    return [
      createVectorObject('path', layerId, {
        name: isLine ? 'Traced Line Art' : 'Traced Vector Logo',
        x: Math.round((targetX + box.x) * 100) / 100,
        y: Math.round((targetY + box.y) * 100) / 100,
        width: Math.max(2, Math.round(box.width * 100) / 100),
        height: Math.max(2, Math.round(box.height * 100) / 100),
        pathData: shifted[0],
        compoundPaths: shifted.length > 1 ? shifted : undefined,
        isCompoundPath: shifted.length > 1,
        fill: isLine ? createDefaultFill({ type: 'none' }) : createDefaultFill({ color: '#0F172A' }),
        stroke: isLine
          ? createDefaultStroke({ color: '#0F172A', width: 2 })
          : createDefaultStroke({ type: 'none', width: 0 }),
      }),
    ];
  }

  // Color quantization trace ('color-6')
  const k = Math.max(2, Math.min(8, options.colorCount ?? 6));
  const samples: Array<{ r: number; g: number; b: number; idx: number }> = [];
  for (let i = 0; i < width * height; i++) {
    const a = data[i * 4 + 3];
    if (a < 40) continue;
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    // Skip pure white background pixels
    if (r > 246 && g > 246 && b > 246) continue;
    samples.push({ r, g, b, idx: i });
  }
  if (samples.length === 0) return [];

  // Deterministic seed centroids spread across luminance-sorted samples
  const sorted = [...samples].sort((a, b) => a.r + a.g + a.b - (b.r + b.g + b.b));
  const centroids: Array<{ r: number; g: number; b: number }> = [];
  for (let c = 0; c < k; c++) {
    const pick = sorted[Math.min(sorted.length - 1, Math.floor(((c + 0.5) / k) * sorted.length))];
    centroids.push({ r: pick.r, g: pick.g, b: pick.b });
  }

  const assignment = new Int16Array(width * height).fill(-1);
  for (let iter = 0; iter < 5; iter++) {
    const sums = Array.from({ length: k }, () => ({ r: 0, g: 0, b: 0, n: 0 }));
    for (const s of samples) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = s.r - centroids[c].r;
        const dg = s.g - centroids[c].g;
        const db = s.b - centroids[c].b;
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      assignment[s.idx] = bestC;
      sums[bestC].r += s.r;
      sums[bestC].g += s.g;
      sums[bestC].b += s.b;
      sums[bestC].n += 1;
    }
    for (let c = 0; c < k; c++) {
      if (sums[c].n > 0) {
        centroids[c].r = sums[c].r / sums[c].n;
        centroids[c].g = sums[c].g / sums[c].n;
        centroids[c].b = sums[c].b / sums[c].n;
      }
    }
  }

  const results: VectorObject[] = [];
  for (let c = 0; c < k; c++) {
    const mask = new Uint8Array(width * height);
    let count = 0;
    for (let i = 0; i < width * height; i++) {
      if (assignment[i] === c) {
        mask[i] = 1;
        count++;
      }
    }
    if (count < 4) continue;
    const contours = extractBinaryMaskContours(mask, width, height);
    const hex = rgbToHexStr(centroids[c].r, centroids[c].g, centroids[c].b);

    for (const contour of contours) {
      const pd = contourToPathData(contour, scaleX, scaleY, epsilon, smoothCurves);
      const norm = normalizePathToOrigin(pd);
      if (norm.width < 3 || norm.height < 3) continue;
      results.push(
        createVectorObject('path', layerId, {
          name: `Trace ${hex}`,
          x: Math.round((targetX + norm.offsetX) * 100) / 100,
          y: Math.round((targetY + norm.offsetY) * 100) / 100,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          fill: createDefaultFill({ color: hex }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        })
      );
    }
  }

  return results;
}

/**
 * Browser helper: rasterizes an image VectorObject (`data:` or URL `src`)
 * onto an offscreen canvas (max 180px wide for responsive speed) and traces it.
 */
export async function traceImageObjectToVectors(
  imgObj: VectorObject,
  layerId: string,
  options: ImageTraceOptions
): Promise<VectorObject[]> {
  if (!imgObj.src) throw new Error('Image source is missing.');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not load image for tracing.'));
    img.src = imgObj.src!;
  });

  const maxDim = 160;
  const aspect = Math.max(0.1, img.width / Math.max(1, img.height));
  const sampleW = aspect >= 1 ? maxDim : Math.max(16, Math.round(maxDim * aspect));
  const sampleH = aspect >= 1 ? Math.max(16, Math.round(maxDim / aspect)) : maxDim;

  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable.');
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const imgData = ctx.getImageData(0, 0, sampleW, sampleH);

  return traceBitmapToVectorPaths(
    { width: sampleW, height: sampleH, data: imgData.data },
    imgObj.x,
    imgObj.y,
    imgObj.width,
    imgObj.height,
    layerId,
    options
  );
}
