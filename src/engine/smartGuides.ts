import { Artboard, GuideLine, UnitType, VectorDocument, VectorObject } from './types';

export interface AlignmentGuideLine {
  axis: 'x' | 'y';
  position: number; // world coordinate of guide line
  spanStart: number;
  spanEnd: number;
  label?: string;
  isGuide?: boolean;
  matchPoints?: Array<{ x: number; y: number }>;
  matchedIds?: string[];
}

export interface EqualSpacingIndicator {
  axis: 'x' | 'y';
  gap: number;
  segments: Array<{
    from: number;
    to: number;
    crossPos: number;
  }>;
}

export interface SmartGuidesResult {
  snappedX: number;
  snappedY: number;
  guides: AlignmentGuideLine[];
  spacing: EqualSpacingIndicator[];
  matchedObjectIds?: string[];
}

export interface ResizeSmartGuidesResult {
  snappedBox: { x: number; y: number; width: number; height: number };
  guides: AlignmentGuideLine[];
  spacing: EqualSpacingIndicator[];
  snapped: boolean;
  matchedObjectIds?: string[];
}

export interface AnchorAlignmentResult {
  snappedPoint: { x: number; y: number };
  guides: AlignmentGuideLine[];
  matchedObjectIds: string[];
  snappedX: boolean;
  snappedY: boolean;
}

interface BoxMetrics {
  id: string;
  left: number;
  cx: number;
  right: number;
  top: number;
  cy: number;
  bottom: number;
  width: number;
  height: number;
}

function toMetrics(id: string, x: number, y: number, w: number, h: number): BoxMetrics {
  return {
    id,
    left: x,
    cx: x + w / 2,
    right: x + w,
    top: y,
    cy: y + h / 2,
    bottom: y + h,
    width: w,
    height: h,
  };
}

function dedupePoints(points: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  const seen = new Set<string>();
  const out: Array<{ x: number; y: number }> = [];
  for (const p of points) {
    const key = `${Math.round(p.x * 10)}_${Math.round(p.y * 10)}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

const LABEL_PRIORITY: Record<string, number> = {
  Center: 10,
  Middle: 10,
  Left: 8,
  Right: 8,
  Top: 8,
  Bottom: 8,
  Vertex: 7,
  Anchor: 7,
  Edge: 5,
  Align: 4,
};

function mergeAlignmentGuideLines(rawGuides: AlignmentGuideLine[]): AlignmentGuideLine[] {
  const map = new Map<string, AlignmentGuideLine>();
  for (const g of rawGuides) {
    const posKey = Math.round(g.position * 100) / 100;
    const key = `${g.axis}:${posKey}:${g.isGuide ? '1' : '0'}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        ...g,
        position: posKey,
        matchPoints: g.matchPoints ? dedupePoints(g.matchPoints) : undefined,
        matchedIds: g.matchedIds ? Array.from(new Set(g.matchedIds)) : undefined,
      });
    } else {
      existing.spanStart = Math.min(existing.spanStart, g.spanStart);
      existing.spanEnd = Math.max(existing.spanEnd, g.spanEnd);
      if (g.label) {
        const curP = LABEL_PRIORITY[existing.label ?? ''] ?? 0;
        const nextP = LABEL_PRIORITY[g.label] ?? 0;
        if (nextP > curP) existing.label = g.label;
      }
      if (g.matchPoints?.length) {
        existing.matchPoints = dedupePoints([...(existing.matchPoints ?? []), ...g.matchPoints]);
      }
      if (g.matchedIds?.length) {
        existing.matchedIds = Array.from(new Set([...(existing.matchedIds ?? []), ...g.matchedIds]));
      }
    }
  }
  return Array.from(map.values());
}

function collectCandidateMetrics(
  doc: VectorDocument,
  activeArtboard: Artboard,
  excludeIds: string[],
  scopeParentId: string | null = null,
  focusBox?: { x: number; y: number; width: number; height: number }
): BoxMetrics[] {
  const excluded = new Set(excludeIds);
  const artboardMetric = toMetrics(
    '__artboard__',
    activeArtboard.x,
    activeArtboard.y,
    activeArtboard.width,
    activeArtboard.height
  );
  const siblings: BoxMetrics[] = [];

  if (scopeParentId && doc.objects[scopeParentId]?.childrenIds) {
    const grp = doc.objects[scopeParentId];
    for (const cid of grp.childrenIds!) {
      if (excluded.has(cid)) continue;
      const obj = doc.objects[cid];
      if (!obj || !obj.visible) continue;
      siblings.push(toMetrics(obj.id, grp.x + obj.x, grp.y + obj.y, obj.width, obj.height));
    }
  } else {
    for (const layer of doc.layers) {
      if (!layer.visible) continue;
      for (const oid of layer.objectIds) {
        if (excluded.has(oid)) continue;
        const obj: VectorObject | undefined = doc.objects[oid];
        if (!obj || !obj.visible || obj.parentId) continue;
        siblings.push(toMetrics(obj.id, obj.x, obj.y, obj.width, obj.height));
      }
    }
  }

  if (focusBox && siblings.length > 84) {
    const fCx = focusBox.x + focusBox.width / 2;
    const fCy = focusBox.y + focusBox.height / 2;
    siblings.sort((a, b) => {
      const da = Math.abs(a.cx - fCx) + Math.abs(a.cy - fCy);
      const db = Math.abs(b.cx - fCx) + Math.abs(b.cy - fCy);
      return da - db;
    });
    return [artboardMetric, ...siblings.slice(0, 84)];
  }

  return [artboardMetric, ...siblings];
}

/**
 * Computes Dynamic Smart Guides (Left/Center/Right, Top/Middle/Bottom),
 * Interactive Guide Line edge/center alignment, and equal-spacing gap detection
 * between a dragged box and sibling objects/artboard.
 */
