import type { Artboard, VectorDocument, VectorObject, ViewSettings } from '../engine/types';
import {
  computeDynamicSmartGuides,
  type AlignmentGuideLine,
  type EqualSpacingIndicator,
} from '../engine/smartGuides';
import type {
  PolarGuideRay,
  SnapCandidate,
  SnapReferenceLine,
} from '../engine/snapEngine';

export interface SnapWorldResult {
  snapped: boolean;
  point: { x: number; y: number };
  candidate: SnapCandidate | null;
  polarRay: PolarGuideRay | null;
  referenceLines: SnapReferenceLine[];
}

export interface ResolveObjectMoveSnapInput {
  doc: VectorDocument;
  activeArtboard: Artboard;
  view: ViewSettings;
  isolatedGroupId: string | null;
  world: { x: number; y: number };
  startWorld: { x: number; y: number };
  rawDx: number;
  rawDy: number;
  shiftHeld: boolean;
  origPositions: Record<string, { x: number; y: number }>;
  getParentWorldOffset: (obj: VectorObject | null | undefined) => { x: number; y: number };
  snapWorldPoint: (
    point: { x: number; y: number },
    anchor: { x: number; y: number } | null,
    shiftHeld: boolean
  ) => SnapWorldResult;
}

export interface ResolveObjectMoveSnapResult {
  dx: number;
  dy: number;
  moveSnap: SnapCandidate | null;
  movePolar: PolarGuideRay | null;
  moveRefLines: SnapReferenceLine[];
  sgLines: AlignmentGuideLine[];
  sgSpacing: EqualSpacingIndicator[];
  sgMatchedIds: string[];
}

/**
 * Resolves object drag deltas using Priority 1 (Polar/OSNAP),
 * Priority 2 (Dynamic Smart Guides), and Priority 3 (Guide/Grid fallback).
 */
