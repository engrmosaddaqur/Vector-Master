import { Point2D, ToolId } from './types';

export type ScreenMode = 'normal' | 'fullscreen-menus' | 'fullscreen';

export type MarqueeSelectMode = 'intersect' | 'enclose' | 'smart-direction';

export const LONG_PRESS_FLYOUT_MS = 350;

export interface FlyoutGroupSpec {
  id: string;
  primary: ToolId;
  subTools: ToolId[];
  shortcut: string;
  label: string;
}

/**
 * Canonical 9 grouped flyout tool sets matching Adobe Illustrator's Tool Rail hierarchy.
 */
export const ILLUSTRATOR_FLYOUT_GROUPS: FlyoutGroupSpec[] = [
  {
    id: 'grp_select',
    label: 'Selection',
    primary: 'select',
    subTools: ['direct-select', 'group-select'],
    shortcut: 'V',
  },
  {
    id: 'grp_pen',
    label: 'Pen',
    primary: 'pen',
    subTools: ['add-anchor', 'delete-anchor', 'convert-anchor'],
    shortcut: 'P',
  },
  {
    id: 'grp_type',
    label: 'Type',
    primary: 'text',
    subTools: ['area-type', 'type-on-path', 'vertical-text'],
    shortcut: 'T',
  },
  {
    id: 'grp_shape',
    label: 'Shapes',
    primary: 'rect',
    subTools: ['rounded-rect', 'ellipse', 'polygon', 'star', 'line'],
    shortcut: 'M',
  },
  {
    id: 'grp_brush',
    label: 'Brushes',
    primary: 'paintbrush',
    subTools: ['blob-brush', 'pencil', 'smooth'],
    shortcut: 'B',
  },
  {
    id: 'grp_transform',
    label: 'Transform',
    primary: 'rotate',
    subTools: ['reflect', 'scale', 'shear', 'free-transform'],
    shortcut: 'R',
  },
  {
    id: 'grp_path_mod',
    label: 'Shape Builder & Cut',
    primary: 'shape-builder',
    subTools: ['eraser', 'knife', 'scissors'],
    shortcut: 'Shift+M',
  },
  {
    id: 'grp_eyedrop',
    label: 'Eyedropper & Blend',
    primary: 'eyedropper',
    subTools: ['measure', 'blend'],
    shortcut: 'I',
  },
  {
    id: 'grp_view',
    label: 'Artboard & View',
    primary: 'artboard',
    subTools: ['knife', 'hand', 'zoom'],
    shortcut: 'Shift+O',
  },
];

export interface ToolStateSchema {
  toolState: {
    activeGroup: string;
    activeTool: ToolId;
    flyoutOpenGroup: string | null;
    screenMode: ScreenMode;
    pen: {
      isDrawing: boolean;
      activePathId: string | null;
      autoAddRemoveAnchor: boolean;
      snapAngleDeg: number;
    };
    shape: {
      lastUsed: ToolId;
      fromCenter: boolean;
      constrainAspect: boolean;
      liveCorners: boolean;
    };
    selection: {
      marqueeMode: MarqueeSelectMode;
      isolationDepth: number;
    };
  };
}

export function resolveToolGroupId(toolId: ToolId): string {
  for (const grp of ILLUSTRATOR_FLYOUT_GROUPS) {
    if (grp.primary === toolId || grp.subTools.includes(toolId)) {
      return grp.id;
    }
  }
  return 'grp_select';
}

export function createInitialToolState(activeTool: ToolId = 'select'): ToolStateSchema {
  return {
    toolState: {
      activeGroup: resolveToolGroupId(activeTool),
      activeTool,
      flyoutOpenGroup: null,
      screenMode: 'normal',
      pen: {
        isDrawing: false,
        activePathId: null,
        autoAddRemoveAnchor: true,
        snapAngleDeg: 45,
      },
      shape: {
        lastUsed: 'rect',
        fromCenter: false,
        constrainAspect: false,
        liveCorners: true,
      },
      selection: {
        marqueeMode: 'smart-direction',
        isolationDepth: 0,
      },
    },
  };
}