export function computeDynamicSmartGuides(
  movingBox: { x: number; y: number; width: number; height: number },
  doc: VectorDocument,
  activeArtboard: Artboard,
  excludeIds: string[],
  toleranceWorld = 6,
  scopeParentId: string | null = null,
  includeDocGuides = true
): SmartGuidesResult {
  const candidates = collectCandidateMetrics(doc, activeArtboard, excludeIds, scopeParentId, movingBox);

  let bestDx = Infinity;
  let bestDy = Infinity;
  let snappedX = movingBox.x;
  let snappedY = movingBox.y;

  const movingLeft = movingBox.x;
  const movingCx = movingBox.x + movingBox.width / 2;
  const movingRight = movingBox.x + movingBox.width;
  const movingTop = movingBox.y;
  const movingCy = movingBox.y + movingBox.height / 2;
  const movingBottom = movingBox.y + movingBox.height;

  const xMatches: Array<{
    delta: number;
    linePos: number;
    spanMin: number;
    spanMax: number;
    refId: string;
    refCross: number;
    label: string;
    isGuide?: boolean;
  }> = [];
  const yMatches: Array<{
    delta: number;
    linePos: number;
    spanMin: number;
    spanMax: number;
    refId: string;
    refCross: number;
    label: string;
    isGuide?: boolean;
  }> = [];

  for (const ref of candidates) {
    const xPairs: Array<[number, number, string]> = [
      [ref.left, movingLeft, 'Left'],
      [ref.cx, movingCx, 'Center'],
      [ref.right, movingRight, 'Right'],
      [ref.left, movingRight, 'Edge'],
      [ref.right, movingLeft, 'Edge'],
    ];
    for (const [targetCoord, srcCoord, label] of xPairs) {
      const diff = targetCoord - srcCoord;
      const abs = Math.abs(diff);
      if (abs <= toleranceWorld) {
        if (abs < Math.abs(bestDx)) {
          bestDx = diff;
        }
        xMatches.push({
          delta: diff,
          linePos: targetCoord,
          spanMin: ref.top,
          spanMax: ref.bottom,
          refId: ref.id,
          refCross: ref.cy,
          label,
        });
      }
    }

    const yPairs: Array<[number, number, string]> = [
      [ref.top, movingTop, 'Top'],
      [ref.cy, movingCy, 'Middle'],
      [ref.bottom, movingBottom, 'Bottom'],
      [ref.top, movingBottom, 'Edge'],
      [ref.bottom, movingTop, 'Edge'],
    ];
    for (const [targetCoord, srcCoord, label] of yPairs) {
      const diff = targetCoord - srcCoord;
      const abs = Math.abs(diff);
      if (abs <= toleranceWorld) {
        if (abs < Math.abs(bestDy)) {
          bestDy = diff;
        }
        yMatches.push({
          delta: diff,
          linePos: targetCoord,
          spanMin: ref.left,
          spanMax: ref.right,
          refId: ref.id,
          refCross: ref.cx,
          label,
        });
      }
    }
  }

  // Also snap Left/Center/Right & Top/Middle/Bottom directly to interactive Guide Lines
  if (includeDocGuides && doc.guides.length > 0) {
    for (const g of doc.guides) {
      if (g.orientation === 'vertical') {
        const pairs: Array<[number, string]> = [
          [movingLeft, 'Guide L'],
          [movingCx, 'Guide C'],
          [movingRight, 'Guide R'],
        ];
        for (const [srcCoord, label] of pairs) {
          const diff = g.position - srcCoord;
          const abs = Math.abs(diff);
          if (abs <= toleranceWorld) {
            if (abs < Math.abs(bestDx)) bestDx = diff;
            xMatches.push({
              delta: diff,
              linePos: g.position,
              spanMin: activeArtboard.y,
              spanMax: activeArtboard.y + activeArtboard.height,
              refId: '__guide__',
              refCross: activeArtboard.y + activeArtboard.height / 2,
              label,
              isGuide: true,
            });
          }
        }
      } else {
        const pairs: Array<[number, string]> = [
          [movingTop, 'Guide T'],
          [movingCy, 'Guide M'],
          [movingBottom, 'Guide B'],
        ];
        for (const [srcCoord, label] of pairs) {
          const diff = g.position - srcCoord;
          const abs = Math.abs(diff);
          if (abs <= toleranceWorld) {
            if (abs < Math.abs(bestDy)) bestDy = diff;
            yMatches.push({
              delta: diff,
              linePos: g.position,
              spanMin: activeArtboard.x,
              spanMax: activeArtboard.x + activeArtboard.width,
              refId: '__guide__',
              refCross: activeArtboard.x + activeArtboard.width / 2,
              label,
              isGuide: true,
            });
          }
        }
      }
    }
  }

  if (Number.isFinite(bestDx)) snappedX = movingBox.x + bestDx;
  if (Number.isFinite(bestDy)) snappedY = movingBox.y + bestDy;

  const finalMoving = toMetrics('__moving__', snappedX, snappedY, movingBox.width, movingBox.height);
  const rawGuides: AlignmentGuideLine[] = [];
  const matchedObjectSet = new Set<string>();

  if (Number.isFinite(bestDx)) {
    for (const m of xMatches) {
      if (Math.abs(m.delta - bestDx) <= 0.5) {
        const isObj = m.refId !== '__artboard__' && m.refId !== '__guide__';
        if (isObj) matchedObjectSet.add(m.refId);
        const pts: Array<{ x: number; y: number }> = [{ x: m.linePos, y: finalMoving.cy }];
        if (!m.isGuide) pts.push({ x: m.linePos, y: m.refCross });
        rawGuides.push({
          axis: 'x',
          position: m.linePos,
          spanStart: Math.min(finalMoving.top, m.spanMin) - 16,
          spanEnd: Math.max(finalMoving.bottom, m.spanMax) + 16,
          label: m.label,
          isGuide: m.isGuide,
          matchPoints: pts,
          matchedIds: isObj ? [m.refId] : undefined,
        });
      }
    }
  }

  if (Number.isFinite(bestDy)) {
    for (const m of yMatches) {
      if (Math.abs(m.delta - bestDy) <= 0.5) {
        const isObj = m.refId !== '__artboard__' && m.refId !== '__guide__';
        if (isObj) matchedObjectSet.add(m.refId);
        const pts: Array<{ x: number; y: number }> = [{ x: finalMoving.cx, y: m.linePos }];
        if (!m.isGuide) pts.push({ x: m.refCross, y: m.linePos });
        rawGuides.push({
          axis: 'y',
          position: m.linePos,
          spanStart: Math.min(finalMoving.left, m.spanMin) - 16,
          spanEnd: Math.max(finalMoving.right, m.spanMax) + 16,
          label: m.label,
          isGuide: m.isGuide,
          matchPoints: pts,
          matchedIds: isObj ? [m.refId] : undefined,
        });
      }
    }
  }

  // Equal horizontal & vertical spacing detection among sibling objects (excluding artboard)
  const spacing: EqualSpacingIndicator[] = [];
  const objRefs = candidates.filter((c) => c.id !== '__artboard__');

  // Horizontal equal spacing: objects overlapping vertically with moving object
  const hBand = [
    finalMoving,
    ...objRefs.filter((r) => !(r.bottom < finalMoving.top || r.top > finalMoving.bottom)),
  ].sort((a, b) => a.left - b.left);

  if (hBand.length >= 3) {
    const movingIdx = hBand.findIndex((b) => b.id === '__moving__');
    const gaps: Array<{ leftBox: BoxMetrics; rightBox: BoxMetrics; gap: number }> = [];
    for (let i = 0; i < hBand.length - 1; i++) {
      const gap = hBand[i + 1].left - hBand[i].right;
      if (gap >= 1) gaps.push({ leftBox: hBand[i], rightBox: hBand[i + 1], gap });
    }
    if (movingIdx >= 0) {
      for (let i = 0; i < gaps.length - 1; i++) {
        const g1 = gaps[i];
        const g2 = gaps[i + 1];
        if (Math.abs(g1.gap - g2.gap) <= toleranceWorld) {
          let snappedGap = Math.round((g1.gap + g2.gap) / 2);
          let seg1From = g1.leftBox.right;
          let seg1To = g1.rightBox.left;
          let seg2From = g2.leftBox.right;
          let seg2To = g2.rightBox.left;
          if (!Number.isFinite(bestDx) && g2.rightBox.id === '__moving__') {
            snappedX = g2.leftBox.right + g1.gap;
            snappedGap = Math.round(g1.gap);
            seg2To = snappedX;
          } else if (!Number.isFinite(bestDx) && g1.leftBox.id === '__moving__') {
            snappedX = g1.rightBox.left - movingBox.width - g2.gap;
            snappedGap = Math.round(g2.gap);
            seg1From = snappedX + movingBox.width;
          }
          for (const b of [g1.leftBox, g1.rightBox, g2.leftBox, g2.rightBox]) {
            if (b.id !== '__moving__' && b.id !== '__artboard__') matchedObjectSet.add(b.id);
          }
          const crossPos = (finalMoving.top + finalMoving.bottom) / 2;
          spacing.push({
            axis: 'x',
            gap: snappedGap,
            segments: [
              { from: seg1From, to: seg1To, crossPos },
              { from: seg2From, to: seg2To, crossPos },
            ],
          });
          break;
        }
      }
    }
  }

  // Vertical equal spacing: objects overlapping horizontally with moving object
  const vBand = [
    finalMoving,
    ...objRefs.filter((r) => !(r.right < finalMoving.left || r.left > finalMoving.right)),
  ].sort((a, b) => a.top - b.top);

  if (vBand.length >= 3) {
    const gaps: Array<{ topBox: BoxMetrics; bottomBox: BoxMetrics; gap: number }> = [];
    for (let i = 0; i < vBand.length - 1; i++) {
      const gap = vBand[i + 1].top - vBand[i].bottom;
      if (gap >= 1) gaps.push({ topBox: vBand[i], bottomBox: vBand[i + 1], gap });
    }
    for (let i = 0; i < gaps.length - 1; i++) {
      const g1 = gaps[i];
      const g2 = gaps[i + 1];
      if (Math.abs(g1.gap - g2.gap) <= toleranceWorld) {
        let snappedGap = Math.round((g1.gap + g2.gap) / 2);
        let seg1From = g1.topBox.bottom;
        let seg1To = g1.bottomBox.top;
        let seg2From = g2.topBox.bottom;
        let seg2To = g2.bottomBox.top;
        if (!Number.isFinite(bestDy) && g2.bottomBox.id === '__moving__') {
          snappedY = g2.topBox.bottom + g1.gap;
          snappedGap = Math.round(g1.gap);
          seg2To = snappedY;
        } else if (!Number.isFinite(bestDy) && g1.topBox.id === '__moving__') {
          snappedY = g1.bottomBox.top - movingBox.height - g2.gap;
          snappedGap = Math.round(g2.gap);
          seg1From = snappedY + movingBox.height;
        }
        for (const b of [g1.topBox, g1.bottomBox, g2.topBox, g2.bottomBox]) {
          if (b.id !== '__moving__' && b.id !== '__artboard__') matchedObjectSet.add(b.id);
        }
        const crossPos = (finalMoving.left + finalMoving.right) / 2;
        spacing.push({
          axis: 'y',
          gap: snappedGap,
          segments: [
            { from: seg1From, to: seg1To, crossPos },
            { from: seg2From, to: seg2To, crossPos },
          ],
        });
        break;
      }
    }
  }

  return {
    snappedX: Math.round(snappedX * 100) / 100,
    snappedY: Math.round(snappedY * 100) / 100,
    guides: mergeAlignmentGuideLines(rawGuides),
    spacing,
    matchedObjectIds: Array.from(matchedObjectSet),
  };
}

