import { Artboard, VectorDocument, VectorObject } from './types';

export interface AlignmentGuideLine {
  axis: 'x' | 'y';
  position: number; // world coordinate of guide line
  spanStart: number;
  spanEnd: number;
  label?: string;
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

/**
 * Computes Dynamic Smart Guides (Left/Center/Right, Top/Center/Bottom)
 * plus equal-spacing gap detection between a dragged box and sibling objects/artboard.
 */
export function computeDynamicSmartGuides(
  movingBox: { x: number; y: number; width: number; height: number },
  doc: VectorDocument,
  activeArtboard: Artboard,
  excludeIds: string[],
  toleranceWorld = 6,
  scopeParentId: string | null = null
): SmartGuidesResult {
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

  const xMatches: Array<{ delta: number; linePos: number; ref: BoxMetrics; label: string }> = [];
  const yMatches: Array<{ delta: number; linePos: number; ref: BoxMetrics; label: string }> = [];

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
        xMatches.push({ delta: diff, linePos: targetCoord, ref, label });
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
        yMatches.push({ delta: diff, linePos: targetCoord, ref, label });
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
          spanStart: Math.min(finalMoving.top, m.ref.top) - 16,
          spanEnd: Math.max(finalMoving.bottom, m.ref.bottom) + 16,
          label: m.label,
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
          spanStart: Math.min(finalMoving.left, m.ref.left) - 16,
          spanEnd: Math.max(finalMoving.right, m.ref.right) + 16,
          label: m.label,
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
    // Check immediate neighbor pairs or reference gap A->B == B->moving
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
