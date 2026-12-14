import { shapeToPathData } from './pathEngine';
import { PerspectiveGridGeometry, snapPointToPerspectivePlane } from './perspectiveEngine';
import {
  Artboard,
  PathData,
  Point2D,
  PolarPreset,
  SnapPointType,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from './types';

export interface WorldSegment {
  objId: string;
  p0: Point2D;
  p1: Point2D;
  midpoint: Point2D;
}

export interface IntersectionSegmentRecord {
  pt: Point2D;
  a0: Point2D;
  a1: Point2D;
  b0: Point2D;
  b1: Point2D;
}

export interface SnapGeometryIndex {
  endpoints: Point2D[];
  vertices: Point2D[];
  midpoints: Point2D[];
  centers: Point2D[];
  segments: WorldSegment[];
  intersections: Point2D[];
  intersectionRecords: IntersectionSegmentRecord[];
}

export interface SnapCandidate {
  kind: SnapPointType;
  x: number;
  y: number;
  label: string;
}

export interface PolarGuideRay {
  origin: Point2D;
  angleDeg: number;
  endPoint: Point2D;
  distance: number;
}

export interface SnapReferenceLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'align-x' | 'align-y' | 'perpendicular' | 'intersection' | 'polar' | 'extension';
  label?: string;
  origin?: Point2D;
}

export interface PrecisionSnapResult {
  point: Point2D;
  snapped: boolean;
  candidate: SnapCandidate | null;
  polarRay: PolarGuideRay | null;
  referenceLines: SnapReferenceLine[];
}

export const POLAR_PRESET_ANGLES: Record<PolarPreset, number[]> = {
  // Specifically includes 30, 45, 60, 75, 90 mirrored across all 4 quadrants
  '30-45-60-75-90': [
    0, 30, 45, 60, 75, 90, 105, 120, 135, 150, 180, 210, 225, 240, 255, 270, 285, 300, 315, 330,
  ],
  '15': Array.from({ length: 24 }, (_, i) => i * 15),
  '30': Array.from({ length: 12 }, (_, i) => i * 30),
  '45': Array.from({ length: 8 }, (_, i) => i * 45),
  '90': [0, 90, 180, 270],
};

