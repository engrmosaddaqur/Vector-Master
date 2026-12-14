import {
  buildCompoundOrSingleResult,
  clipTwoPolygons,
  ensureCCW,
  objectToWorldPolygon,
  pointInPolygon,
} from './booleanOps';
import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { nextId, normalizePathToOrigin, samplePathToPolyline, shapeToPathData } from './pathEngine';
import { AnchorPoint, PathData, Point2D, VectorDocument, VectorObject } from './types';

function distPointToSegment(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distToPolyline(p: Point2D, stroke: Point2D[]): number {
  if (stroke.length === 0) return Infinity;
  if (stroke.length === 1) return Math.hypot(p.x - stroke[0].x, p.y - stroke[0].y);
  let best = Infinity;
  for (let i = 0; i < stroke.length - 1; i++) {
    best = Math.min(best, distPointToSegment(p, stroke[i], stroke[i + 1]));
  }
  return best;
}

export function buildCirclePolygon(center: Point2D, radius: number, segments = 16): Point2D[] {
  const r = Math.max(2, radius);
  const pts: Point2D[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push({
      x: center.x + Math.cos(a) * r,
      y: center.y + Math.sin(a) * r,
    });
  }
  return ensureCCW(pts);
}

/**
 * Builds a clean CCW stadium/capsule polygon for a single brush segment a -> b.
 */
export function buildCapsuleSegmentPolygon(a: Point2D, b: Point2D, radius: number, arcSteps = 8): Point2D[] {
  const r = Math.max(2, radius);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.75) {
    return buildCirclePolygon(a, r, arcSteps * 2);
  }
  const baseAngle = Math.atan2(dy, dx);
  const pts: Point2D[] = [];
  // Semicircle around end b
  for (let i = 0; i <= arcSteps; i++) {
    const ang = baseAngle - Math.PI / 2 + (i / arcSteps) * Math.PI;
    pts.push({ x: b.x + Math.cos(ang) * r, y: b.y + Math.sin(ang) * r });
  }
  // Semicircle around start a
  for (let i = 0; i <= arcSteps; i++) {
    const ang = baseAngle + Math.PI / 2 + (i / arcSteps) * Math.PI;
    pts.push({ x: a.x + Math.cos(ang) * r, y: a.y + Math.sin(ang) * r });
  }
  return ensureCCW(pts);
}

/**
 * Decomposes an arbitrary eraser stroke polyline into clean convex segment capsules
 * so self-crossing loops never break polygon clipping.
 */
export function buildEraserCapsules(strokePoints: Point2D[], radius: number): Point2D[][] {
  if (strokePoints.length === 0) return [];
  const r = Math.max(2, radius);
  const resampled: Point2D[] = [strokePoints[0]];
  const stepMin = Math.max(2, r * 0.4);
  for (let i = 1; i < strokePoints.length; i++) {
    const prev = resampled[resampled.length - 1];
    if (Math.hypot(strokePoints[i].x - prev.x, strokePoints[i].y - prev.y) >= stepMin) {
      resampled.push(strokePoints[i]);
    }
  }
  if (resampled.length === 1) {
    return [buildCirclePolygon(resampled[0], r, 16)];
  }
  const capsules: Point2D[][] = [];
  for (let i = 0; i < resampled.length - 1; i++) {
    capsules.push(buildCapsuleSegmentPolygon(resampled[i], resampled[i + 1], r, 8));
  }
  return capsules;
}

function getPolygonBounds(poly: Point2D[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function boundsOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number }
): boolean {
  return !(a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY);
}

function isObjectClosedShape(obj: VectorObject): boolean {
  if (obj.type === 'rect' || obj.type === 'ellipse' || obj.type === 'polygon' || obj.type === 'star') {
    return true;
  }
  if (obj.type === 'path') {
    return Boolean(obj.pathData?.closed ?? true);
  }
  return false;
}