/**
 * Computes Smart Guides snapping for active resizing / bounding-box drawing edges
 * (e.g., dragging East/West/North/South edges against sibling bounds, artboard, & guides).
 */
export function computeResizeSmartGuides(
  box: { x: number; y: number; width: number; height: number },
  activeEdges: { left: boolean; right: boolean; top: boolean; bottom: boolean },
  doc: VectorDocument,
  activeArtboard: Artboard,
  excludeIds: string[],
  toleranceWorld = 6,
  scopeParentId: string | null = null,
  includeDocGuides = true
): ResizeSmartGuidesResult {
  const candidates = collectCandidateMetrics(doc, activeArtboard, excludeIds, scopeParentId, box);
  const targetXs: Array<{
    pos: number;
    top: number;
    bottom: number;
    cy: number;
    refId: string;
    label: string;
    isGuide?: boolean;
  }> = [];
  const targetYs: Array<{
    pos: number;
    left: number;
    right: number;
    cx: number;
    refId: string;
    label: string;
    isGuide?: boolean;
  }> = [];

  for (const ref of candidates) {
    targetXs.push(
      { pos: ref.left, top: ref.top, bottom: ref.bottom, cy: ref.cy, refId: ref.id, label: 'Left' },
      { pos: ref.cx, top: ref.top, bottom: ref.bottom, cy: ref.cy, refId: ref.id, label: 'Center' },
      { pos: ref.right, top: ref.top, bottom: ref.bottom, cy: ref.cy, refId: ref.id, label: 'Right' }
    );
    targetYs.push(
      { pos: ref.top, left: ref.left, right: ref.right, cx: ref.cx, refId: ref.id, label: 'Top' },
      { pos: ref.cy, left: ref.left, right: ref.right, cx: ref.cx, refId: ref.id, label: 'Middle' },
      { pos: ref.bottom, left: ref.left, right: ref.right, cx: ref.cx, refId: ref.id, label: 'Bottom' }
    );
  }

  if (includeDocGuides) {
    for (const g of doc.guides) {
      if (g.orientation === 'vertical') {
        targetXs.push({
          pos: g.position,
          top: activeArtboard.y,
          bottom: activeArtboard.y + activeArtboard.height,
          cy: activeArtboard.y + activeArtboard.height / 2,
          refId: '__guide__',
          label: 'Guide',
          isGuide: true,
        });
      } else {
        targetYs.push({
          pos: g.position,
          left: activeArtboard.x,
          right: activeArtboard.x + activeArtboard.width,
          cx: activeArtboard.x + activeArtboard.width / 2,
          refId: '__guide__',
          label: 'Guide',
          isGuide: true,
        });
      }
    }
  }

  let nextX = box.x;
  let nextW = box.width;
  let nextY = box.y;
  let nextH = box.height;
  const rawGuides: AlignmentGuideLine[] = [];
  const matchedObjectSet = new Set<string>();
  let snapped = false;

  if (activeEdges.right) {
    const edgeX = box.x + box.width;
    let best: (typeof targetXs)[number] | null = null;
    let bestDist = toleranceWorld;
    for (const t of targetXs) {
      const d = Math.abs(t.pos - edgeX);
      if (d <= bestDist && t.pos - box.x >= 4) {
        bestDist = d;
        best = t;
      }
    }
    if (best) {
      nextW = best.pos - box.x;
      snapped = true;
      const isObj = best.refId !== '__artboard__' && best.refId !== '__guide__';
      if (isObj) matchedObjectSet.add(best.refId);
      rawGuides.push({
        axis: 'x',
        position: best.pos,
        spanStart: Math.min(box.y, best.top) - 16,
        spanEnd: Math.max(box.y + box.height, best.bottom) + 16,
        label: best.label,
        isGuide: best.isGuide,
        matchPoints: dedupePoints([
          { x: best.pos, y: box.y + box.height / 2 },
          ...(!best.isGuide ? [{ x: best.pos, y: best.cy }] : []),
        ]),
        matchedIds: isObj ? [best.refId] : undefined,
      });
    }
  } else if (activeEdges.left) {
    const rightEdge = box.x + box.width;
    let best: (typeof targetXs)[number] | null = null;
    let bestDist = toleranceWorld;
    for (const t of targetXs) {
      const d = Math.abs(t.pos - box.x);
      if (d <= bestDist && rightEdge - t.pos >= 4) {
        bestDist = d;
        best = t;
      }
    }
    if (best) {
      nextX = best.pos;
      nextW = rightEdge - best.pos;
      snapped = true;
      const isObj = best.refId !== '__artboard__' && best.refId !== '__guide__';
      if (isObj) matchedObjectSet.add(best.refId);
      rawGuides.push({
        axis: 'x',
        position: best.pos,
        spanStart: Math.min(box.y, best.top) - 16,
        spanEnd: Math.max(box.y + box.height, best.bottom) + 16,
        label: best.label,
        isGuide: best.isGuide,
        matchPoints: dedupePoints([
          { x: best.pos, y: box.y + box.height / 2 },
          ...(!best.isGuide ? [{ x: best.pos, y: best.cy }] : []),
        ]),
        matchedIds: isObj ? [best.refId] : undefined,
      });
    }
  }

  if (activeEdges.bottom) {
    const edgeY = box.y + box.height;
    let best: (typeof targetYs)[number] | null = null;
    let bestDist = toleranceWorld;
    for (const t of targetYs) {
      const d = Math.abs(t.pos - edgeY);
      if (d <= bestDist && t.pos - box.y >= 4) {
        bestDist = d;
        best = t;
      }
    }
    if (best) {
      nextH = best.pos - box.y;
      snapped = true;
      const isObj = best.refId !== '__artboard__' && best.refId !== '__guide__';
      if (isObj) matchedObjectSet.add(best.refId);
      rawGuides.push({
        axis: 'y',
        position: best.pos,
        spanStart: Math.min(nextX, best.left) - 16,
        spanEnd: Math.max(nextX + nextW, best.right) + 16,
        label: best.label,
        isGuide: best.isGuide,
        matchPoints: dedupePoints([
          { x: nextX + nextW / 2, y: best.pos },
          ...(!best.isGuide ? [{ x: best.cx, y: best.pos }] : []),
        ]),
        matchedIds: isObj ? [best.refId] : undefined,
      });
    }
  } else if (activeEdges.top) {
    const bottomEdge = box.y + box.height;
    let best: (typeof targetYs)[number] | null = null;
    let bestDist = toleranceWorld;
    for (const t of targetYs) {
      const d = Math.abs(t.pos - box.y);
      if (d <= bestDist && bottomEdge - t.pos >= 4) {
        bestDist = d;
        best = t;
      }
    }
    if (best) {
      nextY = best.pos;
      nextH = bottomEdge - best.pos;
      snapped = true;
      const isObj = best.refId !== '__artboard__' && best.refId !== '__guide__';
      if (isObj) matchedObjectSet.add(best.refId);
      rawGuides.push({
        axis: 'y',
        position: best.pos,
        spanStart: Math.min(nextX, best.left) - 16,
        spanEnd: Math.max(nextX + nextW, best.right) + 16,
        label: best.label,
        isGuide: best.isGuide,
        matchPoints: dedupePoints([
          { x: nextX + nextW / 2, y: best.pos },
          ...(!best.isGuide ? [{ x: best.cx, y: best.pos }] : []),
        ]),
        matchedIds: isObj ? [best.refId] : undefined,
      });
    }
  }

  // Same-size dimension hint if width/height matches sibling object cleanly
  const sameW = candidates.find((c) => c.id !== '__artboard__' && Math.abs(c.width - nextW) <= toleranceWorld * 0.65);
  if (sameW && (activeEdges.left || activeEdges.right) && !snapped) {
    if (activeEdges.right) nextW = sameW.width;
    else {
      const r = nextX + nextW;
      nextW = sameW.width;
      nextX = r - nextW;
    }
    matchedObjectSet.add(sameW.id);
    snapped = true;
  }

  const sameH = candidates.find((c) => c.id !== '__artboard__' && Math.abs(c.height - nextH) <= toleranceWorld * 0.65);
  if (sameH && (activeEdges.top || activeEdges.bottom) && !snapped) {
    if (activeEdges.bottom) nextH = sameH.height;
    else {
      const b = nextY + nextH;
      nextH = sameH.height;
      nextY = b - nextH;
    }
    matchedObjectSet.add(sameH.id);
    snapped = true;
  }

  return {
    snappedBox: {
      x: Math.round(nextX * 100) / 100,
      y: Math.round(nextY * 100) / 100,
      width: Math.max(4, Math.round(nextW * 100) / 100),
      height: Math.max(4, Math.round(nextH * 100) / 100),
    },
    guides: mergeAlignmentGuideLines(rawGuides),
    spacing: [],
    snapped,
    matchedObjectIds: Array.from(matchedObjectSet),
  };
}