export function resolveObjectMoveSnap(input: ResolveObjectMoveSnapInput): ResolveObjectMoveSnapResult {
  const {
    doc,
    activeArtboard,
    view,
    isolatedGroupId,
    world,
    startWorld,
    rawDx,
    rawDy,
    shiftHeld,
    origPositions,
    getParentWorldOffset,
    snapWorldPoint,
  } = input;

  const firstId = Object.keys(origPositions)[0];
  const firstOrig = firstId ? origPositions[firstId] : null;
  let dx = rawDx;
  let dy = rawDy;
  let moveSnap: SnapCandidate | null = null;
  let movePolar: PolarGuideRay | null = null;
  let moveRefLines: SnapReferenceLine[] = [];

  // Priority 1: Polar tracking / high-precision OSNAP points
  const firstObj = firstId ? doc.objects[firstId] : null;
  const firstParentOff = getParentWorldOffset(firstObj);
  if (firstOrig) {
    const movedOrigin = {
      x: firstParentOff.x + firstOrig.x + rawDx,
      y: firstParentOff.y + firstOrig.y + rawDy,
    };
    const polarRes = snapWorldPoint(world, startWorld, shiftHeld);
    if (
      polarRes.polarRay &&
      !polarRes.candidate?.kind.match(/endpoint|vertex|midpoint|center|intersection|perpendicular/)
    ) {
      dx = polarRes.point.x - startWorld.x;
      dy = polarRes.point.y - startWorld.y;
      movePolar = polarRes.polarRay;
      moveSnap = polarRes.candidate;
      moveRefLines = polarRes.referenceLines;
    } else {
      const cornerRes = snapWorldPoint(movedOrigin, null, shiftHeld);
      if (
        cornerRes.snapped &&
        cornerRes.candidate?.kind !== 'grid' &&
        cornerRes.candidate?.kind !== 'guide'
      ) {
        dx = cornerRes.point.x - (firstParentOff.x + firstOrig.x);
        dy = cornerRes.point.y - (firstParentOff.y + firstOrig.y);
        moveSnap = cornerRes.candidate;
        moveRefLines = cornerRes.referenceLines;
      }
    }
  }

  // Priority 2: Dynamic Smart Guides
  let sgLines: AlignmentGuideLine[] = [];
  let sgSpacing: EqualSpacingIndicator[] = [];
  let sgMatchedIds: string[] = [];
  let sgSnappedX = false;
  let sgSnappedY = false;

  if (view.showSmartGuides) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const movedIds = Object.keys(origPositions);
    for (const id of movedIds) {
      const orig = origPositions[id];
      const obj = doc.objects[id];
      if (!orig || !obj) continue;
      const pOff = getParentWorldOffset(obj);
      const ox = pOff.x + orig.x + dx;
      const oy = pOff.y + orig.y + dy;
      minX = Math.min(minX, ox);
      minY = Math.min(minY, oy);
      maxX = Math.max(maxX, ox + obj.width);
      maxY = Math.max(maxY, oy + obj.height);
    }
    if (Number.isFinite(minX)) {
      const movingBox = {
        x: minX,
        y: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
      };
      const includeGuides = view.showGuides && (view.snapToGuides ?? true);
      const sg = computeDynamicSmartGuides(
        movingBox,
        doc,
        activeArtboard,
        movedIds,
        7 / Math.max(0.1, view.zoom),
        isolatedGroupId,
        includeGuides
      );
      const polarMod = movePolar ? Math.round(((movePolar.angleDeg % 180) + 180) % 180) : -1;
      const allowSnapX = !shiftHeld || polarMod === 0;
      const allowSnapY = !shiftHeld || polarMod === 90;

      if (allowSnapX && Math.abs(sg.snappedX - movingBox.x) > 0.001) {
        dx += sg.snappedX - movingBox.x;
        sgSnappedX = true;
        if (movePolar && polarMod === 90) movePolar = null;
      }
      if (allowSnapY && Math.abs(sg.snappedY - movingBox.y) > 0.001) {
        dy += sg.snappedY - movingBox.y;
        sgSnappedY = true;
        if (movePolar && polarMod === 0) movePolar = null;
      }

      if (shiftHeld) {
        const finalLeft = minX + (sgSnappedX ? sg.snappedX - movingBox.x : 0);
        const finalCx = finalLeft + movingBox.width / 2;
        const finalRight = finalLeft + movingBox.width;
        const finalTop = minY + (sgSnappedY ? sg.snappedY - movingBox.y : 0);
        const finalCy = finalTop + movingBox.height / 2;
        const finalBottom = finalTop + movingBox.height;
        sgLines = sg.guides.filter((g) =>
          g.axis === 'x'
            ? Math.min(
                Math.abs(g.position - finalLeft),
                Math.abs(g.position - finalCx),
                Math.abs(g.position - finalRight)
              ) <= 0.75
            : Math.min(
                Math.abs(g.position - finalTop),
                Math.abs(g.position - finalCy),
                Math.abs(g.position - finalBottom)
              ) <= 0.75
        );
        const allowedIds = new Set<string>();
        for (const g of sgLines) g.matchedIds?.forEach((mid) => allowedIds.add(mid));
        sgMatchedIds = Array.from(allowedIds);
      } else {
        sgLines = sg.guides;
        sgSpacing = sg.spacing;
        sgMatchedIds = sg.matchedObjectIds ?? [];
      }
    }
  }

  // Priority 3: Fallback to interactive Guide / Magnetic Grid snap
  if (firstOrig && !moveSnap && !movePolar && (!sgSnappedX || !sgSnappedY)) {
    const movedOrigin = {
      x: firstParentOff.x + firstOrig.x + dx,
      y: firstParentOff.y + firstOrig.y + dy,
    };
    const fallbackRes = snapWorldPoint(movedOrigin, null, shiftHeld);
    if (fallbackRes.snapped) {
      if (!sgSnappedX) dx = fallbackRes.point.x - (firstParentOff.x + firstOrig.x);
      if (!sgSnappedY) dy = fallbackRes.point.y - (firstParentOff.y + firstOrig.y);
      moveSnap = fallbackRes.candidate;
      moveRefLines = fallbackRes.referenceLines;
    }
  }

  return { dx, dy, moveSnap, movePolar, moveRefLines, sgLines, sgSpacing, sgMatchedIds };
}