export function nextScreenMode(current: ScreenMode): ScreenMode {
  if (current === 'normal') return 'fullscreen-menus';
  if (current === 'fullscreen-menus') return 'fullscreen';
  return 'normal';
}

/**
 * Pen Tool: Snap segment vector to multiples of `snapAngleDeg` (default 45°) when Shift is held.
 */
export function snapPenAngle(origin: Point2D, target: Point2D, snapAngleDeg = 45): Point2D {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return { x: target.x, y: target.y };
  const stepRad = (snapAngleDeg * Math.PI) / 180;
  const angle = Math.atan2(dy, dx);
  const snapped = Math.round(angle / stepRad) * stepRad;
  return {
    x: origin.x + Math.cos(snapped) * len,
    y: origin.y + Math.sin(snapped) * len,
  };
}

/**
 * Pen Tool: Compute mirrored 180° opposite handle for smooth cubic Bezier anchor dragging.
 */
export function computeMirrorHandle(
  anchor: Point2D,
  outHandleWorld: Point2D
): { outHandle: Point2D; inHandle: Point2D } {
  const dx = outHandleWorld.x - anchor.x;
  const dy = outHandleWorld.y - anchor.y;
  return {
    outHandle: { x: dx, y: dy },
    inHandle: { x: -dx, y: -dy },
  };
}

/**
 * Shape Tool: Compute bounding rectangle with Shift (1:1 aspect) and Alt (from center) modifiers.
 */
export function computeConstrainedShapeBounds(
  start: Point2D,
  curr: Point2D,
  mods: { shift?: boolean; alt?: boolean }
): { x: number; y: number; width: number; height: number } {
  let dx = curr.x - start.x;
  let dy = curr.y - start.y;

  if (mods.shift) {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    dx = (dx >= 0 ? 1 : -1) * size;
    dy = (dy >= 0 ? 1 : -1) * size;
  }

  if (mods.alt) {
    const hw = Math.abs(dx);
    const hh = Math.abs(dy);
    return {
      x: start.x - hw,
      y: start.y - hh,
      width: hw * 2,
      height: hh * 2,
    };
  }

  const endX = start.x + dx;
  const endY = start.y + dy;
  return {
    x: Math.min(start.x, endX),
    y: Math.min(start.y, endY),
    width: Math.abs(endX - start.x),
    height: Math.abs(endY - start.y),
  };
}

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Selection Marquee Hit-Testing:
 * - 'intersect': touching objects selected
 * - 'enclose': only fully enclosed objects selected
 * - 'smart-direction': left-to-right encloses, right-to-left intersects
 */
export function doesObjectMatchMarquee(
  obj: RectBounds,
  marquee: RectBounds,
  mode: MarqueeSelectMode = 'smart-direction',
  dragRightToLeft = false
): boolean {
  const effective: 'intersect' | 'enclose' =
    mode === 'smart-direction' ? (dragRightToLeft ? 'intersect' : 'enclose') : mode;

  if (effective === 'enclose') {
    return (
      obj.x >= marquee.x &&
      obj.y >= marquee.y &&
      obj.x + obj.width <= marquee.x + marquee.width &&
      obj.y + obj.height <= marquee.y + marquee.height
    );
  }
  return (
    obj.x + obj.width >= marquee.x &&
    obj.x <= marquee.x + marquee.width &&
    obj.y + obj.height >= marquee.y &&
    obj.y <= marquee.y + marquee.height
  );
}

/**
 * Enforces the Engine & History Boundary:
 * Pointer Down opens a transient draft, Pointer Move updates overlay without history entries,
 * Pointer Up commits exactly ONE command to Undo/Redo.
 */
export function createDraftHistoryGuard() {
  let active = false;
  let commitCount = 0;
  let currentLabel = '';
  return {
    beginDraft(label: string) {
      active = true;
      currentLabel = label;
    },
    isActive() {
      return active;
    },
    commitOnce(onCommit: (label: string) => void): boolean {
      if (!active) return false;
      active = false;
      commitCount += 1;
      onCommit(currentLabel);
      currentLabel = '';
      return true;
    },
    cancelDraft() {
      active = false;
      currentLabel = '';
    },
    getCommitCount() {
      return commitCount;
    },
  };
}
