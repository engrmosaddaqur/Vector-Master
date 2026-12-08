import {
  AnchorPoint,
  PathData,
  Point2D,
  VectorObject,
} from './types';
import { nextId, normalizePathToOrigin, samplePathToPolyline, shapeToPathData } from './pathEngine';

export type PathfinderOp =
  | 'unite'
  | 'minus-front'
  | 'intersect'
  | 'exclude'
  | 'divide'
  | 'merge'
  | 'crop'
  | 'outline';

/**
 * Convert a VectorObject into a world-space closed polygon ring.
 */
export function objectToWorldPolygon(obj: VectorObject): Point2D[] {
  const pathData = shapeToPathData(obj);
  const rawPts = samplePathToPolyline(pathData, 16);
  if (rawPts.length < 3) return [];

  // Apply object's local transform: scale, rotation around center, translate
  const cx = obj.width / 2;
  const cy = obj.height / 2;
  const rad = ((obj.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = obj.scaleX ?? 1;
  const sy = obj.scaleY ?? 1;

  const world = rawPts.map((pt) => {
    const dx = (pt.x - cx) * sx;
    const dy = (pt.y - cy) * sy;
    return {
      x: obj.x + cx + dx * cos - dy * sin,
      y: obj.y + cy + dx * sin + dy * cos,
    };
  });

  // Remove duplicate closing point if present
  const first = world[0];
  const last = world[world.length - 1];
  if (world.length > 2 && Math.hypot(first.x - last.x, first.y - last.y) < 1e-4) {
    world.pop();
  }
  return ensureCCW(world);
}

function signedArea(poly: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function ensureCCW(poly: Point2D[]): Point2D[] {
  if (signedArea(poly) < 0) {
    return [...poly].reverse();
  }
  return poly;
}

export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

interface GHVertex {
  x: number;
  y: number;
  next: GHVertex | null;
  prev: GHVertex | null;
  intersect: boolean;
  entry: boolean;
  visited: boolean;
  alpha: number;
  neighbor: GHVertex | null;
}

function buildGHList(poly: Point2D[]): GHVertex | null {
  if (poly.length < 3) return null;
  const nodes: GHVertex[] = poly.map((p, idx) => ({
    // Tiny deterministic jitter prevents collinear vertex degeneracies
    x: p.x + idx * 1e-7,
    y: p.y + ((idx % 2 === 0 ? 1 : -1) * 1e-7),
    next: null,
    prev: null,
    intersect: false,
    entry: false,
    visited: false,
    alpha: 0,
    neighbor: null,
  }));
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].next = nodes[(i + 1) % nodes.length];
    nodes[i].prev = nodes[(i - 1 + nodes.length) % nodes.length];
  }
  return nodes[0];
}

function getBaseVertices(head: GHVertex): GHVertex[] {
  const list: GHVertex[] = [];
  let curr: GHVertex | null = head;
  do {
    if (!curr.intersect) list.push(curr);
    curr = curr.next;
  } while (curr && curr !== head);
  return list;
}

function nextNonIntersect(v: GHVertex): GHVertex {
  let curr = v.next!;
  while (curr.intersect) curr = curr.next!;
  return curr;
}

function insertSortedIntersect(start: GHVertex, end: GHVertex, node: GHVertex) {
  let curr = start.next!;
  while (curr !== end && curr.intersect && curr.alpha < node.alpha) {
    curr = curr.next!;
  }
  const prev = curr.prev!;
  prev.next = node;
  node.prev = prev;
  node.next = curr;
  curr.prev = node;
}

function segmentIntersect(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): { x: number; y: number; ua: number; ub: number } | null {
  const denom = (b2.y - b1.y) * (a2.x - a1.x) - (b2.x - b1.x) * (a2.y - a1.y);
  if (Math.abs(denom) < 1e-10) return null;
  const ua = ((b2.x - b1.x) * (a1.y - b1.y) - (b2.y - b1.y) * (a1.x - b1.x)) / denom;
  const ub = ((a2.x - a1.x) * (a1.y - b1.y) - (a2.y - a1.y) * (a1.x - b1.x)) / denom;
  if (ua > 1e-7 && ua < 1 - 1e-7 && ub > 1e-7 && ub < 1 - 1e-7) {
    return {
      x: a1.x + ua * (a2.x - a1.x),
      y: a1.y + ua * (a2.y - a1.y),
      ua,
      ub,
    };
  }
  return null;
}

function clipTwoPolygons(
  subjPoly: Point2D[],
  clipPoly: Point2D[],
  mode: 'union' | 'intersect' | 'diff' | 'xor'
): Point2D[][] {
  if (subjPoly.length < 3) return mode === 'union' || mode === 'xor' ? [clipPoly] : [];
  if (clipPoly.length < 3) return mode === 'union' || mode === 'diff' || mode === 'xor' ? [subjPoly] : [];

  const subjHead = buildGHList(subjPoly);
  const clipHead = buildGHList(clipPoly);
  if (!subjHead || !clipHead) return [];

  const subjBase = getBaseVertices(subjHead);
  const clipBase = getBaseVertices(clipHead);

  let hasIntersections = false;

  for (const s of subjBase) {
    const sNext = nextNonIntersect(s);
    for (const c of clipBase) {
      const cNext = nextNonIntersect(c);
      const hit = segmentIntersect(s, sNext, c, cNext);
      if (hit) {
        hasIntersections = true;
        const iS: GHVertex = {
          x: hit.x,
          y: hit.y,
          next: null,
          prev: null,
          intersect: true,
          entry: false,
          visited: false,
          alpha: hit.ua,
          neighbor: null,
        };
        const iC: GHVertex = {
          x: hit.x,
          y: hit.y,
          next: null,
          prev: null,
          intersect: true,
          entry: false,
          visited: false,
          alpha: hit.ub,
          neighbor: null,
        };
        iS.neighbor = iC;
        iC.neighbor = iS;
        insertSortedIntersect(s, sNext, iS);
        insertSortedIntersect(c, cNext, iC);
      }
    }
  }

  if (!hasIntersections) {
    const sInC = pointInPolygon(subjPoly[0], clipPoly);
    const cInS = pointInPolygon(clipPoly[0], subjPoly);
    if (mode === 'union') {
      if (sInC) return [clipPoly];
      if (cInS) return [subjPoly];
      return [subjPoly, clipPoly];
    }
    if (mode === 'intersect') {
      if (sInC) return [subjPoly];
      if (cInS) return [clipPoly];
      return [];
    }
    if (mode === 'diff') {
      if (sInC) return [];
      return [subjPoly];
    }
    if (mode === 'xor') {
      return [subjPoly, clipPoly];
    }
  }

  // Mark entry / exit flags
  const markFlags = (head: GHVertex, otherPoly: Point2D[], invertInitial: boolean) => {
    let status = pointInPolygon(head, otherPoly);
    if (invertInitial) status = !status;
    let curr: GHVertex | null = head;
    do {
      if (curr.intersect) {
        curr.entry = !status;
        status = !status;
      }
      curr = curr.next;
    } while (curr && curr !== head);
  };

  if (mode === 'union') {
    markFlags(subjHead, clipPoly, true);
    markFlags(clipHead, subjPoly, true);
  } else if (mode === 'intersect') {
    markFlags(subjHead, clipPoly, false);
    markFlags(clipHead, subjPoly, false);
  } else if (mode === 'diff') {
    markFlags(subjHead, clipPoly, true);
    markFlags(clipHead, subjPoly, false);
  } else {
    // xor = (subj - clip) U (clip - subj)
    const left = clipTwoPolygons(subjPoly, clipPoly, 'diff');
    const right = clipTwoPolygons(clipPoly, subjPoly, 'diff');
    return [...left, ...right];
  }

  const results: Point2D[][] = [];
  let safety = 0;

  while (safety < 500) {
    safety += 1;
    let start: GHVertex | null = null;
    let curr: GHVertex | null = subjHead;
    do {
      if (curr.intersect && !curr.visited) {
        start = curr;
        break;
      }
      curr = curr.next;
    } while (curr && curr !== subjHead);

    if (!start) break;

    const poly: Point2D[] = [];
    let current: GHVertex = start;
    let forward = current.entry;
    let onSubject = true;
    let steps = 0;

    do {
      steps += 1;
      current.visited = true;
      if (current.neighbor) current.neighbor.visited = true;
      poly.push({ x: current.x, y: current.y });

      if (current.intersect && steps > 1 && current.neighbor) {
        current = current.neighbor;
        onSubject = !onSubject;
        if (mode === 'union') {
          forward = current.entry;
        } else if (mode === 'intersect') {
          forward = current.entry;
        } else if (mode === 'diff') {
          forward = onSubject ? current.entry : !current.entry;
        }
      }

      current = forward ? current.next! : current.prev!;
    } while (current !== start && current !== start.neighbor && steps < 5000);

    if (poly.length >= 3 && Math.abs(signedArea(poly)) > 1) {
      results.push(simplifyCollinear(poly, 0.25));
    }
  }

  return results;
}

function simplifyCollinear(pts: Point2D[], minDist = 0.5): Point2D[] {
  const out: Point2D[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) >= minDist) {
      out.push(p);
    }
  }
  return out;
}

