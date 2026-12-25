import { mixHexColors, normalizeHex } from './colorEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { computeCatmullRomHandles, applyWarpEnvelopeToPath } from './advancedToolsEngine';
import {
  generateBlendObjects,
  nextId,
  normalizePathToOrigin,
  pathDataToSvgD,
  samplePathToPolyline,
  shapeToPathData,
} from './pathEngine';
import {
  AnchorPoint,
  EnvelopeDistortConfig,
  GraphChartData,
  GraphChartType,
  IntertwineCrossing,
  LiquifyMode,
  PathData,
  Point2D,
  ScriptMacroDef,
  UnitType,
  VectorDocument,
  VectorObject,
} from './types';

// ============================================================================
// 1. LIVE PARAMETRIC REPEAT ENGINE (RADIAL, MIRROR, GRID)
// ============================================================================

export interface RepeatInstanceTransform {
  index: number;
  translateX: number;
  translateY: number;
  rotateDeg: number;
  scaleX: number;
  scaleY: number;
  pivotX: number;
  pivotY: number;
}

/**
 * Computes live parametric instance transforms relative to the repeat group's local box.
 */
export function computeRepeatInstanceTransforms(group: VectorObject): RepeatInstanceTransform[] {
  const mode = group.repeatMode ?? 'none';
  if (mode === 'none') return [];

  const cx = Math.max(1, group.width) / 2;
  const cy = Math.max(1, group.height) / 2;

  if (mode === 'radial') {
    const count = Math.max(2, Math.min(36, Math.round(group.repeatCount ?? 6)));
    const radius = group.repeatRadius ?? Math.max(48, Math.round(Math.max(group.width, group.height) * 0.75));
    const offsetDeg = group.repeatAngleOffset ?? 0;
    const out: RepeatInstanceTransform[] = [];
    for (let i = 0; i < count; i++) {
      const deg = offsetDeg + (360 / count) * i;
      const rad = (deg * Math.PI) / 180;
      const tx = Math.cos(rad) * radius;
      const ty = Math.sin(rad) * radius;
      out.push({
        index: i,
        translateX: Number(tx.toFixed(2)),
        translateY: Number(ty.toFixed(2)),
        rotateDeg: Number((deg + 90).toFixed(2)),
        scaleX: 1,
        scaleY: 1,
        pivotX: cx,
        pivotY: cy,
      });
    }
    return out;
  }

  if (mode === 'mirror') {
    const gap = group.repeatMirrorGap ?? 24;
    const axisAngle = group.repeatMirrorAngle ?? 0;
    const rad = (axisAngle * Math.PI) / 180;
    const axisShiftX = Math.cos(rad) * (group.width + gap);
    const axisShiftY = Math.sin(rad) * (group.width + gap);
    return [
      {
        index: 0,
        translateX: 0,
        translateY: 0,
        rotateDeg: 0,
        scaleX: 1,
        scaleY: 1,
        pivotX: cx,
        pivotY: cy,
      },
      {
        index: 1,
        translateX: Number(axisShiftX.toFixed(2)),
        translateY: Number(axisShiftY.toFixed(2)),
        rotateDeg: Number((axisAngle * 2).toFixed(2)),
        scaleX: -1,
        scaleY: 1,
        pivotX: cx,
        pivotY: cy,
      },
    ];
  }

  // Grid mode
  const rows = Math.max(1, Math.min(8, Math.round(group.repeatGridRows ?? 2)));
  const cols = Math.max(1, Math.min(8, Math.round(group.repeatGridCols ?? 3)));
  const gapX = group.repeatGridGapX ?? 20;
  const gapY = group.repeatGridGapY ?? 20;
  const out: RepeatInstanceTransform[] = [];
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        index: idx++,
        translateX: Number((c * (group.width + gapX)).toFixed(2)),
        translateY: Number((r * (group.height + gapY)).toFixed(2)),
        rotateDeg: 0,
        scaleX: 1,
        scaleY: 1,
        pivotX: cx,
        pivotY: cy,
      });
    }
  }
  return out;
}

/**
 * Expands a live Repeat group into editable standalone vector copies on the canvas.
 */
export function expandRepeatGroupToObjects(
  doc: VectorDocument,
  group: VectorObject
): VectorObject[] {
  const transforms = computeRepeatInstanceTransforms(group);
  const childIds = group.childrenIds ?? [];
  const children = childIds.map((id) => doc.objects[id]).filter(Boolean);
  if (transforms.length === 0 || children.length === 0) return [];

  const created: VectorObject[] = [];
  for (const inst of transforms) {
    for (const child of children) {
      const clone = structuredClone(child);
      clone.id = nextId('obj');
      clone.parentId = null;
      clone.name = `${child.name} #${inst.index + 1}`;
      const localCx = child.x + child.width / 2 - inst.pivotX;
      const localCy = child.y + child.height / 2 - inst.pivotY;
      const scaledX = localCx * inst.scaleX;
      const scaledY = localCy * inst.scaleY;
      const rad = (inst.rotateDeg * Math.PI) / 180;
      const rx = scaledX * Math.cos(rad) - scaledY * Math.sin(rad);
      const ry = scaledX * Math.sin(rad) + scaledY * Math.cos(rad);
      const finalCx = group.x + inst.pivotX + inst.translateX + rx;
      const finalCy = group.y + inst.pivotY + inst.translateY + ry;
      clone.x = Number((finalCx - child.width / 2).toFixed(2));
      clone.y = Number((finalCy - child.height / 2).toFixed(2));
      clone.rotation = Number(((child.rotation || 0) + inst.rotateDeg).toFixed(2));
      clone.scaleX = (child.scaleX || 1) * inst.scaleX;
      clone.scaleY = (child.scaleY || 1) * inst.scaleY;
      created.push(clone);
    }
  }
  return created;
}

