import { createDefaultFill, createDefaultStroke } from './documentFactory';
import {
  applyCornerRadiusToPath,
  nextId,
  normalizePathToOrigin,
  offsetPathData,
  shapeToPathData,
} from './pathEngine';
import { ActionMacroDef, ActionStep, VectorDocument, VectorObject } from './types';

export const BUILTIN_ACTIONS: ActionMacroDef[] = [
  {
    id: 'act_sticker_cut',
    name: 'Die-Cut Sticker Prep',
    createdAt: '2026-01-01T00:00:00Z',
    steps: [
      { id: 's1', label: 'Round Corners 12px', commandId: 'round-corners', params: { radius: 12 } },
      { id: 's2', label: 'White Outer Stroke 8px', commandId: 'set-stroke', params: { color: '#FFFFFF', width: 8, align: 'outside' } },
      { id: 's3', label: 'Add Soft Shadow', commandId: 'add-shadow', params: { dx: 0, dy: 8, blur: 14, opacity: 0.25 } },
    ],
  },
  {
    id: 'act_blueprint_wire',
    name: 'Technical Wireframe',
    createdAt: '2026-01-01T00:00:00Z',
    steps: [
      { id: 's4', label: 'Remove Fill', commandId: 'set-fill-none' },
      { id: 's5', label: 'Sky Stroke 1.5px', commandId: 'set-stroke', params: { color: '#38BDF8', width: 1.5, align: 'center' } },
    ],
  },
  {
    id: 'act_badge_center',
    name: 'Center & Scale 125%',
    createdAt: '2026-01-01T00:00:00Z',
    steps: [
      { id: 's6', label: 'Scale 125%', commandId: 'scale', params: { factor: 1.25 } },
      { id: 's7', label: 'Center on Artboard', commandId: 'center-artboard' },
    ],
  },
];

function applyStepToObject(obj: VectorObject, step: ActionStep, doc: VectorDocument) {
  const p = step.params ?? {};
  switch (step.commandId) {
    case 'set-fill':
      obj.fill = createDefaultFill({ color: String(p.color ?? '#38BDF8') });
      break;
    case 'set-fill-none':
      obj.fill = { ...obj.fill, type: 'none' };
      break;
    case 'set-stroke':
      obj.stroke = createDefaultStroke({
        color: String(p.color ?? '#0F172A'),
        width: Number(p.width ?? 2),
        align: (p.align as 'center' | 'inside' | 'outside') ?? 'center',
      });
      break;
    case 'scale': {
      const f = Math.max(0.1, Number(p.factor ?? 1.2));
      const nextW = Math.max(2, obj.width * f);
      const nextH = Math.max(2, obj.height * f);
      obj.x += (obj.width - nextW) / 2;
      obj.y += (obj.height - nextH) / 2;
      obj.width = nextW;
      obj.height = nextH;
      if (obj.pathData) {
        obj.pathData.points = obj.pathData.points.map((pt) => ({
          ...pt,
          x: pt.x * f,
          y: pt.y * f,
          inHandle: pt.inHandle ? { dx: pt.inHandle.dx * f, dy: pt.inHandle.dy * f } : undefined,
          outHandle: pt.outHandle ? { dx: pt.outHandle.dx * f, dy: pt.outHandle.dy * f } : undefined,
        }));
      }
      break;
    }
    case 'rotate':
      obj.rotation = (obj.rotation + Number(p.angle ?? 45)) % 360;
      break;
    case 'round-corners': {
      const radius = Math.max(0, Number(p.radius ?? 12));
      if (obj.type === 'rect') {
        obj.rx = radius;
        obj.ry = radius;
      } else {
        const pd = obj.pathData ?? shapeToPathData(obj);
        const rounded = applyCornerRadiusToPath(pd, pd.points.map((_, idx) => idx), radius);
        const norm = normalizePathToOrigin(rounded);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
      }
      break;
    }
    case 'offset-path': {
      const off = Number(p.offset ?? 10);
      const pd = offsetPathData(shapeToPathData(obj), off);
      const norm = normalizePathToOrigin(pd);
      obj.type = 'path';
      obj.x += norm.offsetX;
      obj.y += norm.offsetY;
      obj.width = norm.width;
      obj.height = norm.height;
      obj.pathData = norm.normalized;
      break;
    }
    case 'add-shadow':
      obj.effects = {
        ...obj.effects,
        dropShadow: {
          enabled: true,
          dx: Number(p.dx ?? 0),
          dy: Number(p.dy ?? 6),
          blur: Number(p.blur ?? 12),
          color: String(p.color ?? '#0F172A'),
          opacity: Number(p.opacity ?? 0.25),
        },
      };
      break;
    case 'center-artboard': {
      const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
      if (ab) {
        obj.x = Math.round(ab.x + (ab.width - obj.width) / 2);
        obj.y = Math.round(ab.y + (ab.height - obj.height) / 2);
      }
      break;
    }
  }
}

export function executeActionMacroOnDoc(
  doc: VectorDocument,
  macro: ActionMacroDef,
  targetIds: string[]
): number {
  const ids = targetIds.length > 0 ? targetIds : Object.keys(doc.objects);
  let touched = 0;
  for (const id of ids) {
    const obj = doc.objects[id];
    if (!obj || obj.locked) continue;
    for (const step of macro.steps) {
      applyStepToObject(obj, step, doc);
    }
    touched++;
  }
  return touched;
}

export function createActionStep(commandId: string, label: string, params?: Record<string, unknown>): ActionStep {
  return {
    id: nextId('step'),
    commandId,
    label,
    params,
  };
}