/**
 * Computes Smart Alignment Guides for direct-select anchor dragging against
 * same-path sibling anchors, other objects' bounds/vertices, artboard center, and doc guides.
 */
export function computeAnchorAlignmentGuides(params: {
  point: { x: number; y: number };
  doc: VectorDocument;
  activeArtboard: Artboard;
  excludeIds: string[];
  toleranceWorld?: number;
  scopeParentId?: string | null;
  includeDocGuides?: boolean;
  samePathAnchors?: Array<{ x: number; y: number }>;
}): AnchorAlignmentResult {
  const {
    point,
    doc,
    activeArtboard,
    excludeIds,
    toleranceWorld = 6,
    scopeParentId = null,
    includeDocGuides = true,
    samePathAnchors = [],
  } = params;

  const xTargets: Array<{
    pos: number;
    spanMin: number;
    spanMax: number;
    refCross: number;
    refId: string;
    label: string;
    isGuide?: boolean;
  }> = [];
  const yTargets: Array<{
    pos: number;
    spanMin: number;
    spanMax: number;
    refCross: number;
    refId: string;
    label: string;
    isGuide?: boolean;
  }> = [];

  for (const sp of samePathAnchors) {
    xTargets.push({ pos: sp.x, spanMin: sp.y, spanMax: sp.y, refCross: sp.y, refId: '__self__', label: 'Anchor' });
    yTargets.push({ pos: sp.y, spanMin: sp.x, spanMax: sp.x, refCross: sp.x, refId: '__self__', label: 'Anchor' });
  }

  const focusBox = { x: point.x - 1, y: point.y - 1, width: 2, height: 2 };
  const candidates = collectCandidateMetrics(doc, activeArtboard, excludeIds, scopeParentId, focusBox);
  for (const ref of candidates) {
    xTargets.push(
      { pos: ref.left, spanMin: ref.top, spanMax: ref.bottom, refCross: ref.cy, refId: ref.id, label: 'Left' },
      { pos: ref.cx, spanMin: ref.top, spanMax: ref.bottom, refCross: ref.cy, refId: ref.id, label: 'Center' },
      { pos: ref.right, spanMin: ref.top, spanMax: ref.bottom, refCross: ref.cy, refId: ref.id, label: 'Right' }
    );
    yTargets.push(
      { pos: ref.top, spanMin: ref.left, spanMax: ref.right, refCross: ref.cx, refId: ref.id, label: 'Top' },
      { pos: ref.cy, spanMin: ref.left, spanMax: ref.right, refCross: ref.cx, refId: ref.id, label: 'Middle' },
      { pos: ref.bottom, spanMin: ref.left, spanMax: ref.right, refCross: ref.cx, refId: ref.id, label: 'Bottom' }
    );
  }

  const excluded = new Set(excludeIds);
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const oid of layer.objectIds) {
      if (excluded.has(oid)) continue;
      const obj = doc.objects[oid];
      if (!obj || !obj.visible || obj.parentId || !obj.pathData?.points?.length) continue;
      for (const pt of obj.pathData.points) {
        const wx = obj.x + pt.x;
        const wy = obj.y + pt.y;
        xTargets.push({ pos: wx, spanMin: wy, spanMax: wy, refCross: wy, refId: obj.id, label: 'Vertex' });
        yTargets.push({ pos: wy, spanMin: wx, spanMax: wx, refCross: wx, refId: obj.id, label: 'Vertex' });
      }
    }
  }

  if (includeDocGuides && doc.guides.length > 0) {
    for (const g of doc.guides) {
      if (g.orientation === 'vertical') {
        xTargets.push({
          pos: g.position,
          spanMin: activeArtboard.y,
          spanMax: activeArtboard.y + activeArtboard.height,
          refCross: activeArtboard.y + activeArtboard.height / 2,
          refId: '__guide__',
          label: 'Guide',
          isGuide: true,
        });
      } else {
        yTargets.push({
          pos: g.position,
          spanMin: activeArtboard.x,
          spanMax: activeArtboard.x + activeArtboard.width,
          refCross: activeArtboard.x + activeArtboard.width / 2,
          refId: '__guide__',
          label: 'Guide',
          isGuide: true,
        });
      }
    }
  }

  let bestDx = Infinity;
  let bestDy = Infinity;
  for (const t of xTargets) {
    const d = t.pos - point.x;
    if (Math.abs(d) <= toleranceWorld && Math.abs(d) < Math.abs(bestDx)) bestDx = d;
  }
  for (const t of yTargets) {
    const d = t.pos - point.y;
    if (Math.abs(d) <= toleranceWorld && Math.abs(d) < Math.abs(bestDy)) bestDy = d;
  }

  const snappedX = Number.isFinite(bestDx);
  const snappedY = Number.isFinite(bestDy);
  const finalX = snappedX ? point.x + bestDx : point.x;
  const finalY = snappedY ? point.y + bestDy : point.y;

  const rawGuides: AlignmentGuideLine[] = [];
  const matchedObjectSet = new Set<string>();

  if (snappedX) {
    for (const t of xTargets) {
      if (Math.abs(t.pos - finalX) <= 0.5) {
        const isObj = t.refId !== '__artboard__' && t.refId !== '__guide__' && t.refId !== '__self__';
        if (isObj) matchedObjectSet.add(t.refId);
        rawGuides.push({
          axis: 'x',
          position: t.pos,
          spanStart: Math.min(finalY, t.spanMin) - 16,
          spanEnd: Math.max(finalY, t.spanMax) + 16,
          label: t.label,
          isGuide: t.isGuide,
          matchPoints: dedupePoints([
            { x: t.pos, y: finalY },
            ...(!t.isGuide ? [{ x: t.pos, y: t.refCross }] : []),
          ]),
          matchedIds: isObj ? [t.refId] : undefined,
        });
      }
    }
  }

  if (snappedY) {
    for (const t of yTargets) {
      if (Math.abs(t.pos - finalY) <= 0.5) {
        const isObj = t.refId !== '__artboard__' && t.refId !== '__guide__' && t.refId !== '__self__';
        if (isObj) matchedObjectSet.add(t.refId);
        rawGuides.push({
          axis: 'y',
          position: t.pos,
          spanStart: Math.min(finalX, t.spanMin) - 16,
          spanEnd: Math.max(finalX, t.spanMax) + 16,
          label: t.label,
          isGuide: t.isGuide,
          matchPoints: dedupePoints([
            { x: finalX, y: t.pos },
            ...(!t.isGuide ? [{ x: t.refCross, y: t.pos }] : []),
          ]),
          matchedIds: isObj ? [t.refId] : undefined,
        });
      }
    }
  }

  return {
    snappedPoint: {
      x: Math.round(finalX * 100) / 100,
      y: Math.round(finalY * 100) / 100,
    },
    guides: mergeAlignmentGuideLines(rawGuides),
    matchedObjectIds: Array.from(matchedObjectSet),
    snappedX,
    snappedY,
  };
}

