import { ToolId, VectorObject } from '../engine/types';

export type TransformDialogMode = 'move' | 'rotate' | 'scale' | 'reflect' | 'shear';

export type ToolDoubleClickAction =
  | { kind: 'fit-artboard' }
  | { kind: 'actual-size' }
  | { kind: 'transform'; mode: TransformDialogMode }
  | { kind: 'create-shape'; tool: ToolId }
  | { kind: 'artboard-setup' }
  | { kind: 'qr-modal' }
  | { kind: 'tool-info'; label: string };

export interface NumericTransformParams {
  mode: TransformDialogMode;
  dx?: number;
  dy?: number;
  angleDeg?: number;
  scaleX?: number; // percentage, e.g. 120 = 120%
  scaleY?: number; // percentage
  scaleStrokes?: boolean;
  reflectAxis?: 'vertical' | 'horizontal' | 'angle';
  reflectAngleDeg?: number;
  skewXDeg?: number;
  skewYDeg?: number;
  copy?: boolean;
}

let lastTransformMemory: NumericTransformParams | null = null;

export function rememberLastTransform(params: NumericTransformParams): void {
  lastTransformMemory = { ...params };
}

export function getLastTransform(): NumericTransformParams | null {
  return lastTransformMemory ? { ...lastTransformMemory } : null;
}

export function getToolCursor(
  activeTool: ToolId,
  opts: {
    spacePressed?: boolean;
    isPanning?: boolean;
    altHeld?: boolean;
    isCloning?: boolean;
  } = {}
): string {
  if (opts.isPanning) return 'grabbing';
  if (opts.spacePressed || activeTool === 'hand') return 'grab';
  if (opts.isCloning) return 'copy';
  if (activeTool === 'zoom') return opts.altHeld ? 'zoom-out' : 'zoom-in';
  if (activeTool === 'vertical-text') return 'vertical-text';
  if (activeTool === 'text' || activeTool === 'area-type' || activeTool === 'type-on-path') {
    return 'text';
  }
  if (activeTool === 'select' || activeTool === 'direct-select' || activeTool === 'group-select') {
    return 'default';
  }
  if (activeTool === 'eraser' || activeTool === 'liquify' || activeTool === 'smooth' || activeTool === 'width') {
    return 'cell';
  }
  if (activeTool === 'eyedropper' || activeTool === 'live-paint' || activeTool === 'magic-wand') {
    return 'pointer';
  }
  return 'crosshair';
}

export function getToolDoubleClickAction(tool: ToolId): ToolDoubleClickAction | null {
  switch (tool) {
    case 'hand':
      return { kind: 'fit-artboard' };
    case 'zoom':
      return { kind: 'actual-size' };
    case 'select':
    case 'direct-select':
    case 'group-select':
    case 'free-transform':
      return { kind: 'transform', mode: 'move' };
    case 'rotate':
      return { kind: 'transform', mode: 'rotate' };
    case 'scale':
      return { kind: 'transform', mode: 'scale' };
    case 'reflect':
      return { kind: 'transform', mode: 'reflect' };
    case 'shear':
      return { kind: 'transform', mode: 'shear' };
    case 'rect':
    case 'rounded-rect':
    case 'ellipse':
    case 'polygon':
    case 'star':
    case 'line':
    case 'arc':
    case 'spiral':
      return { kind: 'create-shape', tool };
    case 'artboard':
      return { kind: 'artboard-setup' };
    case 'qr-code':
      return { kind: 'qr-modal' };
    default:
      return null;
  }
}

export function getToolDoubleClickLabel(tool: ToolId): string | null {
  const action = getToolDoubleClickAction(tool);
  if (!action) return null;
  switch (action.kind) {
    case 'fit-artboard':
      return 'Dbl-click: Fit Artboard';
    case 'actual-size':
      return 'Dbl-click: Zoom 100%';
    case 'transform':
      return `Dbl-click: ${action.mode.charAt(0).toUpperCase() + action.mode.slice(1)} Options`;
    case 'create-shape':
      return 'Dbl-click: Exact Dimensions';
    case 'artboard-setup':
      return 'Dbl-click: Artboard Setup';
    case 'qr-modal':
      return 'Dbl-click: QR Generator';
    case 'tool-info':
      return `Dbl-click: ${action.label}`;
  }
}

export function isArrowAdjustableShapeTool(tool: ToolId): boolean {
  return tool === 'polygon' || tool === 'star' || tool === 'rounded-rect' || tool === 'vector-grid';
}

export function getToolModifierHint(tool: ToolId): string | null {
  switch (tool) {
    case 'select':
      return 'Alt+Drag copy · Shift multi-select · Ctrl+Shift+M move dialog';
    case 'direct-select':
      return 'Click point to edit · Dbl-click segment to add · Shift multi-select';
    case 'rect':
    case 'rounded-rect':
    case 'ellipse':
      return 'Shift square/circle · Alt from center · ↑/↓ radius';
    case 'polygon':
      return 'Alt from center · ↑/↓ sides · Dbl-click icon for exact size';
    case 'star':
      return 'Alt from center · ↑/↓ points · Dbl-click icon for exact size';
    case 'line':
    case 'arc':
    case 'spiral':
      return 'Shift 45° snap · Dbl-click icon for exact size';
    case 'rotate':
    case 'scale':
    case 'reflect':
    case 'shear':
      return 'Drag on canvas · Dbl-click icon for numeric dialog';
    case 'zoom':
      return 'Click zoom in · Alt+Click zoom out · Dbl-click icon 100%';
    case 'hand':
      return 'Drag to pan · Spacebar anywhere · Dbl-click icon fit view';
    case 'scissors':
    case 'knife':
      return 'Drag across path to slice · Esc to exit to Select';
    case 'eyedropper':
      return 'Click object to copy fill, stroke & font style';
    case 'magic-wand':
      return 'Click object to select all matching colors';
    case 'lasso':
      return 'Draw freehand loop around objects to select';
    case 'eraser':
      return 'Drag across shapes to erase vector segments';
    case 'shape-builder':
      return 'Click or drag regions to merge · Alt+Click to subtract';
    default:
      return null;
  }
}