export function polygonToNormalizedPath(poly: Point2D[], closed = true): {
  x: number;
  y: number;
  width: number;
  height: number;
  pathData: PathData;
} {
  const raw: PathData = {
    closed,
    points: poly.map((p): AnchorPoint => ({
      id: nextId(),
      x: p.x,
      y: p.y,
      pointType: 'corner',
    })),
  };
  const norm = normalizePathToOrigin(raw);
  return {
    x: norm.offsetX,
    y: norm.offsetY,
    width: norm.width,
    height: norm.height,
    pathData: norm.normalized,
  };
}

/**
 * Execute a Pathfinder boolean operation across 2+ selected VectorObjects.
 * Returns newly generated path definitions ready to insert into the document.
 */
export function runPathfinderOperation(
  objects: VectorObject[],
  op: PathfinderOp
): Array<{
  x: number;
  y: number;
  width: number;
  height: number;
  pathData: PathData;
  sourceStyleObj: VectorObject;
  outlineOnly?: boolean;
}> {
  if (objects.length < 2) return [];

  const polys = objects.map((obj) => ({
    obj,
    poly: objectToWorldPolygon(obj),
  })).filter((entry) => entry.poly.length >= 3);

  if (polys.length < 2) return [];

  const baseObj = polys[0].obj;
  const frontObj = polys[polys.length - 1].obj;

  if (op === 'unite') {
    let acc: Point2D[][] = [polys[0].poly];
    for (let i = 1; i < polys.length; i++) {
      const nextAcc: Point2D[][] = [];
      let merged = polys[i].poly;
      let absorbed = false;
      for (const p of acc) {
        const res = clipTwoPolygons(p, merged, 'union');
        if (res.length === 1) {
          merged = res[0];
          absorbed = true;
        } else {
          nextAcc.push(p);
        }
      }
      if (!absorbed) nextAcc.push(merged);
      else nextAcc.push(merged);
      acc = nextAcc;
    }
    return acc.map((poly) => ({
      ...polygonToNormalizedPath(poly, true),
      sourceStyleObj: baseObj,
    }));
  }

  if (op === 'minus-front') {
    let acc: Point2D[][] = [polys[0].poly];
    for (let i = 1; i < polys.length; i++) {
      const nextAcc: Point2D[][] = [];
      for (const p of acc) {
        nextAcc.push(...clipTwoPolygons(p, polys[i].poly, 'diff'));
      }
      acc = nextAcc;
    }
    return acc.map((poly) => ({
      ...polygonToNormalizedPath(poly, true),
      sourceStyleObj: baseObj,
    }));
  }

  if (op === 'intersect') {
    let acc: Point2D[][] = [polys[0].poly];
    for (let i = 1; i < polys.length; i++) {
      const nextAcc: Point2D[][] = [];
      for (const p of acc) {
        nextAcc.push(...clipTwoPolygons(p, polys[i].poly, 'intersect'));
      }
      acc = nextAcc;
    }
    return acc.map((poly) => ({
      ...polygonToNormalizedPath(poly, true),
      sourceStyleObj: baseObj,
    }));
  }

  if (op === 'exclude') {
    let acc: Point2D[][] = [polys[0].poly];
    for (let i = 1; i < polys.length; i++) {
      const nextAcc: Point2D[][] = [];
      for (const p of acc) {
        nextAcc.push(...clipTwoPolygons(p, polys[i].poly, 'xor'));
      }
      acc = nextAcc;
    }
    return acc.map((poly) => ({
      ...polygonToNormalizedPath(poly, true),
      sourceStyleObj: baseObj,
    }));
  }

  if (op === 'divide') {
    // Divide every shape against all others into non-overlapping pieces
    const pieces: Array<{ poly: Point2D[]; src: VectorObject }> = [];
    const a = polys[0];
    const b = polys[1];
    for (const p of clipTwoPolygons(a.poly, b.poly, 'diff')) {
      pieces.push({ poly: p, src: a.obj });
    }
    for (const p of clipTwoPolygons(a.poly, b.poly, 'intersect')) {
      pieces.push({ poly: p, src: b.obj });
    }
    for (const p of clipTwoPolygons(b.poly, a.poly, 'diff')) {
      pieces.push({ poly: p, src: b.obj });
    }
    return pieces.map((item) => ({
      ...polygonToNormalizedPath(item.poly, true),
      sourceStyleObj: item.src,
    }));
  }

  if (op === 'merge') {
    // Front shapes knock out back shapes while keeping front intact
    const out: Array<{ poly: Point2D[]; src: VectorObject }> = [];
    for (let i = 0; i < polys.length; i++) {
      let current: Point2D[][] = [polys[i].poly];
      for (let j = i + 1; j < polys.length; j++) {
        const next: Point2D[][] = [];
        for (const p of current) {
          next.push(...clipTwoPolygons(p, polys[j].poly, 'diff'));
        }
        current = next;
      }
      for (const p of current) {
        out.push({ poly: p, src: polys[i].obj });
      }
    }
    return out.map((item) => ({
      ...polygonToNormalizedPath(item.poly, true),
      sourceStyleObj: item.src,
    }));
  }

  if (op === 'crop') {
    // Front-most object crops all objects behind it
    const out: Array<{ poly: Point2D[]; src: VectorObject }> = [];
    for (let i = 0; i < polys.length - 1; i++) {
      const clipped = clipTwoPolygons(polys[i].poly, frontObj ? polys[polys.length - 1].poly : polys[0].poly, 'intersect');
      for (const p of clipped) {
        out.push({ poly: p, src: polys[i].obj });
      }
    }
    return out.map((item) => ({
      ...polygonToNormalizedPath(item.poly, true),
      sourceStyleObj: item.src,
    }));
  }

  // Outline: converts shapes into stroked outline paths
  return polys.map((item) => ({
    ...polygonToNormalizedPath(item.poly, true),
    sourceStyleObj: item.obj,
    outlineOnly: true,
  }));
}