function transformObjLocalPoint(obj: VectorObject, localPt: Point2D, parentOffset: Point2D): Point2D {
  const cx = obj.width / 2;
  const cy = obj.height / 2;
  let lx = (localPt.x - cx) * (obj.scaleX ?? 1) + cx;
  let ly = (localPt.y - cy) * (obj.scaleY ?? 1) + cy;
  if (obj.rotation) {
    const rad = (obj.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = lx - cx;
    const dy = ly - cy;
    lx = cx + dx * cos - dy * sin;
    ly = cy + dx * sin + dy * cos;
  }
  return {
    x: parentOffset.x + obj.x + lx,
    y: parentOffset.y + obj.y + ly,
  };
}

function evalCubicMidpoint(
  p0: Point2D,
  p1: Point2D,
  outHandle?: { dx: number; dy: number },
  inHandle?: { dx: number; dy: number }
): Point2D {
  const hasOut = outHandle && (outHandle.dx !== 0 || outHandle.dy !== 0);
  const hasIn = inHandle && (inHandle.dx !== 0 || inHandle.dy !== 0);
  if (!hasOut && !hasIn) {
    return { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
  }
  const c1x = p0.x + (outHandle?.dx ?? 0);
  const c1y = p0.y + (outHandle?.dy ?? 0);
  const c2x = p1.x + (inHandle?.dx ?? 0);
  const c2y = p1.y + (inHandle?.dy ?? 0);
  return {
    x: 0.125 * p0.x + 0.375 * c1x + 0.375 * c2x + 0.125 * p1.x,
    y: 0.125 * p0.y + 0.375 * c1y + 0.375 * c2y + 0.125 * p1.y,
  };
}

export function segmentIntersection(a0: Point2D, a1: Point2D, b0: Point2D, b1: Point2D): Point2D | null {
  const minAx = Math.min(a0.x, a1.x) - 0.5;
  const maxAx = Math.max(a0.x, a1.x) + 0.5;
  const minBx = Math.min(b0.x, b1.x) - 0.5;
  const maxBx = Math.max(b0.x, b1.x) + 0.5;
  if (maxAx < minBx || maxBx < minAx) return null;

  const minAy = Math.min(a0.y, a1.y) - 0.5;
  const maxAy = Math.max(a0.y, a1.y) + 0.5;
  const minBy = Math.min(b0.y, b1.y) - 0.5;
  const maxBy = Math.max(b0.y, b1.y) + 0.5;
  if (maxAy < minBy || maxBy < minAy) return null;

  const dax = a1.x - a0.x;
  const day = a1.y - a0.y;
  const dbx = b1.x - b0.x;
  const dby = b1.y - b0.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;

  const s = ((b0.x - a0.x) * dby - (b0.y - a0.y) * dbx) / denom;
  const t = ((b0.x - a0.x) * day - (b0.y - a0.y) * dax) / denom;
  if (s >= -0.001 && s <= 1.001 && t >= -0.001 && t <= 1.001) {
    return {
      x: Number((a0.x + s * dax).toFixed(4)),
      y: Number((a0.y + s * day).toFixed(4)),
    };
  }
  return null;
}

export function projectPointToSegment(pt: Point2D, a: Point2D, b: Point2D): Point2D | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return null;
  const t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
  if (t < 0 || t > 1) return null;
  return {
    x: Number((a.x + t * dx).toFixed(4)),
    y: Number((a.y + t * dy).toFixed(4)),
  };
}

function addUniquePoint(list: Point2D[], pt: Point2D) {
  for (let i = list.length - 1; i >= Math.max(0, list.length - 48); i--) {
    if (Math.abs(list[i].x - pt.x) < 0.25 && Math.abs(list[i].y - pt.y) < 0.25) return;
  }
  list.push(pt);
}

export function buildSnapGeometryIndex(
  doc: VectorDocument,
  excludeIds: string[] = [],
  includeIntersections = true
): SnapGeometryIndex {
  const excluded = new Set(excludeIds);
  const endpoints: Point2D[] = [];
  const vertices: Point2D[] = [];
  const midpoints: Point2D[] = [];
  const centers: Point2D[] = [];
  const segments: WorldSegment[] = [];
  const intersections: Point2D[] = [];
  const intersectionRecords: IntersectionSegmentRecord[] = [];

  const extractPathData = (obj: VectorObject, pd: PathData, parentOffset: Point2D) => {
    const pts = pd.points;
    if (pts.length === 0) return;

    const worldPts = pts.map((p) => transformObjLocalPoint(obj, p, parentOffset));

    if (!pd.closed && worldPts.length >= 2) {
      addUniquePoint(endpoints, worldPts[0]);
      addUniquePoint(endpoints, worldPts[worldPts.length - 1]);
    }
    for (const wp of worldPts) {
      addUniquePoint(vertices, wp);
    }

    const segCount = pd.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      const w0 = worldPts[i];
      const w1 = worldPts[(i + 1) % pts.length];
      const localMid = evalCubicMidpoint(p0, p1, p0.outHandle, p1.inHandle);
      const wMid = transformObjLocalPoint(obj, localMid, parentOffset);
      addUniquePoint(midpoints, wMid);
      segments.push({ objId: obj.id, p0: w0, p1: w1, midpoint: wMid });
    }
  };

  const visitObject = (obj: VectorObject, parentOffset: Point2D) => {
    if (!obj.visible || excluded.has(obj.id)) return;

    if (obj.type === 'group' && obj.childrenIds) {
      const nextOffset = { x: parentOffset.x + obj.x, y: parentOffset.y + obj.y };
      const groupCenter = transformObjLocalPoint(
        obj,
        { x: obj.width / 2, y: obj.height / 2 },
        parentOffset
      );
      addUniquePoint(centers, groupCenter);
      for (const cid of obj.childrenIds) {
        const child = doc.objects[cid];
        if (child) visitObject(child, nextOffset);
      }
      return;
    }

    if (obj.width > 1 && obj.height > 1) {
      const objCenter = transformObjLocalPoint(
        obj,
        { x: obj.width / 2, y: obj.height / 2 },
        parentOffset
      );
      addUniquePoint(centers, objCenter);
    }

    if (obj.type === 'text' || obj.type === 'image') {
      const corners: Point2D[] = [
        { x: 0, y: 0 },
        { x: obj.width, y: 0 },
        { x: obj.width, y: obj.height },
        { x: 0, y: obj.height },
      ].map((c) => transformObjLocalPoint(obj, c, parentOffset));
      corners.forEach((c, idx) => {
        addUniquePoint(vertices, c);
        const next = corners[(idx + 1) % 4];
        const mid = { x: (c.x + next.x) / 2, y: (c.y + next.y) / 2 };
        addUniquePoint(midpoints, mid);
        segments.push({ objId: obj.id, p0: c, p1: next, midpoint: mid });
      });
      return;
    }

    if (obj.isCompoundPath && obj.compoundPaths?.length) {
      for (const sp of obj.compoundPaths) {
        extractPathData(obj, sp, parentOffset);
      }
    } else {
      const pd = obj.pathData ?? shapeToPathData(obj);
      extractPathData(obj, pd, parentOffset);
    }
  };

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const oid of layer.objectIds) {
      const obj = doc.objects[oid];
      if (obj && !obj.parentId) {
        visitObject(obj, { x: 0, y: 0 });
      }
    }
  }

  if (includeIntersections) {
    const cap = Math.min(segments.length, 260);
    for (let i = 0; i < cap; i++) {
      for (let j = i + 1; j < cap; j++) {
        // Avoid trivial adjacent corners within the same object unless self-intersecting
        const sa = segments[i];
        const sb = segments[j];
        if (
          sa.objId === sb.objId &&
          ((Math.abs(sa.p1.x - sb.p0.x) < 0.5 && Math.abs(sa.p1.y - sb.p0.y) < 0.5) ||
            (Math.abs(sa.p0.x - sb.p1.x) < 0.5 && Math.abs(sa.p0.y - sb.p1.y) < 0.5))
        ) {
          continue;
        }
        const hit = segmentIntersection(sa.p0, sa.p1, sb.p0, sb.p1);
        if (hit) {
          addUniquePoint(intersections, hit);
          intersectionRecords.push({
            pt: hit,
            a0: sa.p0,
            a1: sa.p1,
            b0: sb.p0,
            b1: sb.p1,
          });
        }
      }
    }

    // Guide intersections with each other & with object segments
    const hGuides = doc.guides.filter((g) => g.orientation === 'horizontal');
    const vGuides = doc.guides.filter((g) => g.orientation === 'vertical');
    for (const hg of hGuides) {
      for (const vg of vGuides) {
        const pt = { x: vg.position, y: hg.position };
        addUniquePoint(intersections, pt);
        intersectionRecords.push({
          pt,
          a0: { x: vg.position - 120, y: hg.position },
          a1: { x: vg.position + 120, y: hg.position },
          b0: { x: vg.position, y: hg.position - 120 },
          b1: { x: vg.position, y: hg.position + 120 },
        });
      }
    }
    for (const seg of segments.slice(0, cap)) {
      for (const hg of hGuides) {
        const hit = segmentIntersection(seg.p0, seg.p1, { x: -1e6, y: hg.position }, { x: 1e6, y: hg.position });
        if (hit) {
          addUniquePoint(intersections, hit);
          intersectionRecords.push({
            pt: hit,
            a0: seg.p0,
            a1: seg.p1,
            b0: { x: hit.x - 100, y: hg.position },
            b1: { x: hit.x + 100, y: hg.position },
          });
        }
      }
      for (const vg of vGuides) {
        const hit = segmentIntersection(seg.p0, seg.p1, { x: vg.position, y: -1e6 }, { x: vg.position, y: 1e6 });
        if (hit) {
          addUniquePoint(intersections, hit);
          intersectionRecords.push({
            pt: hit,
            a0: seg.p0,
            a1: seg.p1,
            b0: { x: vg.position, y: hit.y - 100 },
            b1: { x: vg.position, y: hit.y + 100 },
          });
        }
      }
    }
  }

  return { endpoints, vertices, midpoints, centers, segments, intersections, intersectionRecords };
}

