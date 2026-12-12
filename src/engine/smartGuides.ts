import { Artboard, GuideLine, UnitType, VectorDocument, VectorObject } from './types';

export interface AlignmentGuideLine {
  axis: 'x' | 'y';
  position: number; // world coordinate of guide line
  spanStart: number;
  spanEnd: number;
  label?: string;
  isGuide?: boolean;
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
}

export interface ResizeSmartGuidesResult {
  snappedBox: { x: number; y: number; width: number; height: number };
  guides: AlignmentGuideLine[];
  spacing: EqualSpacingIndicator[];
  snapped: boolean;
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

function collectCandidateMetrics(
  doc: VectorDocument,
  activeArtboard: Artboard,
  excludeIds: string[],
  scopeParentId: string | null = null
): BoxMetrics[] {
  const excluded = new Set(excludeIds);
  const candidates: BoxMetrics[] = [
    toMetrics('__artboard__', activeArtboard.x, activeArtboard.y, activeArtboard.width, activeArtboard.height),
  ];

  if (scopeParentId && doc.objects[scopeParentId]?.childrenIds) {
    const grp = doc.objects[scopeParentId];
    for (const cid of grp.childrenIds!) {
      if (excluded.has(cid)) continue;
      const obj = doc.objects[cid];
      if (!obj || !obj.visible) continue;
      candidates.push(toMetrics(obj.id, grp.x + obj.x, grp.y + obj.y, obj.width, obj.height));
    }
  } else {
    for (const layer of doc.layers) {
      if (!layer.visible) continue;
      for (const oid of layer.objectIds) {
        if (excluded.has(oid)) continue;
        const obj: VectorObject | undefined = doc.objects[oid];
        if (!obj || !obj.visible || obj.parentId) continue;
        candidates.push(toMetrics(obj.id, obj.x, obj.y, obj.width, obj.height));
      }
    }
  }
  return candidates;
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
  const candidates = collectCandidateMetrics(doc, activeArtboard, excludeIds, scopeParentId);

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

  const xMatches: Array<{ delta: number; linePos: number; spanMin: number; spanMax: number; label: string; isGuide?: boolean }> = [];
  const yMatches: Array<{ delta: number; linePos: number; spanMin: number; spanMax: number; label: string; isGuide?: boolean }> = [];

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
  const guides: AlignmentGuideLine[] = [];

  if (Number.isFinite(bestDx)) {
    for (const m of xMatches) {
      if (Math.abs(m.delta - bestDx) <= 0.5) {
        guides.push({
          axis: 'x',
          position: m.linePos,
          spanStart: Math.min(finalMoving.top, m.spanMin) - 16,
          spanEnd: Math.max(finalMoving.bottom, m.spanMax) + 16,
          label: m.label,
          isGuide: m.isGuide,
        });
      }
    }
  }

  if (Number.isFinite(bestDy)) {
    for (const m of yMatches) {
      if (Math.abs(m.delta - bestDy) <= 0.5) {
        guides.push({
          axis: 'y',
          position: m.linePos,
          spanStart: Math.min(finalMoving.left, m.spanMin) - 16,
          spanEnd: Math.max(finalMoving.right, m.spanMax) + 16,
          label: m.label,
          isGuide: m.isGuide,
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
    guides,
    spacing,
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
  const candidates = collectCandidateMetrics(doc, activeArtboard, excludeIds, scopeParentId);
  const targetXs: Array<{ pos: number; top: number; bottom: number; isGuide?: boolean }> = [];
  const targetYs: Array<{ pos: number; left: number; right: number; isGuide?: boolean }> = [];

  for (const ref of candidates) {
    targetXs.push(
      { pos: ref.left, top: ref.top, bottom: ref.bottom },
      { pos: ref.cx, top: ref.top, bottom: ref.bottom },
      { pos: ref.right, top: ref.top, bottom: ref.bottom }
    );
    targetYs.push(
      { pos: ref.top, left: ref.left, right: ref.right },
      { pos: ref.cy, left: ref.left, right: ref.right },
      { pos: ref.bottom, left: ref.left, right: ref.right }
    );
  }

  if (includeDocGuides) {
    for (const g of doc.guides) {
      if (g.orientation === 'vertical') {
        targetXs.push({
          pos: g.position,
          top: activeArtboard.y,
          bottom: activeArtboard.y + activeArtboard.height,
          isGuide: true,
        });
      } else {
        targetYs.push({
          pos: g.position,
          left: activeArtboard.x,
          right: activeArtboard.x + activeArtboard.width,
          isGuide: true,
        });
      }
    }
  }

  let nextX = box.x;
  let nextW = box.width;
  let nextY = box.y;
  let nextH = box.height;
  const guides: AlignmentGuideLine[] = [];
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
      guides.push({
        axis: 'x',
        position: best.pos,
        spanStart: Math.min(box.y, best.top) - 16,
        spanEnd: Math.max(box.y + box.height, best.bottom) + 16,
        label: best.isGuide ? 'Guide' : 'Align',
        isGuide: best.isGuide,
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
      guides.push({
        axis: 'x',
        position: best.pos,
        spanStart: Math.min(box.y, best.top) - 16,
        spanEnd: Math.max(box.y + box.height, best.bottom) + 16,
        label: best.isGuide ? 'Guide' : 'Align',
        isGuide: best.isGuide,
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
      guides.push({
        axis: 'y',
        position: best.pos,
        spanStart: Math.min(nextX, best.left) - 16,
        spanEnd: Math.max(nextX + nextW, best.right) + 16,
        label: best.isGuide ? 'Guide' : 'Align',
        isGuide: best.isGuide,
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
      guides.push({
        axis: 'y',
        position: best.pos,
        spanStart: Math.min(nextX, best.left) - 16,
        spanEnd: Math.max(nextX + nextW, best.right) + 16,
        label: best.isGuide ? 'Guide' : 'Align',
        isGuide: best.isGuide,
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
    snapped = true;
  }

  return {
    snappedBox: {
      x: Math.round(nextX * 100) / 100,
      y: Math.round(nextY * 100) / 100,
      width: Math.max(4, Math.round(nextW * 100) / 100),
      height: Math.max(4, Math.round(nextH * 100) / 100),
    },
    guides,
    spacing: [],
    snapped,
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
