import {
  Artboard,
  PathData,
  PerspectiveMode,
  PerspectivePlane,
  PerspectiveSettings,
  Point2D,
} from './types';
import { nextId } from './pathEngine';

export interface PerspectiveLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  plane: Exclude<PerspectivePlane, 'free'>;
  axis: 'a' | 'b';
}

export interface PerspectiveGridGeometry {
  mode: PerspectiveMode;
  activePlane: PerspectivePlane;
  horizonY: number;
  vp1: Point2D;
  vpLeft: Point2D;
  vpRight: Point2D;
  vpVertical: Point2D;
  lines: PerspectiveLine[];
  activePlaneIntersections: Point2D[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface PerspectivePresetItem {
  id: string;
  name: string;
  description: string;
  settings: PerspectiveSettings;
}

export const DEFAULT_PERSPECTIVE_SETTINGS: PerspectiveSettings = {
  mode: 'off',
  activePlane: 'left',
  snapToPlane: true,
  horizonRatio: 0.38,
  vp1XRatio: 0.5,
  vpLeftXRatio: -0.25,
  vpRightXRatio: 1.25,
  vpVerticalXRatio: 0.5,
  vpVerticalYRatio: 1.65,
  gridDensity: 10,
};

export const PERSPECTIVE_PRESETS: PerspectivePresetItem[] = [
  {
    id: '1pt-room',
    name: '1-Point Room / Corridor',
    description: 'Central vanishing point for interiors, streets, and tunnels',
    settings: {
      ...DEFAULT_PERSPECTIVE_SETTINGS,
      mode: '1-point',
      activePlane: 'horizontal',
      horizonRatio: 0.45,
      vp1XRatio: 0.5,
      gridDensity: 10,
    },
  },
  {
    id: '2pt-arch',
    name: '2-Point Architecture',
    description: 'Classic corner elevation with left, right, and floor planes',
    settings: {
      ...DEFAULT_PERSPECTIVE_SETTINGS,
      mode: '2-point',
      activePlane: 'left',
      horizonRatio: 0.38,
      vpLeftXRatio: -0.25,
      vpRightXRatio: 1.25,
      gridDensity: 10,
    },
  },
  {
    id: '2pt-product',
    name: '2-Point Wide Product Box',
    description: 'Wider vanishing points for gentle packaging & UI cards',
    settings: {
      ...DEFAULT_PERSPECTIVE_SETTINGS,
      mode: '2-point',
      activePlane: 'right',
      horizonRatio: 0.28,
      vpLeftXRatio: -0.55,
      vpRightXRatio: 1.55,
      gridDensity: 10,
    },
  },
  {
    id: '3pt-birds',
    name: "3-Point Bird's-Eye",
    description: 'Looking downward with 3rd vertical vanishing point below',
    settings: {
      ...DEFAULT_PERSPECTIVE_SETTINGS,
      mode: '3-point',
      activePlane: 'left',
      horizonRatio: 0.22,
      vpLeftXRatio: -0.22,
      vpRightXRatio: 1.22,
      vpVerticalXRatio: 0.5,
      vpVerticalYRatio: 1.65,
      gridDensity: 10,
    },
  },
  {
    id: '3pt-worms',
    name: "3-Point Worm's-Eye",
    description: 'Dramatic upward view with 3rd vanishing point above horizon',
    settings: {
      ...DEFAULT_PERSPECTIVE_SETTINGS,
      mode: '3-point',
      activePlane: 'right',
      horizonRatio: 0.78,
      vpLeftXRatio: -0.22,
      vpRightXRatio: 1.22,
      vpVerticalXRatio: 0.5,
      vpVerticalYRatio: -0.65,
      gridDensity: 10,
    },
  },
];

function intersectInfiniteLines(a0: Point2D, a1: Point2D, b0: Point2D, b1: Point2D): Point2D | null {
  const dax = a1.x - a0.x;
  const day = a1.y - a0.y;
  const dbx = b1.x - b0.x;
  const dby = b1.y - b0.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const s = ((b0.x - a0.x) * dby - (b0.y - a0.y) * dbx) / denom;
  return {
    x: Number((a0.x + s * dax).toFixed(3)),
    y: Number((a0.y + s * day).toFixed(3)),
  };
}

function projectPointOntoInfiniteLine(pt: Point2D, a0: Point2D, a1: Point2D): Point2D {
  const dx = a1.x - a0.x;
  const dy = a1.y - a0.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return pt;
  const t = ((pt.x - a0.x) * dx + (pt.y - a0.y) * dy) / lenSq;
  return {
    x: Number((a0.x + t * dx).toFixed(3)),
    y: Number((a0.y + t * dy).toFixed(3)),
  };
}

function clipRayToBox(
  origin: Point2D,
  through: Point2D,
  box: { minX: number; maxX: number; minY: number; maxY: number }
): { x1: number; y1: number; x2: number; y2: number } | null {
  const dx = through.x - origin.x;
  const dy = through.y - origin.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return null;

  // Parametric ray origin + t*(dx,dy) from t>=0 outward, clipped to box
  let tMin = 0;
  let tMax = 1e5;

  const checkAxis = (p0: number, d: number, minB: number, maxB: number): boolean => {
    if (Math.abs(d) < 1e-7) {
      return p0 >= minB && p0 <= maxB;
    }
    let t1 = (minB - p0) / d;
    let t2 = (maxB - p0) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMin <= tMax;
  };

  if (!checkAxis(origin.x, dx, box.minX, box.maxX)) return null;
  if (!checkAxis(origin.y, dy, box.minY, box.maxY)) return null;
  if (tMax <= tMin) return null;

  return {
    x1: origin.x + tMin * dx,
    y1: origin.y + tMin * dy,
    x2: origin.x + tMax * dx,
    y2: origin.y + tMax * dy,
  };
}

export function getPerspectiveControlPoints(
  artboard: Artboard,
  settings: PerspectiveSettings
): {
  horizonY: number;
  vp1: Point2D;
  vpLeft: Point2D;
  vpRight: Point2D;
  vpVertical: Point2D;
} {
  const horizonY = artboard.y + artboard.height * settings.horizonRatio;
  return {
    horizonY,
    vp1: { x: artboard.x + artboard.width * settings.vp1XRatio, y: horizonY },
    vpLeft: { x: artboard.x + artboard.width * settings.vpLeftXRatio, y: horizonY },
    vpRight: { x: artboard.x + artboard.width * settings.vpRightXRatio, y: horizonY },
    vpVertical: {
      x: artboard.x + artboard.width * settings.vpVerticalXRatio,
      y: artboard.y + artboard.height * settings.vpVerticalYRatio,
    },
  };
}

export function buildPerspectiveGridGeometry(
  artboard: Artboard,
  settings: PerspectiveSettings
): PerspectiveGridGeometry {
  const { horizonY, vp1, vpLeft, vpRight, vpVertical } = getPerspectiveControlPoints(artboard, settings);
  const density = Math.max(4, Math.min(24, settings.gridDensity || 10));
  const padX = artboard.width * 0.25;
  const padY = artboard.height * 0.25;
  const bounds = {
    minX: artboard.x - padX,
    maxX: artboard.x + artboard.width + padX,
    minY: artboard.y - padY,
    maxY: artboard.y + artboard.height + padY,
  };

  const lines: PerspectiveLine[] = [];
  const activeIntersections: Point2D[] = [];

  const pushUniqueIntersection = (pt: Point2D | null) => {
    if (!pt) return;
    if (pt.x < bounds.minX || pt.x > bounds.maxX || pt.y < bounds.minY || pt.y > bounds.maxY) return;
    activeIntersections.push(pt);
  };

  const addClippedRay = (
    origin: Point2D,
    through: Point2D,
    plane: Exclude<PerspectivePlane, 'free'>,
    axis: 'a' | 'b'
  ) => {
    const clipped = clipRayToBox(origin, through, bounds);
    if (clipped) {
      lines.push({ ...clipped, plane, axis });
    }
  };

  if (settings.mode === '1-point') {
    const groundY = bounds.maxY;
    const ceilY = bounds.minY;
    // Horizontal ground/ceiling rays from vp1 along bottom & top spans
    const horizLinesA: Array<[Point2D, Point2D]> = [];
    const horizLinesB: Array<[Point2D, Point2D]> = [];
    const spanW = bounds.maxX - bounds.minX;
    for (let i = 0; i <= density; i++) {
      const rx = bounds.minX + (i / density) * spanW;
      const target = { x: rx, y: horizonY >= artboard.y + artboard.height * 0.5 ? ceilY : groundY };
      addClippedRay(vp1, target, 'horizontal', 'a');
      horizLinesA.push([vp1, target]);
    }
    // Depth-foreshortened horizontal lines below/above horizon
    const depthMax = Math.max(Math.abs(bounds.maxY - horizonY), Math.abs(horizonY - bounds.minY));
    const sign = bounds.maxY - horizonY >= horizonY - bounds.minY ? 1 : -1;
    for (let i = 1; i <= density; i++) {
      const t = i / density;
      // Exponential foreshortening toward horizon
      const y = horizonY + sign * Math.pow(t, 1.65) * depthMax;
      if (y >= bounds.minY && y <= bounds.maxY) {
        lines.push({ x1: bounds.minX, y1: y, x2: bounds.maxX, y2: y, plane: 'horizontal', axis: 'b' });
        horizLinesB.push([
          { x: bounds.minX, y },
          { x: bounds.maxX, y },
        ]);
      }
    }

    // Left wall & Right wall lines
    const wallLeftA: Array<[Point2D, Point2D]> = [];
    const wallLeftB: Array<[Point2D, Point2D]> = [];
    const wallRightA: Array<[Point2D, Point2D]> = [];
    const wallRightB: Array<[Point2D, Point2D]> = [];
    const spanH = bounds.maxY - bounds.minY;
    for (let i = 0; i <= density; i++) {
      const ry = bounds.minY + (i / density) * spanH;
      addClippedRay(vp1, { x: bounds.minX, y: ry }, 'left', 'a');
      wallLeftA.push([vp1, { x: bounds.minX, y: ry }]);
      addClippedRay(vp1, { x: bounds.maxX, y: ry }, 'right', 'a');
      wallRightA.push([vp1, { x: bounds.maxX, y: ry }]);
    }
    for (let i = 1; i <= density; i++) {
      const t = Math.pow(i / density, 1.65);
      const lx = vp1.x - t * (vp1.x - bounds.minX);
      const rx = vp1.x + t * (bounds.maxX - vp1.x);
      lines.push({ x1: lx, y1: bounds.minY, x2: lx, y2: bounds.maxY, plane: 'left', axis: 'b' });
      wallLeftB.push([
        { x: lx, y: bounds.minY },
        { x: lx, y: bounds.maxY },
      ]);
      lines.push({ x1: rx, y1: bounds.minY, x2: rx, y2: bounds.maxY, plane: 'right', axis: 'b' });
      wallRightB.push([
        { x: rx, y: bounds.minY },
        { x: rx, y: bounds.maxY },
      ]);
    }

    const activePair =
      settings.activePlane === 'left'
        ? [wallLeftA, wallLeftB]
        : settings.activePlane === 'right'
          ? [wallRightA, wallRightB]
          : settings.activePlane === 'horizontal'
            ? [horizLinesA, horizLinesB]
            : null;
    if (activePair) {
      for (const la of activePair[0]) {
        for (const lb of activePair[1]) {
          pushUniqueIntersection(intersectInfiniteLines(la[0], la[1], lb[0], lb[1]));
        }
      }
    }
  } else if (settings.mode === '2-point') {
    const centerX = artboard.x + artboard.width * 0.5;
    const spanH = bounds.maxY - bounds.minY;

    const leftA: Array<[Point2D, Point2D]> = [];
    const leftB: Array<[Point2D, Point2D]> = [];
    const rightA: Array<[Point2D, Point2D]> = [];
    const rightB: Array<[Point2D, Point2D]> = [];
    const horizA: Array<[Point2D, Point2D]> = [];
    const horizB: Array<[Point2D, Point2D]> = [];

    for (let i = 0; i <= density; i++) {
      const ry = bounds.minY + (i / density) * spanH;
      addClippedRay(vpLeft, { x: centerX, y: ry }, 'left', 'a');
      leftA.push([vpLeft, { x: centerX, y: ry }]);
      addClippedRay(vpRight, { x: centerX, y: ry }, 'right', 'a');
      rightA.push([vpRight, { x: centerX, y: ry }]);
    }

    for (let i = 0; i <= density; i++) {
      const t = i / density;
      const lx = bounds.minX + t * (centerX - bounds.minX);
      lines.push({ x1: lx, y1: bounds.minY, x2: lx, y2: bounds.maxY, plane: 'left', axis: 'b' });
      leftB.push([
        { x: lx, y: bounds.minY },
        { x: lx, y: bounds.maxY },
      ]);

      const rx = centerX + t * (bounds.maxX - centerX);
      lines.push({ x1: rx, y1: bounds.minY, x2: rx, y2: bounds.maxY, plane: 'right', axis: 'b' });
      rightB.push([
        { x: rx, y: bounds.minY },
        { x: rx, y: bounds.maxY },
      ]);
    }

    // Horizontal ground plane rays from vpLeft & vpRight crossing along bottom/top edges
    const floorRefY = horizonY < artboard.y + artboard.height * 0.55 ? bounds.maxY : bounds.minY;
    for (let i = 0; i <= density; i++) {
      const t = i / density;
      const gx = bounds.minX + t * (bounds.maxX - bounds.minX);
      addClippedRay(vpLeft, { x: gx, y: floorRefY }, 'horizontal', 'a');
      horizA.push([vpLeft, { x: gx, y: floorRefY }]);
      addClippedRay(vpRight, { x: gx, y: floorRefY }, 'horizontal', 'b');
      horizB.push([vpRight, { x: gx, y: floorRefY }]);
    }

    const activePair =
      settings.activePlane === 'left'
        ? [leftA, leftB]
        : settings.activePlane === 'right'
          ? [rightA, rightB]
          : settings.activePlane === 'horizontal'
            ? [horizA, horizB]
            : null;
    if (activePair) {
      for (const la of activePair[0]) {
        for (const lb of activePair[1]) {
          pushUniqueIntersection(intersectInfiniteLines(la[0], la[1], lb[0], lb[1]));
        }
      }
    }
  } else if (settings.mode === '3-point') {
    const centerX = artboard.x + artboard.width * 0.5;
    const spanH = bounds.maxY - bounds.minY;

    const leftA: Array<[Point2D, Point2D]> = [];
    const leftB: Array<[Point2D, Point2D]> = [];
    const rightA: Array<[Point2D, Point2D]> = [];
    const rightB: Array<[Point2D, Point2D]> = [];
    const horizA: Array<[Point2D, Point2D]> = [];
    const horizB: Array<[Point2D, Point2D]> = [];

    for (let i = 0; i <= density; i++) {
      const ry = bounds.minY + (i / density) * spanH;
      addClippedRay(vpLeft, { x: centerX, y: ry }, 'left', 'a');
      leftA.push([vpLeft, { x: centerX, y: ry }]);
      addClippedRay(vpRight, { x: centerX, y: ry }, 'right', 'a');
      rightA.push([vpRight, { x: centerX, y: ry }]);
    }

    for (let i = 0; i <= density; i++) {
      const t = i / density;
      const lx = bounds.minX + t * (centerX - bounds.minX);
      addClippedRay(vpVertical, { x: lx, y: horizonY }, 'left', 'b');
      leftB.push([vpVertical, { x: lx, y: horizonY }]);

      const rx = centerX + t * (bounds.maxX - centerX);
      addClippedRay(vpVertical, { x: rx, y: horizonY }, 'right', 'b');
      rightB.push([vpVertical, { x: rx, y: horizonY }]);
    }

    const floorRefY = horizonY < artboard.y + artboard.height * 0.55 ? bounds.maxY : bounds.minY;
    for (let i = 0; i <= density; i++) {
      const t = i / density;
      const gx = bounds.minX + t * (bounds.maxX - bounds.minX);
      addClippedRay(vpLeft, { x: gx, y: floorRefY }, 'horizontal', 'a');
      horizA.push([vpLeft, { x: gx, y: floorRefY }]);
      addClippedRay(vpRight, { x: gx, y: floorRefY }, 'horizontal', 'b');
      horizB.push([vpRight, { x: gx, y: floorRefY }]);
    }

    const activePair =
      settings.activePlane === 'left'
        ? [leftA, leftB]
        : settings.activePlane === 'right'
          ? [rightA, rightB]
          : settings.activePlane === 'horizontal'
            ? [horizA, horizB]
            : null;
    if (activePair) {
      for (const la of activePair[0]) {
        for (const lb of activePair[1]) {
          pushUniqueIntersection(intersectInfiniteLines(la[0], la[1], lb[0], lb[1]));
        }
      }
    }
  }

  return {
    mode: settings.mode,
    activePlane: settings.activePlane,
    horizonY,
    vp1,
    vpLeft,
    vpRight,
    vpVertical,
    lines,
    activePlaneIntersections: activeIntersections,
    bounds,
  };
}

/**
 * Returns the two vanishing-direction reference targets passing through `anchor`
 * on the active locked plane. Used for plane-locked segment snapping & quad drawing.
 */
export function getPlaneAxesAtPoint(
  anchor: Point2D,
  artboard: Artboard,
  settings: PerspectiveSettings
): { axis1Target: Point2D; axis2Target: Point2D } | null {
  if (settings.mode === 'off' || settings.activePlane === 'free') return null;
  const { vp1, vpLeft, vpRight, vpVertical } = getPerspectiveControlPoints(artboard, settings);

  const safeThrough = (vp: Point2D, fallbackDx: number, fallbackDy: number): Point2D => {
    if (Math.hypot(vp.x - anchor.x, vp.y - anchor.y) < 1e-2) {
      return { x: anchor.x + fallbackDx, y: anchor.y + fallbackDy };
    }
    return vp;
  };

  if (settings.mode === '1-point') {
    if (settings.activePlane === 'horizontal') {
      return {
        axis1Target: safeThrough(vp1, 0, -100),
        axis2Target: { x: anchor.x + 100, y: anchor.y }, // horizontal parallel
      };
    }
    return {
      axis1Target: safeThrough(vp1, 100, 0),
      axis2Target: { x: anchor.x, y: anchor.y + 100 }, // vertical parallel
    };
  }

  if (settings.mode === '2-point') {
    if (settings.activePlane === 'horizontal') {
      return {
        axis1Target: safeThrough(vpLeft, -100, 0),
        axis2Target: safeThrough(vpRight, 100, 0),
      };
    }
    const vpH = settings.activePlane === 'left' ? vpLeft : vpRight;
    return {
      axis1Target: safeThrough(vpH, 100, 0),
      axis2Target: { x: anchor.x, y: anchor.y + 100 }, // true vertical
    };
  }

  // 3-point
  if (settings.activePlane === 'horizontal') {
    return {
      axis1Target: safeThrough(vpLeft, -100, 0),
      axis2Target: safeThrough(vpRight, 100, 0),
    };
  }
  const vpH = settings.activePlane === 'left' ? vpLeft : vpRight;
  return {
    axis1Target: safeThrough(vpH, 100, 0),
    axis2Target: safeThrough(vpVertical, 0, 100),
  };
}

export function snapPointToPerspectivePlane(
  cursor: Point2D,
  fromOrigin: Point2D | null | undefined,
  artboard: Artboard,
  settings: PerspectiveSettings,
  gridGeo: PerspectiveGridGeometry,
  captureRadius: number
): { point: Point2D; label: string } | null {
  if (settings.mode === 'off' || !settings.snapToPlane || settings.activePlane === 'free') {
    return null;
  }

  const planeName =
    settings.activePlane === 'left'
      ? 'Left Plane'
      : settings.activePlane === 'right'
        ? 'Right Plane'
        : 'Horizontal Plane';

  // 1. Snap to nearest perspective grid intersection on active plane
  let bestPt: Point2D | null = null;
  let bestDist = captureRadius;
  for (const ipt of gridGeo.activePlaneIntersections) {
    const d = Math.hypot(ipt.x - cursor.x, ipt.y - cursor.y);
    if (d < bestDist) {
      bestDist = d;
      bestPt = ipt;
    }
  }
  if (bestPt) {
    return { point: bestPt, label: `${planeName} Grid` };
  }

  // 2. If drawing from an origin, lock cursor onto whichever plane vanishing axis is closer
  if (fromOrigin) {
    const axes = getPlaneAxesAtPoint(fromOrigin, artboard, settings);
    if (axes) {
      const p1 = projectPointOntoInfiniteLine(cursor, fromOrigin, axes.axis1Target);
      const p2 = projectPointOntoInfiniteLine(cursor, fromOrigin, axes.axis2Target);
      const d1 = Math.hypot(p1.x - cursor.x, p1.y - cursor.y);
      const d2 = Math.hypot(p2.x - cursor.x, p2.y - cursor.y);
      const chosen = d1 <= d2 ? p1 : p2;
      const dist = Math.min(d1, d2);
      if (dist <= captureRadius * 1.8) {
        return { point: chosen, label: `${planeName} Axis` };
      }
    }
  }

  // 3. Snap to nearest visible grid line on the active plane
  let bestLinePt: Point2D | null = null;
  let bestLineDist = captureRadius;
  for (const line of gridGeo.lines) {
    if (line.plane !== settings.activePlane) continue;
    const proj = projectPointOntoInfiniteLine(cursor, { x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 });
    const d = Math.hypot(proj.x - cursor.x, proj.y - cursor.y);
    if (d < bestLineDist) {
      bestLineDist = d;
      bestLinePt = proj;
    }
  }
  if (bestLinePt) {
    return { point: bestLinePt, label: `${planeName} Line` };
  }

  return null;
}

/**
 * Given opposite dragged corners `start` and `end`, projects a true 4-corner
 * perspective quad lying flat on the currently locked perspective plane.
 */
export function buildPerspectiveQuadFromDrag(
  start: Point2D,
  end: Point2D,
  artboard: Artboard,
  settings: PerspectiveSettings
): PathData | null {
  if (settings.mode === 'off' || settings.activePlane === 'free') return null;
  const axesA = getPlaneAxesAtPoint(start, artboard, settings);
  const axesC = getPlaneAxesAtPoint(end, artboard, settings);
  if (!axesA || !axesC) return null;

  // Corner A = start, Corner C = end
  // Corner B = intersection of Axis1(A) with Axis2(C)
  // Corner D = intersection of Axis2(A) with Axis1(C)
  const B = intersectInfiniteLines(start, axesA.axis1Target, end, axesC.axis2Target);
  const D = intersectInfiniteLines(start, axesA.axis2Target, end, axesC.axis1Target);
  if (!B || !D) return null;

  const span = Math.hypot(end.x - start.x, end.y - start.y);
  if (span < 2) return null;

  // Guard against extreme vanishing-point blowup
  const maxSpan = Math.max(artboard.width, artboard.height) * 4;
  for (const pt of [B, D]) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
    if (Math.hypot(pt.x - start.x, pt.y - start.y) > maxSpan) return null;
  }

  return {
    closed: true,
    points: [
      { id: nextId(), x: start.x, y: start.y, pointType: 'corner' },
      { id: nextId(), x: B.x, y: B.y, pointType: 'corner' },
      { id: nextId(), x: end.x, y: end.y, pointType: 'corner' },
      { id: nextId(), x: D.x, y: D.y, pointType: 'corner' },
    ],
  };
}
