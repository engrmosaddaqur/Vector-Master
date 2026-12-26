import { FreeDistortState, PathData, Point2D, VectorObject } from './types';
import { FreeDistortQuad, freeDistortQuadToPath } from './illustratorToolsEngine';
import { normalizePathToOrigin, shapeToPathData } from './pathEngine';
import { RectCornerKey } from './dynamicWidgetsEngine';

export interface CornerRadii {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

/**
 * Clamps per-corner radii to half of the shortest rectangle dimension.
 */
export function clampCornerRadii(
  radii: CornerRadii,
  width: number,
  height: number
): CornerRadii {
  const maxR = Math.max(0, Math.min(Math.abs(width), Math.abs(height)) / 2);
  const c = (v: number) => Math.round(Math.max(0, Math.min(maxR, Number.isFinite(v) ? v : 0)));
  return { tl: c(radii.tl), tr: c(radii.tr), br: c(radii.br), bl: c(radii.bl) };
}

/**
 * Returns normalized per-corner radii for any rectangle object.
 */
export function getEffectiveCornerRadii(
  obj: Pick<VectorObject, 'width' | 'height' | 'rx' | 'ry' | 'cornerRadii'>
): CornerRadii {
  if (obj.cornerRadii) {
    return clampCornerRadii(obj.cornerRadii, obj.width, obj.height);
  }
  const r = Math.max(obj.rx || 0, obj.ry || 0);
  return clampCornerRadii({ tl: r, tr: r, br: r, bl: r }, obj.width, obj.height);
}

/**
 * Updates a single corner radius independently while preserving the other three.
 */
export function setSingleCornerRadius(
  obj: Pick<VectorObject, 'width' | 'height' | 'rx' | 'ry' | 'cornerRadii'>,
  corner: RectCornerKey,
  nextRadius: number
): CornerRadii {
  const current = getEffectiveCornerRadii(obj);
  return clampCornerRadii({ ...current, [corner]: nextRadius }, obj.width, obj.height);
}

/**
 * Returns true if a rectangle has non-uniform per-corner radii.
 */
export function hasPerCornerRadii(
  radii?: CornerRadii
): boolean {
  if (!radii) return false;
  return radii.tl !== radii.tr || radii.tr !== radii.br || radii.br !== radii.bl;
}

/**
 * Builds a clean SVG path `d` string for a rectangle with independent corner radii.
 */
export function buildRoundedRectPathD(
  x: number,
  y: number,
  width: number,
  height: number,
  radii: CornerRadii
): string {
  const { tl, tr, br, bl } = clampCornerRadii(radii, width, height);
  const right = x + width;
  const bottom = y + height;
  const parts = [
    `M ${x + tl} ${y}`,
    `L ${right - tr} ${y}`,
    tr > 0 ? `A ${tr} ${tr} 0 0 1 ${right} ${y + tr}` : '',
    `L ${right} ${bottom - br}`,
    br > 0 ? `A ${br} ${br} 0 0 1 ${right - br} ${bottom}` : '',
    `L ${x + bl} ${bottom}`,
    bl > 0 ? `A ${bl} ${bl} 0 0 1 ${x} ${bottom - bl}` : '',
    `L ${x} ${y + tl}`,
    tl > 0 ? `A ${tl} ${tl} 0 0 1 ${x + tl} ${y}` : '',
    'Z',
  ];
  return parts.filter(Boolean).join(' ');
}

/**
 * Converts an object's local pathData (or primitive shape) to world-space PathData.
 */
export function objectToWorldPath(obj: VectorObject): PathData {
  const pd = obj.pathData ?? shapeToPathData(obj);
  const rad = ((obj.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  const toW = (lx: number, ly: number): Point2D => {
    const rx = obj.x + lx - cx;
    const ry = obj.y + ly - cy;
    return { x: cx + rx * cos - ry * sin, y: cy + rx * sin + ry * cos };
  };
  return {
    closed: pd.closed,
    points: pd.points.map((p) => {
      const wp = toW(p.x, p.y);
      const inW = p.inHandle ? toW(p.x + p.inHandle.dx, p.y + p.inHandle.dy) : null;
      const outW = p.outHandle ? toW(p.x + p.outHandle.dx, p.y + p.outHandle.dy) : null;
      return {
        ...p,
        x: wp.x,
        y: wp.y,
        inHandle: inW ? { dx: inW.x - wp.x, dy: inW.y - wp.y } : undefined,
        outHandle: outW ? { dx: outW.x - wp.x, dy: outW.y - wp.y } : undefined,
      };
    }),
  };
}

/**
 * Captures or reuses an object's original world geometry for non-destructive Free Distort.
 */
export function ensureFreeDistortOrigin(
  obj: VectorObject,
  fallbackBounds: { x: number; y: number; width: number; height: number }
): FreeDistortState {
  if (obj.freeDistort) return obj.freeDistort;
  const worldPath = objectToWorldPath(obj);
  return {
    origBounds: { ...fallbackBounds },
    quad: {
      tl: { x: fallbackBounds.x, y: fallbackBounds.y },
      tr: { x: fallbackBounds.x + fallbackBounds.width, y: fallbackBounds.y },
      br: { x: fallbackBounds.x + fallbackBounds.width, y: fallbackBounds.y + fallbackBounds.height },
      bl: { x: fallbackBounds.x, y: fallbackBounds.y + fallbackBounds.height },
    },
    origType: obj.type,
    origX: obj.x,
    origY: obj.y,
    origWidth: obj.width,
    origHeight: obj.height,
    origRotation: obj.rotation,
    origWorldPath: worldPath,
    origPathData: obj.pathData ? JSON.parse(JSON.stringify(obj.pathData)) : undefined,
    origRx: obj.rx,
    origRy: obj.ry,
    origCornerRadii: obj.cornerRadii ? { ...obj.cornerRadii } : undefined,
    origSides: obj.sides,
    origSpikes: obj.spikes,
    origInnerRadiusRatio: obj.innerRadiusRatio,
  };
}

/**
 * Applies a Free Distort quad non-destructively to a vector object by always
 * projecting from its stored original world path (zero cumulative degradation).
 */
export function applyNonDestructiveFreeDistort(
  obj: VectorObject,
  bounds: { x: number; y: number; width: number; height: number },
  nextQuad: FreeDistortQuad
): boolean {
  if (obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') return false;
  const origin = ensureFreeDistortOrigin(obj, bounds);
  const warpedWorld = freeDistortQuadToPath(origin.origWorldPath, origin.origBounds, nextQuad);
  const norm = normalizePathToOrigin(warpedWorld);
  obj.freeDistort = {
    ...origin,
    quad: {
      tl: { ...nextQuad.tl },
      tr: { ...nextQuad.tr },
      br: { ...nextQuad.br },
      bl: { ...nextQuad.bl },
    },
  };
  obj.type = 'path';
  obj.rotation = 0;
  obj.skewX = 0;
  obj.skewY = 0;
  obj.x = norm.offsetX;
  obj.y = norm.offsetY;
  obj.width = Math.max(2, norm.width);
  obj.height = Math.max(2, norm.height);
  obj.pathData = norm.normalized;
  return true;
}

/**
 * Restores an object back to its original pre-distort geometry, shape type, and properties.
 */
export function resetFreeDistortObject(obj: VectorObject): boolean {
  const state = obj.freeDistort;
  if (!state) return false;
  obj.type = state.origType;
  obj.x = state.origX;
  obj.y = state.origY;
  obj.width = state.origWidth;
  obj.height = state.origHeight;
  obj.rotation = state.origRotation;
  obj.pathData = state.origPathData ? JSON.parse(JSON.stringify(state.origPathData)) : undefined;
  obj.rx = state.origRx;
  obj.ry = state.origRy;
  obj.cornerRadii = state.origCornerRadii ? { ...state.origCornerRadii } : undefined;
  obj.sides = state.origSides;
  obj.spikes = state.origSpikes;
  obj.innerRadiusRatio = state.origInnerRadiusRatio;
  delete obj.freeDistort;
  return true;
}