export function snapPointToGrid(
  pt: Point2D,
  artboard: Artboard,
  gridSize: number,
  subdivisions = 1
): Point2D {
  const step = Math.max(2, gridSize / Math.max(1, subdivisions));
  const rx = Math.round((pt.x - artboard.x) / step) * step + artboard.x;
  const ry = Math.round((pt.y - artboard.y) / step) * step + artboard.y;
  return { x: Number(rx.toFixed(2)), y: Number(ry.toFixed(2)) };
}

export function computePolarSnap(
  origin: Point2D,
  cursor: Point2D,
  preset: PolarPreset,
  toleranceDeg = 4.5,
  forceLock = false
): PolarGuideRay | null {
  const dx = cursor.x - origin.x;
  const dy = cursor.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return null;

  // Screen Y increases downward, so +angles go counter-clockwise from +X
  let rawDeg = (Math.atan2(-dy, dx) * 180) / Math.PI;
  if (rawDeg < 0) rawDeg += 360;

  const angles = forceLock
    ? POLAR_PRESET_ANGLES['45']
    : POLAR_PRESET_ANGLES[preset] ?? POLAR_PRESET_ANGLES['30-45-60-75-90'];
  let bestAngle = angles[0];
  let minDiff = 360;

  for (const a of angles) {
    let diff = Math.abs(rawDeg - a);
    if (diff > 180) diff = 360 - diff;
    if (diff < minDiff) {
      minDiff = diff;
      bestAngle = a;
    }
  }

  if (!forceLock && minDiff > toleranceDeg) return null;

  const rad = (-bestAngle * Math.PI) / 180;
  return {
    origin,
    angleDeg: bestAngle,
    distance: dist,
    endPoint: {
      x: origin.x + Math.cos(rad) * dist,
      y: origin.y + Math.sin(rad) * dist,
    },
  };
}

