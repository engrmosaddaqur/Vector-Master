import {
  Artboard,
  GradientDef,
  Layer,
  PaintStyle,
  StrokeStyle,
  SwatchItem,
  UnitType,
  VectorDocument,
  VectorObject,
  VectorObjectType,
} from './types';
import { BUILTIN_ACTIONS } from './actionsEngine';
import { BUILTIN_GRAPHIC_STYLES } from './appearanceStackEngine';
import { BUILTIN_PATTERNS } from './patternEngine';
import { nextId } from './pathEngine';

export const DEFAULT_SWATCHES: SwatchItem[] = [
  { id: 'sw_black', name: 'Obsidian Black', color: '#0F172A' },
  { id: 'sw_white', name: 'Pure White', color: '#FFFFFF' },
  { id: 'sw_slate', name: 'Cool Slate', color: '#64748B' },
  { id: 'sw_sky', name: 'Studio Sky', color: '#0EA5E9' },
  { id: 'sw_indigo', name: 'Deep Indigo', color: '#4F46E5' },
  { id: 'sw_emerald', name: 'Emerald', color: '#10B981' },
  { id: 'sw_amber', name: 'Amber Gold', color: '#F59E0B' },
  { id: 'sw_coral', name: 'Coral Red', color: '#EF4444' },
  { id: 'sw_rose', name: 'Rose Crimson', color: '#E11D48' },
  { id: 'sw_teal', name: 'Ocean Teal', color: '#14B8A6' },
  { id: 'sw_violet', name: 'Royal Violet', color: '#8B5CF6' },
  { id: 'sw_sand', name: 'Warm Sand', color: '#FDE68A' },
];

export const DEFAULT_GRADIENTS: Record<string, GradientDef> = {
  grad_sky_ocean: {
    id: 'grad_sky_ocean',
    name: 'Sky to Ocean',
    type: 'linear',
    angle: 135,
    stops: [
      { id: 'st_1', offset: 0, color: '#38BDF8', opacity: 1 },
      { id: 'st_2', offset: 1, color: '#1D4ED8', opacity: 1 },
    ],
  },
  grad_sunset_warm: {
    id: 'grad_sunset_warm',
    name: 'Sunset Amber',
    type: 'linear',
    angle: 120,
    stops: [
      { id: 'st_3', offset: 0, color: '#F59E0B', opacity: 1 },
      { id: 'st_4', offset: 1, color: '#E11D48', opacity: 1 },
    ],
  },
  grad_emerald_mint: {
    id: 'grad_emerald_mint',
    name: 'Emerald Mint',
    type: 'linear',
    angle: 90,
    stops: [
      { id: 'st_5', offset: 0, color: '#34D399', opacity: 1 },
      { id: 'st_6', offset: 1, color: '#0F766E', opacity: 1 },
    ],
  },
  grad_metallic_steel: {
    id: 'grad_metallic_steel',
    name: 'Brushed Steel',
    type: 'linear',
    angle: 180,
    stops: [
      { id: 'st_7', offset: 0, color: '#E2E8F0', opacity: 1 },
      { id: 'st_8', offset: 0.5, color: '#94A3B8', opacity: 1 },
      { id: 'st_9', offset: 1, color: '#334155', opacity: 1 },
    ],
  },
  grad_radial_spotlight: {
    id: 'grad_radial_spotlight',
    name: 'Radial Glow',
    type: 'radial',
    angle: 0,
    cx: 0.5,
    cy: 0.5,
    r: 0.65,
    stops: [
      { id: 'st_10', offset: 0, color: '#FDE047', opacity: 1 },
      { id: 'st_11', offset: 1, color: '#EA580C', opacity: 1 },
    ],
  },
};

export function createDefaultStroke(overrides?: Partial<StrokeStyle>): StrokeStyle {
  return {
    type: 'solid',
    color: '#0F172A',
    width: 2,
    dashArray: [],
    lineCap: 'round',
    lineJoin: 'round',
    miterLimit: 4,
    startArrow: 'none',
    endArrow: 'none',
    ...overrides,
  };
}

export function createDefaultFill(overrides?: Partial<PaintStyle>): PaintStyle {
  return {
    type: 'solid',
    color: '#38BDF8',
    ...overrides,
  };
}