// ============================================================================
// 2. VECTOR INTERTWINE CROSSING DETECTOR
// ============================================================================

function segIntersect2D(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): Point2D | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom;
  const u = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom;
  if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) {
    return {
      x: Number((a1.x + t * dax).toFixed(2)),
      y: Number((a1.y + t * day).toFixed(2)),
    };
  }
  return null;
}

/**
 * Finds geometric crossings between children of an Intertwine group in group-local coordinates.
 */
export function detectGroupPathCrossings(
  doc: VectorDocument,
  group: VectorObject,
  defaultRadius = 18
): IntertwineCrossing[] {
  const childIds = group.childrenIds ?? [];
  if (childIds.length < 2) return [];
  const children = childIds.map((id) => doc.objects[id]).filter(Boolean);
  const polys = children.map((c) => {
    const pd = shapeToPathData(c);
    return samplePathToPolyline(pd, 10).map((pt) => ({
      x: c.x + pt.x,
      y: c.y + pt.y,
    }));
  });

  const crossings: IntertwineCrossing[] = [];
  for (let i = 0; i < children.length; i++) {
    for (let j = i + 1; j < children.length; j++) {
      const pa = polys[i];
      const pb = polys[j];
      for (let sa = 0; sa < pa.length - 1; sa++) {
        for (let sb = 0; sb < pb.length - 1; sb++) {
          const hit = segIntersect2D(pa[sa], pa[sa + 1], pb[sb], pb[sb + 1]);
          if (hit) {
            const tooClose = crossings.some((c) => Math.hypot(c.x - hit.x, c.y - hit.y) < defaultRadius * 1.15);
            if (!tooClose) {
              // Alternate over/under weave naturally across sequential crossings
              const frontChild = crossings.length % 2 === 0 ? children[i].id : children[j].id;
              crossings.push({
                id: nextId('cr'),
                x: hit.x,
                y: hit.y,
                radius: defaultRadius,
                frontChildId: frontChild,
              });
            }
          }
        }
      }
    }
  }
  return crossings.slice(0, 24);
}

// ============================================================================
// 3. LIVE BLEND ALONG CUSTOM SPINE ENGINE
// ============================================================================

export function samplePathAtNormalizedArcLength(
  pd: PathData,
  tNorm: number
): { point: Point2D; tangentDeg: number } {
  const poly = samplePathToPolyline(pd, 16);
  if (poly.length === 0) return { point: { x: 0, y: 0 }, tangentDeg: 0 };
  if (poly.length === 1) return { point: poly[0], tangentDeg: 0 };
  const pts = pd.closed ? [...poly, poly[0]] : poly;
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(d);
    total += d;
  }
  if (total < 1e-4) return { point: pts[0], tangentDeg: 0 };
  const target = Math.max(0, Math.min(1, tNorm)) * total;
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    const sl = segLens[i];
    if (acc + sl >= target || i === segLens.length - 1) {
      const localT = sl > 1e-6 ? Math.max(0, Math.min(1, (target - acc) / sl)) : 0;
      const a = pts[i];
      const b = pts[i + 1];
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      return {
        point: {
          x: a.x + (b.x - a.x) * localT,
          y: a.y + (b.y - a.y) * localT,
        },
        tangentDeg: Number(angle.toFixed(2)),
      };
    }
    acc += sl;
  }
  return { point: pts[pts.length - 1], tangentDeg: 0 };
}

export function generateBlendObjectsAlongSpine(
  objA: VectorObject,
  objB: VectorObject,
  spineObj: VectorObject | null,
  steps: number,
  layerId: string,
  options: { alignToPath?: boolean; reverseOrder?: boolean } = {}
): VectorObject[] {
  const first = options.reverseOrder ? objB : objA;
  const second = options.reverseOrder ? objA : objB;
  const baseSteps = generateBlendObjects(first, second, steps, layerId);
  if (!spineObj) return baseSteps;

  const spineLocal = shapeToPathData(spineObj);
  const count = baseSteps.length;
  return baseSteps.map((stepObj, idx) => {
    const t = (idx + 1) / (count + 1);
    const sampled = samplePathAtNormalizedArcLength(spineLocal, t);
    const worldCx = spineObj.x + sampled.point.x;
    const worldCy = spineObj.y + sampled.point.y;
    return {
      ...stepObj,
      x: Number((worldCx - stepObj.width / 2).toFixed(2)),
      y: Number((worldCy - stepObj.height / 2).toFixed(2)),
      rotation: options.alignToPath ? sampled.tangentDeg : stepObj.rotation,
      blendGroup: {
        steps,
        sourceAId: objA.id,
        sourceBId: objB.id,
        spinePathId: spineObj.id,
        alignToPath: Boolean(options.alignToPath),
        reverseOrder: Boolean(options.reverseOrder),
      },
    };
  });
}

// ============================================================================
// 4. DATA-DRIVEN GRAPHING ENGINE (7 CHART TYPES + CSV/TSV PARSER)
// ============================================================================

