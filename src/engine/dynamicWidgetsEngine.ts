import { Point2D, VectorObject } from './types';
import { FreeDistortQuad } from './illustratorToolsEngine';

export type RectCornerKey = 'tl' | 'tr' | 'br' | 'bl';
export type FreeDistortPresetId =
  | 'taper-top'
  | 'taper-bottom'
  | 'tilt-left'
  | 'tilt-right'
  | 'keystone';

export interface LiveCornerWidget {
  key: RectCornerKey;
  pos: Point2D;
  cornerAnchor: Point2D;
}

/**
 * Computes world-space (unrotated local + offset) coordinates of a rectangle's
 * 4 live corner radius widgets, inset along the 45-degree diagonal.
 */
export function getLiveCornerWidgetPositions(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'rx' | 'ry' | 'rotation'>,
  zoom = 1
): LiveCornerWidget[] {
  const maxR = Math.max(0, Math.min(obj.width, obj.height) / 2);
  const currentR = Math.max(0, Math.min(maxR, Math.max(obj.rx || 0, obj.ry || 0)));
  const minInset = Math.min(maxR * 0.72, 16 / Math.max(0.25, zoom));
  const inset = Math.max(minInset, currentR * 0.7071 + 6 / Math.max(0.25, zoom));
  const safeInset = Math.min(maxR * 0.85, inset);

  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  const rad = ((obj.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const toWorld = (lx: number, ly: number): Point2D => {
    const dx = obj.x + lx - cx;
    const dy = obj.y + ly - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  };

  return [
    { key: 'tl', pos: toWorld(safeInset, safeInset), cornerAnchor: toWorld(0, 0) },
    { key: 'tr', pos: toWorld(obj.width - safeInset, safeInset), cornerAnchor: toWorld(obj.width, 0) },
    { key: 'br', pos: toWorld(obj.width - safeInset, obj.height - safeInset), cornerAnchor: toWorld(obj.width, obj.height) },
    { key: 'bl', pos: toWorld(safeInset, obj.height - safeInset), cornerAnchor: toWorld(0, obj.height) },
  ];
}

/**
 * Computes the new clamped rectangle corner radius when dragging a live corner widget.
 */
export function computeLiveCornerRadiusFromDrag(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>,
  corner: RectCornerKey,
  worldPt: Point2D
): number {
  const maxR = Math.max(0, Math.min(obj.width, obj.height) / 2);
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  const rad = -((obj.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = worldPt.x - cx;
  const dy = worldPt.y - cy;
  const lx = dx * cos - dy * sin + obj.width / 2;
  const ly = dx * sin + dy * cos + obj.height / 2;

  const anchorX = corner === 'tr' || corner === 'br' ? obj.width : 0;
  const anchorY = corner === 'bl' || corner === 'br' ? obj.height : 0;
  const distFromCornerX = corner === 'tr' || corner === 'br' ? anchorX - lx : lx - anchorX;
  const distFromCornerY = corner === 'bl' || corner === 'br' ? anchorY - ly : ly - anchorY;
  const inward = Math.min(distFromCornerX, distFromCornerY);
  if (inward <= 0) return 0;
  return Math.round(Math.max(0, Math.min(maxR, inward)));
}

/**
 * Transforms an object-local coordinate into world space respecting rotation.
 */
function localToWorld(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>,
  lx: number,
  ly: number
): Point2D {
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  const rad = ((obj.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = obj.x + lx - cx;
  const dy = obj.y + ly - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

/**
 * Computes world position of a live Polygon Sides diamond widget.
 */
export function getPolygonSidesWidgetPosition(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>,
  zoom = 1
): Point2D {
  return localToWorld(obj, obj.width * 0.72, -16 / Math.max(0.25, zoom));
}

export function computePolygonSidesFromDrag(startSides: number, deltaXWorld: number, zoom = 1): number {
  const stepPx = 14 / Math.max(0.25, zoom);
  return Math.max(3, Math.min(24, Math.round(startSides + deltaXWorld / stepPx)));
}

/**
 * Computes world position of a Star's live Inner Radius diamond widget (on the first valley).
 */
export function getStarInnerRadiusWidgetPosition(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'spikes' | 'innerRadiusRatio'>
): Point2D {
  const spikes = Math.max(3, obj.spikes || 5);
  const innerRatio = Math.max(0.12, Math.min(0.92, obj.innerRadiusRatio ?? 0.45));
  const rx = obj.width / 2;
  const ry = obj.height / 2;
  const valleyAngle = -Math.PI / 2 + Math.PI / spikes;
  return localToWorld(
    obj,
    rx + Math.cos(valleyAngle) * rx * innerRatio,
    ry + Math.sin(valleyAngle) * ry * innerRatio
  );
}

/**
 * Computes normalized star innerRadiusRatio [0.12 .. 0.92] from dragging the inner radius widget.
 */
export function computeStarInnerRatioFromDrag(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>,
  worldPt: Point2D
): number {
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  const rx = Math.max(1, obj.width / 2);
  const ry = Math.max(1, obj.height / 2);
  const rad = -((obj.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = worldPt.x - cx;
  const dy = worldPt.y - cy;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const normDist = Math.hypot(lx / rx, ly / ry);
  return Number(Math.max(0.12, Math.min(0.92, normDist)).toFixed(2));
}

/**
 * Computes world position of a Star's live Points count diamond widget.
 */
export function getStarSpikesWidgetPosition(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>,
  zoom = 1
): Point2D {
  return localToWorld(obj, obj.width * 0.72, -16 / Math.max(0.25, zoom));
}

export function computeStarSpikesFromDrag(startSpikes: number, deltaXWorld: number, zoom = 1): number {
  const stepPx = 12 / Math.max(0.25, zoom);
  return Math.max(3, Math.min(32, Math.round(startSpikes + deltaXWorld / stepPx)));
}

/**
 * Computes world position of a radial Repeat group's live Radius handle.
 */
export function getRepeatRadiusWidgetPosition(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height' | 'repeatRadius'>
): Point2D {
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  const r = Math.max(20, obj.repeatRadius ?? Math.max(obj.width, obj.height) * 0.6);
  return { x: cx + r, y: cy };
}

export function computeRepeatRadiusFromDrag(
  obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height'>,
  worldPt: Point2D
): number {
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  return Math.round(Math.max(16, Math.min(600, Math.hypot(worldPt.x - cx, worldPt.y - cy))));
}

/**
 * Builds preset perspective/keystone quads for one-click dynamic Free Distort transformations.
 */
export function buildFreeDistortPresetQuad(
  bounds: { x: number; y: number; width: number; height: number },
  preset: FreeDistortPresetId
): FreeDistortQuad {
  const { x, y, width: w, height: h } = bounds;
  const dx = w * 0.16;
  const dy = h * 0.16;
  switch (preset) {
    case 'taper-top':
      return {
        tl: { x: x + dx, y },
        tr: { x: x + w - dx, y },
        br: { x: x + w, y: y + h },
        bl: { x, y: y + h },
      };
    case 'taper-bottom':
      return {
        tl: { x, y },
        tr: { x: x + w, y },
        br: { x: x + w - dx, y: y + h },
        bl: { x: x + dx, y: y + h },
      };
    case 'tilt-left':
      return {
        tl: { x: x + dx, y: y + dy * 0.4 },
        tr: { x: x + w, y },
        br: { x: x + w - dx, y: y + h - dy * 0.4 },
        bl: { x, y: y + h },
      };
    case 'tilt-right':
      return {
        tl: { x, y },
        tr: { x: x + w - dx, y: y + dy * 0.4 },
        br: { x: x + w, y: y + h },
        bl: { x: x + dx, y: y + h - dy * 0.4 },
      };
    case 'keystone':
      return {
        tl: { x: x + dx * 1.1, y: y + dy * 0.5 },
        tr: { x: x + w - dx * 1.1, y: y + dy * 0.5 },
        br: { x: x + w, y: y + h },
        bl: { x, y: y + h },
      };
  }
}
