import { Point2D } from './types';

export interface WorkerSimplifyResult {
  points: Point2D[];
  usedWorker: boolean;
}

/**
 * Pure Ramer-Douglas-Peucker polyline simplification (runs inside Web Worker or synchronously).
 */
export function simplifyPolylineSync(points: Point2D[], tolerance = 1.5): Point2D[] {
  if (points.length <= 2 || tolerance <= 0) return points.slice();

  const sqTol = tolerance * tolerance;
  const getSqSegDist = (p: Point2D, a: Point2D, b: Point2D): number => {
    let x = a.x;
    let y = a.y;
    let dx = b.x - x;
    let dy = b.y - y;
    if (dx !== 0 || dy !== 0) {
      const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = b.x;
        y = b.y;
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = p.x - x;
    dy = p.y - y;
    return dx * dx + dy * dy;
  };

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let maxSqDist = 0;
    let index = first;
    for (let i = first + 1; i < last; i++) {
      const sqDist = getSqSegDist(points[i], points[first], points[last]);
      if (sqDist > maxSqDist) {
        index = i;
        maxSqDist = sqDist;
      }
    }
    if (maxSqDist > sqTol) {
      keep[index] = 1;
      if (index - first > 1) stack.push([first, index]);
      if (last - index > 1) stack.push([index, last]);
    }
  }

  const out: Point2D[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

const WORKER_SCRIPT = `
self.onmessage = (ev) => {
  const { id, task, payload } = ev.data || {};
  try {
    if (task === 'simplify') {
      const { points, tolerance } = payload;
      if (!Array.isArray(points) || points.length <= 2 || !(tolerance > 0)) {
        self.postMessage({ id, result: points || [] });
        return;
      }
      const sqTol = tolerance * tolerance;
      const distSq = (p, a, b) => {
        let x = a.x, y = a.y, dx = b.x - x, dy = b.y - y;
        if (dx !== 0 || dy !== 0) {
          const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
          if (t > 1) { x = b.x; y = b.y; }
          else if (t > 0) { x += dx * t; y += dy * t; }
        }
        dx = p.x - x; dy = p.y - y;
        return dx * dx + dy * dy;
      };
      const keep = new Uint8Array(points.length);
      keep[0] = 1; keep[points.length - 1] = 1;
      const stack = [[0, points.length - 1]];
      while (stack.length > 0) {
        const [first, last] = stack.pop();
        let maxD = 0, idx = first;
        for (let i = first + 1; i < last; i++) {
          const d = distSq(points[i], points[first], points[last]);
          if (d > maxD) { idx = i; maxD = d; }
        }
        if (maxD > sqTol) {
          keep[idx] = 1;
          if (idx - first > 1) stack.push([first, idx]);
          if (last - idx > 1) stack.push([idx, last]);
        }
      }
      const out = [];
      for (let i = 0; i < points.length; i++) if (keep[i]) out.push(points[i]);
      self.postMessage({ id, result: out });
      return;
    }
    if (task === 'batch-bounds') {
      const items = payload.items || [];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.x < minX) minX = it.x;
        if (it.y < minY) minY = it.y;
        if (it.x + it.width > maxX) maxX = it.x + it.width;
        if (it.y + it.height > maxY) maxY = it.y + it.height;
      }
      self.postMessage({
        id,
        result: Number.isFinite(minX) ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : null
      });
      return;
    }
    self.postMessage({ id, error: 'Unknown worker task' });
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
`;

let sharedWorker: Worker | null = null;
let nextTaskId = 1;
const pending = new Map<number, { resolve: (val: unknown) => void; reject: (err: Error) => void }>();

export function isGeometryWorkerAvailable(): boolean {
  return typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
}

function getOrCreateWorker(): Worker | null {
  if (!isGeometryWorkerAvailable()) return null;
  if (sharedWorker) return sharedWorker;
  try {
    const blob = new Blob([WORKER_SCRIPT], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = (ev: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      const entry = pending.get(ev.data.id);
      if (!entry) return;
      pending.delete(ev.data.id);
      if (ev.data.error) entry.reject(new Error(ev.data.error));
      else entry.resolve(ev.data.result);
    };
    worker.onerror = () => {
      for (const [, entry] of pending) {
        entry.reject(new Error('Geometry worker failed'));
      }
      pending.clear();
      sharedWorker = null;
    };
    sharedWorker = worker;
    return worker;
  } catch {
    return null;
  }
}

/**
 * Offloads polyline simplification to a background Web Worker when available
 * (falls back automatically to synchronous execution in headless/Node/restricted environments).
 */
export async function runSimplifyOffThread(
  points: Point2D[],
  tolerance = 1.5
): Promise<WorkerSimplifyResult> {
  if (points.length < 150) {
    return { points: simplifyPolylineSync(points, tolerance), usedWorker: false };
  }
  const worker = getOrCreateWorker();
  if (!worker) {
    return { points: simplifyPolylineSync(points, tolerance), usedWorker: false };
  }
  const id = nextTaskId++;
  try {
    const result = await new Promise<Point2D[]>((resolve, reject) => {
      pending.set(id, { resolve: (v) => resolve(v as Point2D[]), reject });
      worker.postMessage({ id, task: 'simplify', payload: { points, tolerance } });
    });
    return { points: result, usedWorker: true };
  } catch {
    return { points: simplifyPolylineSync(points, tolerance), usedWorker: false };
  }
}

/**
 * Computes combined selection/document bounding box off-thread for large object arrays.
 */
export async function runBatchBoundsOffThread(
  items: Array<{ x: number; y: number; width: number; height: number }>
): Promise<{ x: number; y: number; width: number; height: number } | null> {
  if (items.length === 0) return null;
  const syncCalc = () => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const it of items) {
      if (it.x < minX) minX = it.x;
      if (it.y < minY) minY = it.y;
      if (it.x + it.width > maxX) maxX = it.x + it.width;
      if (it.y + it.height > maxY) maxY = it.y + it.height;
    }
    return Number.isFinite(minX) ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : null;
  };
  if (items.length < 500) return syncCalc();
  const worker = getOrCreateWorker();
  if (!worker) return syncCalc();
  const id = nextTaskId++;
  try {
    return await new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve, reject) => {
      pending.set(id, { resolve: (v) => resolve(v as { x: number; y: number; width: number; height: number } | null), reject });
      worker.postMessage({ id, task: 'batch-bounds', payload: { items } });
    });
  } catch {
    return syncCalc();
  }
}