export function createVectorObject(
  type: VectorObjectType,
  layerId: string,
  overrides: Partial<VectorObject> = {}
): VectorObject {
  const id = overrides.id ?? nextId('obj');
  const labelMap: Record<VectorObjectType, string> = {
    rect: 'Rectangle',
    ellipse: 'Ellipse',
    polygon: 'Polygon',
    star: 'Star',
    line: 'Line',
    path: 'Path',
    text: 'Text',
    image: 'Image',
    group: 'Group',
  };
  return {
    id,
    name: overrides.name ?? labelMap[type],
    type,
    layerId,
    parentId: null,
    x: 100,
    y: 100,
    width: 120,
    height: 120,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    skewY: 0,
    fill: type === 'line' ? createDefaultFill({ type: 'none' }) : createDefaultFill(),
    stroke: createDefaultStroke(type === 'text' ? { type: 'none', width: 0 } : {}),
    opacity: 1,
    blendMode: 'normal',
    effects: {},
    visible: true,
    locked: false,
    ...overrides,
  };
}

export function pxToUnit(px: number, unit: UnitType): number {
  if (unit === 'px') return Math.round(px * 100) / 100;
  if (unit === 'pt') return Math.round(px * 0.75 * 100) / 100;
  if (unit === 'in') return Math.round((px / 96) * 100) / 100;
  if (unit === 'mm') return Math.round(((px / 96) * 25.4) * 100) / 100;
  return px;
}

export function unitToPx(val: number, unit: UnitType): number {
  if (unit === 'px') return Math.round(val);
  if (unit === 'pt') return Math.round(val / 0.75);
  if (unit === 'in') return Math.round(val * 96);
  if (unit === 'mm') return Math.round((val / 25.4) * 96);
  return Math.round(val);
}