/**
 * Snaps a dragged interactive guide line to ruler ticks (when Shift held),
 * artboard edges/center, object edges/centers, or grid lines.
 */
export function snapDraggedGuidePosition(params: {
  rawWorldPos: number;
  orientation: GuideLine['orientation'];
  doc: VectorDocument;
  activeArtboard: Artboard;
  units: UnitType;
  zoom: number;
  snapToObjects: boolean;
  snapToGrid: boolean;
  snapToRulerTicks: boolean;
}): { position: number; label: string | null } {
  const {
    rawWorldPos,
    orientation,
    doc,
    activeArtboard,
    units,
    zoom,
    snapToObjects,
    snapToGrid,
    snapToRulerTicks,
  } = params;

  const tol = 8 / Math.max(0.1, zoom);
  const origin = orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;

  // 1. Shift held -> snap directly to nearest ruler increment in active units (px / pt / mm / in)
  if (snapToRulerTicks) {
    const unitPx = units === 'in' ? 96 / 4 : units === 'mm' ? (5 / 25.4) * 96 : units === 'pt' ? 6 / 0.75 : 10;
    const snappedPos = origin + Math.round((rawWorldPos - origin) / unitPx) * unitPx;
    return { position: Number(snappedPos.toFixed(2)), label: `Ruler Tick (${units})` };
  }

  // 2. Artboard edges & center + object edges & centers
  const targets: Array<{ pos: number; label: string }> =
    orientation === 'horizontal'
      ? [
          { pos: activeArtboard.y, label: 'Artboard Top' },
          { pos: activeArtboard.y + activeArtboard.height / 2, label: 'Artboard Middle' },
          { pos: activeArtboard.y + activeArtboard.height, label: 'Artboard Bottom' },
        ]
      : [
          { pos: activeArtboard.x, label: 'Artboard Left' },
          { pos: activeArtboard.x + activeArtboard.width / 2, label: 'Artboard Center' },
          { pos: activeArtboard.x + activeArtboard.width, label: 'Artboard Right' },
        ];

  if (snapToObjects) {
    for (const layer of doc.layers) {
      if (!layer.visible) continue;
      for (const oid of layer.objectIds) {
        const obj = doc.objects[oid];
        if (!obj || !obj.visible || obj.parentId) continue;
        if (orientation === 'horizontal') {
          targets.push(
            { pos: obj.y, label: `${obj.name} Top` },
            { pos: obj.y + obj.height / 2, label: `${obj.name} Middle` },
            { pos: obj.y + obj.height, label: `${obj.name} Bottom` }
          );
        } else {
          targets.push(
            { pos: obj.x, label: `${obj.name} Left` },
            { pos: obj.x + obj.width / 2, label: `${obj.name} Center` },
            { pos: obj.x + obj.width, label: `${obj.name} Right` }
          );
        }
      }
    }
  }

  let bestTarget: { pos: number; label: string } | null = null;
  let bestDist = tol;
  for (const t of targets) {
    const d = Math.abs(rawWorldPos - t.pos);
    if (d <= bestDist) {
      bestDist = d;
      bestTarget = t;
    }
  }
  if (bestTarget) {
    return { position: Number(bestTarget.pos.toFixed(2)), label: bestTarget.label };
  }

  // 3. Magnetic grid line
  if (snapToGrid) {
    const step = Math.max(2, doc.gridSize / Math.max(1, doc.gridSubdivisions));
    const gridPos = origin + Math.round((rawWorldPos - origin) / step) * step;
    if (Math.abs(gridPos - rawWorldPos) <= tol) {
      return { position: Number(gridPos.toFixed(2)), label: 'Grid' };
    }
  }

  return {
    position: units === 'px' ? Math.round(rawWorldPos) : Number(rawWorldPos.toFixed(2)),
    label: null,
  };
}

