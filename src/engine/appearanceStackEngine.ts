import { applyWarpEnvelopeToPath } from './advancedToolsEngine';
import {
  applyEnvelopeDistortToPath,
  compute3DInflateLayers,
  compute3DRevolveFacets,
} from './universalStudioEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import {
  applyPuckerBloatToPath,
  applyRoughenToPath,
  applyTwistToPath,
  applyZigZagToPath,
} from './pathEffectsEngine';
import {
  buildVariableWidthOutlinePathData,
  nextId,
  normalizePathToOrigin,
  offsetPathData,
  pathDataToSvgD,
  samplePathToPolyline,
  shapeToPathData,
} from './pathEngine';
import { mixHexColors, normalizeHex } from './colorEngine';
import { buildBrushRenderPaths } from './brushEngine';
import {
  GraphicStyleDef,
  LiveAppearanceEffect,
  PathData,
  Point2D,
  VectorObject,
} from './types';

export interface ExtrudedFacet {
  d: string;
  fill: string;
  opacity: number;
}

export interface EvaluatedAppearanceResult {
  primaryPath: PathData;
  transformCopies: Array<{
    dx: number;
    dy: number;
    scaleX: number;
    scaleY: number;
    rotate: number;
    opacity: number;
  }>;
  extrudeFacets: ExtrudedFacet[];
  extrudeFrontOffset: Point2D;
}

function applySingleLiveEffectToPath(pd: PathData, eff: LiveAppearanceEffect): PathData {
  if (!eff.enabled) return pd;
  switch (eff.type) {
    case 'offset-path':
      return offsetPathData(pd, eff.offset);
    case 'zigzag':
      return applyZigZagToPath(pd, eff.amount, eff.detail, eff.smooth);
    case 'roughen':
      return applyRoughenToPath(pd, eff.amount, eff.detail, eff.seed, eff.smooth);
    case 'pucker-bloat':
      return applyPuckerBloatToPath(pd, eff.amount);
    case 'twist':
      return applyTwistToPath(pd, eff.amount);
    case 'warp':
      return applyWarpEnvelopeToPath(pd, eff.preset, eff.bend);
    default:
      return pd;
  }
}

export function compute3DExtrudeFacets(
  pd: PathData,
  baseFillColor: string,
  depth: number,
  angleDeg: number,
  pitchDeg: number,
  shadeIntensity: number
): { facets: ExtrudedFacet[]; frontOffset: Point2D } {
  const poly = samplePathToPolyline(pd, 10);
  if (poly.length < 3 || depth <= 0) {
    return { facets: [], frontOffset: { x: 0, y: 0 } };
  }
  const rad = (angleDeg * Math.PI) / 180;
  const pitchScale = Math.max(0.15, Math.cos((pitchDeg * Math.PI) / 180));
  const vx = Math.cos(rad) * depth;
  const vy = Math.sin(rad) * depth * pitchScale;
  const safeBase = normalizeHex(baseFillColor || '#38BDF8');
  const darkSide = mixHexColors(safeBase, '#090D16', Math.max(0.25, Math.min(0.85, 0.45 + shadeIntensity * 0.4)));
  const midSide = mixHexColors(safeBase, '#1E293B', Math.max(0.12, Math.min(0.6, 0.25 + shadeIntensity * 0.25)));

  const facets: ExtrudedFacet[] = [];
  const count = pd.closed ? poly.length : poly.length - 1;
  for (let i = 0; i < count; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    // Edge normal brightness modulation
    const len = Math.hypot(ex, ey) || 1;
    const nx = -ey / len;
    const ny = ex / len;
    const lightDot = nx * -0.6 + ny * -0.8;
    const fill = lightDot > 0 ? midSide : darkSide;
    const d = `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)} L ${(b.x + vx).toFixed(2)} ${(b.y + vy).toFixed(2)} L ${(a.x + vx).toFixed(2)} ${(a.y + vy).toFixed(2)} Z`;
    facets.push({ d, fill, opacity: 0.96 });
  }
  return { facets, frontOffset: { x: 0, y: 0 } };
}