export function applyNumericTransformToObject(
  obj: VectorObject,
  params: NumericTransformParams,
  selectionCenter: { x: number; y: number }
): void {
  if (params.mode === 'move') {
    const dx = Number(params.dx) || 0;
    const dy = Number(params.dy) || 0;
    obj.x = Math.round(obj.x + dx);
    obj.y = Math.round(obj.y + dy);
    return;
  }

  if (params.mode === 'rotate') {
    const deltaAngle = Number(params.angleDeg) || 0;
    const cx = obj.x + obj.width / 2;
    const cy = obj.y + obj.height / 2;
    const rad = (deltaAngle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const relX = cx - selectionCenter.x;
    const relY = cy - selectionCenter.y;
    const newCx = selectionCenter.x + relX * cos - relY * sin;
    const newCy = selectionCenter.y + relX * sin + relY * cos;
    obj.x = Math.round(newCx - obj.width / 2);
    obj.y = Math.round(newCy - obj.height / 2);
    obj.rotation = Number((((obj.rotation || 0) + deltaAngle) % 360).toFixed(2));
    return;
  }

  if (params.mode === 'scale') {
    const sx = Math.max(0.05, Math.min(20, (Number(params.scaleX) || 100) / 100));
    const sy = Math.max(0.05, Math.min(20, (Number(params.scaleY) || Number(params.scaleX) || 100) / 100));
    const cx = obj.x + obj.width / 2;
    const cy = obj.y + obj.height / 2;
    const nextW = Math.max(2, Math.round(obj.width * sx));
    const nextH = Math.max(2, Math.round(obj.height * sy));
    const newCx = selectionCenter.x + (cx - selectionCenter.x) * sx;
    const newCy = selectionCenter.y + (cy - selectionCenter.y) * sy;
    obj.x = Math.round(newCx - nextW / 2);
    obj.y = Math.round(newCy - nextH / 2);
    obj.width = nextW;
    obj.height = nextH;
    if (obj.type === 'text' && obj.fontSize && obj.textBoxMode !== 'area') {
      obj.fontSize = Math.max(6, Math.round(obj.fontSize * ((sx + sy) / 2)));
    }
    if (params.scaleStrokes && obj.stroke.width > 0) {
      obj.stroke.width = Number(Math.max(0.25, obj.stroke.width * ((sx + sy) / 2)).toFixed(2));
    }
    if (obj.pathData) {
      obj.pathData = {
        ...obj.pathData,
        points: obj.pathData.points.map((pt) => ({
          ...pt,
          x: pt.x * sx,
          y: pt.y * sy,
          inHandle: pt.inHandle ? { dx: pt.inHandle.dx * sx, dy: pt.inHandle.dy * sy } : undefined,
          outHandle: pt.outHandle ? { dx: pt.outHandle.dx * sx, dy: pt.outHandle.dy * sy } : undefined,
        })),
      };
    }
    return;
  }

  if (params.mode === 'reflect') {
    const axis = params.reflectAxis ?? 'vertical';
    const cx = obj.x + obj.width / 2;
    const cy = obj.y + obj.height / 2;
    if (axis === 'vertical') {
      const newCx = selectionCenter.x - (cx - selectionCenter.x);
      obj.x = Math.round(newCx - obj.width / 2);
      obj.scaleX = (obj.scaleX ?? 1) * -1;
    } else if (axis === 'horizontal') {
      const newCy = selectionCenter.y - (cy - selectionCenter.y);
      obj.y = Math.round(newCy - obj.height / 2);
      obj.scaleY = (obj.scaleY ?? 1) * -1;
    } else {
      const deg = Number(params.reflectAngleDeg) || 45;
      obj.rotation = Number((((obj.rotation || 0) + deg * 2) % 360).toFixed(2));
      obj.scaleX = (obj.scaleX ?? 1) * -1;
    }
    return;
  }

  if (params.mode === 'shear') {
    const sx = Number(params.skewXDeg) || 0;
    const sy = Number(params.skewYDeg) || 0;
    obj.skewX = Number(((obj.skewX || 0) + sx).toFixed(2));
    obj.skewY = Number(((obj.skewY || 0) + sy).toFixed(2));
  }
}

export const SHAPE_DIALOG_LABELS: Partial<Record<ToolId, string>> = {
  rect: 'Rectangle',
  'rounded-rect': 'Rounded Rectangle',
  ellipse: 'Ellipse',
  polygon: 'Polygon',
  star: 'Star',
  line: 'Line Segment',
  arc: 'Arc Segment',
  spiral: 'Spiral',
};
