import { VectorObject, WorkspaceMode } from './types';

export interface WorldViewportRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Computes the visible world-space bounding box of the canvas viewport,
 * expanded by a configurable screen-space margin so strokes, glows, and
 * selection handles entering the viewport are never clipped prematurely.
 */
export function computeWorldViewportRect(
  viewportWidth: number,
  viewportHeight: number,
  panX: number,
  panY: number,
  zoom: number,
  marginPx = 220
): WorldViewportRect {
  const safeZoom = Math.max(0.01, zoom);
  const minX = (-panX - marginPx) / safeZoom;
  const minY = (-panY - marginPx) / safeZoom;
  const maxX = (viewportWidth - panX + marginPx) / safeZoom;
  const maxY = (viewportHeight - panY + marginPx) / safeZoom;
  return { minX, minY, maxX, maxY };
}

/**
 * Computes an axis-aligned conservative world bounding box for an object,
 * accounting for rotation, stroke bleed, and radial/grid repeat expansion.
 */
export function getConservativeObjectBounds(obj: Pick<
  VectorObject,
  'x' | 'y' | 'width' | 'height' | 'rotation' | 'stroke' | 'repeatMode' | 'repeatRadius' | 'repeatGridCols' | 'repeatGridRows' | 'repeatGridGapX' | 'repeatGridGapY'
>): WorldViewportRect {
  const strokePad = Math.max(8, (obj.stroke?.width || 0) * 2 + 12);
  let padX = strokePad;
  let padY = strokePad;

  if (obj.repeatMode === 'radial') {
    const r = Math.max(40, obj.repeatRadius ?? Math.max(obj.width, obj.height));
    padX = Math.max(padX, r + obj.width);
    padY = Math.max(padY, r + obj.height);
  } else if (obj.repeatMode === 'grid') {
    const cols = Math.max(1, obj.repeatGridCols ?? 2);
    const rows = Math.max(1, obj.repeatGridRows ?? 2);
    const gx = obj.repeatGridGapX ?? 16;
    const gy = obj.repeatGridGapY ?? 16;
    padX = Math.max(padX, (cols - 1) * (obj.width + gx));
    padY = Math.max(padY, (rows - 1) * (obj.height + gy));
  }

  const w = Math.max(0, obj.width);
  const h = Math.max(0, obj.height);
  const cx = obj.x + w / 2;
  const cy = obj.y + h / 2;
  const rot = obj.rotation || 0;

  if (Math.abs(rot) > 0.01) {
    const halfDiag = Math.hypot(w, h) / 2;
    return {
      minX: cx - halfDiag - padX,
      minY: cy - halfDiag - padY,
      maxX: cx + halfDiag + padX,
      maxY: cy + halfDiag + padY,
    };
  }

  return {
    minX: obj.x - padX,
    minY: obj.y - padY,
    maxX: obj.x + w + padX,
    maxY: obj.y + h + padY,
  };
}

/**
 * Returns true if the object intersects the current world viewport or must stay
 * mounted (e.g., it is selected, currently hovered/editing, or is a mask/group).
 */
export function isObjectVisibleInViewport(
  obj: VectorObject,
  viewport: WorldViewportRect,
  selectedIds?: Set<string>
): boolean {
  if (selectedIds?.has(obj.id)) return true;
  if (obj.isClippingMask || obj.opacityMask) return true;
  const b = getConservativeObjectBounds(obj);
  return b.maxX >= viewport.minX && b.minX <= viewport.maxX && b.maxY >= viewport.minY && b.minY <= viewport.maxY;
}

export interface CenteredViewResult {
  zoom: number;
  panX: number;
  panY: number;
}

export function estimateCanvasViewportSize(
  windowWidth: number,
  windowHeight: number,
  workspaceMode: WorkspaceMode = 'standard',
  showRulers = true
): { width: number; height: number } {
  const isMobile = windowWidth < 768;
  const chromeW = isMobile ? 24 : workspaceMode === 'beginner' ? 96 : 104;
  const chromeH = isMobile ? 130 : 156;
  const rulerOffset = showRulers ? 24 : 0;
  return {
    width: Math.max(200, windowWidth - chromeW - rulerOffset),
    height: Math.max(200, windowHeight - chromeH - rulerOffset),
  };
}

export function computeCenteredArtboardFitZoom(
  artboardWidth: number,
  artboardHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  options?: { paddingRatio?: number; minZoom?: number; maxZoom?: number }
): number {
  const paddingRatio = options?.paddingRatio ?? 0.85;
  const minZoom = options?.minZoom ?? 0.05;
  const maxZoom = options?.maxZoom ?? 8;
  const safeAbW = Math.max(1, artboardWidth);
  const safeAbH = Math.max(1, artboardHeight);
  const safeVpW = Math.max(120, viewportWidth);
  const safeVpH = Math.max(120, viewportHeight);
  const raw = Math.min(safeVpW / safeAbW, safeVpH / safeAbH) * paddingRatio;
  return Math.max(minZoom, Math.min(maxZoom, Number(raw.toFixed(2))));
}

export function computeCenteredArtboardView(
  artboard: { width: number; height: number },
  viewportWidth: number,
  viewportHeight: number,
  options?: { paddingRatio?: number; minZoom?: number; maxZoom?: number }
): CenteredViewResult {
  return {
    zoom: computeCenteredArtboardFitZoom(
      artboard.width,
      artboard.height,
      viewportWidth,
      viewportHeight,
      options
    ),
    panX: 0,
    panY: 0,
  };
}

export function computeCenteredPanForBounds(
  bounds: { x: number; y: number; width: number; height: number },
  activeArtboard: { x: number; y: number; width: number; height: number },
  zoom: number
): { panX: number; panY: number } {
  const abCenterX = activeArtboard.x + activeArtboard.width / 2;
  const abCenterY = activeArtboard.y + activeArtboard.height / 2;
  const targetCenterX = bounds.x + bounds.width / 2;
  const targetCenterY = bounds.y + bounds.height / 2;
  const panX = (abCenterX - targetCenterX) * zoom;
  const panY = (abCenterY - targetCenterY) * zoom;
  return {
    panX: Math.abs(panX) < 0.001 ? 0 : panX,
    panY: Math.abs(panY) < 0.001 ? 0 : panY,
  };
}