/**
 * Non-destructively evaluates an object's liveEffects stack in order.
 */
export function evaluateObjectAppearanceStack(obj: VectorObject): EvaluatedAppearanceResult {
  let currentPath = shapeToPathData(obj);
  if (obj.envelopeDistort?.enabled) {
    currentPath = applyEnvelopeDistortToPath(currentPath, obj.envelopeDistort);
  }
  const transformCopies: EvaluatedAppearanceResult['transformCopies'] = [];
  let extrudeFacets: ExtrudedFacet[] = [];
  let extrudeFrontOffset: Point2D = { x: 0, y: 0 };

  const stack = obj.liveEffects ?? [];
  for (const eff of stack) {
    if (!eff.enabled) continue;
    const baseShadeColor = obj.fill.type === 'none' ? obj.stroke.color || '#38BDF8' : obj.fill.color;
    if (eff.type === 'transform') {
      const copies = Math.max(1, Math.min(24, Math.round(eff.copies ?? 1)));
      for (let c = 1; c <= copies; c++) {
        transformCopies.push({
          dx: eff.dx * c,
          dy: eff.dy * c,
          scaleX: Math.pow(eff.scaleX || 1, c),
          scaleY: Math.pow(eff.scaleY || 1, c),
          rotate: eff.rotate * c,
          opacity: Math.max(0.12, 1 - (c - 1) * (0.65 / Math.max(1, copies))),
        });
      }
    } else if (eff.type === '3d-extrude') {
      const res = compute3DExtrudeFacets(
        currentPath,
        baseShadeColor,
        eff.depth,
        eff.angleDeg,
        eff.pitchDeg,
        eff.shadeIntensity
      );
      extrudeFacets = [...extrudeFacets, ...res.facets];
      extrudeFrontOffset = res.frontOffset;
    } else if (eff.type === '3d-revolve') {
      const facets = compute3DRevolveFacets(
        currentPath,
        baseShadeColor,
        eff.angleDeg,
        eff.axisOffset,
        eff.segments,
        eff.shadeIntensity
      );
      extrudeFacets = [...extrudeFacets, ...facets];
    } else if (eff.type === '3d-inflate') {
      const facets = compute3DInflateLayers(
        currentPath,
        baseShadeColor,
        eff.depth,
        eff.volume,
        eff.angleDeg,
        eff.shadeIntensity
      );
      extrudeFacets = [...extrudeFacets, ...facets];
    } else {
      currentPath = applySingleLiveEffectToPath(currentPath, eff);
    }
  }

  return {
    primaryPath: currentPath,
    transformCopies,
    extrudeFacets,
    extrudeFrontOffset,
  };
}

/**
 * Expands liveEffects, brush strokes, and variable width profiles into editable geometry.
 */