export function parseDelimitedGraphData(raw: string): {
  labels: string[];
  values: number[];
  multiSeries: number[][];
  seriesNames: string[];
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 1 && !lines[0].includes('\t')) {
    const nums = lines[0]
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    const safe = nums.length >= 2 ? nums : [42, 72, 56, 94];
    return {
      labels: safe.map((_, i) => `Q${i + 1}`),
      values: safe,
      multiSeries: [safe],
      seriesNames: ['Series A'],
    };
  }

  const labels: string[] = [];
  const rows: number[][] = [];
  let seriesNames: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(/[\t,;]+/).map((c) => c.trim());
    if (cols.length >= 2 && i === 0 && cols.slice(1).every((c) => Number.isNaN(Number(c)))) {
      seriesNames = cols.slice(1);
      continue;
    }
    if (cols.length >= 2 && Number.isNaN(Number(cols[0]))) {
      labels.push(cols[0]);
      rows.push(cols.slice(1).map((c) => (Number.isFinite(Number(c)) ? Number(c) : 0)));
    } else {
      const nums = cols.map((c) => Number(c)).filter((n) => Number.isFinite(n));
      if (nums.length > 0) {
        labels.push(`Item ${labels.length + 1}`);
        rows.push(nums);
      }
    }
  }

  if (rows.length === 0) {
    return {
      labels: ['Q1', 'Q2', 'Q3', 'Q4'],
      values: [42, 72, 56, 94],
      multiSeries: [[42, 72, 56, 94]],
      seriesNames: ['Series A'],
    };
  }

  const maxCols = Math.max(...rows.map((r) => r.length), 1);
  const multiSeries: number[][] = Array.from({ length: maxCols }, (_, c) =>
    rows.map((r) => r[c] ?? 0)
  );
  if (seriesNames.length < maxCols) {
    for (let i = seriesNames.length; i < maxCols; i++) {
      seriesNames.push(`Series ${String.fromCharCode(65 + i)}`);
    }
  }

  return {
    labels,
    values: multiSeries[0],
    multiSeries,
    seriesNames,
  };
}