export interface RotationDistanceIndicator {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distancePx: number;
  distanceLabel: string;
  label: string;
  kind: 'radial' | 'clearance-x' | 'clearance-y' | 'center-dist';
}

export interface RotationSmartSnapResult {
  snappedRotation: number;
  rawRotation: number;
  deltaRotation: number;
  snapped: boolean;
  snapKind: 'shift-15' | 'cardinal' | 'polar-preset' | 'sibling-angle' | 'free';
  snapLabel: string | null;
  snappedAngleDeg: number | null;
  radialDistancePx: number;
  rotatedBounds: { left: number; top: number; right: number; bottom: number };
  distanceIndicators: RotationDistanceIndicator[];
}

function normalizeAngle360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestSignedAngleDiff(fromDeg: number, toDeg: number): number {
  const diff = ((toDeg - fromDeg + 540) % 360) - 180;
  return diff;
}

function formatUnitDist(px: number, units: UnitType): string {
  const factor = units === 'in' ? 1 / 96 : units === 'mm' ? 25.4 / 96 : units === 'pt' ? 0.75 : 1;
  const val = px * factor;
  const rounded = units === 'px' ? Math.round(val) : Math.round(val * 10) / 10;
  return `${rounded} ${units}`;
}

function getPolarPresetAngles(polarPreset: string | undefined): number[] {
  if (polarPreset === '15') {
    return Array.from({ length: 24 }, (_, i) => i * 15);
  }
  if (polarPreset === '30') {
    return Array.from({ length: 12 }, (_, i) => i * 30);
  }
  if (polarPreset === '45') {
    return Array.from({ length: 8 }, (_, i) => i * 45);
  }
  if (polarPreset === '90') {
    return [0, 90, 180, 270];
  }
  // Default '30-45-60-75-90' mirrored across all 4 quadrants
  const base = [0, 30, 45, 60, 75, 90];
  const out = new Set<number>();
  for (const b of base) {
    out.add(b);
    out.add((180 - b + 360) % 360);
    out.add((180 + b) % 360);
    out.add((360 - b) % 360);
  }
  return Array.from(out).sort((a, b) => a - b);
}