function buildTrackingReferenceLines(params: {
  point: Point2D;
  cursor: Point2D;
  fromOrigin?: Point2D | null;
  candidate: SnapCandidate | null;
  perpSegment: WorldSegment | null;
  perpOrigin: Point2D | null;
  intersectionRec: IntersectionSegmentRecord | null;
  polarRay: PolarGuideRay | null;
  index: SnapGeometryIndex;
  artboard: Artboard;
  view: ViewSettings;
}): SnapReferenceLine[] {
  const {
    point,
    fromOrigin,
    candidate,
    perpSegment,
    perpOrigin,
    intersectionRec,
    polarRay,
    index,
    artboard,
    view,
  } = params;

  const refs: SnapReferenceLine[] = [];
  const zoom = Math.max(0.08, view.zoom);
  const ext = 18 / zoom;

  // 1. Perpendicular normal & target-edge extension reference lines
  if (candidate?.kind === 'perpendicular' && perpSegment) {
    refs.push({
      id: 'ref-perp-edge',
      x1: perpSegment.p0.x,
      y1: perpSegment.p0.y,
      x2: perpSegment.p1.x,
      y2: perpSegment.p1.y,
      kind: 'extension',
      label: 'Target Edge',
    });
    if (perpOrigin && Math.hypot(point.x - perpOrigin.x, point.y - perpOrigin.y) > 2) {
      refs.push({
        id: 'ref-perp-normal',
        x1: perpOrigin.x,
        y1: perpOrigin.y,
        x2: point.x,
        y2: point.y,
        kind: 'perpendicular',
        label: '⊥ 90°',
        origin: perpOrigin,
      });
    }
  }

  // 2. Intersection crossing reference segments
  if (candidate?.kind === 'intersection' && intersectionRec) {
    refs.push(
      {
        id: 'ref-int-a',
        x1: intersectionRec.a0.x,
        y1: intersectionRec.a0.y,
        x2: intersectionRec.a1.x,
        y2: intersectionRec.a1.y,
        kind: 'intersection',
      },
      {
        id: 'ref-int-b',
        x1: intersectionRec.b0.x,
        y1: intersectionRec.b0.y,
        x2: intersectionRec.b1.x,
        y2: intersectionRec.b1.y,
        kind: 'intersection',
      }
    );
  }

  // 3. Object-Tracking Horizontal & Vertical Reference Lines (aligning with vertices, endpoints, midpoints, centers, artboard center)
  if (view.snapToPoint || view.snapToObject || view.showSmartGuides) {
    const trackingPool: Point2D[] = [
      ...index.endpoints,
      ...index.vertices,
      ...index.midpoints,
      ...index.centers,
      { x: artboard.x + artboard.width / 2, y: artboard.y + artboard.height / 2 },
    ];
    if (fromOrigin) trackingPool.push(fromOrigin);

    const alignTol = 0.85;
    let bestRefX: Point2D | null = null;
    let bestDistX = Infinity;
    let bestRefY: Point2D | null = null;
    let bestDistY = Infinity;

    for (const anchor of trackingPool) {
      const dist = Math.hypot(anchor.x - point.x, anchor.y - point.y);
      if (dist < 4) continue;
      if (Math.abs(anchor.x - point.x) <= alignTol && dist < bestDistX) {
        bestDistX = dist;
        bestRefX = anchor;
      }
      if (Math.abs(anchor.y - point.y) <= alignTol && dist < bestDistY) {
        bestDistY = dist;
        bestRefY = anchor;
      }
    }

    if (bestRefX) {
      const dirY = point.y >= bestRefX.y ? 1 : -1;
      refs.push({
        id: 'ref-align-x',
        x1: bestRefX.x,
        y1: bestRefX.y,
        x2: point.x,
        y2: point.y + dirY * ext,
        kind: 'align-x',
        label: '90° Align',
        origin: bestRefX,
      });
    }
    if (bestRefY) {
      const dirX = point.x >= bestRefY.x ? 1 : -1;
      refs.push({
        id: 'ref-align-y',
        x1: bestRefY.x,
        y1: bestRefY.y,
        x2: point.x + dirX * ext,
        y2: point.y,
        kind: 'align-y',
        label: '0° Align',
        origin: bestRefY,
      });
    }
  }

  // 4. Polar extension reference ray
  if (polarRay) {
    refs.push({
      id: 'ref-polar',
      x1: polarRay.origin.x,
      y1: polarRay.origin.y,
      x2: point.x,
      y2: point.y,
      kind: 'polar',
      label: `${polarRay.angleDeg}°`,
      origin: polarRay.origin,
    });
  }

  return refs;
}