export function createRichDataGraphObjects(
  data: GraphChartData,
  layerId: string,
  bounds: { x: number; y: number; width: number; height: number },
  opacity = 1,
  existingGroupId?: string
): VectorObject[] {
  const grpId = existingGroupId ?? nextId('grp');
  const gx = Math.round(bounds.x);
  const gy = Math.round(bounds.y);
  const gw = Math.max(100, Math.round(bounds.width));
  const gh = Math.max(70, Math.round(bounds.height));
  const chartType: GraphChartType = data.chartType ?? 'bar';
  const rawVals = data.values?.length >= 2 ? data.values : [42, 72, 56, 94];
  const safeVals = rawVals.map((v) => Math.max(0.5, Number(v) || 0.5));
  const labels = data.labels?.length === safeVals.length ? data.labels : safeVals.map((_, i) => `Q${i + 1}`);
  const series = data.multiSeries && data.multiSeries.length > 0 ? data.multiSeries : [safeVals];
  const palette = ['#38BDF8', '#2563EB', '#4F46E5', '#EC4899', '#10B981', '#F59E0B', '#94A3B8'];
  const children: VectorObject[] = [];

  if (chartType === 'bar' || chartType === 'column') {
    const maxVal = Math.max(...safeVals);
    safeVals.forEach((v, idx) => {
      const ratio = v / maxVal;
      const slotW = gw / safeVals.length;
      children.push(
        createVectorObject('rect', layerId, {
          name: `${labels[idx]} (${v})`,
          parentId: grpId,
          x: Math.round(idx * slotW + slotW * 0.14),
          y: Math.round(gh * (1 - ratio)),
          width: Math.max(8, Math.round(slotW * 0.72)),
          height: Math.max(8, Math.round(gh * ratio)),
          rx: 4,
          ry: 4,
          opacity,
          fill: createDefaultFill({ color: palette[idx % palette.length] }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        })
      );
    });
  } else if (chartType === 'h-bar') {
    const maxVal = Math.max(...safeVals);
    const slotH = gh / safeVals.length;
    safeVals.forEach((v, idx) => {
      const ratio = v / maxVal;
      children.push(
        createVectorObject('rect', layerId, {
          name: `${labels[idx]} (${v})`,
          parentId: grpId,
          x: 0,
          y: Math.round(idx * slotH + slotH * 0.14),
          width: Math.max(8, Math.round(gw * ratio)),
          height: Math.max(8, Math.round(slotH * 0.72)),
          rx: 4,
          ry: 4,
          opacity,
          fill: createDefaultFill({ color: palette[idx % palette.length] }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        })
      );
    });
  } else if (chartType === 'stacked-bar' || chartType === 'stacked-column') {
    const catCount = safeVals.length;
    const totals = Array.from({ length: catCount }, (_, idx) =>
      Math.max(1, series.reduce((sum, s) => sum + Math.max(0, s[idx] ?? 0), 0))
    );
    const maxTotal = Math.max(...totals);
    const slotW = gw / catCount;
    for (let idx = 0; idx < catCount; idx++) {
      let currentY = gh;
      for (let sIdx = 0; sIdx < series.length; sIdx++) {
        const val = Math.max(0, series[sIdx][idx] ?? 0);
        const h = Math.max(4, Math.round((val / maxTotal) * gh));
        currentY -= h;
        children.push(
          createVectorObject('rect', layerId, {
            name: `${labels[idx]} · S${sIdx + 1} (${val})`,
            parentId: grpId,
            x: Math.round(idx * slotW + slotW * 0.16),
            y: Math.max(0, currentY),
            width: Math.max(8, Math.round(slotW * 0.68)),
            height: h,
            opacity,
            fill: createDefaultFill({ color: palette[sIdx % palette.length] }),
            stroke: createDefaultStroke({ color: '#0F172A', width: 1 }),
          })
        );
      }
    }
  } else if (chartType === 'h-stacked-bar') {
    const catCount = safeVals.length;
    const totals = Array.from({ length: catCount }, (_, idx) =>
      Math.max(1, series.reduce((sum, s) => sum + Math.max(0, s[idx] ?? 0), 0))
    );
    const maxTotal = Math.max(...totals);
    const slotH = gh / catCount;
    for (let idx = 0; idx < catCount; idx++) {
      let currentX = 0;
      for (let sIdx = 0; sIdx < series.length; sIdx++) {
        const val = Math.max(0, series[sIdx][idx] ?? 0);
        const w = Math.max(4, Math.round((val / maxTotal) * gw));
        children.push(
          createVectorObject('rect', layerId, {
            name: `${labels[idx]} · S${sIdx + 1} (${val})`,
            parentId: grpId,
            x: currentX,
            y: Math.round(idx * slotH + slotH * 0.16),
            width: Math.min(w, Math.max(4, gw - currentX)),
            height: Math.max(8, Math.round(slotH * 0.68)),
            opacity,
            fill: createDefaultFill({ color: palette[sIdx % palette.length] }),
            stroke: createDefaultStroke({ color: '#0F172A', width: 1 }),
          })
        );
        currentX += w;
      }
    }
  } else if (chartType === 'radar') {
    const count = Math.max(3, safeVals.length);
    const maxVal = Math.max(...safeVals);
    const cx = gw / 2;
    const cy = gh / 2;
    const radius = Math.min(gw, gh) * 0.44;
    // Concentric web rings
    for (let ring = 1; ring <= 3; ring++) {
      const rr = (radius * ring) / 3;
      const ringPts: AnchorPoint[] = Array.from({ length: count }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / count;
        return {
          id: nextId(),
          x: Number((cx + Math.cos(a) * rr).toFixed(1)),
          y: Number((cy + Math.sin(a) * rr).toFixed(1)),
          pointType: 'corner',
        };
      });
      children.push(
        createVectorObject('path', layerId, {
          name: `Radar Ring ${ring}`,
          parentId: grpId,
          x: 0,
          y: 0,
          width: gw,
          height: gh,
          pathData: { closed: true, points: ringPts },
          opacity: opacity * 0.4,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({ color: '#94A3B8', width: 1 }),
        })
      );
    }
    // Radial spokes
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / count;
      children.push(
        createVectorObject('path', layerId, {
          name: `Axis ${labels[i] ?? i + 1}`,
          parentId: grpId,
          x: 0,
          y: 0,
          width: gw,
          height: gh,
          pathData: {
            closed: false,
            points: [
              { id: nextId(), x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)), pointType: 'corner' },
              {
                id: nextId(),
                x: Number((cx + Math.cos(a) * radius).toFixed(1)),
                y: Number((cy + Math.sin(a) * radius).toFixed(1)),
                pointType: 'corner',
              },
            ],
          },
          opacity: opacity * 0.45,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({ color: '#94A3B8', width: 1 }),
        })
      );
    }
    // Multi-series radar polygons
    series.forEach((sVals, sIdx) => {
      const seriesColor = palette[sIdx % palette.length];
      const polyPts: AnchorPoint[] = Array.from({ length: count }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / count;
        const val = Math.max(0.5, Number(sVals[i % sVals.length]) || 0.5);
        const rr = (val / maxVal) * radius;
        return {
          id: nextId(),
          x: Number((cx + Math.cos(a) * rr).toFixed(1)),
          y: Number((cy + Math.sin(a) * rr).toFixed(1)),
          pointType: 'corner',
        };
      });
      children.push(
        createVectorObject('path', layerId, {
          name: `${data.seriesNames?.[sIdx] ?? `Series ${sIdx + 1}`} Fill`,
          parentId: grpId,
          x: 0,
          y: 0,
          width: gw,
          height: gh,
          pathData: { closed: true, points: polyPts.map((p) => ({ ...p, id: nextId() })) },
          opacity: opacity * 0.25,
          fill: createDefaultFill({ color: seriesColor }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        })
      );
      children.push(
        createVectorObject('path', layerId, {
          name: `${data.seriesNames?.[sIdx] ?? `Series ${sIdx + 1}`}`,
          parentId: grpId,
          x: 0,
          y: 0,
          width: gw,
          height: gh,
          pathData: { closed: true, points: polyPts },
          opacity: opacity * 0.9,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({ color: seriesColor, width: 2.2, lineJoin: 'round' }),
        })
      );
      polyPts.forEach((pt, idx) => {
        children.push(
          createVectorObject('ellipse', layerId, {
            name: `${labels[idx] ?? idx + 1} (${sVals[idx % sVals.length] ?? 0})`,
            parentId: grpId,
            x: Math.round(pt.x - 4),
            y: Math.round(pt.y - 4),
            width: 8,
            height: 8,
            opacity,
            fill: createDefaultFill({ color: '#FFFFFF' }),
            stroke: createDefaultStroke({ color: seriesColor, width: 2 }),
          })
        );
      });
    });
  } else if (chartType === 'line' || chartType === 'area') {
    const maxVal = Math.max(...safeVals);
    const pts: AnchorPoint[] = safeVals.map((v, idx) => ({
      id: nextId(),
      x: Number(((idx / Math.max(1, safeVals.length - 1)) * gw).toFixed(1)),
      y: Number((gh - (v / maxVal) * (gh * 0.85) - gh * 0.05).toFixed(1)),
      pointType: 'smooth',
    }));
    const smoothLine = computeCatmullRomHandles(pts, false, 0.2);

    if (chartType === 'area') {
      const areaPts: AnchorPoint[] = [
        ...smoothLine.map((p) => ({ ...p })),
        { id: nextId(), x: gw, y: gh, pointType: 'corner' },
        { id: nextId(), x: 0, y: gh, pointType: 'corner' },
      ];
      children.push(
        createVectorObject('path', layerId, {
          name: 'Area Fill',
          parentId: grpId,
          x: 0,
          y: 0,
          width: gw,
          height: gh,
          pathData: { closed: true, points: areaPts },
          opacity: opacity * 0.28,
          fill: createDefaultFill({ color: '#38BDF8' }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        })
      );
    }

    children.push(
      createVectorObject('path', layerId, {
        name: 'Trend Line',
        parentId: grpId,
        x: 0,
        y: 0,
        width: gw,
        height: gh,
        pathData: { closed: false, points: smoothLine },
        opacity,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ color: '#38BDF8', width: 3.5, lineCap: 'round', lineJoin: 'round' }),
      })
    );
    pts.forEach((pt, idx) => {
      children.push(
        createVectorObject('ellipse', layerId, {
          name: `${labels[idx]} (${safeVals[idx]})`,
          parentId: grpId,
          x: Math.round(pt.x - 5),
          y: Math.round(pt.y - 5),
          width: 10,
          height: 10,
          opacity,
          fill: createDefaultFill({ color: '#FFFFFF' }),
          stroke: createDefaultStroke({ color: '#2563EB', width: 2.5 }),
        })
      );
    });
  } else if (chartType === 'scatter') {
    const maxVal = Math.max(...safeVals);
    safeVals.forEach((v, idx) => {
      const px = ((idx + 0.5) / safeVals.length) * gw;
      const py = gh - (v / maxVal) * (gh * 0.84) - gh * 0.08;
      const r = 8 + (v / maxVal) * 14;
      children.push(
        createVectorObject('ellipse', layerId, {
          name: `${labels[idx]} (${v})`,
          parentId: grpId,
          x: Math.round(px - r / 2),
          y: Math.round(py - r / 2),
          width: Math.round(r),
          height: Math.round(r),
          opacity: opacity * 0.88,
          fill: createDefaultFill({ color: palette[idx % palette.length] }),
          stroke: createDefaultStroke({ color: '#FFFFFF', width: 1.5 }),
        })
      );
    });
  } else {
    // Donut or Solid Pie chart
    const total = safeVals.reduce((s, n) => s + n, 0);
    const side = Math.min(gw, gh);
    const rOuter = side / 2;
    const rInner = chartType === 'pie' ? 0 : rOuter * 0.54;
    const cx = gw / 2;
    const cy = gh / 2;
    let angle = -Math.PI / 2;
    safeVals.forEach((v, idx) => {
      const span = (v / total) * Math.PI * 2;
      const a0 = angle;
      const a1 = angle + span;
      angle = a1;
      const steps = Math.max(4, Math.ceil((span / (Math.PI * 2)) * 24));
      const wedgePts: Point2D[] = [];
      for (let s = 0; s <= steps; s++) {
        const a = a0 + (span * s) / steps;
        wedgePts.push({ x: cx + Math.cos(a) * rOuter, y: cy + Math.sin(a) * rOuter });
      }
      if (rInner > 0) {
        for (let s = steps; s >= 0; s--) {
          const a = a0 + (span * s) / steps;
          wedgePts.push({ x: cx + Math.cos(a) * rInner, y: cy + Math.sin(a) * rInner });
        }
      } else {
        wedgePts.push({ x: cx, y: cy });
      }
      const norm = normalizePathToOrigin({
        closed: true,
        points: wedgePts.map((wp) => ({ id: nextId(), x: wp.x, y: wp.y, pointType: 'corner' })),
      });
      children.push(
        createVectorObject('path', layerId, {
          name: `${labels[idx]} (${Math.round((v / total) * 100)}%)`,
          parentId: grpId,
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          opacity,
          fill: createDefaultFill({ color: palette[idx % palette.length] }),
          stroke: createDefaultStroke({ color: '#FFFFFF', width: 1.5 }),
        })
      );
    });
  }

  const group = createVectorObject('group', layerId, {
    id: grpId,
    name: data.title?.trim() || `${chartType.toUpperCase()} Chart`,
    x: gx,
    y: gy,
    width: gw,
    height: gh,
    opacity,
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ type: 'none', width: 0 }),
    childrenIds: children.map((c) => c.id),
    graphData: {
      chartType,
      title: data.title,
      labels,
      values: safeVals,
      seriesNames: data.seriesNames,
      multiSeries: series,
    },
  });

  return [group, ...children];
}