export function createNewDocument(options?: {
  name?: string;
  width?: number;
  height?: number;
  units?: UnitType;
  colorMode?: 'RGB' | 'CMYK';
  resolution?: number;
  bleed?: number;
  background?: string;
  artboardCount?: number;
  starterContent?: boolean;
}): VectorDocument {
  const now = new Date().toISOString();
  const artboardId = nextId('ab');
  const layerId = nextId('lyr');
  const width = options?.width ?? 1080;
  const height = options?.height ?? 1080;
  const abCount = Math.max(1, Math.min(12, options?.artboardCount ?? 1));

  const artboards: Artboard[] = Array.from({ length: abCount }, (_, idx) => ({
    id: idx === 0 ? artboardId : nextId('ab'),
    name: `Artboard ${idx + 1}`,
    x: idx * (width + 100),
    y: 0,
    width,
    height,
    background: options?.background ?? 'white',
  }));
  const artboard = artboards[0];

  const layer: Layer = {
    id: layerId,
    name: 'Layer 1',
    visible: true,
    locked: false,
    color: '#38BDF8',
    expanded: true,
    objectIds: [],
  };

  const objects: Record<string, VectorObject> = {};

  if (options?.starterContent) {
    // Provide a crisp starter graphic composition on first launch so users can immediately inspect & edit
    const cardBg = createVectorObject('rect', layerId, {
      name: 'Backdrop Card',
      x: Math.round(width * 0.14),
      y: Math.round(height * 0.14),
      width: Math.round(width * 0.72),
      height: Math.round(height * 0.72),
      rx: 28,
      ry: 28,
      fill: { type: 'solid', color: '#0F172A' },
      stroke: createDefaultStroke({ type: 'none', width: 0 }),
    });
    const circleAccent = createVectorObject('ellipse', layerId, {
      name: 'Gradient Emblem',
      x: Math.round(width * 0.28),
      y: Math.round(height * 0.24),
      width: Math.round(width * 0.44),
      height: Math.round(width * 0.44),
      fill: { type: 'gradient', color: '#38BDF8', gradientId: 'grad_sky_ocean' },
      stroke: createDefaultStroke({ type: 'none', width: 0 }),
    });
    const starBadge = createVectorObject('star', layerId, {
      name: 'Vector Star',
      x: Math.round(width * 0.42),
      y: Math.round(height * 0.38),
      width: Math.round(width * 0.16),
      height: Math.round(width * 0.16),
      spikes: 5,
      innerRadiusRatio: 0.46,
      fill: { type: 'solid', color: '#FFFFFF' },
      stroke: createDefaultStroke({ type: 'none', width: 0 }),
    });
    const headline = createVectorObject('text', layerId, {
      name: 'Headline',
      x: Math.round(width * 0.22),
      y: Math.round(height * 0.72),
      width: Math.round(width * 0.56),
      height: 54,
      text: 'VECTOR MASTER',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: Math.max(24, Math.round(width * 0.045)),
      fontWeight: 700,
      textAlign: 'center',
      letterSpacing: 3,
      fill: { type: 'solid', color: '#F8FAFC' },
    });
    const subline = createVectorObject('text', layerId, {
      name: 'Tagline',
      x: Math.round(width * 0.24),
      y: Math.round(height * 0.79),
      width: Math.round(width * 0.52),
      height: 32,
      text: 'Create. Design. Illustrate.',
      fontFamily: 'DM Sans',
      fontSize: Math.max(14, Math.round(width * 0.022)),
      fontWeight: 500,
      textAlign: 'center',
      fill: { type: 'solid', color: '#94A3B8' },
    });

    objects[cardBg.id] = cardBg;
    objects[circleAccent.id] = circleAccent;
    objects[starBadge.id] = starBadge;
    objects[headline.id] = headline;
    objects[subline.id] = subline;
    layer.objectIds = [cardBg.id, circleAccent.id, starBadge.id, headline.id, subline.id];
  }

  return {
    version: '1.0',
    id: nextId('doc'),
    name: options?.name ?? 'Untitled Illustration',
    createdAt: now,
    updatedAt: now,
    units: options?.units ?? 'px',
    colorMode: options?.colorMode ?? 'RGB',
    iccProfile: options?.colorMode === 'CMYK' ? 'swop-v2' : 'srgb',
    resolution: options?.resolution ?? 300,
    bleed: options?.bleed ?? 0,
    artboards,
    activeArtboardId: artboardId,
    layers: [layer],
    activeLayerId: layerId,
    objects,
    gradients: structuredClone(DEFAULT_GRADIENTS),
    patterns: structuredClone(BUILTIN_PATTERNS),
    graphicStyles: structuredClone(BUILTIN_GRAPHIC_STYLES),
    textStyles: [
      {
        id: 'ts_h1',
        name: 'Display Headline',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 42,
        fontWeight: 700,
        fontStyle: 'normal',
        letterSpacing: -0.5,
        lineHeight: 1.15,
        color: '#0F172A',
      },
      {
        id: 'ts_body',
        name: 'Editorial Body',
        fontFamily: 'DM Sans',
        fontSize: 16,
        fontWeight: 400,
        fontStyle: 'normal',
        letterSpacing: 0,
        lineHeight: 1.5,
        color: '#334155',
      },
    ],
    actions: structuredClone(BUILTIN_ACTIONS),
    swatches: structuredClone(DEFAULT_SWATCHES),
    guides: [],
    gridSize: 20,
    gridSubdivisions: 4,
  };
}