export function resolvePrecisionSnap(params: {
  cursor: Point2D;
  fromOrigin?: Point2D | null;
  doc: VectorDocument;
  artboard: Artboard;
  view: ViewSettings;
  index: SnapGeometryIndex;
  perspectiveGeo?: PerspectiveGridGeometry | null;
  forceOrthoShift?: boolean;
}): PrecisionSnapResult {
  const { cursor, fromOrigin, doc, artboard, view, index, perspectiveGeo, forceOrthoShift } = params;
  const zoom = Math.max(0.08, view.zoom);
  const radius = 12 / zoom;

  const osnapMaster = view.snapToPoint || view.snapToObject;
  const useEndpoints = osnapMaster && (view.snapEndpoints ?? true);
  const useMidpoints = osnapMaster && (view.snapMidpoints ?? true);
  const useCenters = osnapMaster && (view.snapCenters ?? true);
  const useIntersections = osnapMaster && (view.snapIntersections ?? true);
  const usePerpendicular = osnapMaster && (view.snapPerpendicular ?? true);
  const useVertices = osnapMaster && (view.snapVertices ?? true);
  const useNearest = osnapMaster && Boolean(view.snapNearest);
  const useGuides = view.showGuides && (view.snapToGuides ?? true);
  const usePolar = Boolean(fromOrigin && (view.polarEnabled || forceOrthoShift));

  let bestPointCandidate: {
    candidate: SnapCandidate;
    dist: number;
    priority: number;
    perpSeg?: WorldSegment;
    perpOrigin?: Point2D;
  } | null = null;

  const consider = (
    kind: SnapPointType,
    pt: Point2D,
    label: string,
    priority: number,
    customRadius = radius,
    perpMeta?: { seg: WorldSegment; origin: Point2D }
  ) => {
    const dist = Math.hypot(pt.x - cursor.x, pt.y - cursor.y);
    if (dist <= customRadius) {
      if (
        !bestPointCandidate ||
        dist < bestPointCandidate.dist - 1.5 / zoom ||
        (Math.abs(dist - bestPointCandidate.dist) <= 1.5 / zoom && priority < bestPointCandidate.priority)
      ) {
        bestPointCandidate = {
          candidate: { kind, x: pt.x, y: pt.y, label },
          dist,
          priority,
          perpSeg: perpMeta?.seg,
          perpOrigin: perpMeta?.origin,
        };
      }
    }
  };

  if (useIntersections) {
    for (const pt of index.intersections) consider('intersection', pt, 'Intersection', 1);
  }
  if (useEndpoints) {
    for (const pt of index.endpoints) consider('endpoint', pt, 'End Point', 2);
  }
  if (useVertices) {
    for (const pt of index.vertices) consider('vertex', pt, 'Vertex', 3);
  }
  if (useMidpoints) {
    for (const pt of index.midpoints) consider('midpoint', pt, 'Mid Point', 4);
  }
  if (useCenters) {
    for (const pt of index.centers) consider('center', pt, 'Center', 4.5);
    const abCenter = { x: artboard.x + artboard.width / 2, y: artboard.y + artboard.height / 2 };
    consider('center', abCenter, 'Artboard Center', 4.8);
  }

  // True Perpendicular foot from origin onto target segment (priority 5)
  if (usePerpendicular && fromOrigin) {
    for (const seg of index.segments) {
      const foot = projectPointToSegment(fromOrigin, seg.p0, seg.p1);
      if (foot) {
        consider('perpendicular', foot, 'Perpendicular', 5, radius * 1.15, {
          seg,
          origin: fromOrigin,
        });
      }
    }
  }

  // Hover-mode Perpendicular / Normal projection onto target segment when no discrete point is closer (priority 6)
  if (usePerpendicular && !fromOrigin && !bestPointCandidate) {
    for (const seg of index.segments) {
      const foot = projectPointToSegment(cursor, seg.p0, seg.p1);
      if (foot) {
        consider('perpendicular', foot, 'Perpendicular', 6, radius * 0.72, {
          seg,
          origin: cursor,
        });
      }
    }
  }

  // Nearest On-Edge snap (optional, lowest OSNAP priority 7)
  if (useNearest && !bestPointCandidate) {
    for (const seg of index.segments) {
      const foot = projectPointToSegment(cursor, seg.p0, seg.p1);
      if (foot) {
        consider('nearest', foot, 'On Edge', 7, radius, {
          seg,
          origin: cursor,
        });
      }
    }
  }

  // Guide line snapping
  let guideSnapX: number | null = null;
  let guideSnapY: number | null = null;
  if (useGuides && doc.guides.length > 0) {
    let bestGx = radius;
    let bestGy = radius;
    for (const g of doc.guides) {
      if (g.orientation === 'vertical') {
        const d = Math.abs(cursor.x - g.position);
        if (d < bestGx) {
          bestGx = d;
          guideSnapX = g.position;
        }
      } else {
        const d = Math.abs(cursor.y - g.position);
        if (d < bestGy) {
          bestGy = d;
          guideSnapY = g.position;
        }
      }
    }
  }

  // Polar tracking ray
  const polarRay =
    usePolar && fromOrigin
      ? computePolarSnap(
          fromOrigin,
          cursor,
          view.polarPreset ?? '30-45-60-75-90',
          4.5,
          Boolean(forceOrthoShift)
        )
      : null;

  const findIntersectionRecord = (pt: Point2D): IntersectionSegmentRecord | null => {
    for (const rec of index.intersectionRecords) {
      if (Math.abs(rec.pt.x - pt.x) < 0.5 && Math.abs(rec.pt.y - pt.y) < 0.5) return rec;
    }
    return null;
  };

  // 1. OSNAP Point (Intersection / Endpoint / Vertex / Midpoint / Center / Perpendicular / Nearest)
  if (bestPointCandidate) {
    const win = bestPointCandidate as {
      candidate: SnapCandidate;
      perpSeg?: WorldSegment;
      perpOrigin?: Point2D;
    };
    const finalPt = { x: win.candidate.x, y: win.candidate.y };
    const intRec = win.candidate.kind === 'intersection' ? findIntersectionRecord(finalPt) : null;
    const referenceLines = buildTrackingReferenceLines({
      point: finalPt,
      cursor,
      fromOrigin,
      candidate: win.candidate,
      perpSegment: win.perpSeg ?? null,
      perpOrigin: win.perpOrigin ?? null,
      intersectionRec: intRec,
      polarRay,
      index,
      artboard,
      view,
    });
    return {
      point: finalPt,
      snapped: true,
      candidate: win.candidate,
      polarRay,
      referenceLines,
    };
  }

  // 2. Perspective Plane Lock (when 1pt/2pt/3pt perspective grid is active and not holding Shift)
  if (
    !forceOrthoShift &&
    perspectiveGeo &&
    view.perspective &&
    view.perspective.mode !== 'off' &&
    view.perspective.snapToPlane
  ) {
    const perspSnap = snapPointToPerspectivePlane(
      cursor,
      fromOrigin,
      artboard,
      view.perspective,
      perspectiveGeo,
      radius * 1.25
    );
    if (perspSnap) {
      const cand: SnapCandidate = {
        kind: 'perspective',
        x: perspSnap.point.x,
        y: perspSnap.point.y,
        label: perspSnap.label,
      };
      return {
        point: perspSnap.point,
        snapped: true,
        candidate: cand,
        polarRay: null,
        referenceLines: buildTrackingReferenceLines({
          point: perspSnap.point,
          cursor,
          fromOrigin,
          candidate: cand,
          perpSegment: null,
          perpOrigin: null,
          intersectionRec: null,
          polarRay: null,
          index,
          artboard,
          view,
        }),
      };
    }
  }

  // 3. Polar Ray (plus Guide intersection if aligned)
  if (polarRay) {
    let px = polarRay.endPoint.x;
    let py = polarRay.endPoint.y;
    if (guideSnapX !== null && Math.abs(Math.cos((-polarRay.angleDeg * Math.PI) / 180)) > 0.05) {
      const rad = (-polarRay.angleDeg * Math.PI) / 180;
      const t = (guideSnapX - polarRay.origin.x) / Math.cos(rad);
      if (t > 0) {
        px = guideSnapX;
        py = polarRay.origin.y + Math.sin(rad) * t;
      }
    } else if (guideSnapY !== null && Math.abs(Math.sin((-polarRay.angleDeg * Math.PI) / 180)) > 0.05) {
      const rad = (-polarRay.angleDeg * Math.PI) / 180;
      const t = (guideSnapY - polarRay.origin.y) / Math.sin(rad);
      if (t > 0) {
        px = polarRay.origin.x + Math.cos(rad) * t;
        py = guideSnapY;
      }
    }
    const finalPt = { x: px, y: py };
    const nextRay = { ...polarRay, endPoint: finalPt };
    const cand: SnapCandidate = {
      kind: 'polar',
      x: px,
      y: py,
      label: `Polar ${polarRay.angleDeg}°`,
    };
    return {
      point: finalPt,
      snapped: true,
      candidate: cand,
      polarRay: nextRay,
      referenceLines: buildTrackingReferenceLines({
        point: finalPt,
        cursor,
        fromOrigin,
        candidate: cand,
        perpSegment: null,
        perpOrigin: null,
        intersectionRec: null,
        polarRay: nextRay,
        index,
        artboard,
        view,
      }),
    };
  }

  // 4. Guide Lines
  if (guideSnapX !== null || guideSnapY !== null) {
    const gx = guideSnapX ?? (view.snapToGrid ? snapPointToGrid(cursor, artboard, doc.gridSize).x : cursor.x);
    const gy = guideSnapY ?? (view.snapToGrid ? snapPointToGrid(cursor, artboard, doc.gridSize).y : cursor.y);
    const finalPt = { x: gx, y: gy };
    const cand: SnapCandidate = {
      kind: 'guide',
      x: gx,
      y: gy,
      label: guideSnapX !== null && guideSnapY !== null ? 'Guide Intersection' : 'Guide',
    };
    return {
      point: finalPt,
      snapped: true,
      candidate: cand,
      polarRay: null,
      referenceLines: buildTrackingReferenceLines({
        point: finalPt,
        cursor,
        fromOrigin,
        candidate: cand,
        perpSegment: null,
        perpOrigin: null,
        intersectionRec: null,
        polarRay: null,
        index,
        artboard,
        view,
      }),
    };
  }

  // 5. Object-Tracking Reference Alignment (OTRACK horizontal/vertical projection from existing vertices/midpoints/centers)
  if (osnapMaster || view.showSmartGuides) {
    const trackTol = 7 / zoom;
    const trackingPool: Point2D[] = [
      ...index.endpoints,
      ...index.vertices,
      ...index.midpoints,
      ...index.centers,
      { x: artboard.x + artboard.width / 2, y: artboard.y + artboard.height / 2 },
    ];
    if (fromOrigin) trackingPool.push(fromOrigin);

    let trackX: number | null = null;
    let bestDx = trackTol;
    let trackY: number | null = null;
    let bestDy = trackTol;
    for (const anchor of trackingPool) {
      const dx = Math.abs(cursor.x - anchor.x);
      if (dx < bestDx) {
        bestDx = dx;
        trackX = anchor.x;
      }
      const dy = Math.abs(cursor.y - anchor.y);
      if (dy < bestDy) {
        bestDy = dy;
        trackY = anchor.y;
      }
    }

    if (trackX !== null || trackY !== null) {
      const px = trackX ?? (view.snapToGrid ? snapPointToGrid(cursor, artboard, doc.gridSize).x : cursor.x);
      const py = trackY ?? (view.snapToGrid ? snapPointToGrid(cursor, artboard, doc.gridSize).y : cursor.y);
      const finalPt = { x: Number(px.toFixed(2)), y: Number(py.toFixed(2)) };
      const cand: SnapCandidate = {
        kind: trackX !== null && trackY !== null ? 'intersection' : 'guide',
        x: finalPt.x,
        y: finalPt.y,
        label: trackX !== null && trackY !== null ? 'Track Intersection' : 'Reference Line',
      };
      const referenceLines = buildTrackingReferenceLines({
        point: finalPt,
        cursor,
        fromOrigin,
        candidate: cand,
        perpSegment: null,
        perpOrigin: null,
        intersectionRec: null,
        polarRay: null,
        index,
        artboard,
        view,
      });
      if (referenceLines.length > 0) {
        return {
          point: finalPt,
          snapped: true,
          candidate: cand,
          polarRay: null,
          referenceLines,
        };
      }
    }
  }

  // 6. Magnetic Grid Intersection
  if (view.snapToGrid) {
    const gp = snapPointToGrid(cursor, artboard, doc.gridSize);
    const cand: SnapCandidate = {
      kind: 'grid',
      x: gp.x,
      y: gp.y,
      label: 'Grid Intersection',
    };
    return {
      point: gp,
      snapped: true,
      candidate: cand,
      polarRay: null,
      referenceLines: buildTrackingReferenceLines({
        point: gp,
        cursor,
        fromOrigin,
        candidate: cand,
        perpSegment: null,
        perpOrigin: null,
        intersectionRec: null,
        polarRay: null,
        index,
        artboard,
        view,
      }),
    };
  }

  return {
    point: cursor,
    snapped: false,
    candidate: null,
    polarRay: null,
    referenceLines: [],
  };
}