// ============================================================================
// 5. LIQUIFY BRUSH ENGINE (TWIRL, PUCKER, BLOAT, SCALLOP, CRYSTALLIZE, WRINKLE)
// ============================================================================

export function applyLiquifyBrushToPath(
  pd: PathData,
  localCenter: Point2D,
  radius: number,
  mode: LiquifyMode,
  strength = 0.38,
  dragDelta?: Point2D
): PathData {
  const safeR = Math.max(12, radius);
  // Subdivide dense edges slightly inside radius if path has too few points
  let points = pd.points.map((p) => ({ ...p }));
  if (points.length < 16) {
    const poly = samplePathToPolyline(pd, 6);
    if (poly.length >= 3) {
      points = poly.map((pt) => ({
        id: nextId(),
        x: pt.x,
        y: pt.y,
        pointType: 'corner',
      }));
    }
  }

  const deformPt = (px: number, py: number, idx: number): Point2D => {
    const dx = px - localCenter.x;
    const dy = py - localCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= safeR) return { x: px, y: py };

    const falloff = Math.pow(1 - dist / safeR, 1.5);
    if (mode === 'warp') {
      const mx = dragDelta?.x ?? 0;
      const my = dragDelta?.y ?? 0;
      const gain = Math.min(1.8, Math.max(0.2, strength * 2.2));
      return {
        x: px + mx * falloff * gain,
        y: py + my * falloff * gain,
      };
    }

    if (dist < 1e-4) return { x: px, y: py };
    const dirX = dx / dist;
    const dirY = dy / dist;

    if (mode === 'twirl') {
      const ang = strength * 2.2 * falloff;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      return {
        x: localCenter.x + dx * cos - dy * sin,
        y: localCenter.y + dx * sin + dy * cos,
      };
    }
    if (mode === 'pucker') {
      const shift = dist * strength * 0.55 * falloff;
      return { x: px - dirX * shift, y: py - dirY * shift };
    }
    if (mode === 'bloat') {
      const shift = safeR * strength * 0.35 * falloff;
      return { x: px + dirX * shift, y: py + dirY * shift };
    }
    if (mode === 'scallop') {
      const wave = Math.sin(idx * 1.4) * 0.5 + 0.5;
      const shift = safeR * strength * 0.28 * falloff * wave;
      return { x: px - dirX * shift, y: py - dirY * shift };
    }
    if (mode === 'crystallize') {
      const spike = (idx % 2 === 0 ? 1 : -0.6) * safeR * strength * 0.32 * falloff;
      return { x: px + dirX * spike, y: py + dirY * spike };
    }
    // wrinkle
    const jitter = Math.sin(px * 0.35 + py * 0.25 + idx) * safeR * strength * 0.22 * falloff;
    return { x: px + dirX * jitter, y: py + dirY * jitter };
  };

  return {
    closed: pd.closed,
    points: points.map((p, idx) => {
      const dp = deformPt(p.x, p.y, idx);
      const inAbs = p.inHandle ? deformPt(p.x + p.inHandle.dx, p.y + p.inHandle.dy, idx) : null;
      const outAbs = p.outHandle ? deformPt(p.x + p.outHandle.dx, p.y + p.outHandle.dy, idx) : null;
      return {
        ...p,
        x: Number(dp.x.toFixed(2)),
        y: Number(dp.y.toFixed(2)),
        inHandle: inAbs ? { dx: Number((inAbs.x - dp.x).toFixed(2)), dy: Number((inAbs.y - dp.y).toFixed(2)) } : undefined,
        outHandle: outAbs ? { dx: Number((outAbs.x - dp.x).toFixed(2)), dy: Number((outAbs.y - dp.y).toFixed(2)) } : undefined,
      };
    }),
  };
}