export function expandAppearanceToVectorObjects(obj: VectorObject): VectorObject[] {
  const evaluated = evaluateObjectAppearanceStack(obj);
  const results: VectorObject[] = [];

  const norm = normalizePathToOrigin(evaluated.primaryPath);
  const expandedMain = createVectorObject('path', obj.layerId, {
    name: `${obj.name} (Expanded)`,
    x: obj.x + norm.offsetX,
    y: obj.y + norm.offsetY,
    width: norm.width,
    height: norm.height,
    rotation: obj.rotation,
    scaleX: obj.scaleX,
    scaleY: obj.scaleY,
    skewX: obj.skewX,
    skewY: obj.skewY,
    fill: structuredClone(obj.fill),
    stroke: obj.stroke.brush && obj.stroke.brush.type !== 'none'
      ? createDefaultStroke({ type: 'none', width: 0 })
      : obj.stroke.widthProfile && obj.stroke.widthProfile.length >= 2
        ? createDefaultStroke({ type: 'none', width: 0 })
        : structuredClone(obj.stroke),
    opacity: obj.opacity,
    blendMode: obj.blendMode,
    effects: structuredClone(obj.effects),
    pathData: norm.normalized,
  });

  // Add extruded side facets if 3D extrude was active
  for (let i = 0; i < evaluated.extrudeFacets.length; i++) {
    const f = evaluated.extrudeFacets[i];
    // Convert quad M ... L ... Z into path
    const nums = f.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    if (nums.length >= 8) {
      const pd: PathData = {
        closed: true,
        points: [
          { id: nextId(), x: nums[0], y: nums[1], pointType: 'corner' },
          { id: nextId(), x: nums[2], y: nums[3], pointType: 'corner' },
          { id: nextId(), x: nums[4], y: nums[5], pointType: 'corner' },
          { id: nextId(), x: nums[6], y: nums[7], pointType: 'corner' },
        ],
      };
      const fn = normalizePathToOrigin(pd);
      results.push(
        createVectorObject('path', obj.layerId, {
          name: `${obj.name} Extrude ${i + 1}`,
          x: obj.x + fn.offsetX,
          y: obj.y + fn.offsetY,
          width: fn.width,
          height: fn.height,
          rotation: obj.rotation,
          fill: createDefaultFill({ color: f.fill }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
          opacity: obj.opacity * f.opacity,
          pathData: fn.normalized,
        })
      );
    }
  }

  results.push(expandedMain);

  // Convert brush or width profile into editable fill paths
  if (obj.stroke.type !== 'none' && obj.stroke.width > 0) {
    if (obj.stroke.brush && obj.stroke.brush.type !== 'none') {
      const brushShapes = buildBrushRenderPaths(evaluated.primaryPath, obj.stroke.brush, obj.stroke.width, obj.id);
      for (const b of brushShapes) {
        const bn = normalizePathToOrigin(b.pathData);
        results.push(
          createVectorObject('path', obj.layerId, {
            name: `${obj.name} Brush`,
            x: obj.x + bn.offsetX,
            y: obj.y + bn.offsetY,
            width: bn.width,
            height: bn.height,
            rotation: obj.rotation,
            fill: b.filled ? createDefaultFill({ color: obj.stroke.color }) : createDefaultFill({ type: 'none' }),
            stroke: b.filled ? createDefaultStroke({ type: 'none', width: 0 }) : createDefaultStroke({ color: obj.stroke.color, width: Math.max(1, obj.stroke.width * 0.25) }),
            opacity: obj.opacity * (b.opacity ?? 1),
            pathData: bn.normalized,
          })
        );
      }
    } else if (obj.stroke.widthProfile && obj.stroke.widthProfile.length >= 2) {
      const ribbon = buildVariableWidthOutlinePathData(evaluated.primaryPath, obj.stroke.width, obj.stroke.widthProfile);
      if (ribbon) {
        const rn = normalizePathToOrigin(ribbon);
        results.push(
          createVectorObject('path', obj.layerId, {
            name: `${obj.name} Width Ribbon`,
            x: obj.x + rn.offsetX,
            y: obj.y + rn.offsetY,
            width: rn.width,
            height: rn.height,
            rotation: obj.rotation,
            fill: createDefaultFill({ color: obj.stroke.color }),
            stroke: createDefaultStroke({ type: 'none', width: 0 }),
            opacity: obj.opacity,
            pathData: rn.normalized,
          })
        );
      }
    }
  }

  // Transform copies
  for (let c = 0; c < evaluated.transformCopies.length; c++) {
    const t = evaluated.transformCopies[c];
    results.push(
      createVectorObject('path', obj.layerId, {
        name: `${obj.name} Copy ${c + 1}`,
        x: expandedMain.x + t.dx,
        y: expandedMain.y + t.dy,
        width: expandedMain.width,
        height: expandedMain.height,
        rotation: expandedMain.rotation + t.rotate,
        scaleX: expandedMain.scaleX * t.scaleX,
        scaleY: expandedMain.scaleY * t.scaleY,
        fill: structuredClone(expandedMain.fill),
        stroke: structuredClone(expandedMain.stroke),
        opacity: expandedMain.opacity * t.opacity,
        pathData: structuredClone(norm.normalized),
      })
    );
  }

  void pathDataToSvgD;
  return results;
}

export const BUILTIN_GRAPHIC_STYLES: GraphicStyleDef[] = [
  {
    id: 'gs_editorial_card',
    name: 'Editorial Elevation',
    fill: { type: 'solid', color: '#FFFFFF' },
    stroke: { ...createDefaultStroke({ color: '#E2E8F0', width: 1.5, align: 'inside' }) },
    opacity: 1,
    blendMode: 'normal',
    effects: { dropShadow: { enabled: true, dx: 0, dy: 10, blur: 18, color: '#0F172A', opacity: 0.16 } },
  },
  {
    id: 'gs_neon_cyber',
    name: 'Electric Glow',
    fill: { type: 'solid', color: '#0F172A' },
    stroke: { ...createDefaultStroke({ color: '#38BDF8', width: 3 }) },
    opacity: 1,
    blendMode: 'normal',
    effects: { glow: { enabled: true, dx: 0, dy: 0, radius: 14, color: '#38BDF8', opacity: 0.9 } },
  },
  {
    id: 'gs_3d_badge',
    name: '3D Extruded Badge',
    fill: { type: 'solid', color: '#6366F1' },
    stroke: { ...createDefaultStroke({ color: '#EEF2FF', width: 2, align: 'inside' }) },
    opacity: 1,
    blendMode: 'normal',
    effects: {},
    liveEffects: [
      { id: 'fx_3d_default', enabled: true, type: '3d-extrude', depth: 18, bevel: 2, angleDeg: 45, pitchDeg: 35, shadeIntensity: 0.8 },
    ],
  },
  {
    id: 'gs_sketch_ink',
    name: 'Hand-Drawn Ink',
    fill: { type: 'solid', color: '#FEF3C7' },
    stroke: {
      ...createDefaultStroke({
        color: '#1E293B',
        width: 3,
        brush: { type: 'art', presetId: 'brush_charcoal', size: 1, spacing: 14 },
      }),
    },
    opacity: 1,
    blendMode: 'normal',
    effects: {},
    liveEffects: [
      { id: 'fx_rough_ink', enabled: true, type: 'roughen', amount: 2.5, detail: 4, smooth: true, seed: 42 },
    ],
  },
  {
    id: 'gs_foil_double',
    name: 'Double Foil Stamp',
    fill: { type: 'solid', color: '#F59E0B' },
    stroke: { ...createDefaultStroke({ color: '#78350F', width: 2.5, align: 'outside' }) },
    opacity: 1,
    blendMode: 'normal',
    effects: { innerShadow: { enabled: true, dx: 0, dy: 2, blur: 4, color: '#FEF3C7', opacity: 0.7 } },
    extraStrokes: [
      { id: 'es_foil', stroke: createDefaultStroke({ color: '#FDE68A', width: 1 }), opacity: 0.9 },
    ],
  },
  {
    id: 'gs_zig_sticker',
    name: 'Die-Cut Sticker',
    fill: { type: 'solid', color: '#EC4899' },
    stroke: { ...createDefaultStroke({ color: '#FFFFFF', width: 6, align: 'outside' }) },
    opacity: 1,
    blendMode: 'normal',
    effects: { dropShadow: { enabled: true, dx: 2, dy: 6, blur: 8, color: '#0F172A', opacity: 0.25 } },
    liveEffects: [
      { id: 'fx_zig_s', enabled: true, type: 'zigzag', amount: 5, detail: 5, smooth: true },
    ],
  },
];

export function extractGraphicStyleFromObject(obj: VectorObject, name: string): GraphicStyleDef {
  return {
    id: nextId('gs'),
    name: name.trim() || `${obj.name} Style`,
    fill: structuredClone(obj.fill),
    stroke: structuredClone(obj.stroke),
    opacity: obj.opacity,
    blendMode: obj.blendMode,
    effects: structuredClone(obj.effects),
    extraFills: obj.extraFills ? structuredClone(obj.extraFills) : undefined,
    extraStrokes: obj.extraStrokes ? structuredClone(obj.extraStrokes) : undefined,
    liveEffects: obj.liveEffects ? structuredClone(obj.liveEffects) : undefined,
  };
}