export function getSelectionBounds(objs: VectorObject[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  if (objs.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const o of objs) {
    minX = Math.min(minX, o.x);
    minY = Math.min(minY, o.y);
    maxX = Math.max(maxX, o.x + o.width);
    maxY = Math.max(maxY, o.y + o.height);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type AlignTargetMode = 'selection' | 'artboard' | 'keyObject';
export type DistributeMode = 'horizontal' | 'vertical';

export function computeAlignedPositions(
  objs: VectorObject[],
  mode: AlignMode,
  targetBounds: { x: number; y: number; width: number; height: number },
  keyObjectId?: string | null
): Record<string, { x: number; y: number }> {
  const updates: Record<string, { x: number; y: number }> = {};
  for (const o of objs) {
    if (keyObjectId && o.id === keyObjectId) {
      updates[o.id] = { x: o.x, y: o.y };
      continue;
    }
    let x = o.x;
    let y = o.y;
    if (mode === 'left') x = targetBounds.x;
    if (mode === 'center') x = targetBounds.x + (targetBounds.width - o.width) / 2;
    if (mode === 'right') x = targetBounds.x + targetBounds.width - o.width;
    if (mode === 'top') y = targetBounds.y;
    if (mode === 'middle') y = targetBounds.y + (targetBounds.height - o.height) / 2;
    if (mode === 'bottom') y = targetBounds.y + targetBounds.height - o.height;
    updates[o.id] = { x, y };
  }
  return updates;
}

export function computeDistributedPositions(
  objs: VectorObject[],
  mode: DistributeMode
): Record<string, { x: number; y: number }> {
  const updates: Record<string, { x: number; y: number }> = {};
  if (objs.length < 3) return updates;

  if (mode === 'horizontal') {
    const sorted = [...objs].sort((a, b) => a.x - b.x);
    const minX = sorted[0].x;
    const maxRight = Math.max(...sorted.map((o) => o.x + o.width));
    const totalWidths = sorted.reduce((acc, o) => acc + o.width, 0);
    const gap = (maxRight - minX - totalWidths) / (sorted.length - 1);
    let cursor = minX;
    for (const o of sorted) {
      updates[o.id] = { x: cursor, y: o.y };
      cursor += o.width + gap;
    }
  } else {
    const sorted = [...objs].sort((a, b) => a.y - b.y);
    const minY = sorted[0].y;
    const maxBottom = Math.max(...sorted.map((o) => o.y + o.height));
    const totalHeights = sorted.reduce((acc, o) => acc + o.height, 0);
    const gap = (maxBottom - minY - totalHeights) / (sorted.length - 1);
    let cursor = minY;
    for (const o of sorted) {
      updates[o.id] = { x: o.x, y: cursor };
      cursor += o.height + gap;
    }
  }
  return updates;
}

/**
 * Distributes objects along horizontal or vertical axis with an exact gap (in px).
 * When a keyObjectId is provided, that object remains pinned and neighbors pack around it.
 */
export function computeDistributedSpacingPositions(
  objs: VectorObject[],
  mode: DistributeMode,
  spacingPx: number,
  keyObjectId?: string | null
): Record<string, { x: number; y: number }> {
  const updates: Record<string, { x: number; y: number }> = {};
  if (objs.length < 2) return updates;
  const gap = Number.isFinite(spacingPx) ? spacingPx : 0;

  if (mode === 'horizontal') {
    const sorted = [...objs].sort((a, b) => a.x - b.x);
    const keyIdx = keyObjectId ? sorted.findIndex((o) => o.id === keyObjectId) : -1;
    if (keyIdx >= 0) {
      updates[sorted[keyIdx].id] = { x: sorted[keyIdx].x, y: sorted[keyIdx].y };
      // Pack items to the right of key object
      let cursor = sorted[keyIdx].x + sorted[keyIdx].width + gap;
      for (let i = keyIdx + 1; i < sorted.length; i++) {
        updates[sorted[i].id] = { x: cursor, y: sorted[i].y };
        cursor += sorted[i].width + gap;
      }
      // Pack items to the left of key object
      let leftCursor = sorted[keyIdx].x - gap;
      for (let i = keyIdx - 1; i >= 0; i--) {
        const nextX = leftCursor - sorted[i].width;
        updates[sorted[i].id] = { x: nextX, y: sorted[i].y };
        leftCursor = nextX - gap;
      }
    } else {
      let cursor = sorted[0].x;
      for (const o of sorted) {
        updates[o.id] = { x: cursor, y: o.y };
        cursor += o.width + gap;
      }
    }
  } else {
    const sorted = [...objs].sort((a, b) => a.y - b.y);
    const keyIdx = keyObjectId ? sorted.findIndex((o) => o.id === keyObjectId) : -1;
    if (keyIdx >= 0) {
      updates[sorted[keyIdx].id] = { x: sorted[keyIdx].x, y: sorted[keyIdx].y };
      let cursor = sorted[keyIdx].y + sorted[keyIdx].height + gap;
      for (let i = keyIdx + 1; i < sorted.length; i++) {
        updates[sorted[i].id] = { x: sorted[i].x, y: cursor };
        cursor += sorted[i].height + gap;
      }
      let topCursor = sorted[keyIdx].y - gap;
      for (let i = keyIdx - 1; i >= 0; i--) {
        const nextY = topCursor - sorted[i].height;
        updates[sorted[i].id] = { x: sorted[i].x, y: nextY };
        topCursor = nextY - gap;
      }
    } else {
      let cursor = sorted[0].y;
      for (const o of sorted) {
        updates[o.id] = { x: o.x, y: cursor };
        cursor += o.height + gap;
      }
    }
  }
  return updates;
}