// ============================================================================
// 6. ENVELOPE DISTORT & 3D REVOLVE / INFLATE GEOMETRY
// ============================================================================

export function applyEnvelopeDistortToPath(pd: PathData, cfg: EnvelopeDistortConfig): PathData {
  if (!cfg.enabled) return pd;
  let result = applyWarpEnvelopeToPath(pd, cfg.preset ?? 'arc', cfg.bend ?? 0.35);
  const hDist = cfg.horizontalDistort ?? 0;
  const vDist = cfg.verticalDistort ?? 0;
  if (Math.abs(hDist) < 1e-3 && Math.abs(vDist) < 1e-3) return result;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of result.points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const distortPt = (px: number, py: number): Point2D => {
    const nx = (px - cx) / (w / 2); // -1..1
    const ny = (py - cy) / (h / 2); // -1..1
    const sx = 1 + vDist * 0.45 * ny;
    const sy = 1 + hDist * 0.45 * nx;
    return {
      x: cx + (px - cx) * Math.max(0.25, sx),
      y: cy + (py - cy) * Math.max(0.25, sy),
    };
  };

  result = {
    closed: result.closed,
    points: result.points.map((p) => {
      const dp = distortPt(p.x, p.y);
      const inAbs = p.inHandle ? distortPt(p.x + p.inHandle.dx, p.y + p.inHandle.dy) : null;
      const outAbs = p.outHandle ? distortPt(p.x + p.outHandle.dx, p.y + p.outHandle.dy) : null;
      return {
        ...p,
        x: Number(dp.x.toFixed(2)),
        y: Number(dp.y.toFixed(2)),
        inHandle: inAbs ? { dx: Number((inAbs.x - dp.x).toFixed(2)), dy: Number((inAbs.y - dp.y).toFixed(2)) } : undefined,
        outHandle: outAbs ? { dx: Number((outAbs.x - dp.x).toFixed(2)), dy: Number((outAbs.y - dp.y).toFixed(2)) } : undefined,
      };
    }),
  };
  return result;
}

export interface Shaded3DFacet {
  d: string;
  fill: string;
  opacity: number;
}

export function compute3DRevolveFacets(
  pd: PathData,
  baseColor: string,
  angleDeg = 360,
  axisOffset = 0,
  segments = 12,
  shadeIntensity = 0.75
): Shaded3DFacet[] {
  const poly = samplePathToPolyline(pd, 10);
  if (poly.length < 2) return [];
  const segCount = Math.max(4, Math.min(28, Math.round(segments)));
  const safeBase = normalizeHex(baseColor || '#38BDF8');

  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
  }
  const axisX = minX - axisOffset;
  const totalRad = (Math.max(30, Math.min(360, angleDeg)) * Math.PI) / 180;
  const facets: Shaded3DFacet[] = [];

  for (let s = 0; s < segCount; s++) {
    const a0 = -totalRad / 2 + (totalRad * s) / segCount;
    const a1 = -totalRad / 2 + (totalRad * (s + 1)) / segCount;
    const midA = (a0 + a1) / 2;
    const light = 0.5 + 0.5 * Math.cos(midA + 0.5);
    const fill =
      light > 0.65
        ? mixHexColors(safeBase, '#FFFFFF', (light - 0.65) * 0.9 * shadeIntensity)
        : mixHexColors(safeBase, '#090D16', (0.65 - light) * 1.15 * shadeIntensity);

    for (let i = 0; i < poly.length - 1; i++) {
      const p0 = poly[i];
      const p1 = poly[i + 1];
      const r0 = Math.max(4, p0.x - axisX);
      const r1 = Math.max(4, p1.x - axisX);

      const x00 = axisX + r0 * Math.cos(a0);
      const y00 = p0.y + r0 * Math.sin(a0) * 0.26;
      const x10 = axisX + r1 * Math.cos(a0);
      const y10 = p1.y + r1 * Math.sin(a0) * 0.26;
      const x11 = axisX + r1 * Math.cos(a1);
      const y11 = p1.y + r1 * Math.sin(a1) * 0.26;
      const x01 = axisX + r0 * Math.cos(a1);
      const y01 = p0.y + r0 * Math.sin(a1) * 0.26;

      facets.push({
        d: `M ${x00.toFixed(1)} ${y00.toFixed(1)} L ${x10.toFixed(1)} ${y10.toFixed(1)} L ${x11.toFixed(1)} ${y11.toFixed(1)} L ${x01.toFixed(1)} ${y01.toFixed(1)} Z`,
        fill,
        opacity: 0.94,
      });
    }
  }

  return facets;
}

