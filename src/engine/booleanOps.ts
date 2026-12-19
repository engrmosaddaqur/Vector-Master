import { AnchorPoint, PathData, Point2D, VectorObject } from './types';
import {
  computePathBoundingBox,
  nextId,
  normalizePathToOrigin,
  samplePathToPolyline,
  shapeToPathData,
} from './pathEngine';

export type PathfinderOp =
  | 'unite'
  | 'minus-front'
  | 'minus-back'
  | 'intersect'
  | 'exclude'
  | 'divide'
  | 'trim'
  | 'merge'
  | 'crop'
  | 'outline';

export function objectToWorldPolygon(obj: VectorObject): Point2D[] {
  const pathData = shapeToPathData(obj);
  const rawPts = samplePathToPolyline(pathData, 16);
  if (rawPts.length < 3) return [];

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

export function ensureCCW(poly: Point2D[]): Point2D[] {
  if (signedArea(poly) < 0) return [...poly].reverse();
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

function buildGHList(poly: Point2D[], isClip = false): GHVertex | null {
  if (poly.length < 3) return null;
  // Uniform micro-offset separates collinear edges without tilting them into phantom crossings
  const ox = isClip ? 2.71e-5 : 0;
  const oy = isClip ? 3.13e-5 : 0;
  const nodes: GHVertex[] = poly.map((p) => ({
    x: p.x + ox,
    y: p.y + oy,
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
    return { x: a1.x + ua * (a2.x - a1.x), y: a1.y + ua * (a2.y - a1.y), ua, ub };
  }
  return null;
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

/**
 * Ramer-Douglas-Peucker simplification + smooth corner/curve fitting
 * so sampled elliptical/curved regions become clean editable Bezier paths.
 */
function rdpSimplify(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 3) return pts;
  let maxDist = 0;
  let index = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    let d: number;
    if (lenSq < 1e-9) {
      d = Math.hypot(p.x - first.x, p.y - first.y);
    } else {
      const t = Math.max(0, Math.min(1, ((p.x - first.x) * dx + (p.y - first.y) * dy) / lenSq));
      d = Math.hypot(p.x - (first.x + t * dx), p.y - (first.y + t * dy));
    }
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpSimplify(pts.slice(0, index + 1), epsilon);
    const right = rdpSimplify(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

export function fitBezierAnchors(poly: Point2D[]): AnchorPoint[] {
  const simplified = rdpSimplify(simplifyCollinear(poly, 0.8), 1.4);
  const n = simplified.length;
  if (n < 3) {
    return poly.map((p) => ({ id: nextId(), x: p.x, y: p.y, pointType: 'corner' }));
  }

  return simplified.map((curr, i) => {
    const prev = simplified[(i - 1 + n) % n];
    const next = simplified[(i + 1) % n];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1e-4 || len2 < 1e-4) {
      return { id: nextId(), x: curr.x, y: curr.y, pointType: 'corner' };
    }

    const dot = (v1x * v2x + v1y * v2y) / (len1 * len2);
    // Corner if sharp turn (> ~42 deg); otherwise fit smooth Catmull-Rom Bezier handles
    if (dot < 0.74) {
      return { id: nextId(), x: curr.x, y: curr.y, pointType: 'corner' };
    }

    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;
    const inMag = Math.min(len1 * 0.32, 36);
    const outMag = Math.min(len2 * 0.32, 36);

    return {
      id: nextId(),
      x: curr.x,
      y: curr.y,
      pointType: 'smooth',
      inHandle: { dx: -ux * inMag, dy: -uy * inMag },
      outHandle: { dx: ux * outMag, dy: uy * outMag },
    };
  });
}

export function clipTwoPolygons(
  subjPoly: Point2D[],
  clipPoly: Point2D[],
  mode: 'union' | 'intersect' | 'diff' | 'xor'
): { outers: Point2D[][]; holes: Point2D[][] } {
  if (subjPoly.length < 3) {
    return { outers: mode === 'union' || mode === 'xor' ? [clipPoly] : [], holes: [] };
  }
  if (clipPoly.length < 3) {
    return { outers: mode === 'union' || mode === 'diff' || mode === 'xor' ? [subjPoly] : [], holes: [] };
  }

  const ox = 2.71e-5;
  const oy = 3.13e-5;
  const subjPts = subjPoly;
  const clipPts = clipPoly.map((p) => ({ x: p.x + ox, y: p.y + oy }));

  const subjHead = buildGHList(subjPts, false);
  const clipHead = buildGHList(clipPts, false);
  if (!subjHead || !clipHead) return { outers: [], holes: [] };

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
    const sInC = pointInPolygon(subjPts[0], clipPts);
    const cInS = pointInPolygon(clipPts[0], subjPts);
    if (mode === 'union') {
      if (sInC) return { outers: [clipPoly], holes: [] };
      if (cInS) return { outers: [subjPoly], holes: [] };
      return { outers: [subjPoly, clipPoly], holes: [] };
    }
    if (mode === 'intersect') {
      if (sInC) return { outers: [subjPoly], holes: [] };
      if (cInS) return { outers: [clipPoly], holes: [] };
      return { outers: [], holes: [] };
    }
    if (mode === 'diff') {
      if (sInC) return { outers: [], holes: [] };
      // Clip is completely inside Subject -> true hollow hole!
      if (cInS) return { outers: [subjPoly], holes: [clipPoly] };
      return { outers: [subjPoly], holes: [] };
    }
    if (mode === 'xor') {
      if (sInC) return { outers: [clipPoly], holes: [subjPoly] };
      if (cInS) return { outers: [subjPoly], holes: [clipPoly] };
      return { outers: [subjPoly, clipPoly], holes: [] };
    }
  }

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
    markFlags(subjHead, clipPts, true);
    markFlags(clipHead, subjPts, true);
  } else if (mode === 'intersect') {
    markFlags(subjHead, clipPts, false);
    markFlags(clipHead, subjPts, false);
  } else if (mode === 'diff') {
    markFlags(subjHead, clipPts, true);
    markFlags(clipHead, subjPts, false);
  } else {
    const left = clipTwoPolygons(subjPoly, clipPoly, 'diff');
    const right = clipTwoPolygons(clipPoly, subjPoly, 'diff');
    return {
      outers: [...left.outers, ...right.outers],
      holes: [...left.holes, ...right.holes],
    };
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
        void onSubject;
        forward = current.entry;
      }

      current = forward ? current.next! : current.prev!;
    } while (current !== start && current !== start.neighbor && steps < 5000);

    if (poly.length >= 3 && Math.abs(signedArea(poly)) > 1) {
      results.push(simplifyCollinear(poly, 0.4));
    }
  }

  // Classify nested hole contours vs outer contours
  const outers: Point2D[][] = [];
  const holes: Point2D[][] = [];
  for (let i = 0; i < results.length; i++) {
    const cand = results[i];
    const isHole = results.some((other, j) => j !== i && Math.abs(signedArea(other)) > Math.abs(signedArea(cand)) && pointInPolygon(cand[0], other));
    if (isHole) holes.push(cand);
    else outers.push(cand);
  }

  return { outers, holes };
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
    points: fitBezierAnchors(poly),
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

export function buildCompoundOrSingleResult(
  outers: Point2D[][],
  holes: Point2D[][],
  sourceStyleObj: VectorObject,
  outlineOnly = false
): PathfinderResult[] {
  if (holes.length === 0 || outers.length === 0) {
    return outers.map((poly) => ({
      ...polygonToNormalizedPath(poly, true),
      sourceStyleObj,
      outlineOnly,
    }));
  }

  // Attach holes to their enclosing outer polygon as an even-odd compound path
  return outers.map((outer) => {
    const matchedHoles = holes.filter((h) => pointInPolygon(h[0], outer));
    if (matchedHoles.length === 0) {
      return {
        ...polygonToNormalizedPath(outer, true),
        sourceStyleObj,
        outlineOnly,
      };
    }

    const allWorldPaths: PathData[] = [
      { closed: true, points: fitBezierAnchors(outer) },
      ...matchedHoles.map((h) => ({ closed: true, points: fitBezierAnchors([...h].reverse()) })),
    ];

    const allPts = allWorldPaths.flatMap((p) => p.points);
    const bbox = computePathBoundingBox(allPts);

    const compoundPaths: PathData[] = allWorldPaths.map((pd) => ({
      closed: true,
      points: pd.points.map((pt) => ({
        ...pt,
        x: pt.x - bbox.x,
        y: pt.y - bbox.y,
      })),
    }));

    return {
      x: bbox.x,
      y: bbox.y,
      width: bbox.width,
      height: bbox.height,
      pathData: compoundPaths[0],
      compoundPaths,
      isCompoundPath: true,
      sourceStyleObj,
      outlineOnly,
    };
  });
}

export interface PathfinderResult {
  x: number;
  y: number;
  width: number;
  height: number;
  pathData: PathData;
  compoundPaths?: PathData[];
  isCompoundPath?: boolean;
  sourceStyleObj: VectorObject;
  outlineOnly?: boolean;
}

export function runPathfinderOperation(objects: VectorObject[], op: PathfinderOp): PathfinderResult[] {
  if (objects.length < 2) return [];

  const polys = objects
    .map((obj) => ({ obj, poly: objectToWorldPolygon(obj) }))
    .filter((entry) => entry.poly.length >= 3);

  if (polys.length < 2) return [];

  const baseObj = polys[0].obj;
  const frontPoly = polys[polys.length - 1].poly;

  if (op === 'unite') {
    let acc: Point2D[][] = [polys[0].poly];
    let accHoles: Point2D[][] = [];
    for (let i = 1; i < polys.length; i++) {
      const nextAcc: Point2D[][] = [];
      let merged = polys[i].poly;
      for (const p of acc) {
        const res = clipTwoPolygons(p, merged, 'union');
        if (res.outers.length === 1) {
          merged = res.outers[0];
          accHoles.push(...res.holes);
        } else {
          nextAcc.push(p);
        }
      }
      nextAcc.push(merged);
      acc = nextAcc;
    }
    return buildCompoundOrSingleResult(acc, accHoles, baseObj);
  }

  if (op === 'minus-front') {
    let outers: Point2D[][] = [polys[0].poly];
    let holes: Point2D[][] = [];
    for (let i = 1; i < polys.length; i++) {
      const nextOuters: Point2D[][] = [];
      for (const p of outers) {
        const res = clipTwoPolygons(p, polys[i].poly, 'diff');
        nextOuters.push(...res.outers);
        holes.push(...res.holes);
      }
      outers = nextOuters;
    }
    return buildCompoundOrSingleResult(outers, holes, baseObj);
  }

  if (op === 'intersect') {
    let outers: Point2D[][] = [polys[0].poly];
    for (let i = 1; i < polys.length; i++) {
      const nextOuters: Point2D[][] = [];
      for (const p of outers) {
        nextOuters.push(...clipTwoPolygons(p, polys[i].poly, 'intersect').outers);
      }
      outers = nextOuters;
    }
    return buildCompoundOrSingleResult(outers, [], baseObj);
  }

  if (op === 'exclude') {
    let outers: Point2D[][] = [polys[0].poly];
    let holes: Point2D[][] = [];
    for (let i = 1; i < polys.length; i++) {
      const nextOuters: Point2D[][] = [];
      for (const p of outers) {
        const res = clipTwoPolygons(p, polys[i].poly, 'xor');
        nextOuters.push(...res.outers);
        holes.push(...res.holes);
      }
      outers = nextOuters;
    }
    return buildCompoundOrSingleResult(outers, holes, baseObj);
  }

  if (op === 'divide') {
    const pieces: PathfinderResult[] = [];
    const a = polys[0];
    const b = polys[1];
    const d1 = clipTwoPolygons(a.poly, b.poly, 'diff');
    const inter = clipTwoPolygons(a.poly, b.poly, 'intersect');
    const d2 = clipTwoPolygons(b.poly, a.poly, 'diff');
    pieces.push(...buildCompoundOrSingleResult(d1.outers, d1.holes, a.obj));
    pieces.push(...buildCompoundOrSingleResult(inter.outers, inter.holes, b.obj));
    pieces.push(...buildCompoundOrSingleResult(d2.outers, d2.holes, b.obj));
    return pieces;
  }

  if (op === 'minus-back') {
    const front = polys[polys.length - 1];
    let outers: Point2D[][] = [front.poly];
    let holes: Point2D[][] = [];
    for (let i = 0; i < polys.length - 1; i++) {
      const nextOuters: Point2D[][] = [];
      for (const p of outers) {
        const res = clipTwoPolygons(p, polys[i].poly, 'diff');
        nextOuters.push(...res.outers);
        holes.push(...res.holes);
      }
      outers = nextOuters;
    }
    return buildCompoundOrSingleResult(outers, holes, front.obj);
  }

  if (op === 'trim' || op === 'merge') {
    const out: PathfinderResult[] = [];
    for (let i = 0; i < polys.length; i++) {
      let currentOuters: Point2D[][] = [polys[i].poly];
      const currentHoles: Point2D[][] = [];
      for (let j = i + 1; j < polys.length; j++) {
        const next: Point2D[][] = [];
        for (const p of currentOuters) {
          const res = clipTwoPolygons(p, polys[j].poly, 'diff');
          next.push(...res.outers);
          currentHoles.push(...res.holes);
        }
        currentOuters = next;
      }
      out.push(...buildCompoundOrSingleResult(currentOuters, currentHoles, polys[i].obj));
    }
    return out;
  }

  if (op === 'crop') {
    const out: PathfinderResult[] = [];
    for (let i = 0; i < polys.length - 1; i++) {
      const clipped = clipTwoPolygons(polys[i].poly, frontPoly, 'intersect');
      out.push(...buildCompoundOrSingleResult(clipped.outers, clipped.holes, polys[i].obj));
    }
    return out;
  }

  return polys.map((item) => ({
    ...polygonToNormalizedPath(item.poly, true),
    sourceStyleObj: item.obj,
    outlineOnly: true,
  }));
}