/**
 * Computes real-time rotation angle snapping (Shift 15° steps, cardinal/polar axes,
 * and sibling object rotation matching) along with radial and clearance distance indicators
 * during interactive object rotation.
 */
export function computeRotationSmartSnap(params: {
  rawRotation: number;
  origRotation: number;
  pivot: { x: number; y: number };
  cursorWorld: { x: number; y: number };
  rotatingBox: { x: number; y: number; width: number; height: number };
  doc: VectorDocument;
  activeArtboard: Artboard;
  excludeIds: string[];
  units: UnitType;
  shiftHeld: boolean;
  enableSmartSnap?: boolean;
  polarEnabled?: boolean;
  polarPreset?: string;
  toleranceDeg?: number;
  scopeParentId?: string | null;
}): RotationSmartSnapResult {
  const {
    rawRotation,
    origRotation,
    pivot,
    cursorWorld,
    rotatingBox,
    doc,
    activeArtboard,
    excludeIds,
    units,
    shiftHeld,
    enableSmartSnap = true,
    polarEnabled = true,
    polarPreset = '30-45-60-75-90',
    toleranceDeg = 4.5,
    scopeParentId = null,
  } = params;

  let snappedRotation = Math.round(rawRotation);
  let snapped = false;
  let snapKind: RotationSmartSnapResult['snapKind'] = 'free';
  let snapLabel: string | null = null;
  let snappedAngleDeg: number | null = null;

  if (shiftHeld) {
    snappedRotation = Math.round(rawRotation / 15) * 15;
    snapped = true;
    snapKind = 'shift-15';
    snappedAngleDeg = normalizeAngle360(snappedRotation);
    snapLabel = `${snappedAngleDeg}° (15° Step)`;
  } else if (enableSmartSnap || polarEnabled) {
    interface AngleTarget {
      angle: number;
      kind: 'cardinal' | 'polar-preset' | 'sibling-angle';
      priority: number;
      label: string;
    }
    const targets: AngleTarget[] = [];

    if (enableSmartSnap) {
      for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
        targets.push({ angle: deg, kind: 'cardinal', priority: 1, label: `${deg}°` });
      }
      // Sibling object rotation matching
      const excluded = new Set(excludeIds);
      for (const layer of doc.layers) {
        if (!layer.visible) continue;
        for (const oid of layer.objectIds) {
          if (excluded.has(oid)) continue;
          const sib = doc.objects[oid];
          if (!sib || !sib.visible || sib.parentId) continue;
          const sibRot = normalizeAngle360(sib.rotation || 0);
          if (sibRot > 0.1) {
            targets.push({
              angle: sibRot,
              kind: 'sibling-angle',
              priority: 2,
              label: `Match "${sib.name}" (${Math.round(sibRot)}°)`,
            });
            const ortho = normalizeAngle360(sibRot + 90);
            targets.push({
              angle: ortho,
              kind: 'sibling-angle',
              priority: 3,
              label: `Perp "${sib.name}" (${Math.round(ortho)}°)`,
            });
          }
        }
      }
    }

    if (polarEnabled) {
      for (const deg of getPolarPresetAngles(polarPreset)) {
        if (![0, 45, 90, 135, 180, 225, 270, 315].includes(deg)) {
          targets.push({ angle: deg, kind: 'polar-preset', priority: 4, label: `Polar ${deg}°` });
        }
      }
    }

    let best: AngleTarget | null = null;
    let bestScore = Infinity;

    for (const t of targets) {
      const diff = Math.abs(shortestSignedAngleDiff(rawRotation, t.angle));
      if (diff <= toleranceDeg) {
        // Tie-break slightly in favor of cardinal / sibling matches over minor polar ticks
        const score = diff + t.priority * 0.15;
        if (score < bestScore) {
          bestScore = score;
          best = t;
        }
      }
    }

    if (best) {
      const signedShift = shortestSignedAngleDiff(rawRotation, best.angle);
      snappedRotation = Math.round((rawRotation + signedShift) * 10) / 10;
      if (Math.abs(snappedRotation - Math.round(snappedRotation)) < 0.05) {
        snappedRotation = Math.round(snappedRotation);
      }
      snapped = true;
      snapKind = best.kind;
      snapLabel = best.label;
      snappedAngleDeg = best.angle;
    }
  }

  const deltaRotation = Math.round((snappedRotation - origRotation) * 10) / 10;
  const radialDistancePx = Math.hypot(cursorWorld.x - pivot.x, cursorWorld.y - pivot.y);

  // Compute live rotated AABB around pivot
  const rad = (snappedRotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const halfW = (rotatingBox.width / 2) * cos + (rotatingBox.height / 2) * sin;
  const halfH = (rotatingBox.width / 2) * sin + (rotatingBox.height / 2) * cos;
  const rLeft = pivot.x - halfW;
  const rRight = pivot.x + halfW;
  const rTop = pivot.y - halfH;
  const rBottom = pivot.y + halfH;

  const distanceIndicators: RotationDistanceIndicator[] = [
    {
      id: 'radial',
      x1: pivot.x,
      y1: pivot.y,
      x2: cursorWorld.x,
      y2: cursorWorld.y,
      distancePx: radialDistancePx,
      distanceLabel: formatUnitDist(radialDistancePx, units),
      label: 'R',
      kind: 'radial',
    },
  ];

  // Collect nearby sibling candidates for live rotated edge clearance indicators
  const candidates = collectCandidateMetrics(doc, activeArtboard, excludeIds, scopeParentId);
  let bestXGap: RotationDistanceIndicator | null = null;
  let bestYGap: RotationDistanceIndicator | null = null;

  for (const ref of candidates) {
    if (ref.id === '__artboard__') {
      // Interior clearance to active artboard edges if inside artboard
      const leftGap = rLeft - ref.left;
      const rightGap = ref.right - rRight;
      if (leftGap >= 2 && (!bestXGap || leftGap < bestXGap.distancePx)) {
        bestXGap = {
          id: 'ab-x-left',
          x1: ref.left,
          y1: pivot.y,
          x2: rLeft,
          y2: pivot.y,
          distancePx: leftGap,
          distanceLabel: formatUnitDist(leftGap, units),
          label: 'X',
          kind: 'clearance-x',
        };
      }
      if (rightGap >= 2 && (!bestXGap || rightGap < bestXGap.distancePx)) {
        bestXGap = {
          id: 'ab-x-right',
          x1: rRight,
          y1: pivot.y,
          x2: ref.right,
          y2: pivot.y,
          distancePx: rightGap,
          distanceLabel: formatUnitDist(rightGap, units),
          label: 'X',
          kind: 'clearance-x',
        };
      }

      const topGap = rTop - ref.top;
      const bottomGap = ref.bottom - rBottom;
      if (topGap >= 2 && (!bestYGap || topGap < bestYGap.distancePx)) {
        bestYGap = {
          id: 'ab-y-top',
          x1: pivot.x,
          y1: ref.top,
          x2: pivot.x,
          y2: rTop,
          distancePx: topGap,
          distanceLabel: formatUnitDist(topGap, units),
          label: 'Y',
          kind: 'clearance-y',
        };
      }
      if (bottomGap >= 2 && (!bestYGap || bottomGap < bestYGap.distancePx)) {
        bestYGap = {
          id: 'ab-y-bottom',
          x1: pivot.x,
          y1: rBottom,
          x2: pivot.x,
          y2: ref.bottom,
          distancePx: bottomGap,
          distanceLabel: formatUnitDist(bottomGap, units),
          label: 'Y',
          kind: 'clearance-y',
        };
      }
      continue;
    }

    // Sibling object horizontal clearance (when vertically overlapping)
    const vOverlap = Math.min(rBottom, ref.bottom) - Math.max(rTop, ref.top);
    if (vOverlap > 0) {
      const midY = (Math.max(rTop, ref.top) + Math.min(rBottom, ref.bottom)) / 2;
      if (rLeft > ref.right) {
        const gap = rLeft - ref.right;
        if (gap <= 450 && (!bestXGap || gap < bestXGap.distancePx)) {
          bestXGap = {
            id: `sib-x-${ref.id}`,
            x1: ref.right,
            y1: midY,
            x2: rLeft,
            y2: midY,
            distancePx: gap,
            distanceLabel: formatUnitDist(gap, units),
            label: 'ΔX',
            kind: 'clearance-x',
          };
        }
      } else if (ref.left > rRight) {
        const gap = ref.left - rRight;
        if (gap <= 450 && (!bestXGap || gap < bestXGap.distancePx)) {
          bestXGap = {
            id: `sib-x-${ref.id}`,
            x1: rRight,
            y1: midY,
            x2: ref.left,
            y2: midY,
            distancePx: gap,
            distanceLabel: formatUnitDist(gap, units),
            label: 'ΔX',
            kind: 'clearance-x',
          };
        }
      }
    }

    // Sibling object vertical clearance (when horizontally overlapping)
    const hOverlap = Math.min(rRight, ref.right) - Math.max(rLeft, ref.left);
    if (hOverlap > 0) {
      const midX = (Math.max(rLeft, ref.left) + Math.min(rRight, ref.right)) / 2;
      if (rTop > ref.bottom) {
        const gap = rTop - ref.bottom;
        if (gap <= 450 && (!bestYGap || gap < bestYGap.distancePx)) {
          bestYGap = {
            id: `sib-y-${ref.id}`,
            x1: midX,
            y1: ref.bottom,
            x2: midX,
            y2: rTop,
            distancePx: gap,
            distanceLabel: formatUnitDist(gap, units),
            label: 'ΔY',
            kind: 'clearance-y',
          };
        }
      } else if (ref.top > rBottom) {
        const gap = ref.top - rBottom;
        if (gap <= 450 && (!bestYGap || gap < bestYGap.distancePx)) {
          bestYGap = {
            id: `sib-y-${ref.id}`,
            x1: midX,
            y1: rBottom,
            x2: midX,
            y2: ref.top,
            distancePx: gap,
            distanceLabel: formatUnitDist(gap, units),
            label: 'ΔY',
            kind: 'clearance-y',
          };
        }
      }
    }
  }

  if (bestXGap) distanceIndicators.push(bestXGap);
  if (bestYGap) distanceIndicators.push(bestYGap);

  return {
    snappedRotation,
    rawRotation,
    deltaRotation,
    snapped,
    snapKind,
    snapLabel,
    snappedAngleDeg,
    radialDistancePx,
    rotatedBounds: { left: rLeft, top: rTop, right: rRight, bottom: rBottom },
    distanceIndicators,
  };
}