export function compute3DInflateLayers(
  pd: PathData,
  baseColor: string,
  depth = 16,
  volume = 0.85,
  angleDeg = -45,
  shadeIntensity = 0.75
): Shaded3DFacet[] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pd.points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const safeBase = normalizeHex(baseColor || '#38BDF8');
  const rad = (angleDeg * Math.PI) / 180;
  const rings = 5;
  const facets: Shaded3DFacet[] = [];

  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1); // 0 outer -> 1 highlight core
    const scale = 1 - t * (0.58 * Math.max(0.2, Math.min(1.2, volume)));
    const shiftX = Math.cos(rad) * (t * depth * 0.42);
    const shiftY = Math.sin(rad) * (t * depth * 0.42);
    const scaledPd: PathData = {
      closed: pd.closed,
      points: pd.points.map((pt) => ({
        ...pt,
        x: Number((cx + (pt.x - cx) * scale + shiftX).toFixed(2)),
        y: Number((cy + (pt.y - cy) * scale + shiftY).toFixed(2)),
        inHandle: pt.inHandle
          ? { dx: Number((pt.inHandle.dx * scale).toFixed(2)), dy: Number((pt.inHandle.dy * scale).toFixed(2)) }
          : undefined,
        outHandle: pt.outHandle
          ? { dx: Number((pt.outHandle.dx * scale).toFixed(2)), dy: Number((pt.outHandle.dy * scale).toFixed(2)) }
          : undefined,
      })),
    };
    const fill =
      i === 0
        ? mixHexColors(safeBase, '#0F172A', 0.35 * shadeIntensity)
        : mixHexColors(safeBase, '#FFFFFF', Math.min(0.75, t * 0.65 * shadeIntensity));
    facets.push({
      d: pathDataToSvgD(scaledPd),
      fill,
      opacity: i === rings - 1 ? 0.82 : 0.96,
    });
  }
  return facets;
}

// ============================================================================
// 7. JAVASCRIPT MACRO SCRIPTING SANDBOX & DEVELOPER CODE HANDOFF
// ============================================================================

export const BUILTIN_SCRIPTS: ScriptMacroDef[] = [
  {
    id: 'scr_brand_grid',
    name: 'Normalize Stroke & Round Corners',
    updatedAt: '2026-01-01T00:00:00Z',
    code: `// Applies consistent corner radius and 2px slate stroke to selected items
const targets = selection.length ? selection : allObjects();
for (const obj of targets) {
  if (obj.type === 'rect') obj.rx = obj.ry = 14;
  setStroke(obj, '#0F172A', 2);
}
log('Updated ' + targets.length + ' object(s)');`,
  },
  {
    id: 'scr_palette_cycle',
    name: 'Assign Gradient Brand Palette',
    updatedAt: '2026-01-01T00:00:00Z',
    code: `const palette = ['#0EA5E9', '#6366F1', '#EC4899', '#10B981'];
const targets = selection.length ? selection : allObjects();
targets.forEach((obj, i) => setFill(obj, palette[i % palette.length]));
log('Recolored ' + targets.length + ' object(s)');`,
  },
];

export interface ScriptExecutionResult {
  logs: string[];
  touchedCount: number;
  error?: string;
}