function eraseOpenPathObject(
  obj: VectorObject,
  strokeWorldPts: Point2D[],
  radius: number,
  worldOffsetX = 0,
  worldOffsetY = 0
): { touched: boolean; replacements: VectorObject[] } {
  const pd = obj.pathData ?? shapeToPathData(obj);
  const dense = samplePathToPolyline(pd, 12);
  if (dense.length < 2) return { touched: false, replacements: [obj] };

  const cx = obj.width / 2;
  const cy = obj.height / 2;
  const rad = ((obj.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = obj.scaleX ?? 1;
  const sy = obj.scaleY ?? 1;

  const worldPts = dense.map((pt) => {
    const dx = (pt.x - cx) * sx;
    const dy = (pt.y - cy) * sy;
    return {
      x: worldOffsetX + obj.x + cx + dx * cos - dy * sin,
      y: worldOffsetY + obj.y + cy + dx * sin + dy * cos,
    };
  });

  // Subdivide long spans so mid-segment erasures split accurately
  const refined: Point2D[] = [worldPts[0]];
  const maxSeg = Math.max(3, radius * 0.45);
  for (let i = 0; i < worldPts.length - 1; i++) {
    const a = worldPts[i];
    const b = worldPts[i + 1];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(d / maxSeg));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      refined.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }

  let anyErased = false;
  const runs: Point2D[][] = [];
  let current: Point2D[] = [];
  for (const pt of refined) {
    if (distToPolyline(pt, strokeWorldPts) <= radius) {
      anyErased = true;
      if (current.length >= 2) runs.push(current);
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) runs.push(current);

  if (!anyErased) return { touched: false, replacements: [obj] };
  if (runs.length === 0) return { touched: true, replacements: [] };

  const replacements = runs.map((run, idx) => {
    // Subsample smoothly to keep anchor count lean
    const kept: Point2D[] = [run[0]];
    for (let i = 1; i < run.length - 1; i++) {
      const prev = kept[kept.length - 1];
      if (Math.hypot(run[i].x - prev.x, run[i].y - prev.y) >= 4) {
        kept.push(run[i]);
      }
    }
    kept.push(run[run.length - 1]);

    const anchors: AnchorPoint[] = kept.map((p) => ({
      id: nextId(),
      x: p.x - worldOffsetX,
      y: p.y - worldOffsetY,
      pointType: 'corner',
    }));
    const norm = normalizePathToOrigin({ closed: false, points: anchors });
    return createVectorObject('path', obj.layerId, {
      id: idx === 0 ? obj.id : nextId('obj'),
      name: runs.length > 1 ? `${obj.name} (${idx + 1})` : obj.name,
      parentId: obj.parentId,
      x: norm.offsetX,
      y: norm.offsetY,
      width: Math.max(2, norm.width),
      height: Math.max(2, norm.height),
      pathData: norm.normalized,
      opacity: obj.opacity,
      blendMode: obj.blendMode,
      fill: createDefaultFill({ type: 'none' }),
      stroke: structuredClone(obj.stroke),
      effects: structuredClone(obj.effects),
    });
  });

  return { touched: true, replacements };
}

export interface ObjectEraseOutcome {
  touched: boolean;
  replacements: VectorObject[];
}

/**
 * Geometric Vector Brush Eraser Engine:
 * Carves or splits a VectorObject along an eraser brush stroke using polygon boolean subtraction
 * (for closed filled shapes) or polyline span splitting (for open stroked paths).
 */
export function eraseBrushStrokeFromObject(
  obj: VectorObject,
  strokeWorldPts: Point2D[],
  eraserRadius = 14,
  worldOffsetX = 0,
  worldOffsetY = 0
): ObjectEraseOutcome {
  if (obj.locked || !obj.visible || strokeWorldPts.length === 0) {
    return { touched: false, replacements: [obj] };
  }
  const r = Math.max(3, eraserRadius);

  // Quick AABB rejection against entire stroke envelope
  const strokeBox = getPolygonBounds(strokeWorldPts);
  strokeBox.minX -= r + 4;
  strokeBox.minY -= r + 4;
  strokeBox.maxX += r + 4;
  strokeBox.maxY += r + 4;

  const pad = Math.max(8, obj.stroke.width / 2 + 4);
  const objBox = {
    minX: worldOffsetX + obj.x - pad,
    minY: worldOffsetY + obj.y - pad,
    maxX: worldOffsetX + obj.x + obj.width + pad,
    maxY: worldOffsetY + obj.y + obj.height + pad,
  };
  if (!boundsOverlap(strokeBox, objBox)) {
    return { touched: false, replacements: [obj] };
  }

  // Open path: split segments overlapping the brush stroke
  if (obj.type === 'path' && !isObjectClosedShape(obj)) {
    return eraseOpenPathObject(obj, strokeWorldPts, r, worldOffsetX, worldOffsetY);
  }

  // Text / Raster images cannot be clipped via polygon path booleans directly; erase if stroke crosses core
  if (obj.type === 'text' || obj.type === 'image' || obj.type === 'group') {
    const hitCenter = distToPolyline(
      { x: worldOffsetX + obj.x + obj.width / 2, y: worldOffsetY + obj.y + obj.height / 2 },
      strokeWorldPts
    ) <= r + Math.min(obj.width, obj.height) * 0.45;
    if (!hitCenter) return { touched: false, replacements: [obj] };
    return { touched: true, replacements: [] };
  }

  // Closed geometric shapes & closed paths -> Greiner-Hormann capsule subtraction
  const shiftedObj: VectorObject =
    worldOffsetX !== 0 || worldOffsetY !== 0
      ? { ...obj, x: obj.x + worldOffsetX, y: obj.y + worldOffsetY }
      : obj;

  const basePoly = objectToWorldPolygon(shiftedObj);
  if (basePoly.length < 3) return { touched: false, replacements: [obj] };

  const capsules = buildEraserCapsules(strokeWorldPts, r);
  const polyBounds = getPolygonBounds(basePoly);

  let outers: Point2D[][] = [basePoly];
  let holes: Point2D[][] = [];
  let anyClipped = false;

  for (const cap of capsules) {
    const capBounds = getPolygonBounds(cap);
    if (!boundsOverlap(polyBounds, capBounds)) continue;

    const nextOuters: Point2D[][] = [];
    const nextHoles: Point2D[][] = [];

    for (const outer of outers) {
      const oBox = getPolygonBounds(outer);
      if (!boundsOverlap(oBox, capBounds)) {
        nextOuters.push(outer);
        continue;
      }
      const touchesBoundary =
        cap.some((cp) => pointInPolygon(cp, outer)) ||
        outer.some((op) => pointInPolygon(op, cap)) ||
        boundsOverlap(oBox, capBounds);
      if (!touchesBoundary) {
        nextOuters.push(outer);
        continue;
      }
      const res = clipTwoPolygons(outer, cap, 'diff');
      if (
        res.outers.length !== 1 ||
        res.outers[0].length !== outer.length ||
        res.holes.length > 0
      ) {
        anyClipped = true;
      }
      nextOuters.push(...res.outers);
      nextHoles.push(...res.holes);
    }

    // Reconcile existing interior holes against the eraser capsule
    for (const h of holes) {
      const resH = clipTwoPolygons(h, cap, 'union');
      if (resH.outers.length === 1) {
        nextHoles.push(resH.outers[0]);
      } else {
        nextHoles.push(...resH.outers);
      }
    }

    outers = nextOuters;
    holes = nextHoles;
    if (outers.length === 0) break;
  }

  if (!anyClipped) {
    return { touched: false, replacements: [obj] };
  }
  if (outers.length === 0) {
    return { touched: true, replacements: [] };
  }

  const compoundResults = buildCompoundOrSingleResult(outers, holes, shiftedObj, false);
  const replacements: VectorObject[] = compoundResults.map((res, idx) =>
    createVectorObject('path', obj.layerId, {
      id: idx === 0 ? obj.id : nextId('obj'),
      name: compoundResults.length > 1 ? `${obj.name} (${idx + 1})` : obj.name,
      parentId: obj.parentId,
      x: Math.round((res.x - worldOffsetX) * 100) / 100,
      y: Math.round((res.y - worldOffsetY) * 100) / 100,
      width: Math.max(2, Math.round(res.width * 100) / 100),
      height: Math.max(2, Math.round(res.height * 100) / 100),
      pathData: res.pathData,
      compoundPaths: res.compoundPaths,
      isCompoundPath: Boolean(res.isCompoundPath),
      opacity: obj.opacity,
      blendMode: obj.blendMode,
      fill: structuredClone(obj.fill),
      stroke: structuredClone(obj.stroke),
      effects: structuredClone(obj.effects),
    })
  );

  return { touched: true, replacements };
}

/**
 * Applies a finished eraser brush stroke across visible unlocked objects in the current scope.
 * Returns count of modified/removed objects so history only records actual changes.
 */
export function applyEraserStrokeToDoc(
  draft: VectorDocument,
  strokeWorldPts: Point2D[],
  eraserRadius = 14,
  scopeParentId: string | null = null
): { changedCount: number; deletedIds: string[]; addedIds: string[] } {
  const isoGroup = scopeParentId ? draft.objects[scopeParentId] : null;
  const offX = isoGroup ? isoGroup.x : 0;
  const offY = isoGroup ? isoGroup.y : 0;

  const candidates = scopeParentId && isoGroup?.childrenIds
    ? isoGroup.childrenIds.map((id) => draft.objects[id]).filter(Boolean)
    : Object.values(draft.objects).filter((o) => !o.parentId);

  let changedCount = 0;
  const deletedIds: string[] = [];
  const addedIds: string[] = [];

  for (const obj of candidates) {
    if (!obj || obj.locked || !obj.visible) continue;
    const outcome = eraseBrushStrokeFromObject(obj, strokeWorldPts, eraserRadius, offX, offY);
    if (!outcome.touched) continue;

    changedCount++;
    const layer = draft.layers.find((l) => l.id === obj.layerId) ?? draft.layers[0];

    if (outcome.replacements.length === 0) {
      delete draft.objects[obj.id];
      deletedIds.push(obj.id);
      if (obj.childrenIds) {
        for (const cid of obj.childrenIds) {
          delete draft.objects[cid];
          deletedIds.push(cid);
        }
      }
      if (isoGroup?.childrenIds) {
        isoGroup.childrenIds = isoGroup.childrenIds.filter((cid) => cid !== obj.id);
      }
      if (layer) {
        layer.objectIds = layer.objectIds.filter((oid) => oid !== obj.id);
      }
      continue;
    }

    // Replace primary object in place, insert extra split pieces right after it
    const [first, ...rest] = outcome.replacements;
    draft.objects[first.id] = first;
    for (const extra of rest) {
      draft.objects[extra.id] = extra;
      addedIds.push(extra.id);
      if (isoGroup?.childrenIds) {
        const idx = isoGroup.childrenIds.indexOf(first.id);
        if (idx >= 0) isoGroup.childrenIds.splice(idx + 1, 0, extra.id);
        else isoGroup.childrenIds.push(extra.id);
      } else if (layer) {
        const idx = layer.objectIds.indexOf(first.id);
        if (idx >= 0) layer.objectIds.splice(idx + 1, 0, extra.id);
        else layer.objectIds.push(extra.id);
      }
    }
  }

  return { changedCount, deletedIds, addedIds };
}