export function runVectorMasterScript(
  code: string,
  doc: VectorDocument,
  selectedIds: string[]
): ScriptExecutionResult {
  const logs: string[] = [];
  let touchedCount = 0;

  const selection = selectedIds.map((id) => doc.objects[id]).filter(Boolean);
  const allObjects = () => Object.values(doc.objects).filter((o) => !o.locked);
  const log = (...args: unknown[]) => {
    logs.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  };
  const setFill = (obj: VectorObject, hex: string) => {
    if (!obj || obj.locked) return;
    obj.fill = createDefaultFill({ color: normalizeHex(hex) });
    touchedCount++;
  };
  const setStroke = (obj: VectorObject, hex: string, width = 2) => {
    if (!obj || obj.locked) return;
    obj.stroke = createDefaultStroke({ color: normalizeHex(hex), width: Math.max(0, Number(width) || 0) });
    touchedCount++;
  };
  const translate = (obj: VectorObject, dx: number, dy: number) => {
    if (!obj || obj.locked) return;
    obj.x += Number(dx) || 0;
    obj.y += Number(dy) || 0;
    touchedCount++;
  };
  const rotate = (obj: VectorObject, deg: number) => {
    if (!obj || obj.locked) return;
    obj.rotation = (obj.rotation + (Number(deg) || 0)) % 360;
    touchedCount++;
  };
  const scale = (obj: VectorObject, factor: number) => {
    if (!obj || obj.locked) return;
    const f = Math.max(0.05, Number(factor) || 1);
    obj.width = Math.max(2, obj.width * f);
    obj.height = Math.max(2, obj.height * f);
    touchedCount++;
  };

  try {
    const fn = new Function(
      'doc',
      'selection',
      'allObjects',
      'setFill',
      'setStroke',
      'translate',
      'rotate',
      'scale',
      'log',
      code
    );
    fn(doc, selection, allObjects, setFill, setStroke, translate, rotate, scale, log);
    return { logs, touchedCount };
  } catch (err) {
    return {
      logs,
      touchedCount,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function generateDeveloperHandoffCode(
  doc: VectorDocument,
  selectedIds: string[],
  mode: 'react-tsx' | 'css-tokens' | 'svg'
): string {
  const targets =
    selectedIds.length > 0
      ? selectedIds.map((id) => doc.objects[id]).filter(Boolean)
      : Object.values(doc.objects).slice(0, 8);

  if (mode === 'css-tokens') {
    const swatchLines = doc.swatches
      .slice(0, 16)
      .map((sw, i) => `  --vm-color-${sw.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || i}: ${sw.color};`);
    const obj = targets[0];
    const extra = obj
      ? [
          `  --vm-selected-width: ${Math.round(obj.width)}px;`,
          `  --vm-selected-height: ${Math.round(obj.height)}px;`,
          `  --vm-selected-radius: ${Math.round(obj.rx ?? 0)}px;`,
          `  --vm-selected-opacity: ${obj.opacity};`,
        ]
      : [];
    return `:root {\n${[...swatchLines, ...extra].join('\n')}\n}`;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const obj of targets) {
    minX = Math.min(minX, obj.x);
    minY = Math.min(minY, obj.y);
    maxX = Math.max(maxX, obj.x + obj.width);
    maxY = Math.max(maxY, obj.y + obj.height);
  }
  const vx = Number.isFinite(minX) ? Math.floor(minX) : 0;
  const vy = Number.isFinite(minY) ? Math.floor(minY) : 0;
  const vw = Number.isFinite(maxX) ? Math.max(24, Math.ceil(maxX - vx)) : 200;
  const vh = Number.isFinite(maxY) ? Math.max(24, Math.ceil(maxY - vy)) : 200;

  const elements = targets
    .filter((o) => o.type !== 'group' && o.type !== 'image')
    .map((o) => {
      const fillAttr = o.fill.type === 'none' ? 'none' : o.fill.color;
      const strokeAttr = o.stroke.type === 'none' ? 'none' : o.stroke.color;
      if (o.type === 'text') {
        return `<text x={${Math.round(o.x - vx)}} y={${Math.round(o.y - vy + (o.fontSize ?? 24))}} fill="${fillAttr}" fontSize={${o.fontSize ?? 24}}>${(o.text ?? '').replace(/[<>]/g, '')}</text>`;
      }
      const pd = shapeToPathData(o);
      const translated: PathData = {
        closed: pd.closed,
        points: pd.points.map((p) => ({ ...p, x: p.x + (o.x - vx), y: p.y + (o.y - vy) })),
      };
      return `<path d="${pathDataToSvgD(translated)}" fill="${fillAttr}" stroke="${strokeAttr}" strokeWidth={${o.stroke.type === 'none' ? 0 : o.stroke.width}} />`;
    });

  if (mode === 'svg') {
    const svgAttrs = elements.map((el) =>
      el.replace(/=\{([^}]+)\}/g, '="$1"').replace(/strokeWidth=/g, 'stroke-width=').replace(/fontSize=/g, 'font-size=')
    );
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}">\n  ${svgAttrs.join('\n  ')}\n</svg>`;
  }

  return `import React from 'react';\n\nexport const VectorGraphic: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (\n  <svg viewBox="0 0 ${vw} ${vh}" width={${vw}} height={${vh}} fill="none" {...props}>\n    ${elements.join('\n    ')}\n  </svg>\n);`;
}

// ============================================================================
// 8. LIVE DIMENSION ANNOTATION HELPERS
// ============================================================================

export function formatDimensionMeasurement(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  unit: UnitType = 'px'
): { px: number; label: string } {
  const px = Math.hypot(bx - ax, by - ay);
  if (unit === 'mm') return { px, label: `${((px * 25.4) / 96).toFixed(1)} mm` };
  if (unit === 'in') return { px, label: `${(px / 96).toFixed(2)} in` };
  if (unit === 'pt') return { px, label: `${((px * 72) / 96).toFixed(1)} pt` };
  return { px, label: `${Math.round(px)} px` };
}

export function createLiveDimensionObject(
  layerId: string,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  unit: UnitType = 'px',
  targetObjectId?: string
): VectorObject {
  const minX = Math.min(ax, bx);
  const minY = Math.min(ay, by);
  const w = Math.max(8, Math.abs(bx - ax));
  const h = Math.max(8, Math.abs(by - ay));
  const meas = formatDimensionMeasurement(ax, ay, bx, by, unit);
  return createVectorObject('line', layerId, {
    name: `Dimension (${meas.label})`,
    x: Number(minX.toFixed(2)),
    y: Number(minY.toFixed(2)),
    width: Number(w.toFixed(2)),
    height: Number(h.toFixed(2)),
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ color: '#0EA5E9', width: 1.5, startArrow: 'arrow', endArrow: 'arrow' }),
    dimensionData: {
      kind: 'linear',
      targetObjectId,
      ax: Number(ax.toFixed(2)),
      ay: Number(ay.toFixed(2)),
      bx: Number(bx.toFixed(2)),
      by: Number(by.toFixed(2)),
      unit,
    },
  });
}
